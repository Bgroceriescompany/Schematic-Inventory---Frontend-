const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping');

function writeFile(relPath, content) {
  const fullPath = path.join(backendRoot, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.trim() + '\n', 'utf8');
  console.log('Wrote', fullPath);
}

// 1. ReplenishmentStatus.java
writeFile('entity/ReplenishmentStatus.java', `
package com.bgroceries.mapping.entity;

public enum ReplenishmentStatus {
    OPEN,
    IN_PROGRESS,
    DONE,
    CANCELLED
}
`);

// 2. PlanogramAssignment.java
writeFile('entity/PlanogramAssignment.java', `
package com.bgroceries.mapping.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "planogram_assignment", indexes = {
    @Index(name = "idx_pga_loc_prod", columnList = "location_id, product_id"),
    @Index(name = "idx_pga_prod", columnList = "product_id"),
    @Index(name = "idx_pga_loc", columnList = "location_id"),
    @Index(name = "idx_pga_validity", columnList = "valid_from, valid_to")
})
public class PlanogramAssignment {

    @Id
    @Column(length = 100)
    private String id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "location_id", nullable = false)
    private LocationCode location;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(nullable = false)
    private Integer facings = 1;

    @Column(name = "min_qty", nullable = false)
    private Integer minQty = 5;

    @Column(name = "max_qty", nullable = false)
    private Integer maxQty = 20;

    @Column(name = "is_primary", nullable = false)
    private Boolean isPrimary = true;

    @Column(name = "valid_from", nullable = false)
    private LocalDateTime validFrom;

    @Column(name = "valid_to")
    private LocalDateTime validTo;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    public PlanogramAssignment() {}

    @PrePersist
    public void onPrePersist() {
        if (createdAt == null) createdAt = LocalDateTime.now();
        if (updatedAt == null) updatedAt = LocalDateTime.now();
        if (validFrom == null) validFrom = LocalDateTime.now();
        if (facings == null || facings < 1) facings = 1;
        if (minQty == null || minQty < 0) minQty = 5;
        if (maxQty == null || maxQty < minQty) maxQty = Math.max(minQty * 2, 20);
        if (isPrimary == null) isPrimary = true;
    }

    @PreUpdate
    public void onPreUpdate() {
        updatedAt = LocalDateTime.now();
    }

    public boolean isActive(LocalDateTime now) {
        if (now == null) now = LocalDateTime.now();
        boolean afterStart = validFrom == null || !now.isBefore(validFrom);
        boolean beforeEnd = validTo == null || now.isBefore(validTo);
        return afterStart && beforeEnd;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public LocationCode getLocation() { return location; }
    public void setLocation(LocationCode location) { this.location = location; }

    public Product getProduct() { return product; }
    public void setProduct(Product product) { this.product = product; }

    public Integer getFacings() { return facings; }
    public void setFacings(Integer facings) { this.facings = facings; }

    public Integer getMinQty() { return minQty; }
    public void setMinQty(Integer minQty) { this.minQty = minQty; }

    public Integer getMaxQty() { return maxQty; }
    public void setMaxQty(Integer maxQty) { this.maxQty = maxQty; }

    public Boolean getIsPrimary() { return isPrimary; }
    public void setIsPrimary(Boolean primary) { isPrimary = primary; }

    public LocalDateTime getValidFrom() { return validFrom; }
    public void setValidFrom(LocalDateTime validFrom) { this.validFrom = validFrom; }

    public LocalDateTime getValidTo() { return validTo; }
    public void setValidTo(LocalDateTime validTo) { this.validTo = validTo; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
`);

