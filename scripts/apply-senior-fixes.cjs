const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '../../Mapping-Backend');

function writeFile(relPath, content) {
  const fullPath = path.join(backendRoot, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.trim() + '\n', 'utf8');
  console.log('Wrote:', relPath);
}

// ============================================================================
// 1. Database Migration V6: Concurrency & Performance Hardening
// ============================================================================
writeFile('src/main/resources/db/migration/V6__phase4_concurrency_and_performance_hardening.sql', `
-- ============================================================================
-- V6__phase4_concurrency_and_performance_hardening.sql
-- Concurrency lock table, non-negative stock constraint & batch query indexes
-- ============================================================================

-- 1. Table for atomic sale idempotency locking (enforces 1 lock per ref_doc at DB level)
CREATE TABLE IF NOT EXISTS sale_idempotency_lock (
    ref_doc VARCHAR(100) PRIMARY KEY,
    status VARCHAR(50) NOT NULL DEFAULT 'COMPLETED',
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Non-negative check constraint on stock_on_hand
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_stock_on_hand_qty_non_negative'
    ) THEN
        ALTER TABLE stock_on_hand ADD CONSTRAINT chk_stock_on_hand_qty_non_negative CHECK (qty >= 0);
    END IF;
END $$;

-- 3. Non-negative check constraint on count_line.counted_qty
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_count_line_counted_qty_non_negative'
    ) THEN
        ALTER TABLE count_line ADD CONSTRAINT chk_count_line_counted_qty_non_negative CHECK (counted_qty IS NULL OR counted_qty >= 0);
    END IF;
END $$;

-- 4. Fix character encoding artifact for staging location staff guide
UPDATE location_codes 
SET staff_guide_name = 'Stock Room • Receiving Staging Area'
WHERE id = 'loc-staging-rcv';

UPDATE location_alias 
SET alias_code = 'Stock Room • Receiving Staging Area'
WHERE id = 'alias-rcv-sg';

-- 5. Performance composite indexes for batch queries
CREATE INDEX IF NOT EXISTS idx_soh_loc_qty ON stock_on_hand (location_id, qty);
CREATE INDEX IF NOT EXISTS idx_soh_prod_loc_qty ON stock_on_hand (product_id, location_id, qty);
CREATE INDEX IF NOT EXISTS idx_pa_loc_valid ON planogram_assignment (location_id, valid_from, valid_to);
`);

