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
// 1. Entities
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/entity/CountSession.java', `
package com.bgroceries.mapping.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "count_session", indexes = {
    @Index(name = "idx_count_session_status", columnList = "status"),
    @Index(name = "idx_count_session_zone", columnList = "zone_code"),
    @Index(name = "idx_count_session_created", columnList = "created_at")
})
public class CountSession {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "session_no", nullable = false, unique = true, length = 100)
    private String sessionNo;

    @Column(name = "zone_id", length = 64)
    private String zoneId;

    @Column(name = "zone_code", length = 50)
    private String zoneCode;

    @Column(name = "status", nullable = false, length = 50)
    private String status = "DRAFT"; // DRAFT, COUNTING, REVIEW, APPROVED, CANCELLED

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "approved_by", length = 100)
    private String approvedBy;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "total_lines")
    private Integer totalLines = 0;

    @Column(name = "counted_lines")
    private Integer countedLines = 0;

    @Column(name = "discrepancy_lines")
    private Integer discrepancyLines = 0;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at")
    private LocalDateTime updatedAt = LocalDateTime.now();

    @Column(name = "approved_at")
    private LocalDateTime approvedAt;

    public CountSession() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getSessionNo() { return sessionNo; }
    public void setSessionNo(String sessionNo) { this.sessionNo = sessionNo; }

    public String getZoneId() { return zoneId; }
    public void setZoneId(String zoneId) { this.zoneId = zoneId; }

    public String getZoneCode() { return zoneCode; }
    public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }

    public String getApprovedBy() { return approvedBy; }
    public void setApprovedBy(String approvedBy) { this.approvedBy = approvedBy; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public Integer getTotalLines() { return totalLines != null ? totalLines : 0; }
    public void setTotalLines(Integer totalLines) { this.totalLines = totalLines; }

    public Integer getCountedLines() { return countedLines != null ? countedLines : 0; }
    public void setCountedLines(Integer countedLines) { this.countedLines = countedLines; }

    public Integer getDiscrepancyLines() { return discrepancyLines != null ? discrepancyLines : 0; }
    public void setDiscrepancyLines(Integer discrepancyLines) { this.discrepancyLines = discrepancyLines; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public LocalDateTime getApprovedAt() { return approvedAt; }
    public void setApprovedAt(LocalDateTime approvedAt) { this.approvedAt = approvedAt; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/entity/CountLine.java', `
package com.bgroceries.mapping.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "count_line", indexes = {
    @Index(name = "idx_count_line_session", columnList = "session_id"),
    @Index(name = "idx_count_line_loc", columnList = "location_id"),
    @Index(name = "idx_count_line_prod", columnList = "product_id"),
    @Index(name = "idx_count_line_status", columnList = "status")
})
public class CountLine {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "session_id", nullable = false, length = 64)
    private String sessionId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "location_id", nullable = false)
    private LocationCode location;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(name = "batch_no", length = 100)
    private String batchNo;

    @Column(name = "system_qty", nullable = false)
    private Integer systemQty = 0;

    @Column(name = "counted_qty")
    private Integer countedQty;

    @Column(name = "variance_qty")
    private Integer varianceQty = 0;

    @Column(name = "status", length = 50)
    private String status = "PENDING"; // PENDING, COUNTED, MATCHED, DISCREPANCY

    @Column(name = "notes", length = 255)
    private String notes;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at")
    private LocalDateTime updatedAt = LocalDateTime.now();

    public CountLine() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }

    public LocationCode getLocation() { return location; }
    public void setLocation(LocationCode location) { this.location = location; }

    public Product getProduct() { return product; }
    public void setProduct(Product product) { this.product = product; }

    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }

    public Integer getSystemQty() { return systemQty != null ? systemQty : 0; }
    public void setSystemQty(Integer systemQty) { this.systemQty = systemQty; }

    public Integer getCountedQty() { return countedQty; }
    public void setCountedQty(Integer countedQty) { this.countedQty = countedQty; }

    public Integer getVarianceQty() { return varianceQty != null ? varianceQty : 0; }
    public void setVarianceQty(Integer varianceQty) { this.varianceQty = varianceQty; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
`);

// ==========================================
// 2. Repositories
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/repository/CountSessionRepository.java', `
package com.bgroceries.mapping.repository;

import com.bgroceries.mapping.entity.CountSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CountSessionRepository extends JpaRepository<CountSession, String> {
    Optional<CountSession> findBySessionNo(String sessionNo);
    List<CountSession> findByStatus(String status);
    List<CountSession> findByZoneCode(String zoneCode);
    List<CountSession> findAllByOrderByCreatedAtDesc();
}
`);

writeFile('src/main/java/com/bgroceries/mapping/repository/CountLineRepository.java', `
package com.bgroceries.mapping.repository;

import com.bgroceries.mapping.entity.CountLine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CountLineRepository extends JpaRepository<CountLine, String> {
    List<CountLine> findBySessionId(String sessionId);
    List<CountLine> findBySessionIdAndStatus(String sessionId, String status);
    long countBySessionId(String sessionId);
    long countBySessionIdAndCountedQtyIsNotNull(String sessionId);
    long countBySessionIdAndVarianceQtyNot(String sessionId, int variance);
    void deleteBySessionId(String sessionId);
}
`);

// ==========================================
// 3. DTOs
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/dto/ReceiveStagingRequest.java', `
package com.bgroceries.mapping.dto;

public class ReceiveStagingRequest {
    private String productId;
    private Integer qty;
    private String batchNo;
    private String expiryDate;
    private String refDoc;
    private String reason;
    private String userId;

    public ReceiveStagingRequest() {}

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public Integer getQty() { return qty; }
    public void setQty(Integer qty) { this.qty = qty; }

    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }

    public String getExpiryDate() { return expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }

    public String getRefDoc() { return refDoc; }
    public void setRefDoc(String refDoc) { this.refDoc = refDoc; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/SuggestedSlotDto.java', `
package com.bgroceries.mapping.dto;

public class SuggestedSlotDto {
    private String locationId;
    private String code;
    private String canonicalCode;
    private String staffGuideName;
    private String aisle;
    private String bay;
    private String shelf;
    private String temperatureClass;
    private int currentStockQty;
    private boolean isLinked;
    private int matchScore; // 100 for linked, 80 for same product, 50 for empty

    public SuggestedSlotDto() {}

    public String getLocationId() { return locationId; }
    public void setLocationId(String locationId) { this.locationId = locationId; }

    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }

    public String getCanonicalCode() { return canonicalCode; }
    public void setCanonicalCode(String canonicalCode) { this.canonicalCode = canonicalCode; }

    public String getStaffGuideName() { return staffGuideName; }
    public void setStaffGuideName(String staffGuideName) { this.staffGuideName = staffGuideName; }

    public String getAisle() { return aisle; }
    public void setAisle(String aisle) { this.aisle = aisle; }

    public String getBay() { return bay; }
    public void setBay(String bay) { this.bay = bay; }

    public String getShelf() { return shelf; }
    public void setShelf(String shelf) { this.shelf = shelf; }

    public String getTemperatureClass() { return temperatureClass; }
    public void setTemperatureClass(String temperatureClass) { this.temperatureClass = temperatureClass; }

    public int getCurrentStockQty() { return currentStockQty; }
    public void setCurrentStockQty(int currentStockQty) { this.currentStockQty = currentStockQty; }

    public boolean isLinked() { return isLinked; }
    public void setLinked(boolean isLinked) { this.isLinked = isLinked; }

    public int getMatchScore() { return matchScore; }
    public void setMatchScore(int matchScore) { this.matchScore = matchScore; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/PutAwaySuggestionDto.java', `
package com.bgroceries.mapping.dto;

import java.util.List;

public class PutAwaySuggestionDto {
    private String productId;
    private String productName;
    private String sku;
    private String stagingLocationId;
    private int stagingQty;
    private String batchNo;
    private String expiryDate;
    private String temperatureClass;
    private List<SuggestedSlotDto> suggestions;

    public PutAwaySuggestionDto() {}

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }

    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }

    public String getStagingLocationId() { return stagingLocationId; }
    public void setStagingLocationId(String stagingLocationId) { this.stagingLocationId = stagingLocationId; }

    public int getStagingQty() { return stagingQty; }
    public void setStagingQty(int stagingQty) { this.stagingQty = stagingQty; }

    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }

    public String getExpiryDate() { return expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }

    public String getTemperatureClass() { return temperatureClass; }
    public void setTemperatureClass(String temperatureClass) { this.temperatureClass = temperatureClass; }

    public List<SuggestedSlotDto> getSuggestions() { return suggestions; }
    public void setSuggestions(List<SuggestedSlotDto> suggestions) { this.suggestions = suggestions; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/SaleOrderItemDto.java', `
package com.bgroceries.mapping.dto;

public class SaleOrderItemDto {
    private String productId;
    private String sku;
    private Integer qty;
    private String shelfLocationId; // Optional preference

    public SaleOrderItemDto() {}

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }

    public Integer getQty() { return qty; }
    public void setQty(Integer qty) { this.qty = qty; }

    public String getShelfLocationId() { return shelfLocationId; }
    public void setShelfLocationId(String shelfLocationId) { this.shelfLocationId = shelfLocationId; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/SaleStockRequest.java', `
package com.bgroceries.mapping.dto;

import java.util.List;

public class SaleStockRequest {
    private String refDoc;
    private String orderSource = "POS"; // POS, WEB, APP
    private List<SaleOrderItemDto> items;
    private String operatorId;
    private String notes;

    public SaleStockRequest() {}

    public String getRefDoc() { return refDoc; }
    public void setRefDoc(String refDoc) { this.refDoc = refDoc; }

    public String getOrderSource() { return orderSource; }
    public void setOrderSource(String orderSource) { this.orderSource = orderSource; }

    public List<SaleOrderItemDto> getItems() { return items; }
    public void setItems(List<SaleOrderItemDto> items) { this.items = items; }

    public String getOperatorId() { return operatorId; }
    public void setOperatorId(String operatorId) { this.operatorId = operatorId; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/PickListItemDto.java', `
package com.bgroceries.mapping.dto;

public class PickListItemDto {
    private int walkingSequence;
    private String productId;
    private String productName;
    private String sku;
    private String locationId;
    private String locationCode;
    private String canonicalCode;
    private String staffGuideName;
    private String zone;
    private String aisle;
    private String bay;
    private String shelf;
    private String batchNo;
    private String expiryDate;
    private int pickQty;
    private String temperatureClass;

    public PickListItemDto() {}

    public int getWalkingSequence() { return walkingSequence; }
    public void setWalkingSequence(int walkingSequence) { this.walkingSequence = walkingSequence; }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }

    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }

    public String getLocationId() { return locationId; }
    public void setLocationId(String locationId) { this.locationId = locationId; }

    public String getLocationCode() { return locationCode; }
    public void setLocationCode(String locationCode) { this.locationCode = locationCode; }

    public String getCanonicalCode() { return canonicalCode; }
    public void setCanonicalCode(String canonicalCode) { this.canonicalCode = canonicalCode; }

    public String getStaffGuideName() { return staffGuideName; }
    public void setStaffGuideName(String staffGuideName) { this.staffGuideName = staffGuideName; }

    public String getZone() { return zone; }
    public void setZone(String zone) { this.zone = zone; }

    public String getAisle() { return aisle; }
    public void setAisle(String aisle) { this.aisle = aisle; }

    public String getBay() { return bay; }
    public void setBay(String bay) { this.bay = bay; }

    public String getShelf() { return shelf; }
    public void setShelf(String shelf) { this.shelf = shelf; }

    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }

    public String getExpiryDate() { return expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }

    public int getPickQty() { return pickQty; }
    public void setPickQty(int pickQty) { this.pickQty = pickQty; }

    public String getTemperatureClass() { return temperatureClass; }
    public void setTemperatureClass(String temperatureClass) { this.temperatureClass = temperatureClass; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/SaleOrderResponse.java', `
package com.bgroceries.mapping.dto;

import java.util.List;

public class SaleOrderResponse {
    private String refDoc;
    private String status;
    private boolean idempotentReplay;
    private String message;
    private int totalItems;
    private int totalQty;
    private List<PickListItemDto> pickList;
    private List<StockMovementDto> movements;

    public SaleOrderResponse() {}

    public String getRefDoc() { return refDoc; }
    public void setRefDoc(String refDoc) { this.refDoc = refDoc; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public boolean isIdempotentReplay() { return idempotentReplay; }
    public void setIdempotentReplay(boolean idempotentReplay) { this.idempotentReplay = idempotentReplay; }

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }

    public int getTotalItems() { return totalItems; }
    public void setTotalItems(int totalItems) { this.totalItems = totalItems; }

    public int getTotalQty() { return totalQty; }
    public void setTotalQty(int totalQty) { this.totalQty = totalQty; }

    public List<PickListItemDto> getPickList() { return pickList; }
    public void setPickList(List<PickListItemDto> pickList) { this.pickList = pickList; }

    public List<StockMovementDto> getMovements() { return movements; }
    public void setMovements(List<StockMovementDto> movements) { this.movements = movements; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/ExpiryReportItemDto.java', `
package com.bgroceries.mapping.dto;

public class ExpiryReportItemDto {
    private String productId;
    private String productName;
    private String sku;
    private String locationId;
    private String locationCode;
    private String canonicalCode;
    private String staffGuideName;
    private String zone;
    private String area; // STORE or STOCK_ROOM
    private String batchNo;
    private String expiryDate;
    private long daysRemaining;
    private String status; // EXPIRED, CRITICAL (<=7), WARNING (<=14), UPCOMING (<=30)
    private int qty;
    private String temperatureClass;

    public ExpiryReportItemDto() {}

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }

    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }

    public String getLocationId() { return locationId; }
    public void setLocationId(String locationId) { this.locationId = locationId; }

    public String getLocationCode() { return locationCode; }
    public void setLocationCode(String locationCode) { this.locationCode = locationCode; }

    public String getCanonicalCode() { return canonicalCode; }
    public void setCanonicalCode(String canonicalCode) { this.canonicalCode = canonicalCode; }

    public String getStaffGuideName() { return staffGuideName; }
    public void setStaffGuideName(String staffGuideName) { this.staffGuideName = staffGuideName; }

    public String getZone() { return zone; }
    public void setZone(String zone) { this.zone = zone; }

    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }

    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }

    public String getExpiryDate() { return expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }

    public long getDaysRemaining() { return daysRemaining; }
    public void setDaysRemaining(long daysRemaining) { this.daysRemaining = daysRemaining; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public int getQty() { return qty; }
    public void setQty(int qty) { this.qty = qty; }

    public String getTemperatureClass() { return temperatureClass; }
    public void setTemperatureClass(String temperatureClass) { this.temperatureClass = temperatureClass; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/CreateCycleCountRequest.java', `
package com.bgroceries.mapping.dto;

public class CreateCycleCountRequest {
    private String zoneCode; // Optional zone filter (e.g. GRC, DND, etc.)
    private String area; // Optional STORE or STOCK_ROOM
    private String createdBy = "Store Staff";
    private String notes;

    public CreateCycleCountRequest() {}

    public String getZoneCode() { return zoneCode; }
    public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }

    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }

    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/RecordCountRequest.java', `
package com.bgroceries.mapping.dto;

import java.util.Map;

public class RecordCountRequest {
    // Map of lineId -> countedQty
    private Map<String, Integer> counts;
    private String notes;

    public RecordCountRequest() {}

    public Map<String, Integer> getCounts() { return counts; }
    public void setCounts(Map<String, Integer> counts) { this.counts = counts; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/CycleCountLineDto.java', `
package com.bgroceries.mapping.dto;

import com.bgroceries.mapping.entity.CountLine;

public class CycleCountLineDto {
    private String id;
    private String sessionId;
    private String locationId;
    private String locationCode;
    private String canonicalCode;
    private String staffGuideName;
    private String zone;
    private String aisle;
    private String bay;
    private String shelf;
    private String productId;
    private String productName;
    private String sku;
    private String batchNo;
    private int systemQty;
    private Integer countedQty;
    private int varianceQty;
    private String status;
    private String notes;

    public CycleCountLineDto() {}

    public static CycleCountLineDto fromEntity(CountLine line) {
        if (line == null) return null;
        CycleCountLineDto dto = new CycleCountLineDto();
        dto.setId(line.getId());
        dto.setSessionId(line.getSessionId());
        if (line.getLocation() != null) {
            dto.setLocationId(line.getLocation().getId());
            dto.setLocationCode(line.getLocation().getCode());
            dto.setCanonicalCode(line.getLocation().getCanonicalCode());
            dto.setStaffGuideName(line.getLocation().getStaffGuideName());
            dto.setZone(line.getLocation().getZone());
            dto.setAisle(line.getLocation().getAisle());
            dto.setBay(line.getLocation().getBay());
            dto.setShelf(line.getLocation().getShelf());
        }
        if (line.getProduct() != null) {
            dto.setProductId(line.getProduct().getId());
            dto.setProductName(line.getProduct().getNameEn());
            dto.setSku(line.getProduct().getSku());
        }
        dto.setBatchNo(line.getBatchNo());
        dto.setSystemQty(line.getSystemQty());
        dto.setCountedQty(line.getCountedQty());
        dto.setVarianceQty(line.getVarianceQty());
        dto.setStatus(line.getStatus());
        dto.setNotes(line.getNotes());
        return dto;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }

    public String getLocationId() { return locationId; }
    public void setLocationId(String locationId) { this.locationId = locationId; }

    public String getLocationCode() { return locationCode; }
    public void setLocationCode(String locationCode) { this.locationCode = locationCode; }

    public String getCanonicalCode() { return canonicalCode; }
    public void setCanonicalCode(String canonicalCode) { this.canonicalCode = canonicalCode; }

    public String getStaffGuideName() { return staffGuideName; }
    public void setStaffGuideName(String staffGuideName) { this.staffGuideName = staffGuideName; }

    public String getZone() { return zone; }
    public void setZone(String zone) { this.zone = zone; }

    public String getAisle() { return aisle; }
    public void setAisle(String aisle) { this.aisle = aisle; }

    public String getBay() { return bay; }
    public void setBay(String bay) { this.bay = bay; }

    public String getShelf() { return shelf; }
    public void setShelf(String shelf) { this.shelf = shelf; }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }

    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }

    public String getBatchNo() { return batchNo; }
    public void setBatchNo(String batchNo) { this.batchNo = batchNo; }

    public int getSystemQty() { return systemQty; }
    public void setSystemQty(int systemQty) { this.systemQty = systemQty; }

    public Integer getCountedQty() { return countedQty; }
    public void setCountedQty(Integer countedQty) { this.countedQty = countedQty; }

    public int getVarianceQty() { return varianceQty; }
    public void setVarianceQty(int varianceQty) { this.varianceQty = varianceQty; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/CycleCountSessionDto.java', `
package com.bgroceries.mapping.dto;

import com.bgroceries.mapping.entity.CountSession;
import java.time.LocalDateTime;
import java.util.List;

public class CycleCountSessionDto {
    private String id;
    private String sessionNo;
    private String zoneId;
    private String zoneCode;
    private String status;
    private String createdBy;
    private String approvedBy;
    private String notes;
    private int totalLines;
    private int countedLines;
    private int discrepancyLines;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private LocalDateTime approvedAt;
    private List<CycleCountLineDto> lines;

    public CycleCountSessionDto() {}

    public static CycleCountSessionDto fromEntity(CountSession s) {
        if (s == null) return null;
        CycleCountSessionDto dto = new CycleCountSessionDto();
        dto.setId(s.getId());
        dto.setSessionNo(s.getSessionNo());
        dto.setZoneId(s.getZoneId());
        dto.setZoneCode(s.getZoneCode());
        dto.setStatus(s.getStatus());
        dto.setCreatedBy(s.getCreatedBy());
        dto.setApprovedBy(s.getApprovedBy());
        dto.setNotes(s.getNotes());
        dto.setTotalLines(s.getTotalLines());
        dto.setCountedLines(s.getCountedLines());
        dto.setDiscrepancyLines(s.getDiscrepancyLines());
        dto.setCreatedAt(s.getCreatedAt());
        dto.setUpdatedAt(s.getUpdatedAt());
        dto.setApprovedAt(s.getApprovedAt());
        return dto;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getSessionNo() { return sessionNo; }
    public void setSessionNo(String sessionNo) { this.sessionNo = sessionNo; }

    public String getZoneId() { return zoneId; }
    public void setZoneId(String zoneId) { this.zoneId = zoneId; }

    public String getZoneCode() { return zoneCode; }
    public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }

    public String getApprovedBy() { return approvedBy; }
    public void setApprovedBy(String approvedBy) { this.approvedBy = approvedBy; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public int getTotalLines() { return totalLines; }
    public void setTotalLines(int totalLines) { this.totalLines = totalLines; }

    public int getCountedLines() { return countedLines; }
    public void setCountedLines(int countedLines) { this.countedLines = countedLines; }

    public int getDiscrepancyLines() { return discrepancyLines; }
    public void setDiscrepancyLines(int discrepancyLines) { this.discrepancyLines = discrepancyLines; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public LocalDateTime getApprovedAt() { return approvedAt; }
    public void setApprovedAt(LocalDateTime approvedAt) { this.approvedAt = approvedAt; }

    public List<CycleCountLineDto> getLines() { return lines; }
    public void setLines(List<CycleCountLineDto> lines) { this.lines = lines; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/DashboardMetricsDto.java', `
package com.bgroceries.mapping.dto;

public class DashboardMetricsDto {
    private int totalLocations;
    private int occupiedLocations;
    private double locationsOccupiedPct;
    private int emptySlotsCount;
    private int productsWithoutLocationCount;
    private int belowMinSlotsCount;
    private int expiringSoonCount;
    private int expiring7Days;
    private int expiring14Days;
    private int expiring30Days;
    private int openReplenishTasksCount;
    private int openCycleCountSessionsCount;

    public DashboardMetricsDto() {}

    public int getTotalLocations() { return totalLocations; }
    public void setTotalLocations(int totalLocations) { this.totalLocations = totalLocations; }

    public int getOccupiedLocations() { return occupiedLocations; }
    public void setOccupiedLocations(int occupiedLocations) { this.occupiedLocations = occupiedLocations; }

    public double getLocationsOccupiedPct() { return locationsOccupiedPct; }
    public void setLocationsOccupiedPct(double locationsOccupiedPct) { this.locationsOccupiedPct = locationsOccupiedPct; }

    public int getEmptySlotsCount() { return emptySlotsCount; }
    public void setEmptySlotsCount(int emptySlotsCount) { this.emptySlotsCount = emptySlotsCount; }

    public int getProductsWithoutLocationCount() { return productsWithoutLocationCount; }
    public void setProductsWithoutLocationCount(int productsWithoutLocationCount) { this.productsWithoutLocationCount = productsWithoutLocationCount; }

    public int getBelowMinSlotsCount() { return belowMinSlotsCount; }
    public void setBelowMinSlotsCount(int belowMinSlotsCount) { this.belowMinSlotsCount = belowMinSlotsCount; }

    public int getExpiringSoonCount() { return expiringSoonCount; }
    public void setExpiringSoonCount(int expiringSoonCount) { this.expiringSoonCount = expiringSoonCount; }

    public int getExpiring7Days() { return expiring7Days; }
    public void setExpiring7Days(int expiring7Days) { this.expiring7Days = expiring7Days; }

    public int getExpiring14Days() { return expiring14Days; }
    public void setExpiring14Days(int expiring14Days) { this.expiring14Days = expiring14Days; }

    public int getExpiring30Days() { return expiring30Days; }
    public void setExpiring30Days(int expiring30Days) { this.expiring30Days = expiring30Days; }

    public int getOpenReplenishTasksCount() { return openReplenishTasksCount; }
    public void setOpenReplenishTasksCount(int openReplenishTasksCount) { this.openReplenishTasksCount = openReplenishTasksCount; }

    public int getOpenCycleCountSessionsCount() { return openCycleCountSessionsCount; }
    public void setOpenCycleCountSessionsCount(int openCycleCountSessionsCount) { this.openCycleCountSessionsCount = openCycleCountSessionsCount; }
}
`);

console.log('Phase 4 DTOs written.');
