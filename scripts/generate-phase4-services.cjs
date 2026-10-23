const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '../../Mapping-Backend');

function writeFile(relPath, content) {
  const fullPath = path.join(backendRoot, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.trim() + '\n', 'utf8');
  console.log('Wrote:', relPath);
}

// ==========================================
// 1. ReceivingPutAwayService.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/service/ReceivingPutAwayService.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.entity.*;
import com.bgroceries.mapping.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class ReceivingPutAwayService {

    public static final String STAGING_LOCATION_ID = "loc-staging-rcv";
    public static final String STAGING_LOCATION_CODE = "RECEIVING-STAGE";

    private final StockMovementService stockMovementService;
    private final StockOnHandRepository stockOnHandRepository;
    private final LocationCodeRepository locationCodeRepository;
    private final ProductRepository productRepository;
    private final PlanogramAssignmentRepository planogramAssignmentRepository;

    public ReceivingPutAwayService(StockMovementService stockMovementService,
                                  StockOnHandRepository stockOnHandRepository,
                                  LocationCodeRepository locationCodeRepository,
                                  ProductRepository productRepository,
                                  PlanogramAssignmentRepository planogramAssignmentRepository) {
        this.stockMovementService = stockMovementService;
        this.stockOnHandRepository = stockOnHandRepository;
        this.locationCodeRepository = locationCodeRepository;
        this.productRepository = productRepository;
        this.planogramAssignmentRepository = planogramAssignmentRepository;
    }

    /**
     * Scan product, quantity, batch, expiry -> RECEIVE into RECEIVING staging location.
     */
    @Transactional
    public StockMovementDto receiveIntoStaging(ReceiveStagingRequest req) {
        if (req.getQty() == null || req.getQty() <= 0) {
            throw new IllegalArgumentException("Received quantity must be greater than 0");
        }
        LocationCode stagingLoc = getOrCreateStagingLocation();

        ReceiveStockRequest rcvReq = new ReceiveStockRequest();
        rcvReq.setProductId(req.getProductId());
        rcvReq.setLocationId(stagingLoc.getId());
        rcvReq.setQty(req.getQty());
        rcvReq.setBatchNo(req.getBatchNo());
        rcvReq.setExpiryDate(req.getExpiryDate());
        rcvReq.setRefDoc(req.getRefDoc() != null ? req.getRefDoc() : "RCV-STAGE-" + System.currentTimeMillis());
        rcvReq.setReason(req.getReason() != null ? req.getReason() : "Goods received into staging location");
        rcvReq.setUserId(req.getUserId());

        StockMovement movement = stockMovementService.receive(rcvReq);
        return StockMovementDto.fromEntity(movement);
    }

    /**
     * Get all active inventory currently waiting in the staging area.
     */
    @Transactional(readOnly = true)
    public List<StockOnHandDto> getStagingInventory() {
        LocationCode stagingLoc = getOrCreateStagingLocation();
        List<StockOnHand> items = stockOnHandRepository.findByLocationId(stagingLoc.getId());
        return items.stream()
                .filter(s -> s.getQty() != null && s.getQty() > 0)
                .map(StockOnHandDto::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Put-away suggestions: suggests free or best-fit stock-room locations matching
     * temperature class and capacity.
     */
    @Transactional(readOnly = true)
    public PutAwaySuggestionDto getPutAwaySuggestions(String productId, String batchNo) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found with ID: " + productId));

        LocationCode stagingLoc = getOrCreateStagingLocation();
        List<StockOnHand> stagingStocks = stockOnHandRepository.findByProductAndLocation(productId, stagingLoc.getId());
        
        int stagingQty = 0;
        String detectedBatch = batchNo;
        String detectedExpiry = null;

        for (StockOnHand s : stagingStocks) {
            if (batchNo == null || batchNo.equalsIgnoreCase(s.getBatchNo())) {
                stagingQty += (s.getQty() != null ? s.getQty() : 0);
                if (detectedBatch == null) detectedBatch = s.getBatchNo();
                if (detectedExpiry == null) detectedExpiry = s.getExpiryDate();
            }
        }

        PutAwaySuggestionDto dto = new PutAwaySuggestionDto();
        dto.setProductId(product.getId());
        dto.setProductName(product.getNameEn());
        dto.setSku(product.getSku());
        dto.setStagingLocationId(stagingLoc.getId());
        dto.setStagingQty(stagingQty);
        dto.setBatchNo(detectedBatch);
        dto.setExpiryDate(detectedExpiry);
        dto.setTemperatureClass(product.getTemperatureClass());

        // Find candidate stock-room locations
        List<LocationCode> stockRoomLocations = locationCodeRepository.findStockRoomLocations();
        String prodTemp = product.getTemperatureClass() != null ? product.getTemperatureClass().toUpperCase() : "AMBIENT";

        // Query linked stock room if any
        String linkedStockCode = product.getStockRoomLocationCode();

        List<SuggestedSlotDto> suggestions = new ArrayList<>();

        for (LocationCode loc : stockRoomLocations) {
            if (loc.getId().equals(stagingLoc.getId()) || loc.getCode().equalsIgnoreCase(STAGING_LOCATION_CODE)) {
                continue;
            }
            if (loc.getStatus() != null && !"ACTIVE".equalsIgnoreCase(loc.getStatus())) {
                continue;
            }

            String locTemp = loc.getTemperatureClass() != null ? loc.getTemperatureClass().toUpperCase() : "AMBIENT";
            // Check temp class compatibility
            boolean tempMatch = prodTemp.equalsIgnoreCase(locTemp) || 
                               ("AMBIENT".equalsIgnoreCase(prodTemp) && "AMBIENT".equalsIgnoreCase(locTemp));
            if (!tempMatch) {
                continue;
            }

            // Check current stock at location
            List<StockOnHand> locStocks = stockOnHandRepository.findByLocationId(loc.getId());
            int totalQtyAtLoc = locStocks.stream().mapToInt(s -> s.getQty() != null ? s.getQty() : 0).sum();
            boolean hasSameProduct = locStocks.stream().anyMatch(s -> s.getProduct().getId().equals(product.getId()) && s.getQty() > 0);
            boolean isLinked = linkedStockCode != null && linkedStockCode.equalsIgnoreCase(loc.getCode());

            int matchScore = 30; // base score for matching temp
            if (isLinked) matchScore += 70; // 100
            else if (hasSameProduct) matchScore += 50; // 80
            else if (totalQtyAtLoc == 0) matchScore += 20; // 50 (empty slot)

            SuggestedSlotDto slot = new SuggestedSlotDto();
            slot.setLocationId(loc.getId());
            slot.setCode(loc.getCode());
            slot.setCanonicalCode(loc.getCanonicalCode());
            slot.setStaffGuideName(loc.getStaffGuideName());
            slot.setAisle(loc.getAisle());
            slot.setBay(loc.getBay());
            slot.setShelf(loc.getShelf());
            slot.setTemperatureClass(locTemp);
            slot.setCurrentStockQty(totalQtyAtLoc);
            slot.setLinked(isLinked);
            slot.setMatchScore(matchScore);

            suggestions.add(slot);
        }

        // Sort suggestions by matchScore desc, currentStockQty asc (prefer less congested)
        suggestions.sort(Comparator.comparingInt(SuggestedSlotDto::getMatchScore).reversed()
                .thenComparingInt(SuggestedSlotDto::getCurrentStockQty));

        dto.setSuggestions(suggestions.stream().limit(8).collect(Collectors.toList()));
        return dto;
    }

    /**
     * Put away stock from staging into target stock room location.
     */
    @Transactional
    public StockMovementDto confirmPutAway(PutAwayStockRequest req) {
        LocationCode stagingLoc = getOrCreateStagingLocation();
        if (req.getFromLocationId() == null || req.getFromLocationId().trim().isEmpty()) {
            req.setFromLocationId(stagingLoc.getId());
        }
        StockMovement movement = stockMovementService.putAway(req);
        return StockMovementDto.fromEntity(movement);
    }

    public LocationCode getOrCreateStagingLocation() {
        return locationCodeRepository.findById(STAGING_LOCATION_ID)
                .or(() -> locationCodeRepository.findByCodeIgnoreCase(STAGING_LOCATION_CODE))
                .or(() -> locationCodeRepository.findByCanonicalCodeIgnoreCase("BG01-SR-RCV-A-B01-A"))
                .orElseGet(() -> {
                    LocationCode loc = new LocationCode();
                    loc.setId(STAGING_LOCATION_ID);
                    loc.setCode(STAGING_LOCATION_CODE);
                    loc.setCanonicalCode("BG01-SR-RCV-A-B01-A");
                    loc.setStaffGuideName("Receiving Staging Bay 01");
                    loc.setArea("STOCK_ROOM");
                    loc.setZone("SR");
                    loc.setZoneName("Receiving Staging");
                    loc.setAisle("RCV");
                    loc.setBay("01");
                    loc.setShelf("A");
                    loc.setStatus("ACTIVE");
                    loc.setTemperatureClass("AMBIENT");
                    loc.setWalkingSequence(0);
                    return locationCodeRepository.save(loc);
                });
    }
}
`);

// ==========================================
// 2. StockSaleService.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/service/StockSaleService.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.entity.*;
import com.bgroceries.mapping.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class StockSaleService {

    private final StockMovementRepository stockMovementRepository;
    private final StockOnHandRepository stockOnHandRepository;
    private final LocationCodeRepository locationCodeRepository;
    private final ProductRepository productRepository;

    public StockSaleService(StockMovementRepository stockMovementRepository,
                            StockOnHandRepository stockOnHandRepository,
                            LocationCodeRepository locationCodeRepository,
                            ProductRepository productRepository) {
        this.stockMovementRepository = stockMovementRepository;
        this.stockOnHandRepository = stockOnHandRepository;
        this.locationCodeRepository = locationCodeRepository;
        this.productRepository = productRepository;
    }

    /**
     * POST /api/stock/sale
     * Idempotent by ref_doc.
     * Deducts stock from shelf locations using oldest-expiry-first (FEFO)
     * and generates a pick list ordered by walking path sequence.
     */
    @Transactional
    public SaleOrderResponse processSale(SaleStockRequest req) {
        if (req.getRefDoc() == null || req.getRefDoc().trim().isEmpty()) {
            req.setRefDoc("SALE-" + System.currentTimeMillis());
        }
        String refDoc = req.getRefDoc().trim();

        // 1. Idempotency Check: if SALE movements with this refDoc already exist, return them
        List<StockMovement> existingMovements = stockMovementRepository.findByRefDocAndType(refDoc, "SALE");
        if (!existingMovements.isEmpty()) {
            return buildReplayResponse(refDoc, existingMovements);
        }

        if (req.getItems() == null || req.getItems().isEmpty()) {
            throw new IllegalArgumentException("Sale request must contain at least one item");
        }

        List<StockMovement> createdMovements = new ArrayList<>();
        List<PickListItemDto> pickList = new ArrayList<>();
        int totalQty = 0;

        for (SaleOrderItemDto item : req.getItems()) {
            if (item.getQty() == null || item.getQty() <= 0) {
                continue;
            }

            Product product = findProduct(item);
            int neededQty = item.getQty();
            totalQty += neededQty;

            // Find shelf stock candidates (store area, non-staging)
            List<StockOnHand> candidates = findShelfStockCandidates(product.getId(), item.getShelfLocationId());

            if (candidates.isEmpty()) {
                throw new IllegalStateException("Out of stock for product " + product.getSku() + " (" + product.getNameEn() + ") on store shelves");
            }

            int availableTotal = candidates.stream().mapToInt(s -> s.getQty() != null ? s.getQty() : 0).sum();
            if (availableTotal < neededQty) {
                throw new IllegalStateException("Insufficient shelf stock for " + product.getNameEn() + 
                        ". Requested: " + neededQty + ", Available on shelves: " + availableTotal);
            }

            // Deduct stock across candidate batches/locations using FEFO
            for (StockOnHand stock : candidates) {
                if (neededQty <= 0) break;
                int currentQty = stock.getQty() != null ? stock.getQty() : 0;
                if (currentQty <= 0) continue;

                int pickQty = Math.min(neededQty, currentQty);

                // Update stock on hand
                stock.setQty(currentQty - pickQty);
                stock.setUpdatedAt(LocalDateTime.now());
                stockOnHandRepository.save(stock);

                // Create SALE stock movement
                StockMovement movement = new StockMovement();
                movement.setId("mv-sale-" + UUID.randomUUID().toString().substring(0, 8));
                movement.setProduct(product);
                movement.setFromLocation(stock.getLocation());
                movement.setToLocation(null);
                movement.setQty(pickQty);
                movement.setType("SALE");
                movement.setRefDoc(refDoc);
                movement.setBatchNo(stock.getBatchNo());
                movement.setExpiryDate(stock.getExpiryDate());
                movement.setReason("Sale order via " + (req.getOrderSource() != null ? req.getOrderSource() : "POS"));
                movement.setUserId(req.getOperatorId() != null ? req.getOperatorId() : "POS System");
                movement.setCreatedAt(LocalDateTime.now());

                StockMovement savedMovement = stockMovementRepository.save(movement);
                createdMovements.add(savedMovement);

                // Add to pick list item
                PickListItemDto pickItem = new PickListItemDto();
                LocationCode loc = stock.getLocation();
                pickItem.setWalkingSequence(loc.getWalkingSequence() != null ? loc.getWalkingSequence() : 9999);
                pickItem.setProductId(product.getId());
                pickItem.setProductName(product.getNameEn());
                pickItem.setSku(product.getSku());
                pickItem.setLocationId(loc.getId());
                pickItem.setLocationCode(loc.getCode());
                pickItem.setCanonicalCode(loc.getCanonicalCode());
                pickItem.setStaffGuideName(loc.getStaffGuideName());
                pickItem.setZone(loc.getZone());
                pickItem.setAisle(loc.getAisle());
                pickItem.setBay(loc.getBay());
                pickItem.setShelf(loc.getShelf());
                pickItem.setBatchNo(stock.getBatchNo());
                pickItem.setExpiryDate(stock.getExpiryDate());
                pickItem.setPickQty(pickQty);
                pickItem.setTemperatureClass(loc.getTemperatureClass());

                pickList.add(pickItem);
                neededQty -= pickQty;
            }
        }

        // Sort pick list strictly by walking path sequence ascending
        pickList.sort(Comparator.comparingInt(PickListItemDto::getWalkingSequence)
                .thenComparing(PickListItemDto::getLocationCode));

        SaleOrderResponse res = new SaleOrderResponse();
        res.setRefDoc(refDoc);
        res.setStatus("COMPLETED");
        res.setIdempotentReplay(false);
        res.setMessage("Sale order processed successfully and stock deducted from shelves");
        res.setTotalItems(req.getItems().size());
        res.setTotalQty(totalQty);
        res.setPickList(pickList);
        res.setMovements(createdMovements.stream().map(StockMovementDto::fromEntity).collect(Collectors.toList()));

        return res;
    }

    private Product findProduct(SaleOrderItemDto item) {
        if (item.getProductId() != null && !item.getProductId().trim().isEmpty()) {
            return productRepository.findById(item.getProductId())
                    .orElseThrow(() -> new IllegalArgumentException("Product not found ID: " + item.getProductId()));
        }
        if (item.getSku() != null && !item.getSku().trim().isEmpty()) {
            return productRepository.findBySku(item.getSku().trim())
                    .orElseThrow(() -> new IllegalArgumentException("Product not found SKU: " + item.getSku()));
        }
        throw new IllegalArgumentException("Must provide productId or sku for sale item");
    }

    /**
     * Find candidate shelf stock on hand ordered by Oldest-Expiry-First (FEFO).
     */
    private List<StockOnHand> findShelfStockCandidates(String productId, String preferredLocationId) {
        List<StockOnHand> allStock = stockOnHandRepository.findByProductId(productId);

        return allStock.stream()
                .filter(s -> s.getQty() != null && s.getQty() > 0)
                .filter(s -> {
                    LocationCode loc = s.getLocation();
                    if (loc == null) return false;
                    // Exclude staging and stock-room racks
                    if ("loc-staging-rcv".equals(loc.getId()) || "RECEIVING-STAGE".equalsIgnoreCase(loc.getCode())) {
                        return false;
                    }
                    String area = loc.getArea() != null ? loc.getArea().toUpperCase() : "STORE";
                    return !"STOCK_ROOM".equalsIgnoreCase(area) && !"WAREHOUSE".equalsIgnoreCase(area);
                })
                .sorted((a, b) -> {
                    // If preferred location is requested, place it first
                    if (preferredLocationId != null) {
                        boolean aMatch = preferredLocationId.equalsIgnoreCase(a.getLocation().getId()) || preferredLocationId.equalsIgnoreCase(a.getLocation().getCode());
                        boolean bMatch = preferredLocationId.equalsIgnoreCase(b.getLocation().getId()) || preferredLocationId.equalsIgnoreCase(b.getLocation().getCode());
                        if (aMatch && !bMatch) return -1;
                        if (!aMatch && bMatch) return 1;
                    }

                    // Oldest-expiry-first (FEFO)
                    String expA = a.getExpiryDate() != null ? a.getExpiryDate().trim() : "";
                    String expB = b.getExpiryDate() != null ? b.getExpiryDate().trim() : "";

                    if (!expA.isEmpty() && !expB.isEmpty()) {
                        int comp = expA.compareTo(expB);
                        if (comp != 0) return comp;
                    } else if (!expA.isEmpty()) {
                        return -1; // Has expiry comes before no expiry
                    } else if (!expB.isEmpty()) {
                        return 1;
                    }

                    // Secondary sort: walking path sequence
                    int seqA = a.getLocation().getWalkingSequence() != null ? a.getLocation().getWalkingSequence() : 9999;
                    int seqB = b.getLocation().getWalkingSequence() != null ? b.getLocation().getWalkingSequence() : 9999;
                    return Integer.compare(seqA, seqB);
                })
                .collect(Collectors.toList());
    }

    private SaleOrderResponse buildReplayResponse(String refDoc, List<StockMovement> movements) {
        List<PickListItemDto> pickList = movements.stream().map(m -> {
            PickListItemDto p = new PickListItemDto();
            LocationCode loc = m.getFromLocation();
            p.setWalkingSequence(loc != null && loc.getWalkingSequence() != null ? loc.getWalkingSequence() : 0);
            p.setProductId(m.getProduct() != null ? m.getProduct().getId() : null);
            p.setProductName(m.getProduct() != null ? m.getProduct().getNameEn() : null);
            p.setSku(m.getProduct() != null ? m.getProduct().getSku() : null);
            if (loc != null) {
                p.setLocationId(loc.getId());
                p.setLocationCode(loc.getCode());
                p.setCanonicalCode(loc.getCanonicalCode());
                p.setStaffGuideName(loc.getStaffGuideName());
                p.setZone(loc.getZone());
                p.setAisle(loc.getAisle());
                p.setBay(loc.getBay());
                p.setShelf(loc.getShelf());
                p.setTemperatureClass(loc.getTemperatureClass());
            }
            p.setBatchNo(m.getBatchNo());
            p.setExpiryDate(m.getExpiryDate());
            p.setPickQty(m.getQty() != null ? m.getQty() : 0);
            return p;
        }).sorted(Comparator.comparingInt(PickListItemDto::getWalkingSequence)).collect(Collectors.toList());

        int totalQty = movements.stream().mapToInt(m -> m.getQty() != null ? m.getQty() : 0).sum();

        SaleOrderResponse res = new SaleOrderResponse();
        res.setRefDoc(refDoc);
        res.setStatus("COMPLETED");
        res.setIdempotentReplay(true);
        res.setMessage("Order previously processed. Idempotent replay with cached pick list.");
        res.setTotalItems(pickList.size());
        res.setTotalQty(totalQty);
        res.setPickList(pickList);
        res.setMovements(movements.stream().map(StockMovementDto::fromEntity).collect(Collectors.toList()));
        return res;
    }
}
`);