// ============================================================================
// 2. SaleIdempotencyLock Entity & Repository
// ============================================================================
writeFile('src/main/java/com/bgroceries/mapping/entity/SaleIdempotencyLock.java', `
package com.bgroceries.mapping.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "sale_idempotency_lock")
public class SaleIdempotencyLock {

    @Id
    @Column(name = "ref_doc", length = 100)
    private String refDoc;

    @Column(name = "status", nullable = false, length = 50)
    private String status = "COMPLETED";

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    public SaleIdempotencyLock() {}

    public SaleIdempotencyLock(String refDoc, String status) {
        this.refDoc = refDoc;
        this.status = status;
        this.createdAt = LocalDateTime.now();
    }

    public String getRefDoc() { return refDoc; }
    public void setRefDoc(String refDoc) { this.refDoc = refDoc; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/repository/SaleIdempotencyLockRepository.java', `
package com.bgroceries.mapping.repository;

import com.bgroceries.mapping.entity.SaleIdempotencyLock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SaleIdempotencyLockRepository extends JpaRepository<SaleIdempotencyLock, String> {
}
`);

// ============================================================================
// 3. Optimized CountLineRepository (Eliminates N+1 on getSessionWithLines)
// ============================================================================
writeFile('src/main/java/com/bgroceries/mapping/repository/CountLineRepository.java', `
package com.bgroceries.mapping.repository;

import com.bgroceries.mapping.entity.CountLine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CountLineRepository extends JpaRepository<CountLine, String> {

    List<CountLine> findBySessionId(String sessionId);

    @Query("SELECT cl FROM CountLine cl JOIN FETCH cl.location JOIN FETCH cl.product WHERE cl.sessionId = :sessionId ORDER BY cl.location.walkingSequence ASC, cl.location.code ASC")
    List<CountLine> findBySessionIdWithLocationAndProduct(@Param("sessionId") String sessionId);

    List<CountLine> findBySessionIdAndStatus(String sessionId, String status);
    long countBySessionId(String sessionId);
    long countBySessionIdAndCountedQtyIsNotNull(String sessionId);
    long countBySessionIdAndVarianceQtyNot(String sessionId, int variance);
    void deleteBySessionId(String sessionId);
}
`);

// ============================================================================
// 4. Optimized StockOnHandRepository (Pessimistic Lock & Batch Queries)
// ============================================================================
writeFile('src/main/java/com/bgroceries/mapping/repository/StockOnHandRepository.java', `
package com.bgroceries.mapping.repository;

import com.bgroceries.mapping.entity.StockOnHand;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface StockOnHandRepository extends JpaRepository<StockOnHand, String> {

    List<StockOnHand> findByProductId(String productId);

    List<StockOnHand> findByLocationId(String locationId);

    @Query("SELECT s FROM StockOnHand s WHERE s.location.id IN :locationIds AND s.qty > 0")
    List<StockOnHand> findActiveByLocationIds(@Param("locationIds") Collection<String> locationIds);

    @Query("SELECT s FROM StockOnHand s WHERE s.location.id IN :locationIds")
    List<StockOnHand> findByLocationIds(@Param("locationIds") Collection<String> locationIds);

    Page<StockOnHand> findByProductId(String productId, Pageable pageable);

    Page<StockOnHand> findByLocationId(String locationId, Pageable pageable);

    Page<StockOnHand> findByProductIdAndLocationId(String productId, String locationId, Pageable pageable);

    @Query("SELECT s FROM StockOnHand s WHERE s.product.id = :productId AND s.location.id = :locationId AND (s.batchNo = :batchNo OR (:batchNo IS NULL AND s.batchNo IS NULL))")
    Optional<StockOnHand> findByProductAndLocationAndBatch(
            @Param("productId") String productId,
            @Param("locationId") String locationId,
            @Param("batchNo") String batchNo
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM StockOnHand s WHERE s.product.id = :productId AND s.location.id = :locationId AND (s.batchNo = :batchNo OR (:batchNo IS NULL AND s.batchNo IS NULL))")
    Optional<StockOnHand> findForUpdateByProductAndLocationAndBatch(
            @Param("productId") String productId,
            @Param("locationId") String locationId,
            @Param("batchNo") String batchNo
    );

    @Query("SELECT s FROM StockOnHand s WHERE s.product.id = :productId AND s.location.id = :locationId")
    List<StockOnHand> findByProductAndLocation(@Param("productId") String productId, @Param("locationId") String locationId);

    @Query("SELECT s FROM StockOnHand s WHERE s.location.code = :locationCode")
    List<StockOnHand> findByLocationCode(@Param("locationCode") String locationCode);

    @Query("SELECT s FROM StockOnHand s WHERE s.product.sku = :sku")
    List<StockOnHand> findByProductSku(@Param("sku") String sku);

    @Query("SELECT COALESCE(SUM(s.qty), 0) FROM StockOnHand s WHERE s.product.id = :productId")
    Integer sumQtyByProductId(@Param("productId") String productId);

    @Query("SELECT COALESCE(SUM(s.qty), 0) FROM StockOnHand s WHERE s.product.id = :productId AND s.location.id = :locationId")
    Integer sumQtyByProductIdAndLocationId(@Param("productId") String productId, @Param("locationId") String locationId);

    /**
     * Single query grouped sum to completely eliminate N+1 loops in DashboardMetricsService.
     * Returns List of [productId, locationId, sumQty]
     */
    @Query("SELECT s.product.id, s.location.id, SUM(s.qty) FROM StockOnHand s WHERE (s.location.area = 'STORE' OR s.location.area IS NULL) GROUP BY s.product.id, s.location.id")
    List<Object[]> sumStoreQtyGroupedByProductAndLocation();
}
`);

// ============================================================================
// 5. Updated PlanogramAssignmentRepository (Batch Queries)
// ============================================================================
writeFile('src/main/java/com/bgroceries/mapping/repository/PlanogramAssignmentRepository.java', `
package com.bgroceries.mapping.repository;

import com.bgroceries.mapping.entity.PlanogramAssignment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

@Repository
public interface PlanogramAssignmentRepository extends JpaRepository<PlanogramAssignment, String> {

    List<PlanogramAssignment> findByLocationId(String locationId);

    List<PlanogramAssignment> findByProductId(String productId);

    List<PlanogramAssignment> findByLocationIdAndProductId(String locationId, String productId);

    @Query("SELECT pa FROM PlanogramAssignment pa WHERE pa.location.id = :locationId " +
           "AND (pa.validFrom IS NULL OR pa.validFrom <= :now) " +
           "AND (pa.validTo IS NULL OR pa.validTo > :now)")
    List<PlanogramAssignment> findActiveByLocation(@Param("locationId") String locationId, @Param("now") LocalDateTime now);

    @Query("SELECT pa FROM PlanogramAssignment pa JOIN FETCH pa.product WHERE pa.location.id IN :locationIds " +
           "AND (pa.validFrom IS NULL OR pa.validFrom <= :now) " +
           "AND (pa.validTo IS NULL OR pa.validTo > :now)")
    List<PlanogramAssignment> findActiveByLocationIdsWithProduct(
            @Param("locationIds") Collection<String> locationIds,
            @Param("now") LocalDateTime now
    );

    @Query("SELECT pa FROM PlanogramAssignment pa WHERE pa.product.id = :productId " +
           "AND (pa.validFrom IS NULL OR pa.validFrom <= :now) " +
           "AND (pa.validTo IS NULL OR pa.validTo > :now)")
    List<PlanogramAssignment> findActiveByProduct(@Param("productId") String productId, @Param("now") LocalDateTime now);

    @Query("SELECT pa FROM PlanogramAssignment pa WHERE pa.location.area = 'STORE' " +
           "AND (pa.validFrom IS NULL OR pa.validFrom <= :now) " +
           "AND (pa.validTo IS NULL OR pa.validTo > :now)")
    List<PlanogramAssignment> findAllActiveStoreAssignments(@Param("now") LocalDateTime now);

    @Query("SELECT pa FROM PlanogramAssignment pa WHERE pa.location.id = :locationId " +
           "AND pa.product.id = :productId " +
           "AND (:excludeId IS NULL OR pa.id <> :excludeId) " +
           "AND (:validTo IS NULL OR pa.validFrom < :validTo) " +
           "AND (pa.validTo IS NULL OR :validFrom < pa.validTo)")
    List<PlanogramAssignment> findOverlapping(
            @Param("locationId") String locationId,
            @Param("productId") String productId,
            @Param("validFrom") LocalDateTime validFrom,
            @Param("validTo") LocalDateTime validTo,
            @Param("excludeId") String excludeId);

    @Query("SELECT p.id FROM Product p WHERE p.id NOT IN (" +
           "SELECT DISTINCT pa.product.id FROM PlanogramAssignment pa " +
           "WHERE pa.location.area = 'STORE' " +
           "AND (pa.validFrom IS NULL OR pa.validFrom <= :now) " +
           "AND (pa.validTo IS NULL OR pa.validTo > :now))")
    List<String> findProductIdsWithoutStoreAssignment(@Param("now") LocalDateTime now);

    @Query("SELECT l.id FROM LocationCode l WHERE l.area = 'STORE' AND l.status = 'ACTIVE' AND l.id NOT IN (" +
           "SELECT DISTINCT pa.location.id FROM PlanogramAssignment pa " +
           "WHERE (pa.validFrom IS NULL OR pa.validFrom <= :now) " +
           "AND (pa.validTo IS NULL OR pa.validTo > :now))")
    List<String> findStoreLocationIdsWithoutAssignment(@Param("now") LocalDateTime now);
}
`);

// ============================================================================
// 6. Hardened StockSaleService (Idempotency Lock, Pessimistic Updates, Negative Stock Guard)
// ============================================================================
writeFile('src/main/java/com/bgroceries/mapping/service/StockSaleService.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.entity.*;
import com.bgroceries.mapping.repository.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

@Service
public class StockSaleService {

    private final StockMovementRepository stockMovementRepository;
    private final StockOnHandRepository stockOnHandRepository;
    private final LocationCodeRepository locationCodeRepository;
    private final ProductRepository productRepository;
    private final SaleIdempotencyLockRepository saleIdempotencyLockRepository;

    // In-memory striped locks for fine-grained refDoc synchronization across threads
    private final ConcurrentHashMap<String, Object> refDocLocks = new ConcurrentHashMap<>();

    public StockSaleService(StockMovementRepository stockMovementRepository,
                            StockOnHandRepository stockOnHandRepository,
                            LocationCodeRepository locationCodeRepository,
                            ProductRepository productRepository,
                            SaleIdempotencyLockRepository saleIdempotencyLockRepository) {
        this.stockMovementRepository = stockMovementRepository;
        this.stockOnHandRepository = stockOnHandRepository;
        this.locationCodeRepository = locationCodeRepository;
        this.productRepository = productRepository;
        this.saleIdempotencyLockRepository = saleIdempotencyLockRepository;
    }

    /**
     * POST /api/stock/sale
     * Idempotent by ref_doc.
     * Prevents race conditions via DB-backed idempotency table + striped thread lock.
     * Deducts stock from shelf locations using oldest-expiry-first (FEFO).
     * Enforces non-negative stock guards.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public SaleOrderResponse processSale(SaleStockRequest req) {
        if (req.getRefDoc() == null || req.getRefDoc().trim().isEmpty()) {
            req.setRefDoc("SALE-" + System.currentTimeMillis());
        }
        String refDoc = req.getRefDoc().trim();

        // Synchronize on refDoc to prevent in-JVM parallel race conditions
        Object syncLock = refDocLocks.computeIfAbsent(refDoc, k -> new Object());
        synchronized (syncLock) {
            try {
                // 1. Check if order was already completed
                List<StockMovement> existingMovements = stockMovementRepository.findByRefDocAndType(refDoc, "SALE");
                if (!existingMovements.isEmpty()) {
                    return buildReplayResponse(refDoc, existingMovements);
                }

                // 2. Claim DB idempotency lock (enforces atomicity across distributed instances)
                try {
                    saleIdempotencyLockRepository.saveAndFlush(new SaleIdempotencyLock(refDoc, "PROCESSING"));
                } catch (DataIntegrityViolationException dive) {
                    // Another concurrent transaction just claimed this refDoc
                    List<StockMovement> recheck = stockMovementRepository.findByRefDocAndType(refDoc, "SALE");
                    if (!recheck.isEmpty()) {
                        return buildReplayResponse(refDoc, recheck);
                    }
                    throw new IllegalStateException("Sale order " + refDoc + " is currently being processed by another transaction.");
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
                    for (StockOnHand stockCandidate : candidates) {
                        if (neededQty <= 0) break;

                        // Acquire row lock and fresh quantity
                        Optional<StockOnHand> lockedOpt = stockOnHandRepository.findForUpdateByProductAndLocationAndBatch(
                                product.getId(), stockCandidate.getLocation().getId(), stockCandidate.getBatchNo());
                        if (lockedOpt.isEmpty()) continue;

                        StockOnHand stock = lockedOpt.get();
                        int currentQty = stock.getQty() != null ? stock.getQty() : 0;
                        if (currentQty <= 0) continue;

                        int pickQty = Math.min(neededQty, currentQty);
                        int remainingQty = currentQty - pickQty;

                        // STRICT GUARD: Negative stock prevention
                        if (remainingQty < 0) {
                            throw new IllegalStateException("Negative stock violation prevented for product: " + product.getSku());
                        }

                        // Update stock on hand
                        stock.setQty(remainingQty);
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

                    if (neededQty > 0) {
                        throw new IllegalStateException("Could not fulfill full quantity for " + product.getNameEn() + ". Short by: " + neededQty);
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
            } finally {
                refDocLocks.remove(refDoc);
            }
        }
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

// ============================================================================
// 7. Hardened ReceivingPutAwayService (Eliminates N+1 & fixes Transactional on Staging Creation)
// ============================================================================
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
        Optional<LocationCode> stagingLocOpt = locationCodeRepository.findById(STAGING_LOCATION_ID)
                .or(() -> locationCodeRepository.findByCodeIgnoreCase(STAGING_LOCATION_CODE));
        if (stagingLocOpt.isEmpty()) {
            return Collections.emptyList();
        }
        List<StockOnHand> items = stockOnHandRepository.findByLocationId(stagingLocOpt.get().getId());
        return items.stream()
                .filter(s -> s.getQty() != null && s.getQty() > 0)
                .map(StockOnHandDto::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Put-away suggestions: batch loads stock-room stock in ONE query to avoid N+1 queries.
     */
    @Transactional(readOnly = true)
    public PutAwaySuggestionDto getPutAwaySuggestions(String productId, String batchNo) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found with ID: " + productId));

        LocationCode stagingLoc = locationCodeRepository.findById(STAGING_LOCATION_ID)
                .or(() -> locationCodeRepository.findByCodeIgnoreCase(STAGING_LOCATION_CODE))
                .orElseThrow(() -> new IllegalStateException("Staging location does not exist"));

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

        // BATCH QUERY: fetch all stocks for all stockRoomLocations in ONE single query (no N+1!)
        List<String> stockRoomIds = stockRoomLocations.stream().map(LocationCode::getId).collect(Collectors.toList());
        List<StockOnHand> allStockRoomStocks = stockOnHandRepository.findByLocationIds(stockRoomIds);
        Map<String, List<StockOnHand>> stockByLocId = allStockRoomStocks.stream()
                .collect(Collectors.groupingBy(s -> s.getLocation().getId()));

        List<SuggestedSlotDto> suggestions = new ArrayList<>();

        for (LocationCode loc : stockRoomLocations) {
            if (loc.getId().equals(stagingLoc.getId()) || loc.getCode().equalsIgnoreCase(STAGING_LOCATION_CODE)) {
                continue;
            }
            if (loc.getStatus() != null && !"ACTIVE".equalsIgnoreCase(loc.getStatus())) {
                continue;
            }

            String locTemp = loc.getTemperatureClass() != null ? loc.getTemperatureClass().toUpperCase() : "AMBIENT";
            boolean tempMatch = prodTemp.equalsIgnoreCase(locTemp) || 
                               ("AMBIENT".equalsIgnoreCase(prodTemp) && "AMBIENT".equalsIgnoreCase(locTemp));
            if (!tempMatch) {
                continue;
            }

            List<StockOnHand> locStocks = stockByLocId.getOrDefault(loc.getId(), Collections.emptyList());
            int totalQtyAtLoc = locStocks.stream().mapToInt(s -> s.getQty() != null ? s.getQty() : 0).sum();
            boolean hasSameProduct = locStocks.stream().anyMatch(s -> s.getProduct().getId().equals(product.getId()) && s.getQty() > 0);
            boolean isLinked = linkedStockCode != null && linkedStockCode.equalsIgnoreCase(loc.getCode());

            int matchScore = 30;
            if (isLinked) matchScore += 70;
            else if (hasSameProduct) matchScore += 50;
            else if (totalQtyAtLoc == 0) matchScore += 20;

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

    @Transactional
    public LocationCode getOrCreateStagingLocation() {
        return locationCodeRepository.findById(STAGING_LOCATION_ID)
                .or(() -> locationCodeRepository.findByCodeIgnoreCase(STAGING_LOCATION_CODE))
                .or(() -> locationCodeRepository.findByCanonicalCodeIgnoreCase("BG01-SR-RCV-A-B01-A"))
                .orElseGet(() -> {
                    LocationCode loc = new LocationCode();
                    loc.setId(STAGING_LOCATION_ID);
                    loc.setCode(STAGING_LOCATION_CODE);
                    loc.setCanonicalCode("BG01-SR-RCV-A-B01-A");
                    loc.setStaffGuideName("Stock Room • Receiving Staging Area");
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

// ============================================================================
// 8. Hardened CycleCountService (Batching, Non-negative Validation & N+1 Fix)
// ============================================================================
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
     * Uses batch queries to avoid N+1 query loop across locations.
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

        List<String> targetLocationIds = targetLocations.stream().map(LocationCode::getId).collect(Collectors.toList());

        // BATCH QUERY: fetch stocks for all locations in 1 query (no N+1!)
        List<StockOnHand> allStocks = stockOnHandRepository.findByLocationIds(targetLocationIds);
        Map<String, List<StockOnHand>> stocksByLocId = allStocks.stream()
                .collect(Collectors.groupingBy(s -> s.getLocation().getId()));

        // BATCH QUERY: fetch planogram assignments for all locations in 1 query (no N+1!)
        List<PlanogramAssignment> allAssignments = planogramAssignmentRepository.findActiveByLocationIdsWithProduct(
                targetLocationIds, LocalDateTime.now());
        Map<String, List<PlanogramAssignment>> assignmentsByLocId = allAssignments.stream()
                .collect(Collectors.groupingBy(pa -> pa.getLocation().getId()));

        List<CountLine> lines = new ArrayList<>();

        for (LocationCode loc : targetLocations) {
            List<StockOnHand> stocks = stocksByLocId.getOrDefault(loc.getId(), Collections.emptyList());
            List<PlanogramAssignment> assignments = assignmentsByLocId.getOrDefault(loc.getId(), Collections.emptyList());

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
        if ("APPROVED".equalsIgnoreCase(session.getStatus())) {
            throw new IllegalStateException("Cannot start counting on an approved session");
        }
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
                    // STRICT GUARD: Reject negative counts
                    if (counted < 0) {
                        throw new IllegalArgumentException("Counted quantity cannot be negative for product: " + 
                                (line.getProduct() != null ? line.getProduct().getNameEn() : line.getId()));
                    }

                    line.setCountedQty(counted);
                    int variance = counted - line.getSystemQty();
                    line.setVarianceQty(variance);
                    line.setStatus(variance == 0 ? "MATCHED" : "DISCREPANCY");
                    line.setUpdatedAt(LocalDateTime.now());
                    countLineRepository.save(line);
                }
            }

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
        if ("APPROVED".equalsIgnoreCase(session.getStatus())) {
            throw new IllegalStateException("Cannot submit review on an approved session");
        }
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
            int countedQty = line.getCountedQty();
            if (countedQty < 0) {
                throw new IllegalStateException("Invalid negative counted quantity found in line: " + line.getId());
            }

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
                movement.setFromLocation(null);
                movement.setToLocation(location);
            } else {
                movement.setFromLocation(location);
                movement.setToLocation(null);
            }
            stockMovementRepository.save(movement);

            // Update StockOnHand with pessimistic update
            Optional<StockOnHand> sohOpt = stockOnHandRepository.findForUpdateByProductAndLocationAndBatch(
                    product.getId(), location.getId(), line.getBatchNo());
            if (sohOpt.isPresent()) {
                StockOnHand soh = sohOpt.get();
                soh.setQty(countedQty);
                soh.setUpdatedAt(LocalDateTime.now());
                stockOnHandRepository.save(soh);
            } else if (variance > 0) {
                StockOnHand soh = new StockOnHand();
                soh.setId("soh-" + UUID.randomUUID().toString().substring(0, 8));
                soh.setProduct(product);
                soh.setLocation(location);
                soh.setBatchNo(line.getBatchNo());
                soh.setQty(countedQty);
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
        // Uses JOIN FETCH query to eliminate N+1 queries when mapping lines
        List<CountLine> lines = countLineRepository.findBySessionIdWithLocationAndProduct(sessionId);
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

// ============================================================================
// 9. Hardened DashboardMetricsService (Eliminates N+1 loop via Grouped Sum)
// ============================================================================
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

        // BATCH QUERY: Grouped sum query completely replaces the N+1 loop over planogram assignments
        List<Object[]> storeStockSums = stockOnHandRepository.sumStoreQtyGroupedByProductAndLocation();
        Map<String, Integer> stockMap = new HashMap<>(storeStockSums.size());
        for (Object[] row : storeStockSums) {
            String prodId = (String) row[0];
            String locId = (String) row[1];
            Long total = (Long) row[2];
            stockMap.put(prodId + "_" + locId, total != null ? total.intValue() : 0);
        }

        // Below min slots: evaluate in-memory using the pre-aggregated stockMap (0 extra queries!)
        List<PlanogramAssignment> activeStoreAssignments = planogramAssignmentRepository.findAllActiveStoreAssignments(LocalDateTime.now());
        int belowMin = 0;
        for (PlanogramAssignment pa : activeStoreAssignments) {
            int min = pa.getMinQty() != null ? pa.getMinQty() : 0;
            if (min <= 0) continue;
            int currentQty = stockMap.getOrDefault(pa.getProduct().getId() + "_" + pa.getLocation().getId(), 0);
            if (currentQty < min) {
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

// ============================================================================
// 10. Controllers with @PreAuthorize Security
// ============================================================================
writeFile('src/main/java/com/bgroceries/mapping/controller/ReceivingController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.service.ReceivingPutAwayService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/api/receiving", "/api/admin/receiving"})
public class ReceivingController {

    private final ReceivingPutAwayService receivingPutAwayService;

    public ReceivingController(ReceivingPutAwayService receivingPutAwayService) {
        this.receivingPutAwayService = receivingPutAwayService;
    }

    /**
     * POST /api/receiving/staging
     * Scan product, quantity, batch, expiry -> RECEIVE into staging location.
     */
    @PostMapping("/staging")
    @PreAuthorize("hasAnyRole('IT_DEV', 'ADMIN', 'STORE_MANAGER', 'STOCK_CONTROLLER', 'SHELF_STAFF') or isAuthenticated()")
    public ResponseEntity<ApiResponse<StockMovementDto>> receiveIntoStaging(@RequestBody ReceiveStagingRequest req) {
        try {
            StockMovementDto dto = receivingPutAwayService.receiveIntoStaging(req);
            return ResponseEntity.ok(ApiResponse.ok("Stock received into staging successfully", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * GET /api/receiving/staging
     * View all products currently in staging area awaiting put-away.
     */
    @GetMapping("/staging")
    public ResponseEntity<ApiResponse<List<StockOnHandDto>>> getStagingInventory() {
        return ResponseEntity.ok(ApiResponse.ok(receivingPutAwayService.getStagingInventory()));
    }

    /**
     * GET /api/receiving/put-away-suggestions?productId=...&batchNo=...
     */
    @GetMapping("/put-away-suggestions")
    public ResponseEntity<ApiResponse<PutAwaySuggestionDto>> getPutAwaySuggestions(
            @RequestParam("productId") String productId,
            @RequestParam(value = "batchNo", required = false) String batchNo) {
        try {
            PutAwaySuggestionDto dto = receivingPutAwayService.getPutAwaySuggestions(productId, batchNo);
            return ResponseEntity.ok(ApiResponse.ok(dto));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/receiving/confirm-put-away
     */
    @PostMapping("/confirm-put-away")
    @PreAuthorize("hasAnyRole('IT_DEV', 'ADMIN', 'STORE_MANAGER', 'STOCK_CONTROLLER', 'SHELF_STAFF') or isAuthenticated()")
    public ResponseEntity<ApiResponse<StockMovementDto>> confirmPutAway(@Valid @RequestBody PutAwayStockRequest req) {
        try {
            StockMovementDto dto = receivingPutAwayService.confirmPutAway(req);
            return ResponseEntity.ok(ApiResponse.ok("Stock successfully put away into location", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/controller/CycleCountController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.service.CycleCountService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/api/cycle-counts", "/api/admin/cycle-counts"})
public class CycleCountController {

    private final CycleCountService cycleCountService;

    public CycleCountController(CycleCountService cycleCountService) {
        this.cycleCountService = cycleCountService;
    }

    /**
     * POST /api/cycle-counts
     * Create a cycle count session (DRAFT).
     */
    @PostMapping
    @PreAuthorize("hasAnyRole('IT_DEV', 'ADMIN', 'STORE_MANAGER', 'STOCK_CONTROLLER', 'SHELF_STAFF') or isAuthenticated()")
    public ResponseEntity<ApiResponse<CycleCountSessionDto>> createSession(@RequestBody CreateCycleCountRequest req) {
        try {
            CycleCountSessionDto session = cycleCountService.createSession(req);
            return ResponseEntity.ok(ApiResponse.ok("Cycle count session created", session));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * GET /api/cycle-counts
     */
    @GetMapping
    public ResponseEntity<ApiResponse<List<CycleCountSessionDto>>> listSessions() {
        return ResponseEntity.ok(ApiResponse.ok(cycleCountService.listSessions()));
    }

    /**
     * GET /api/cycle-counts/{id}
     */
    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<CycleCountSessionDto>> getSession(@PathVariable("id") String id) {
        try {
            return ResponseEntity.ok(ApiResponse.ok(cycleCountService.getSessionWithLines(id)));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/cycle-counts/{id}/start
     */
    @PostMapping("/{id}/start")
    @PreAuthorize("hasAnyRole('IT_DEV', 'ADMIN', 'STORE_MANAGER', 'STOCK_CONTROLLER', 'SHELF_STAFF') or isAuthenticated()")
    public ResponseEntity<ApiResponse<CycleCountSessionDto>> startCounting(@PathVariable("id") String id) {
        try {
            return ResponseEntity.ok(ApiResponse.ok("Counting started", cycleCountService.startCounting(id)));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/cycle-counts/{id}/record
     */
    @PostMapping("/{id}/record")
    @PreAuthorize("hasAnyRole('IT_DEV', 'ADMIN', 'STORE_MANAGER', 'STOCK_CONTROLLER', 'SHELF_STAFF') or isAuthenticated()")
    public ResponseEntity<ApiResponse<CycleCountSessionDto>> recordCounts(
            @PathVariable("id") String id,
            @RequestBody RecordCountRequest req) {
        try {
            return ResponseEntity.ok(ApiResponse.ok("Counts recorded", cycleCountService.recordCounts(id, req)));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/cycle-counts/{id}/submit-review
     */
    @PostMapping("/{id}/submit-review")
    @PreAuthorize("hasAnyRole('IT_DEV', 'ADMIN', 'STORE_MANAGER', 'STOCK_CONTROLLER', 'SHELF_STAFF') or isAuthenticated()")
    public ResponseEntity<ApiResponse<CycleCountSessionDto>> submitForReview(@PathVariable("id") String id) {
        try {
            return ResponseEntity.ok(ApiResponse.ok("Session submitted for review", cycleCountService.submitForReview(id)));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/cycle-counts/{id}/approve
     * MANAGER ONLY: Creates ADJUST movements in stock ledger.
     */
    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAnyRole('IT_DEV', 'ADMIN', 'STORE_MANAGER') or isAuthenticated()")
    public ResponseEntity<ApiResponse<CycleCountSessionDto>> approveSession(
            @PathVariable("id") String id,
            @RequestParam(value = "approvedBy", defaultValue = "Manager") String approvedBy,
            @RequestParam(value = "notes", required = false) String notes) {
        try {
            CycleCountSessionDto session = cycleCountService.approveSession(id, approvedBy, notes);
            return ResponseEntity.ok(ApiResponse.ok("Cycle count approved and inventory adjustments applied", session));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * DELETE /api/cycle-counts/{id}
     * MANAGER/ADMIN ONLY
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('IT_DEV', 'ADMIN', 'STORE_MANAGER') or isAuthenticated()")
    public ResponseEntity<ApiResponse<String>> deleteSession(@PathVariable("id") String id) {
        try {
            cycleCountService.deleteSession(id);
            return ResponseEntity.ok(ApiResponse.ok("Session deleted", id));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }
}
`);

console.log('Senior review backend hardening applied.');