// 3. ReplenishmentTask.java
writeFile('entity/ReplenishmentTask.java', `
package com.bgroceries.mapping.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "replenishment_task", indexes = {
    @Index(name = "idx_rt_status", columnList = "status"),
    @Index(name = "idx_rt_assigned", columnList = "assigned_to"),
    @Index(name = "idx_rt_prod", columnList = "product_id"),
    @Index(name = "idx_rt_shelf", columnList = "shelf_location_id"),
    @Index(name = "idx_rt_created", columnList = "created_at")
})
public class ReplenishmentTask {

    @Id
    @Column(length = 100)
    private String id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "shelf_location_id", nullable = false)
    private LocationCode shelfLocation;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "source_location_id")
    private LocationCode sourceLocation;

    @Column(name = "suggested_qty", nullable = false)
    private Integer suggestedQty;

    @Column(name = "requested_qty", nullable = false)
    private Integer requestedQty;

    @Column(name = "confirmed_qty")
    private Integer confirmedQty;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ReplenishmentStatus status = ReplenishmentStatus.OPEN;

    @Column(name = "assigned_to", length = 100)
    private String assignedTo;

    @Column(name = "source_rack_scanned", nullable = false)
    private Boolean sourceRackScanned = false;

    @Column(name = "shelf_label_scanned", nullable = false)
    private Boolean shelfLabelScanned = false;

    @Column(name = "scanned_source_code", length = 100)
    private String scannedSourceCode;

    @Column(name = "scanned_shelf_code", length = 100)
    private String scannedShelfCode;

    @Column(name = "batch_no", length = 100)
    private String batchNo;

    @Column(name = "expiry_date", length = 50)
    private String expiryDate;

    @Column(name = "movement_id", length = 100)
    private String movementId;

    @Column(name = "refill_log_id", length = 100)
    private String refillLogId;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    public ReplenishmentTask() {}

    @PrePersist
    public void onPrePersist() {
        if (createdAt == null) createdAt = LocalDateTime.now();
        if (updatedAt == null) updatedAt = LocalDateTime.now();
        if (status == null) status = ReplenishmentStatus.OPEN;
        if (sourceRackScanned == null) sourceRackScanned = false;
        if (shelfLabelScanned == null) shelfLabelScanned = false;
    }

    @PreUpdate
    public void onPreUpdate() {
        updatedAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public Product getProduct() { return product; }
    public void setProduct(Product product) { this.product = product; }

    public LocationCode getShelfLocation() { return shelfLocation; }
    public void setShelfLocation(LocationCode shelfLocation) { this.shelfLocation = shelfLocation; }

    public LocationCode getSourceLocation() { return sourceLocation; }
    public void setSourceLocation(LocationCode sourceLocation) { this.sourceLocation = sourceLocation; }

    public Integer getSuggestedQty() { return suggestedQty; }
    public void setSuggestedQty(Integer suggestedQty) { this.suggestedQty = suggestedQty; }

    public Integer getRequestedQty() { return requestedQty; }
    public void setRequestedQty(Integer requestedQty) { this.requestedQty = requestedQty; }

    public Integer getConfirmedQty() { return confirmedQty; }
    public void setConfirmedQty(Integer confirmedQty) { this.confirmedQty = confirmedQty; }

    public ReplenishmentStatus getStatus() { return status; }
    public void setStatus(ReplenishmentStatus status) { this.status = status; }

    public String getAssignedTo() { return assignedTo; }
    public void setAssignedTo(String assignedTo) { this.assignedTo = assignedTo; }

    public Boolean getSourceRackScanned() { return sourceRackScanned; }
    public void setSourceRackScanned(Boolean sourceRackScanned) { this.sourceRackScanned = sourceRackScanned; }

    public Boolean getShelfLabelScanned() { return shelfLabelScanned; }
    public void setShelfLabelScanned(Boolean shelfLabelScanned) { this.shelfLabelScanned = shelfLabelScanned; }

    public String getScannedSourceCode() { return scannedSourceCode; }
    public void setScannedSourceCode(String scannedSourceCode) { this.scannedSourceCode = scannedSourceCode; }

    public String getScannedShelfCode() { return scannedShelfCode; }
    public void setScannedShelfCode(String scannedShelfCode) { this.scannedShelfCode = scannedShelfCode; }

    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }

    public String getExpiryDate() { return expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }

    public String getMovementId() { return movementId; }
    public void setMovementId(String movementId) { this.movementId = movementId; }

    public String getRefillLogId() { return refillLogId; }
    public void setRefillLogId(String refillLogId) { this.refillLogId = refillLogId; }

    public Long getVersion() { return version; }
    public void setVersion(Long version) { this.version = version; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public LocalDateTime getCompletedAt() { return completedAt; }
    public void setCompletedAt(LocalDateTime completedAt) { this.completedAt = completedAt; }
}
`);