// ==========================================
// 3. ExpiryReportService.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/service/ExpiryReportService.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.ExpiryReportItemDto;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.entity.Product;
import com.bgroceries.mapping.entity.StockOnHand;
import com.bgroceries.mapping.repository.StockOnHandRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class ExpiryReportService {

    private final StockOnHandRepository stockOnHandRepository;

    public ExpiryReportService(StockOnHandRepository stockOnHandRepository) {
        this.stockOnHandRepository = stockOnHandRepository;
    }

    /**
     * Generate expiry report for items with remaining days <= daysLimit (7, 14, 30 days).
     */
    @Transactional(readOnly = true)
    public List<ExpiryReportItemDto> getExpiryReport(Integer daysLimit) {
        int maxDays = (daysLimit != null && daysLimit > 0) ? daysLimit : 30;
        LocalDate today = LocalDate.now();

        List<StockOnHand> allStocks = stockOnHandRepository.findAll();
        List<ExpiryReportItemDto> results = new ArrayList<>();

        for (StockOnHand stock : allStocks) {
            if (stock.getQty() == null || stock.getQty() <= 0) continue;
            if (stock.getExpiryDate() == null || stock.getExpiryDate().trim().isEmpty()) continue;

            LocalDate expiry = parseExpiryDate(stock.getExpiryDate().trim());
            if (expiry == null) continue;

            long daysRemaining = ChronoUnit.DAYS.between(today, expiry);

            // Include if expiring within threshold or already expired
            if (daysRemaining <= maxDays) {
                ExpiryReportItemDto item = new ExpiryReportItemDto();
                Product p = stock.getProduct();
                LocationCode loc = stock.getLocation();

                if (p != null) {
                    item.setProductId(p.getId());
                    item.setProductName(p.getNameEn());
                    item.setSku(p.getSku());
                    item.setTemperatureClass(p.getTemperatureClass());
                }
                if (loc != null) {
                    item.setLocationId(loc.getId());
                    item.setLocationCode(loc.getCode());
                    item.setCanonicalCode(loc.getCanonicalCode());
                    item.setStaffGuideName(loc.getStaffGuideName());
                    item.setZone(loc.getZone());
                    item.setArea(loc.getArea());
                    if (item.getTemperatureClass() == null) {
                        item.setTemperatureClass(loc.getTemperatureClass());
                    }
                }
                item.setBatchNo(stock.getBatchNo());
                item.setExpiryDate(stock.getExpiryDate());
                item.setDaysRemaining(daysRemaining);
                item.setQty(stock.getQty());

                if (daysRemaining < 0) {
                    item.setStatus("EXPIRED");
                } else if (daysRemaining <= 7) {
                    item.setStatus("CRITICAL");
                } else if (daysRemaining <= 14) {
                    item.setStatus("WARNING");
                } else {
                    item.setStatus("UPCOMING");
                }

                results.add(item);
            }
        }

        // Sort by days remaining ascending (most urgent first)
        results.sort(Comparator.comparingLong(ExpiryReportItemDto::getDaysRemaining)
                .thenComparing(ExpiryReportItemDto::getProductName, Comparator.nullsLast(String::compareTo)));

        return results;
    }

    private LocalDate parseExpiryDate(String dateStr) {
        try {
            return LocalDate.parse(dateStr);
        } catch (Exception e1) {
            try {
                return LocalDate.parse(dateStr, DateTimeFormatter.ofPattern("yyyy/MM/dd"));
            } catch (Exception e2) {
                try {
                    return LocalDate.parse(dateStr, DateTimeFormatter.ofPattern("dd-MM-yyyy"));
                } catch (Exception e3) {
                    return null;
                }
            }
        }
    }
}
`);

// ==========================================
// 4. CycleCountService.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/service/CycleCountService.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.entity.*;
import com.bgroceries.mapping.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class CycleCountService {

    private final CountSessionRepository countSessionRepository;
    private final CountLineRepository countLineRepository;
    private final LocationCodeRepository locationCodeRepository;
    private final StockOnHandRepository stockOnHandRepository;
    private final StockMovementRepository stockMovementRepository;
    private final ProductRepository productRepository;
    private final PlanogramAssignmentRepository planogramAssignmentRepository;

    public CycleCountService(CountSessionRepository countSessionRepository,
                             CountLineRepository countLineRepository,
                             LocationCodeRepository locationCodeRepository,
                             StockOnHandRepository stockOnHandRepository,
                             StockMovementRepository stockMovementRepository,
                             ProductRepository productRepository,
                             PlanogramAssignmentRepository planogramAssignmentRepository) {
        this.countSessionRepository = countSessionRepository;
        this.countLineRepository = countLineRepository;
        this.locationCodeRepository = locationCodeRepository;
        this.stockOnHandRepository = stockOnHandRepository;
        this.stockMovementRepository = stockMovementRepository;
        this.productRepository = productRepository;
        this.planogramAssignmentRepository = planogramAssignmentRepository;
    }

    /**
     * Create a cycle count session (status DRAFT).
     */
    @Transactional
    public CycleCountSessionDto createSession(CreateCycleCountRequest req) {
        String sessionNo = "CC-" + DateTimeFormatter.ofPattern("yyyyMMdd").format(LocalDate.now()) +
                "-" + String.format("%03d", (int)(Math.random() * 900 + 100));

        CountSession session = new CountSession();
        session.setId("cs-" + UUID.randomUUID().toString().substring(0, 8));
        session.setSessionNo(sessionNo);
        session.setZoneCode(req.getZoneCode());
        session.setCreatedBy(req.getCreatedBy() != null ? req.getCreatedBy() : "Store Staff");
        session.setNotes(req.getNotes());
        session.setStatus("DRAFT");
        session.setCreatedAt(LocalDateTime.now());
        session.setUpdatedAt(LocalDateTime.now());

        CountSession savedSession = countSessionRepository.save(session);

        // Find locations matching zone/area filters
        List<LocationCode> targetLocations;
        if (req.getZoneCode() != null && !req.getZoneCode().trim().isEmpty()) {
            targetLocations = locationCodeRepository.findByZoneOrderByCodeAsc(req.getZoneCode().trim());
        } else if ("STOCK_ROOM".equalsIgnoreCase(req.getArea())) {
            targetLocations = locationCodeRepository.findStockRoomLocations();
        } else {
            targetLocations = locationCodeRepository.findMainStoreLocations();
        }

        List<CountLine> lines = new ArrayList<>();

        for (LocationCode loc : targetLocations) {
            List<StockOnHand> stocks = stockOnHandRepository.findByLocationId(loc.getId());
            List<PlanogramAssignment> assignments = planogramAssignmentRepository != null ?
                    planogramAssignmentRepository.findActiveByLocation(loc.getId(), LocalDateTime.now()) : Collections.emptyList();

            Set<String> processedProductIds = new HashSet<>();
            for (StockOnHand s : stocks) {
                if (s.getProduct() == null) continue;
                CountLine line = new CountLine();
                line.setId("cl-" + UUID.randomUUID().toString().substring(0, 8));
                line.setSessionId(savedSession.getId());
                line.setLocation(loc);
                line.setProduct(s.getProduct());
                line.setBatchNo(s.getBatchNo());
                line.setSystemQty(s.getQty() != null ? s.getQty() : 0);
                line.setCountedQty(null);
                line.setVarianceQty(0);
                line.setStatus("PENDING");
                line.setCreatedAt(LocalDateTime.now());
                line.setUpdatedAt(LocalDateTime.now());
                lines.add(line);
                processedProductIds.add(s.getProduct().getId());
            }

            for (PlanogramAssignment pa : assignments) {
                if (pa.getProduct() != null && !processedProductIds.contains(pa.getProduct().getId())) {
                    CountLine line = new CountLine();
                    line.setId("cl-" + UUID.randomUUID().toString().substring(0, 8));
                    line.setSessionId(savedSession.getId());
                    line.setLocation(loc);
                    line.setProduct(pa.getProduct());
                    line.setBatchNo(null);
                    line.setSystemQty(0);
                    line.setCountedQty(null);
                    line.setVarianceQty(0);
                    line.setStatus("PENDING");
                    line.setCreatedAt(LocalDateTime.now());
                    line.setUpdatedAt(LocalDateTime.now());
                    lines.add(line);
                    processedProductIds.add(pa.getProduct().getId());
                }
            }
        }

        countLineRepository.saveAll(lines);
        savedSession.setTotalLines(lines.size());
        countSessionRepository.save(savedSession);

        CycleCountSessionDto dto = CycleCountSessionDto.fromEntity(savedSession);
        dto.setLines(lines.stream().map(CycleCountLineDto::fromEntity).collect(Collectors.toList()));
        return dto;
    }

    @Transactional
    public CycleCountSessionDto startCounting(String sessionId) {
        CountSession session = getSessionOrThrow(sessionId);
        session.setStatus("COUNTING");
        session.setUpdatedAt(LocalDateTime.now());
        countSessionRepository.save(session);
        return getSessionWithLines(sessionId);
    }

    @Transactional
    public CycleCountSessionDto recordCounts(String sessionId, RecordCountRequest req) {
        CountSession session = getSessionOrThrow(sessionId);
        if ("APPROVED".equalsIgnoreCase(session.getStatus())) {
            throw new IllegalStateException("Cannot record counts on an approved session");
        }

        if (req.getCounts() != null && !req.getCounts().isEmpty()) {
            List<CountLine> lines = countLineRepository.findBySessionId(sessionId);
            Map<String, CountLine> lineMap = lines.stream().collect(Collectors.toMap(CountLine::getId, l -> l));

            int countedCount = 0;
            int discrepancyCount = 0;

            for (Map.Entry<String, Integer> entry : req.getCounts().entrySet()) {
                CountLine line = lineMap.get(entry.getKey());
                if (line != null && entry.getValue() != null) {
                    int counted = entry.getValue();
                    line.setCountedQty(counted);
                    int variance = counted - line.getSystemQty();
                    line.setVarianceQty(variance);
                    line.setStatus(variance == 0 ? "MATCHED" : "DISCREPANCY");
                    line.setUpdatedAt(LocalDateTime.now());
                    countLineRepository.save(line);
                }
            }

            // Re-aggregate counts
            for (CountLine l : lines) {
                if (l.getCountedQty() != null) {
                    countedCount++;
                    if (l.getVarianceQty() != 0) discrepancyCount++;
                }
            }

            session.setCountedLines(countedCount);
            session.setDiscrepancyLines(discrepancyCount);
            session.setUpdatedAt(LocalDateTime.now());
            countSessionRepository.save(session);
        }

        return getSessionWithLines(sessionId);
    }

    @Transactional
    public CycleCountSessionDto submitForReview(String sessionId) {
        CountSession session = getSessionOrThrow(sessionId);
        session.setStatus("REVIEW");
        session.setUpdatedAt(LocalDateTime.now());
        countSessionRepository.save(session);
        return getSessionWithLines(sessionId);
    }

    /**
     * Manager approval: creates ADJUST movements with reason and updates stock ledger.
     */
    @Transactional
    public CycleCountSessionDto approveSession(String sessionId, String approvedBy, String notes) {
        CountSession session = getSessionOrThrow(sessionId);
        if ("APPROVED".equalsIgnoreCase(session.getStatus())) {
            throw new IllegalStateException("Session is already approved");
        }

        List<CountLine> lines = countLineRepository.findBySessionId(sessionId);

        for (CountLine line : lines) {
            if (line.getCountedQty() == null) continue;
            int variance = line.getVarianceQty();
            if (variance == 0) continue;

            Product product = line.getProduct();
            LocationCode location = line.getLocation();

            // Create ADJUST movement
            StockMovement movement = new StockMovement();
            movement.setId("mv-adj-" + UUID.randomUUID().toString().substring(0, 8));
            movement.setProduct(product);
            movement.setQty(Math.abs(variance));
            movement.setType("ADJUST");
            movement.setBatchNo(line.getBatchNo());
            movement.setRefDoc(session.getSessionNo());
            movement.setReason("Cycle Count Session #" + session.getSessionNo() + " variance (" +
                    (variance > 0 ? "+" : "") + variance + "): " + (notes != null ? notes : "Approved count"));
            movement.setUserId(approvedBy != null ? approvedBy : "Manager");
            movement.setCreatedAt(LocalDateTime.now());

            if (variance > 0) {
                // Counted more than system: positive adjustment into location
                movement.setFromLocation(null);
                movement.setToLocation(location);
            } else {
                // Counted less than system: negative adjustment out of location
                movement.setFromLocation(location);
                movement.setToLocation(null);
            }
            stockMovementRepository.save(movement);

            // Update StockOnHand
            Optional<StockOnHand> sohOpt = stockOnHandRepository.findByProductAndLocationAndBatch(
                    product.getId(), location.getId(), line.getBatchNo());
            if (sohOpt.isPresent()) {
                StockOnHand soh = sohOpt.get();
                soh.setQty(line.getCountedQty());
                soh.setUpdatedAt(LocalDateTime.now());
                stockOnHandRepository.save(soh);
            } else if (variance > 0) {
                StockOnHand soh = new StockOnHand();
                soh.setId("soh-" + UUID.randomUUID().toString().substring(0, 8));
                soh.setProduct(product);
                soh.setLocation(location);
                soh.setBatchNo(line.getBatchNo());
                soh.setQty(line.getCountedQty());
                soh.setUpdatedAt(LocalDateTime.now());
                stockOnHandRepository.save(soh);
            }
        }

        session.setStatus("APPROVED");
        session.setApprovedBy(approvedBy != null ? approvedBy : "Manager");
        session.setApprovedAt(LocalDateTime.now());
        session.setUpdatedAt(LocalDateTime.now());
        if (notes != null) session.setNotes(notes);
        countSessionRepository.save(session);

        return getSessionWithLines(sessionId);
    }

    @Transactional(readOnly = true)
    public List<CycleCountSessionDto> listSessions() {
        return countSessionRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(CycleCountSessionDto::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public CycleCountSessionDto getSessionWithLines(String sessionId) {
        CountSession session = getSessionOrThrow(sessionId);
        CycleCountSessionDto dto = CycleCountSessionDto.fromEntity(session);
        List<CountLine> lines = countLineRepository.findBySessionId(sessionId);
        dto.setLines(lines.stream().map(CycleCountLineDto::fromEntity).collect(Collectors.toList()));
        return dto;
    }

    @Transactional
    public void deleteSession(String sessionId) {
        CountSession session = getSessionOrThrow(sessionId);
        if ("APPROVED".equalsIgnoreCase(session.getStatus())) {
            throw new IllegalStateException("Cannot delete an approved cycle count session");
        }
        countLineRepository.deleteBySessionId(sessionId);
        countSessionRepository.delete(session);
    }

    private CountSession getSessionOrThrow(String sessionId) {
        return countSessionRepository.findById(sessionId)
                .orElseThrow(() -> new IllegalArgumentException("Cycle count session not found: " + sessionId));
    }
}
`);

