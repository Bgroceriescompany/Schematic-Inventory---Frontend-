const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping');

function writeFile(relPath, content) {
  const fullPath = path.join(backendRoot, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.trim() + '\n', 'utf8');
  console.log('Wrote', fullPath);
}

// 1. PlanogramAssignmentService.java
writeFile('service/PlanogramAssignmentService.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.entity.PlanogramAssignment;
import com.bgroceries.mapping.entity.Product;
import com.bgroceries.mapping.entity.StockOnHand;
import com.bgroceries.mapping.repository.LocationCodeRepository;
import com.bgroceries.mapping.repository.PlanogramAssignmentRepository;
import com.bgroceries.mapping.repository.ProductRepository;
import com.bgroceries.mapping.repository.StockOnHandRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class PlanogramAssignmentService {

    private final PlanogramAssignmentRepository planogramAssignmentRepository;
    private final ProductRepository productRepository;
    private final LocationCodeRepository locationCodeRepository;
    private final StockOnHandRepository stockOnHandRepository;

    public PlanogramAssignmentService(
            PlanogramAssignmentRepository planogramAssignmentRepository,
            ProductRepository productRepository,
            LocationCodeRepository locationCodeRepository,
            StockOnHandRepository stockOnHandRepository) {
        this.planogramAssignmentRepository = planogramAssignmentRepository;
        this.productRepository = productRepository;
        this.locationCodeRepository = locationCodeRepository;
        this.stockOnHandRepository = stockOnHandRepository;
    }

    @Transactional(readOnly = true)
    public List<PlanogramAssignmentDto> getAssignments(String locationId, String productId, Boolean activeOnly) {
        LocalDateTime now = LocalDateTime.now();
        List<PlanogramAssignment> list;

        if (locationId != null && !locationId.trim().isEmpty()) {
            if (Boolean.TRUE.equals(activeOnly)) {
                list = planogramAssignmentRepository.findActiveByLocation(locationId.trim(), now);
            } else {
                list = planogramAssignmentRepository.findByLocationId(locationId.trim());
            }
        } else if (productId != null && !productId.trim().isEmpty()) {
            if (Boolean.TRUE.equals(activeOnly)) {
                list = planogramAssignmentRepository.findActiveByProduct(productId.trim(), now);
            } else {
                list = planogramAssignmentRepository.findByProductId(productId.trim());
            }
        } else {
            if (Boolean.TRUE.equals(activeOnly)) {
                list = planogramAssignmentRepository.findAllActiveStoreAssignments(now);
            } else {
                list = planogramAssignmentRepository.findAll();
            }
        }

        return list.stream().map(PlanogramAssignmentDto::fromEntity).collect(Collectors.toList());
    }

    @Transactional
    public PlanogramAssignmentDto createAssignment(CreatePlanogramAssignmentRequest req) {
        Product product = productRepository.findById(req.getProductId().trim())
                .orElseThrow(() -> new IllegalArgumentException("Product not found: " + req.getProductId()));

        LocationCode location = locationCodeRepository.findById(req.getLocationId().trim())
                .or(() -> locationCodeRepository.findByCode(req.getLocationId().trim()))
                .or(() -> locationCodeRepository.findByFullCode(req.getLocationId().trim()))
                .orElseThrow(() -> new IllegalArgumentException("Location not found: " + req.getLocationId()));

        if (!"STORE".equalsIgnoreCase(location.getArea())) {
            throw new IllegalArgumentException("Planogram assignment can only be made to STORE floor locations, not " + location.getArea());
        }

        LocalDateTime validFrom = req.getValidFrom() != null ? req.getValidFrom() : LocalDateTime.now();
        LocalDateTime validTo = req.getValidTo();

        if (validTo != null && validFrom.isAfter(validTo)) {
            throw new IllegalArgumentException("validFrom (" + validFrom + ") cannot be after validTo (" + validTo + ")");
        }

        // Check overlapping validity for the same product and location
        List<PlanogramAssignment> overlapping = planogramAssignmentRepository.findOverlapping(
                location.getId(), product.getId(), validFrom, validTo, null);

        if (!overlapping.isEmpty()) {
            throw new IllegalStateException("Overlapping planogram assignment exists for product " + product.getSku() +
                    " at location " + location.getCode() + " during " + validFrom + " to " + (validTo != null ? validTo : "indefinite"));
        }

        PlanogramAssignment pa = new PlanogramAssignment();
        pa.setId("PGA-" + UUID.randomUUID().toString());
        pa.setProduct(product);
        pa.setLocation(location);
        pa.setFacings(req.getFacings() != null && req.getFacings() >= 1 ? req.getFacings() : 1);
        pa.setMinQty(req.getMinQty() != null && req.getMinQty() >= 0 ? req.getMinQty() : 5);
        pa.setMaxQty(req.getMaxQty() != null && req.getMaxQty() >= pa.getMinQty() ? req.getMaxQty() : Math.max(pa.getMinQty() * 2, 20));
        pa.setIsPrimary(req.getIsPrimary() != null ? req.getIsPrimary() : true);
        pa.setValidFrom(validFrom);
        pa.setValidTo(validTo);

        PlanogramAssignment saved = planogramAssignmentRepository.save(pa);
        return PlanogramAssignmentDto.fromEntity(saved);
    }

    @Transactional
    public PlanogramAssignmentDto updateAssignment(String id, UpdatePlanogramAssignmentRequest req) {
        PlanogramAssignment pa = planogramAssignmentRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Planogram assignment not found: " + id));

        LocalDateTime validFrom = req.getValidFrom() != null ? req.getValidFrom() : pa.getValidFrom();
        LocalDateTime validTo = req.getValidTo() != null ? req.getValidTo() : pa.getValidTo();

        if (validTo != null && validFrom.isAfter(validTo)) {
            throw new IllegalArgumentException("validFrom cannot be after validTo");
        }

        // Check overlapping excluding this id
        List<PlanogramAssignment> overlapping = planogramAssignmentRepository.findOverlapping(
                pa.getLocation().getId(), pa.getProduct().getId(), validFrom, validTo, id);

        if (!overlapping.isEmpty()) {
            throw new IllegalStateException("Update causes overlapping validity for product " + pa.getProduct().getSku() +
                    " at location " + pa.getLocation().getCode());
        }

        if (req.getFacings() != null && req.getFacings() >= 1) pa.setFacings(req.getFacings());
        if (req.getMinQty() != null && req.getMinQty() >= 0) pa.setMinQty(req.getMinQty());
        if (req.getMaxQty() != null) pa.setMaxQty(req.getMaxQty());
        if (req.getIsPrimary() != null) pa.setIsPrimary(req.getIsPrimary());
        if (req.getValidFrom() != null) pa.setValidFrom(req.getValidFrom());
        if (req.getValidTo() != null) pa.setValidTo(req.getValidTo());

        PlanogramAssignment updated = planogramAssignmentRepository.save(pa);
        return PlanogramAssignmentDto.fromEntity(updated);
    }

    @Transactional
    public void deleteAssignment(String id) {
        if (!planogramAssignmentRepository.existsById(id)) {
            throw new IllegalArgumentException("Planogram assignment not found: " + id);
        }
        planogramAssignmentRepository.deleteById(id);
    }

    @Transactional(readOnly = true)
    public PlanogramGridDto getGrid(String zone, String aisle) {
        LocalDateTime now = LocalDateTime.now();
        List<LocationCode> locs = locationCodeRepository.findAll().stream()
                .filter(l -> "STORE".equalsIgnoreCase(l.getArea()))
                .filter(l -> zone == null || zone.trim().isEmpty() || zone.equalsIgnoreCase(l.getZone()))
                .filter(l -> aisle == null || aisle.trim().isEmpty() || aisle.equalsIgnoreCase(l.getAisle()))
                .collect(Collectors.toList());

        Set<String> bays = new TreeSet<>();
        Set<String> levels = new TreeSet<>();
        Map<String, List<PlanogramAssignmentDto>> slots = new HashMap<>();
        Map<String, Integer> stockMap = new HashMap<>();

        for (LocationCode loc : locs) {
            String bay = loc.getBay() != null && !loc.getBay().trim().isEmpty() ? loc.getBay().trim() : "01";
            String shelf = loc.getShelf() != null && !loc.getShelf().trim().isEmpty() ? loc.getShelf().trim() : "01";
            bays.add(bay);
            levels.add(shelf);

            String slotKey = bay + "_" + shelf;
            List<PlanogramAssignment> activeAssignments = planogramAssignmentRepository.findActiveByLocation(loc.getId(), now);
            List<PlanogramAssignmentDto> dtos = activeAssignments.stream()
                    .map(PlanogramAssignmentDto::fromEntity)
                    .collect(Collectors.toList());

            slots.computeIfAbsent(slotKey, k -> new ArrayList<>()).addAll(dtos);

            // Live shelf stock for location
            List<StockOnHand> sohList = stockOnHandRepository.findByLocationId(loc.getId());
            int totalQty = sohList.stream().mapToInt(StockOnHand::getQty).sum();
            stockMap.put(loc.getId(), totalQty);
            stockMap.put(loc.getCode(), totalQty);
            stockMap.put(slotKey, totalQty);
        }

        PlanogramGridDto grid = new PlanogramGridDto();
        grid.setZone(zone != null ? zone : "ALL");
        grid.setAisle(aisle != null ? aisle : "ALL");
        grid.setBays(new ArrayList<>(bays));
        grid.setLevels(new ArrayList<>(levels));
        grid.setSlots(slots);
        grid.setShelfStockMap(stockMap);
        return grid;
    }

    @Transactional(readOnly = true)
    public List<Product> getUnassignedProducts() {
        LocalDateTime now = LocalDateTime.now();
        List<String> unassignedIds = planogramAssignmentRepository.findProductIdsWithoutStoreAssignment(now);
        return productRepository.findAllById(unassignedIds);
    }

    @Transactional(readOnly = true)
    public List<LocationCode> getEmptyLocations() {
        LocalDateTime now = LocalDateTime.now();
        List<String> emptyLocIds = planogramAssignmentRepository.findStoreLocationIdsWithoutAssignment(now);
        return locationCodeRepository.findAllById(emptyLocIds);
    }
}
`);

// 2. ReplenishmentService.java
writeFile('service/ReplenishmentService.java', `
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
public class ReplenishmentService {

    private final ReplenishmentTaskRepository replenishmentTaskRepository;
    private final PlanogramAssignmentRepository planogramAssignmentRepository;
    private final ProductRepository productRepository;
    private final LocationCodeRepository locationCodeRepository;
    private final StockOnHandRepository stockOnHandRepository;
    private final StockMovementService stockMovementService;
    private final RefillLogRepository refillLogRepository;

    public ReplenishmentService(
            ReplenishmentTaskRepository replenishmentTaskRepository,
            PlanogramAssignmentRepository planogramAssignmentRepository,
            ProductRepository productRepository,
            LocationCodeRepository locationCodeRepository,
            StockOnHandRepository stockOnHandRepository,
            StockMovementService stockMovementService,
            RefillLogRepository refillLogRepository) {
        this.replenishmentTaskRepository = replenishmentTaskRepository;
        this.planogramAssignmentRepository = planogramAssignmentRepository;
        this.productRepository = productRepository;
        this.locationCodeRepository = locationCodeRepository;
        this.stockOnHandRepository = stockOnHandRepository;
        this.stockMovementService = stockMovementService;
        this.refillLogRepository = refillLogRepository;
    }

    /**
     * GET /api/replenish/suggestions
     * Slots where shelf qty < min_qty and stock room has stock,
     * with suggested quantity (up to max_qty) and source rack ordered by oldest expiry first.
     */
    @Transactional(readOnly = true)
    public List<ReplenishSuggestionDto> getSuggestions() {
        LocalDateTime now = LocalDateTime.now();
        List<PlanogramAssignment> assignments = planogramAssignmentRepository.findAllActiveStoreAssignments(now);
        List<ReplenishSuggestionDto> suggestions = new ArrayList<>();

        for (PlanogramAssignment pa : assignments) {
            Product product = pa.getProduct();
            LocationCode shelfLoc = pa.getLocation();

            if (product == null || shelfLoc == null || "INACTIVE".equalsIgnoreCase(shelfLoc.getStatus())) {
                continue;
            }

            // 1. Current shelf stock
            List<StockOnHand> shelfStocks = stockOnHandRepository.findByProductAndLocation(product.getId(), shelfLoc.getId());
            int currentShelfQty = shelfStocks.stream().mapToInt(StockOnHand::getQty).sum();

            // Check if shelf qty < min_qty
            int minQty = pa.getMinQty();
            int maxQty = pa.getMaxQty();

            if (currentShelfQty < minQty) {
                // 2. Check stock room reserve
                List<StockOnHand> stockRoomStocks = stockOnHandRepository.findByProductId(product.getId()).stream()
                        .filter(s -> s.getLocation() != null && "STOCK_ROOM".equalsIgnoreCase(s.getLocation().getArea()))
                        .filter(s -> !"INACTIVE".equalsIgnoreCase(s.getLocation().getStatus()))
                        .filter(s -> s.getQty() != null && s.getQty() > 0)
                        .sorted((a, b) -> {
                            // Sort by oldest expiry date first (FEFO)
                            String expA = a.getExpiryDate() != null ? a.getExpiryDate().trim() : "";
                            String expB = b.getExpiryDate() != null ? b.getExpiryDate().trim() : "";
                            if (!expA.isEmpty() && !expB.isEmpty()) {
                                int c = expA.compareTo(expB);
                                if (c != 0) return c;
                            } else if (!expA.isEmpty()) {
                                return -1;
                            } else if (!expB.isEmpty()) {
                                return 1;
                            }
                            // Fallback FIFO by createdAt
                            LocalDateTime ca = a.getCreatedAt() != null ? a.getCreatedAt() : LocalDateTime.MIN;
                            LocalDateTime cb = b.getCreatedAt() != null ? b.getCreatedAt() : LocalDateTime.MIN;
                            return ca.compareTo(cb);
                        })
                        .collect(Collectors.toList());

                if (!stockRoomStocks.isEmpty()) {
                    int totalStockRoomQty = stockRoomStocks.stream().mapToInt(StockOnHand::getQty).sum();
                    int maxNeeded = Math.max(0, maxQty - currentShelfQty);
                    int suggestedQty = Math.min(maxNeeded, totalStockRoomQty);

                    if (suggestedQty > 0) {
                        StockOnHand primarySource = stockRoomStocks.get(0);

                        ReplenishSuggestionDto dto = new ReplenishSuggestionDto();
                        dto.setProductId(product.getId());
                        dto.setProductSku(product.getSku());
                        dto.setProductNameEn(product.getNameEn());
                        dto.setProductNameKm(product.getNameKm());
                        dto.setProductBarcode(product.getBarcode());
                        dto.setProductUnit(product.getUnit());
                        dto.setTemperatureClass(product.getTemperatureClass());

                        dto.setShelfLocationId(shelfLoc.getId());
                        dto.setShelfLocationCode(shelfLoc.getCode());
                        dto.setShelfLocationFullCode(shelfLoc.getFullCode());
                        dto.setShelfAisle(shelfLoc.getAisle());
                        dto.setShelfBay(shelfLoc.getBay());
                        dto.setShelfLevel(shelfLoc.getShelf());

                        dto.setCurrentShelfQty(currentShelfQty);
                        dto.setMinQty(minQty);
                        dto.setMaxQty(maxQty);
                        dto.setSuggestedQty(suggestedQty);

                        dto.setSourceLocationId(primarySource.getLocation().getId());
                        dto.setSourceLocationCode(primarySource.getLocation().getCode());
                        dto.setSourceLocationFullCode(primarySource.getLocation().getFullCode());
                        dto.setBatchNo(primarySource.getBatchNo());
                        dto.setExpiryDate(primarySource.getExpiryDate());
                        dto.setStockRoomAvailableQty(primarySource.getQty());

                        suggestions.add(dto);
                    }
                }
            }
        }

        // Sort by deficit priority (highest deficit first)
        suggestions.sort((a, b) -> {
            int defA = a.getMinQty() - a.getCurrentShelfQty();
            int defB = b.getMinQty() - b.getCurrentShelfQty();
            return Integer.compare(defB, defA);
        });

        return suggestions;
    }

    @Transactional(readOnly = true)
    public List<ReplenishmentTaskDto> getTasks(ReplenishmentStatus status, String assignedTo, String productId, String shelfLocId) {
        return replenishmentTaskRepository.findTasks(status, assignedTo, productId, shelfLocId)
                .stream().map(ReplenishmentTaskDto::fromEntity).collect(Collectors.toList());
    }

    @Transactional
    public ReplenishmentTaskDto createTask(CreateReplenishTaskRequest req) {
        Product product = productRepository.findById(req.getProductId().trim())
                .orElseThrow(() -> new IllegalArgumentException("Product not found: " + req.getProductId()));

        LocationCode shelfLoc = locationCodeRepository.findById(req.getShelfLocationId().trim())
                .or(() -> locationCodeRepository.findByCode(req.getShelfLocationId().trim()))
                .or(() -> locationCodeRepository.findByFullCode(req.getShelfLocationId().trim()))
                .orElseThrow(() -> new IllegalArgumentException("Shelf location not found: " + req.getShelfLocationId()));

        LocationCode sourceLoc = null;
        if (req.getSourceLocationId() != null && !req.getSourceLocationId().trim().isEmpty()) {
            sourceLoc = locationCodeRepository.findById(req.getSourceLocationId().trim())
                    .or(() -> locationCodeRepository.findByCode(req.getSourceLocationId().trim()))
                    .or(() -> locationCodeRepository.findByFullCode(req.getSourceLocationId().trim()))
                    .orElse(null);
        }

        // If source location not provided, find best stock room rack with stock
        if (sourceLoc == null) {
            List<StockOnHand> stocks = stockOnHandRepository.findByProductId(product.getId()).stream()
                    .filter(s -> s.getLocation() != null && "STOCK_ROOM".equalsIgnoreCase(s.getLocation().getArea()) && s.getQty() > 0)
                    .collect(Collectors.toList());
            if (!stocks.isEmpty()) {
                sourceLoc = stocks.get(0).getLocation();
                if (req.getBatchNo() == null) req.setBatchNo(stocks.get(0).getBatchNo());
                if (req.getExpiryDate() == null) req.setExpiryDate(stocks.get(0).getExpiryDate());
            }
        }

        ReplenishmentTask task = new ReplenishmentTask();
        task.setId("TSK-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 4));
        task.setProduct(product);
        task.setShelfLocation(shelfLoc);
        task.setSourceLocation(sourceLoc);
        task.setSuggestedQty(req.getSuggestedQty() != null ? req.getSuggestedQty() : req.getRequestedQty());
        task.setRequestedQty(req.getRequestedQty());
        task.setBatchNo(req.getBatchNo());
        task.setExpiryDate(req.getExpiryDate());

        if (req.getAssignedTo() != null && !req.getAssignedTo().trim().isEmpty()) {
            task.setAssignedTo(req.getAssignedTo().trim());
            task.setStatus(ReplenishmentStatus.IN_PROGRESS);
        } else {
            task.setStatus(ReplenishmentStatus.OPEN);
        }

        ReplenishmentTask saved = replenishmentTaskRepository.save(task);
        return ReplenishmentTaskDto.fromEntity(saved);
    }

    @Transactional
    public ReplenishmentTaskDto assignTask(String taskId, String assignedTo) {
        ReplenishmentTask task = findTask(taskId);
        task.setAssignedTo(assignedTo);
        task.setStatus(ReplenishmentStatus.IN_PROGRESS);
        return ReplenishmentTaskDto.fromEntity(replenishmentTaskRepository.save(task));
    }

    @Transactional
    public ReplenishmentTaskDto startTask(String taskId, String operator) {
        ReplenishmentTask task = findTask(taskId);
        if (task.getStatus() == ReplenishmentStatus.DONE || task.getStatus() == ReplenishmentStatus.CANCELLED) {
            throw new IllegalStateException("Task is already " + task.getStatus());
        }
        if (task.getAssignedTo() == null || task.getAssignedTo().trim().isEmpty()) {
            task.setAssignedTo(operator);
        }
        task.setStatus(ReplenishmentStatus.IN_PROGRESS);
        return ReplenishmentTaskDto.fromEntity(replenishmentTaskRepository.save(task));
    }

    @Transactional
    public ReplenishmentTaskDto scanSourceRack(String taskId, String scannedCode) {
        ReplenishmentTask task = findTask(taskId);
        if (task.getStatus() == ReplenishmentStatus.DONE || task.getStatus() == ReplenishmentStatus.CANCELLED) {
            throw new IllegalStateException("Task is already " + task.getStatus());
        }

        LocationCode source = task.getSourceLocation();
        if (source == null) {
            throw new IllegalStateException("Task has no source stock-room rack assigned");
        }

        String clean = scannedCode != null ? scannedCode.trim() : "";
        boolean match = clean.equalsIgnoreCase(source.getCode()) ||
                        clean.equalsIgnoreCase(source.getFullCode()) ||
                        clean.equalsIgnoreCase(source.getBarcode()) ||
                        clean.equalsIgnoreCase(source.getId());

        if (!match) {
            throw new IllegalArgumentException("Invalid Rack Scan: Scanned [" + clean +
                    "] does not match expected stock-room rack [" + source.getCode() + "].");
        }

        task.setSourceRackScanned(true);
        task.setScannedSourceCode(clean);
        return ReplenishmentTaskDto.fromEntity(replenishmentTaskRepository.save(task));
    }

    @Transactional
    public ReplenishmentTaskDto scanShelfLabel(String taskId, String scannedCode) {
        ReplenishmentTask task = findTask(taskId);
        if (task.getStatus() == ReplenishmentStatus.DONE || task.getStatus() == ReplenishmentStatus.CANCELLED) {
            throw new IllegalStateException("Task is already " + task.getStatus());
        }

        LocationCode shelf = task.getShelfLocation();
        String clean = scannedCode != null ? scannedCode.trim() : "";
        boolean match = clean.equalsIgnoreCase(shelf.getCode()) ||
                        clean.equalsIgnoreCase(shelf.getFullCode()) ||
                        clean.equalsIgnoreCase(shelf.getBarcode()) ||
                        clean.equalsIgnoreCase(shelf.getId());

        if (!match) {
            throw new IllegalArgumentException("Invalid Shelf Scan: Scanned [" + clean +
                    "] does not match target shelf [" + shelf.getCode() + "].");
        }

        task.setShelfLabelScanned(true);
        task.setScannedShelfCode(clean);
        return ReplenishmentTaskDto.fromEntity(replenishmentTaskRepository.save(task));
    }

    /**
     * Completes a replenishment task.
     * Enforces scan confirmation of BOTH the stock-room rack AND shelf label before DONE.
     * Executes REPLENISH ledger movement and links movement_id and refill_log_id.
     */
    @Transactional
    public ReplenishmentTaskDto completeTask(String taskId, CompleteReplenishTaskRequest req) {
        ReplenishmentTask task = findTask(taskId);

        if (task.getStatus() == ReplenishmentStatus.DONE) {
            return ReplenishmentTaskDto.fromEntity(task);
        }
        if (task.getStatus() == ReplenishmentStatus.CANCELLED) {
            throw new IllegalStateException("Cannot complete cancelled task");
        }

        // REQUIREMENT: Scan confirmation of the stock-room rack AND the shelf label before DONE
        if (!Boolean.TRUE.equals(task.getSourceRackScanned())) {
            throw new IllegalStateException("Verification required: Stock-room rack has NOT been scanned and confirmed.");
        }
        if (!Boolean.TRUE.equals(task.getShelfLabelScanned())) {
            throw new IllegalStateException("Verification required: Shelf label has NOT been scanned and confirmed.");
        }

        int confirmedQty = (req != null && req.getConfirmedQty() != null && req.getConfirmedQty() > 0)
                ? req.getConfirmedQty()
                : task.getRequestedQty();
        task.setConfirmedQty(confirmedQty);

        String operator = (req != null && req.getOperator() != null && !req.getOperator().trim().isEmpty())
                ? req.getOperator().trim()
                : (task.getAssignedTo() != null ? task.getAssignedTo() : "Stock Staff");

        // Execute REPLENISH Stock Movement
        TransferStockRequest transferReq = new TransferStockRequest();
        transferReq.setProductId(task.getProduct().getId());
        transferReq.setFromLocationId(task.getSourceLocation().getId());
        transferReq.setToLocationId(task.getShelfLocation().getId());
        transferReq.setQty(confirmedQty);
        transferReq.setBatchNo(task.getBatchNo());
        transferReq.setType("REPLENISH");
        transferReq.setRefDoc(task.getId());
        transferReq.setReason("Task completed: " + task.getId());
        transferReq.setUserId(operator);

        StockMovement movement = stockMovementService.transfer(transferReq);
        task.setMovementId(movement.getId());

        // Create legacy RefillLog for historical dashboard parity
        RefillLog log = new RefillLog();
        log.setId("REF-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 4));
        log.setProductId(task.getProduct().getId());
        log.setProductSku(task.getProduct().getSku());
        log.setProductName(task.getProduct().getNameEn());
        log.setLocationCode(task.getShelfLocation().getCode());
        log.setMainStoreLocationCode(task.getShelfLocation().getCode());
        log.setStockRoomLocationCode(task.getSourceLocation().getCode());
        log.setQuantity(confirmedQty);
        log.setBatchLot(task.getBatchNo());
        log.setExpiryDate(task.getExpiryDate());
        log.setMovementId(movement.getId());
        log.setOperator(operator);
        log.setArea("STORE");
        log.setVerificationStatus("VERIFIED");
        log.setNotes("Completed via replenishment task " + task.getId() + " (Dual physical scan confirmed)");
        RefillLog savedLog = refillLogRepository.save(log);
        task.setRefillLogId(savedLog.getId());

        task.setStatus(ReplenishmentStatus.DONE);
        task.setCompletedAt(LocalDateTime.now());

        ReplenishmentTask saved = replenishmentTaskRepository.save(task);
        return ReplenishmentTaskDto.fromEntity(saved);
    }

    @Transactional
    public ReplenishmentTaskDto cancelTask(String taskId, String reason) {
        ReplenishmentTask task = findTask(taskId);
        if (task.getStatus() == ReplenishmentStatus.DONE) {
            throw new IllegalStateException("Cannot cancel an already completed replenishment task");
        }
        task.setStatus(ReplenishmentStatus.CANCELLED);
        return ReplenishmentTaskDto.fromEntity(replenishmentTaskRepository.save(task));
    }

    private ReplenishmentTask findTask(String taskId) {
        return replenishmentTaskRepository.findById(taskId.trim())
                .orElseThrow(() -> new IllegalArgumentException("Replenishment task not found: " + taskId));
    }
}
`);

console.log('Finished writing Phase 2 services');