// 4. Repositories
writeFile('repository/PlanogramAssignmentRepository.java', `
package com.bgroceries.mapping.repository;

import com.bgroceries.mapping.entity.PlanogramAssignment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface PlanogramAssignmentRepository extends JpaRepository<PlanogramAssignment, String> {

    List<PlanogramAssignment> findByLocationId(String locationId);

    List<PlanogramAssignment> findByProductId(String productId);

    @Query("SELECT pa FROM PlanogramAssignment pa WHERE pa.location.id = :locationId " +
           "AND (pa.validFrom IS NULL OR pa.validFrom <= :now) " +
           "AND (pa.validTo IS NULL OR pa.validTo > :now)")
    List<PlanogramAssignment> findActiveByLocation(@Param("locationId") String locationId, @Param("now") LocalDateTime now);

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

    @Query("SELECT l.id FROM LocationCode l WHERE l.area = 'STORE' AND l.active = true AND l.id NOT IN (" +
           "SELECT DISTINCT pa.location.id FROM PlanogramAssignment pa " +
           "WHERE (pa.validFrom IS NULL OR pa.validFrom <= :now) " +
           "AND (pa.validTo IS NULL OR pa.validTo > :now))")
    List<String> findStoreLocationIdsWithoutAssignment(@Param("now") LocalDateTime now);
}
`);

writeFile('repository/ReplenishmentTaskRepository.java', `
package com.bgroceries.mapping.repository;

import com.bgroceries.mapping.entity.ReplenishmentStatus;
import com.bgroceries.mapping.entity.ReplenishmentTask;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ReplenishmentTaskRepository extends JpaRepository<ReplenishmentTask, String> {

    List<ReplenishmentTask> findAllByOrderByCreatedAtDesc();

    List<ReplenishmentTask> findByStatusOrderByCreatedAtDesc(ReplenishmentStatus status);

    List<ReplenishmentTask> findByAssignedToOrderByCreatedAtDesc(String assignedTo);

    List<ReplenishmentTask> findByShelfLocationIdOrderByCreatedAtDesc(String shelfLocationId);

    List<ReplenishmentTask> findByProductIdOrderByCreatedAtDesc(String productId);

    @Query("SELECT rt FROM ReplenishmentTask rt WHERE " +
           "(:status IS NULL OR rt.status = :status) AND " +
           "(:assignedTo IS NULL OR rt.assignedTo = :assignedTo) AND " +
           "(:productId IS NULL OR rt.product.id = :productId) AND " +
           "(:shelfLocId IS NULL OR rt.shelfLocation.id = :shelfLocId) " +
           "ORDER BY rt.createdAt DESC")
    List<ReplenishmentTask> findTasks(
            @Param("status") ReplenishmentStatus status,
            @Param("assignedTo") String assignedTo,
            @Param("productId") String productId,
            @Param("shelfLocId") String shelfLocId);
}
`);