// ==========================================
// 5. DashboardMetricsService.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/service/DashboardMetricsService.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.DashboardMetricsDto;
import com.bgroceries.mapping.dto.ExpiryReportItemDto;
import com.bgroceries.mapping.entity.PlanogramAssignment;
import com.bgroceries.mapping.entity.ReplenishmentStatus;
import com.bgroceries.mapping.entity.StockOnHand;
import com.bgroceries.mapping.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class DashboardMetricsService {

    private final LocationCodeRepository locationCodeRepository;
    private final StockOnHandRepository stockOnHandRepository;
    private final ProductRepository productRepository;
    private final PlanogramAssignmentRepository planogramAssignmentRepository;
    private final ReplenishmentTaskRepository replenishmentTaskRepository;
    private final CountSessionRepository countSessionRepository;
    private final ExpiryReportService expiryReportService;

    public DashboardMetricsService(LocationCodeRepository locationCodeRepository,
                                  StockOnHandRepository stockOnHandRepository,
                                  ProductRepository productRepository,
                                  PlanogramAssignmentRepository planogramAssignmentRepository,
                                  ReplenishmentTaskRepository replenishmentTaskRepository,
                                  CountSessionRepository countSessionRepository,
                                  ExpiryReportService expiryReportService) {
        this.locationCodeRepository = locationCodeRepository;
        this.stockOnHandRepository = stockOnHandRepository;
        this.productRepository = productRepository;
        this.planogramAssignmentRepository = planogramAssignmentRepository;
        this.replenishmentTaskRepository = replenishmentTaskRepository;
        this.countSessionRepository = countSessionRepository;
        this.expiryReportService = expiryReportService;
    }

    @Transactional(readOnly = true)
    public DashboardMetricsDto getMetrics() {
        DashboardMetricsDto dto = new DashboardMetricsDto();

        int totalLocations = (int) locationCodeRepository.count();
        dto.setTotalLocations(totalLocations);

        List<StockOnHand> allStocks = stockOnHandRepository.findAll();
        Set<String> occupiedLocationIds = new HashSet<>();
        for (StockOnHand s : allStocks) {
            if (s.getQty() != null && s.getQty() > 0 && s.getLocation() != null) {
                occupiedLocationIds.add(s.getLocation().getId());
            }
        }
        int occupiedLocations = occupiedLocationIds.size();
        dto.setOccupiedLocations(occupiedLocations);

        double pct = totalLocations > 0 ? (occupiedLocations * 100.0) / totalLocations : 0.0;
        dto.setLocationsOccupiedPct(Math.round(pct * 10.0) / 10.0);
        dto.setEmptySlotsCount(Math.max(0, totalLocations - occupiedLocations));

        // Products without location
        List<String> unmappedProductIds = planogramAssignmentRepository.findProductIdsWithoutStoreAssignment(LocalDateTime.now());
        dto.setProductsWithoutLocationCount(unmappedProductIds.size());

        // Below min slots: active store assignments where current shelf qty < min_qty
        List<PlanogramAssignment> activeStoreAssignments = planogramAssignmentRepository.findAllActiveStoreAssignments(LocalDateTime.now());
        int belowMin = 0;
        for (PlanogramAssignment pa : activeStoreAssignments) {
            int min = pa.getMinQty() != null ? pa.getMinQty() : 0;
            if (min <= 0) continue;
            Integer currentQty = stockOnHandRepository.sumQtyByProductIdAndLocationId(pa.getProduct().getId(), pa.getLocation().getId());
            if (currentQty != null && currentQty < min) {
                belowMin++;
            }
        }
        dto.setBelowMinSlotsCount(belowMin);

        // Expiry metrics
        List<ExpiryReportItemDto> expiryList = expiryReportService.getExpiryReport(30);
        int exp7 = 0;
        int exp14 = 0;
        int exp30 = 0;
        for (ExpiryReportItemDto item : expiryList) {
            if (item.getDaysRemaining() <= 7) exp7++;
            if (item.getDaysRemaining() <= 14) exp14++;
            if (item.getDaysRemaining() <= 30) exp30++;
        }
        dto.setExpiring7Days(exp7);
        dto.setExpiring14Days(exp14);
        dto.setExpiring30Days(exp30);
        dto.setExpiringSoonCount(exp30);

        // Open tasks
        int openReplenish = replenishmentTaskRepository.findByStatusOrderByCreatedAtDesc(ReplenishmentStatus.OPEN).size() +
                replenishmentTaskRepository.findByStatusOrderByCreatedAtDesc(ReplenishmentStatus.IN_PROGRESS).size();
        dto.setOpenReplenishTasksCount(openReplenish);

        int openCycleCounts = countSessionRepository.findByStatus("DRAFT").size() +
                countSessionRepository.findByStatus("COUNTING").size() +
                countSessionRepository.findByStatus("REVIEW").size();
        dto.setOpenCycleCountSessionsCount(openCycleCounts);

        return dto;
    }
}
`);

console.log('Phase 4 Services updated.');