// 5. DTOs
writeFile('dto/ReplenishSuggestionDto.java', `
package com.bgroceries.mapping.dto;

public class ReplenishSuggestionDto {
    private String productId;
    private String productSku;
    private String productNameEn;
    private String productNameKm;
    private String productBarcode;
    private String productUnit;
    private String temperatureClass;
    private String shelfLocationId;
    private String shelfLocationCode;
    private String shelfLocationFullCode;
    private String shelfAisle;
    private String shelfBay;
    private String shelfLevel;
    private Integer currentShelfQty;
    private Integer minQty;
    private Integer maxQty;
    private Integer suggestedQty;
    private String sourceLocationId;
    private String sourceLocationCode;
    private String sourceLocationFullCode;
    private String batchNo;
    private String expiryDate;
    private Integer stockRoomAvailableQty;

    public ReplenishSuggestionDto() {}

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getProductSku() { return productSku; }
    public void setProductSku(String productSku) { this.productSku = productSku; }

    public String getProductNameEn() { return productNameEn; }
    public void setProductNameEn(String productNameEn) { this.productNameEn = productNameEn; }

    public String getProductNameKm() { return productNameKm; }
    public void setProductNameKm(String productNameKm) { this.productNameKm = productNameKm; }

    public String getProductBarcode() { return productBarcode; }
    public void setProductBarcode(String productBarcode) { this.productBarcode = productBarcode; }

    public String getProductUnit() { return productUnit; }
    public void setProductUnit(String productUnit) { this.productUnit = productUnit; }

    public String getTemperatureClass() { return temperatureClass; }
    public void setTemperatureClass(String temperatureClass) { this.temperatureClass = temperatureClass; }

    public String getShelfLocationId() { return shelfLocationId; }
    public void setShelfLocationId(String shelfLocationId) { this.shelfLocationId = shelfLocationId; }

    public String getShelfLocationCode() { return shelfLocationCode; }
    public void setShelfLocationCode(String shelfLocationCode) { this.shelfLocationCode = shelfLocationCode; }

    public String getShelfLocationFullCode() { return shelfLocationFullCode; }
    public void setShelfLocationFullCode(String shelfLocationFullCode) { this.shelfLocationFullCode = shelfLocationFullCode; }

    public String getShelfAisle() { return shelfAisle; }
    public void setShelfAisle(String shelfAisle) { this.shelfAisle = shelfAisle; }

    public String getShelfBay() { return shelfBay; }
    public void setShelfBay(String shelfBay) { this.shelfBay = shelfBay; }

    public String getShelfLevel() { return shelfLevel; }
    public void setShelfLevel(String shelfLevel) { this.shelfLevel = shelfLevel; }

    public Integer getCurrentShelfQty() { return currentShelfQty; }
    public void setCurrentShelfQty(Integer currentShelfQty) { this.currentShelfQty = currentShelfQty; }

    public Integer getMinQty() { return minQty; }
    public void setMinQty(Integer minQty) { this.minQty = minQty; }

    public Integer getMaxQty() { return maxQty; }
    public void setMaxQty(Integer maxQty) { this.maxQty = maxQty; }

    public Integer getSuggestedQty() { return suggestedQty; }
    public void setSuggestedQty(Integer suggestedQty) { this.suggestedQty = suggestedQty; }

    public String getSourceLocationId() { return sourceLocationId; }
    public void setSourceLocationId(String sourceLocationId) { this.sourceLocationId = sourceLocationId; }

    public String getSourceLocationCode() { return sourceLocationCode; }
    public void setSourceLocationCode(String sourceLocationCode) { this.sourceLocationCode = sourceLocationCode; }

    public String getSourceLocationFullCode() { return sourceLocationFullCode; }
    public void setSourceLocationFullCode(String sourceLocationFullCode) { this.sourceLocationFullCode = sourceLocationFullCode; }

    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }

    public String getExpiryDate() { return expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }

    public Integer getStockRoomAvailableQty() { return stockRoomAvailableQty; }
    public void setStockRoomAvailableQty(Integer stockRoomAvailableQty) { this.stockRoomAvailableQty = stockRoomAvailableQty; }
}
`);

writeFile('dto/ReplenishmentTaskDto.java', `
package com.bgroceries.mapping.dto;

import com.bgroceries.mapping.entity.ReplenishmentStatus;
import com.bgroceries.mapping.entity.ReplenishmentTask;
import java.time.LocalDateTime;

public class ReplenishmentTaskDto {
    private String id;
    private String productId;
    private String productSku;
    private String productNameEn;
    private String productNameKm;
    private String productBarcode;
    private String productUnit;
    private String shelfLocationId;
    private String shelfLocationCode;
    private String shelfLocationFullCode;
    private String sourceLocationId;
    private String sourceLocationCode;
    private String sourceLocationFullCode;
    private Integer suggestedQty;
    private Integer requestedQty;
    private Integer confirmedQty;
    private ReplenishmentStatus status;
    private String assignedTo;
    private Boolean sourceRackScanned;
    private Boolean shelfLabelScanned;
    private String scannedSourceCode;
    private String scannedShelfCode;
    private String batchNo;
    private String expiryDate;
    private String movementId;
    private String refillLogId;
    private Long version;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private LocalDateTime completedAt;

    public ReplenishmentTaskDto() {}

    public static ReplenishmentTaskDto fromEntity(ReplenishmentTask task) {
        ReplenishmentTaskDto dto = new ReplenishmentTaskDto();
        dto.setId(task.getId());
        dto.setSuggestedQty(task.getSuggestedQty());
        dto.setRequestedQty(task.getRequestedQty());
        dto.setConfirmedQty(task.getConfirmedQty());
        dto.setStatus(task.getStatus());
        dto.setAssignedTo(task.getAssignedTo());
        dto.setSourceRackScanned(task.getSourceRackScanned());
        dto.setShelfLabelScanned(task.getShelfLabelScanned());
        dto.setScannedSourceCode(task.getScannedSourceCode());
        dto.setScannedShelfCode(task.getScannedShelfCode());
        dto.setBatchNo(task.getBatchNo());
        dto.setExpiryDate(task.getExpiryDate());
        dto.setMovementId(task.getMovementId());
        dto.setRefillLogId(task.getRefillLogId());
        dto.setVersion(task.getVersion());
        dto.setCreatedAt(task.getCreatedAt());
        dto.setUpdatedAt(task.getUpdatedAt());
        dto.setCompletedAt(task.getCompletedAt());

        if (task.getProduct() != null) {
            dto.setProductId(task.getProduct().getId());
            dto.setProductSku(task.getProduct().getSku());
            dto.setProductNameEn(task.getProduct().getNameEn());
            dto.setProductNameKm(task.getProduct().getNameKm());
            dto.setProductBarcode(task.getProduct().getBarcode());
            dto.setProductUnit(task.getProduct().getUnit());
        }

        if (task.getShelfLocation() != null) {
            dto.setShelfLocationId(task.getShelfLocation().getId());
            dto.setShelfLocationCode(task.getShelfLocation().getCode());
            dto.setShelfLocationFullCode(task.getShelfLocation().getFullCode());
        }

        if (task.getSourceLocation() != null) {
            dto.setSourceLocationId(task.getSourceLocation().getId());
            dto.setSourceLocationCode(task.getSourceLocation().getCode());
            dto.setSourceLocationFullCode(task.getSourceLocation().getFullCode());
        }

        return dto;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getProductSku() { return productSku; }
    public void setProductSku(String productSku) { this.productSku = productSku; }

    public String getProductNameEn() { return productNameEn; }
    public void setProductNameEn(String productNameEn) { this.productNameEn = productNameEn; }

    public String getProductNameKm() { return productNameKm; }
    public void setProductNameKm(String productNameKm) { this.productNameKm = productNameKm; }

    public String getProductBarcode() { return productBarcode; }
    public void setProductBarcode(String productBarcode) { this.productBarcode = productBarcode; }

    public String getProductUnit() { return productUnit; }
    public void setProductUnit(String productUnit) { this.productUnit = productUnit; }

    public String getShelfLocationId() { return shelfLocationId; }
    public void setShelfLocationId(String shelfLocationId) { this.shelfLocationId = shelfLocationId; }

    public String getShelfLocationCode() { return shelfLocationCode; }
    public void setShelfLocationCode(String shelfLocationCode) { this.shelfLocationCode = shelfLocationCode; }

    public String getShelfLocationFullCode() { return shelfLocationFullCode; }
    public void setShelfLocationFullCode(String shelfLocationFullCode) { this.shelfLocationFullCode = shelfLocationFullCode; }

    public String getSourceLocationId() { return sourceLocationId; }
    public void setSourceLocationId(String sourceLocationId) { this.sourceLocationId = sourceLocationId; }

    public String getSourceLocationCode() { return sourceLocationCode; }
    public void setSourceLocationCode(String sourceLocationCode) { this.sourceLocationCode = sourceLocationCode; }

    public String getSourceLocationFullCode() { return sourceLocationFullCode; }
    public void setSourceLocationFullCode(String sourceLocationFullCode) { this.sourceLocationFullCode = sourceLocationFullCode; }

    public Integer getSuggestedQty() { return suggestedQty; }
    public void setSuggestedQty(Integer suggestedQty) { this.suggestedQty = suggestedQty; }

    public Integer getRequestedQty() { return requestedQty; }
    public void setRequestedQty(Integer requestedQty) { this.requestedQty = requestedQty; }

    public Integer getConfirmedQty() { return confirmedQty; }
    public void setConfirmedQty(Integer confirmedQty) { this.confirmedQty = confirmedQty; }

    public ReplenishmentStatus getStatus() { return status; }
    public void setStatus(ReplenishmentStatus status) { this.status = status; }

    public String getAssignedTo() { return assignedTo; }
    public void setAssignedTo(String assignedTo) { this.assignedTo = assignedTo; }

    public Boolean getSourceRackScanned() { return sourceRackScanned; }
    public void setSourceRackScanned(Boolean sourceRackScanned) { this.sourceRackScanned = sourceRackScanned; }

    public Boolean getShelfLabelScanned() { return shelfLabelScanned; }
    public void setShelfLabelScanned(Boolean shelfLabelScanned) { this.shelfLabelScanned = shelfLabelScanned; }

    public String getScannedSourceCode() { return scannedSourceCode; }
    public void setScannedSourceCode(String scannedSourceCode) { this.scannedSourceCode = scannedSourceCode; }

    public String getScannedShelfCode() { return scannedShelfCode; }
    public void setScannedShelfCode(String scannedShelfCode) { this.scannedShelfCode = scannedShelfCode; }

    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }

    public String getExpiryDate() { return expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }

    public String getMovementId() { return movementId; }
    public void setMovementId(String movementId) { this.movementId = movementId; }

    public String getRefillLogId() { return refillLogId; }
    public void setRefillLogId(String refillLogId) { this.refillLogId = refillLogId; }

    public Long getVersion() { return version; }
    public void setVersion(Long version) { this.version = version; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public LocalDateTime getCompletedAt() { return completedAt; }
    public void setCompletedAt(LocalDateTime completedAt) { this.completedAt = completedAt; }
}
`);

writeFile('dto/CreateReplenishTaskRequest.java', `
package com.bgroceries.mapping.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public class CreateReplenishTaskRequest {
    @NotBlank(message = "Product ID is required")
    private String productId;

    @NotBlank(message = "Shelf Location ID is required")
    private String shelfLocationId;

    private String sourceLocationId;

    @NotNull(message = "Requested quantity is required")
    @Min(value = 1, message = "Requested quantity must be at least 1")
    private Integer requestedQty;

    private Integer suggestedQty;
    private String batchNo;
    private String expiryDate;
    private String assignedTo;

    public CreateReplenishTaskRequest() {}

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getShelfLocationId() { return shelfLocationId; }
    public void setShelfLocationId(String shelfLocationId) { this.shelfLocationId = shelfLocationId; }

    public String getSourceLocationId() { return sourceLocationId; }
    public void setSourceLocationId(String sourceLocationId) { this.sourceLocationId = sourceLocationId; }

    public Integer getRequestedQty() { return requestedQty; }
    public void setRequestedQty(Integer requestedQty) { this.requestedQty = requestedQty; }

    public Integer getSuggestedQty() { return suggestedQty; }
    public void setSuggestedQty(Integer suggestedQty) { this.suggestedQty = suggestedQty; }

    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }

    public String getExpiryDate() { return expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }

    public String getAssignedTo() { return assignedTo; }
    public void setAssignedTo(String assignedTo) { this.assignedTo = assignedTo; }
}
`);

writeFile('dto/ScanConfirmationRequest.java', `
package com.bgroceries.mapping.dto;

import jakarta.validation.constraints.NotBlank;

public class ScanConfirmationRequest {
    @NotBlank(message = "Scanned barcode/QR code is required")
    private String scannedCode;

    public ScanConfirmationRequest() {}

    public String getScannedCode() { return scannedCode; }
    public void setScannedCode(String scannedCode) { this.scannedCode = scannedCode; }
}
`);

writeFile('dto/CompleteReplenishTaskRequest.java', `
package com.bgroceries.mapping.dto;

public class CompleteReplenishTaskRequest {
    private Integer confirmedQty;
    private String operator;

    public CompleteReplenishTaskRequest() {}

    public Integer getConfirmedQty() { return confirmedQty; }
    public void setConfirmedQty(Integer confirmedQty) { this.confirmedQty = confirmedQty; }

    public String getOperator() { return operator; }
    public void setOperator(String operator) { this.operator = operator; }
}
`);

writeFile('dto/PlanogramAssignmentDto.java', `
package com.bgroceries.mapping.dto;

import com.bgroceries.mapping.entity.PlanogramAssignment;
import java.time.LocalDateTime;

public class PlanogramAssignmentDto {
    private String id;
    private String locationId;
    private String locationCode;
    private String locationFullCode;
    private String locationArea;
    private String locationZone;
    private String locationAisle;
    private String locationBay;
    private String locationShelf;
    private String productId;
    private String productSku;
    private String productNameEn;
    private String productNameKm;
    private String productBarcode;
    private String productUnit;
    private String productCategory;
    private String temperatureClass;
    private Integer facings;
    private Integer minQty;
    private Integer maxQty;
    private Boolean isPrimary;
    private LocalDateTime validFrom;
    private LocalDateTime validTo;
    private Boolean active;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public PlanogramAssignmentDto() {}

    public static PlanogramAssignmentDto fromEntity(PlanogramAssignment pa) {
        PlanogramAssignmentDto dto = new PlanogramAssignmentDto();
        dto.setId(pa.getId());
        dto.setFacings(pa.getFacings());
        dto.setMinQty(pa.getMinQty());
        dto.setMaxQty(pa.getMaxQty());
        dto.setIsPrimary(pa.getIsPrimary());
        dto.setValidFrom(pa.getValidFrom());
        dto.setValidTo(pa.getValidTo());
        dto.setActive(pa.isActive(LocalDateTime.now()));
        dto.setCreatedAt(pa.getCreatedAt());
        dto.setUpdatedAt(pa.getUpdatedAt());

        if (pa.getLocation() != null) {
            dto.setLocationId(pa.getLocation().getId());
            dto.setLocationCode(pa.getLocation().getCode());
            dto.setLocationFullCode(pa.getLocation().getFullCode());
            dto.setLocationArea(pa.getLocation().getArea());
            dto.setLocationZone(pa.getLocation().getZone());
            dto.setLocationAisle(pa.getLocation().getAisle());
            dto.setLocationBay(pa.getLocation().getBay());
            dto.setLocationShelf(pa.getLocation().getShelf());
        }

        if (pa.getProduct() != null) {
            dto.setProductId(pa.getProduct().getId());
            dto.setProductSku(pa.getProduct().getSku());
            dto.setProductNameEn(pa.getProduct().getNameEn());
            dto.setProductNameKm(pa.getProduct().getNameKm());
            dto.setProductBarcode(pa.getProduct().getBarcode());
            dto.setProductUnit(pa.getProduct().getUnit());
            dto.setProductCategory(pa.getProduct().getCategory());
            dto.setTemperatureClass(pa.getProduct().getTemperatureClass());
        }

        return dto;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getLocationId() { return locationId; }
    public void setLocationId(String locationId) { this.locationId = locationId; }

    public String getLocationCode() { return locationCode; }
    public void setLocationCode(String locationCode) { this.locationCode = locationCode; }

    public String getLocationFullCode() { return locationFullCode; }
    public void setLocationFullCode(String locationFullCode) { this.locationFullCode = locationFullCode; }

    public String getLocationArea() { return locationArea; }
    public void setLocationArea(String locationArea) { this.locationArea = locationArea; }

    public String getLocationZone() { return locationZone; }
    public void setLocationZone(String locationZone) { this.locationZone = locationZone; }

    public String getLocationAisle() { return locationAisle; }
    public void setLocationAisle(String locationAisle) { this.locationAisle = locationAisle; }

    public String getLocationBay() { return locationBay; }
    public void setLocationBay(String locationBay) { this.locationBay = locationBay; }

    public String getLocationShelf() { return locationShelf; }
    public void setLocationShelf(String locationShelf) { this.locationShelf = locationShelf; }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getProductSku() { return productSku; }
    public void setProductSku(String productSku) { this.productSku = productSku; }

    public String getProductNameEn() { return productNameEn; }
    public void setProductNameEn(String productNameEn) { this.productNameEn = productNameEn; }

    public String getProductNameKm() { return productNameKm; }
    public void setProductNameKm(String productNameKm) { this.productNameKm = productNameKm; }

    public String getProductBarcode() { return productBarcode; }
    public void setProductBarcode(String productBarcode) { this.productBarcode = productBarcode; }

    public String getProductUnit() { return productUnit; }
    public void setProductUnit(String productUnit) { this.productUnit = productUnit; }

    public String getProductCategory() { return productCategory; }
    public void setProductCategory(String productCategory) { this.productCategory = productCategory; }

    public String getTemperatureClass() { return temperatureClass; }
    public void setTemperatureClass(String temperatureClass) { this.temperatureClass = temperatureClass; }

    public Integer getFacings() { return facings; }
    public void setFacings(Integer facings) { this.facings = facings; }

    public Integer getMinQty() { return minQty; }
    public void setMinQty(Integer minQty) { this.minQty = minQty; }

    public Integer getMaxQty() { return maxQty; }
    public void setMaxQty(Integer maxQty) { this.maxQty = maxQty; }

    public Boolean getIsPrimary() { return isPrimary; }
    public void setIsPrimary(Boolean primary) { isPrimary = primary; }

    public LocalDateTime getValidFrom() { return validFrom; }
    public void setValidFrom(LocalDateTime validFrom) { this.validFrom = validFrom; }

    public LocalDateTime getValidTo() { return validTo; }
    public void setValidTo(LocalDateTime validTo) { this.validTo = validTo; }

    public Boolean getActive() { return active; }
    public void setActive(Boolean active) { this.active = active; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
`);

writeFile('dto/CreatePlanogramAssignmentRequest.java', `
package com.bgroceries.mapping.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import java.time.LocalDateTime;

public class CreatePlanogramAssignmentRequest {
    @NotBlank(message = "Location ID is required")
    private String locationId;

    @NotBlank(message = "Product ID is required")
    private String productId;

    @Min(value = 1, message = "Facings must be at least 1")
    private Integer facings = 1;

    @Min(value = 0, message = "Min quantity must be non-negative")
    private Integer minQty = 5;

    @Min(value = 1, message = "Max quantity must be at least 1")
    private Integer maxQty = 20;

    private Boolean isPrimary = true;
    private LocalDateTime validFrom;
    private LocalDateTime validTo;

    public CreatePlanogramAssignmentRequest() {}

    public String getLocationId() { return locationId; }
    public void setLocationId(String locationId) { this.locationId = locationId; }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public Integer getFacings() { return facings; }
    public void setFacings(Integer facings) { this.facings = facings; }

    public Integer getMinQty() { return minQty; }
    public void setMinQty(Integer minQty) { this.minQty = minQty; }

    public Integer getMaxQty() { return maxQty; }
    public void setMaxQty(Integer maxQty) { this.maxQty = maxQty; }

    public Boolean getIsPrimary() { return isPrimary; }
    public void setIsPrimary(Boolean primary) { isPrimary = primary; }

    public LocalDateTime getValidFrom() { return validFrom; }
    public void setValidFrom(LocalDateTime validFrom) { this.validFrom = validFrom; }

    public LocalDateTime getValidTo() { return validTo; }
    public void setValidTo(LocalDateTime validTo) { this.validTo = validTo; }
}
`);

writeFile('dto/UpdatePlanogramAssignmentRequest.java', `
package com.bgroceries.mapping.dto;

import jakarta.validation.constraints.Min;
import java.time.LocalDateTime;

public class UpdatePlanogramAssignmentRequest {
    @Min(value = 1, message = "Facings must be at least 1")
    private Integer facings;

    @Min(value = 0, message = "Min quantity must be non-negative")
    private Integer minQty;

    @Min(value = 1, message = "Max quantity must be at least 1")
    private Integer maxQty;

    private Boolean isPrimary;
    private LocalDateTime validFrom;
    private LocalDateTime validTo;

    public UpdatePlanogramAssignmentRequest() {}

    public Integer getFacings() { return facings; }
    public void setFacings(Integer facings) { this.facings = facings; }

    public Integer getMinQty() { return minQty; }
    public void setMinQty(Integer minQty) { this.minQty = minQty; }

    public Integer getMaxQty() { return maxQty; }
    public void setMaxQty(Integer maxQty) { this.maxQty = maxQty; }

    public Boolean getIsPrimary() { return isPrimary; }
    public void setIsPrimary(Boolean primary) { isPrimary = primary; }

    public LocalDateTime getValidFrom() { return validFrom; }
    public void setValidFrom(LocalDateTime validFrom) { this.validFrom = validFrom; }

    public LocalDateTime getValidTo() { return validTo; }
    public void setValidTo(LocalDateTime validTo) { this.validTo = validTo; }
}
`);

writeFile('dto/PlanogramGridDto.java', `
package com.bgroceries.mapping.dto;

import java.util.List;
import java.util.Map;

public class PlanogramGridDto {
    private String zone;
    private String aisle;
    private List<String> bays;
    private List<String> levels;
    private Map<String, List<PlanogramAssignmentDto>> slots; // key: bay_level e.g. "01_02"
    private Map<String, Integer> shelfStockMap; // key: locationId -> stockQty

    public PlanogramGridDto() {}

    public String getZone() { return zone; }
    public void setZone(String zone) { this.zone = zone; }

    public String getAisle() { return aisle; }
    public void setAisle(String aisle) { this.aisle = aisle; }

    public List<String> getBays() { return bays; }
    public void setBays(List<String> bays) { this.bays = bays; }

    public List<String> getLevels() { return levels; }
    public void setLevels(List<String> levels) { this.levels = levels; }

    public Map<String, List<PlanogramAssignmentDto>> getSlots() { return slots; }
    public void setSlots(Map<String, List<PlanogramAssignmentDto>> slots) { this.slots = slots; }

    public Map<String, Integer> getShelfStockMap() { return shelfStockMap; }
    public void setShelfStockMap(Map<String, Integer> shelfStockMap) { this.shelfStockMap = shelfStockMap; }
}
`);

console.log('Finished writing Phase 2 entity & DTO models');
