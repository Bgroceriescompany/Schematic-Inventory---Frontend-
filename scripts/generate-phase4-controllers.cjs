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
// 1. ReceivingController.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/controller/ReceivingController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.service.ReceivingPutAwayService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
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
     * Suggest free stock-room locations matching temperature class and capacity.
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
     * Complete put-away into the selected stock-room rack.
     */
    @PostMapping("/confirm-put-away")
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

// ==========================================
// 2. SaleIntegrationController.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/controller/SaleIntegrationController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.service.StockSaleService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping({"/api/stock/sale", "/api/integration/sale"})
public class SaleIntegrationController {

    private final StockSaleService stockSaleService;

    public SaleIntegrationController(StockSaleService stockSaleService) {
        this.stockSaleService = stockSaleService;
    }

    /**
     * POST /api/stock/sale
     * Idempotent by ref_doc.
     * Deducts stock from shelf locations using oldest-expiry-first (FEFO)
     * and generates a pick list ordered by walking path sequence.
     */
    @PostMapping
    public ResponseEntity<ApiResponse<SaleOrderResponse>> processSale(@RequestBody SaleStockRequest req) {
        try {
            SaleOrderResponse response = stockSaleService.processSale(req);
            return ResponseEntity.ok(ApiResponse.ok("Sale processed successfully", response));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }
}
`);

// ==========================================
// 3. ExpiryReportController.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/controller/ExpiryReportController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.ApiResponse;
import com.bgroceries.mapping.dto.ExpiryReportItemDto;
import com.bgroceries.mapping.service.ExpiryReportService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/api/stock/expiry-report", "/api/reports/expiry"})
public class ExpiryReportController {

    private final ExpiryReportService expiryReportService;

    public ExpiryReportController(ExpiryReportService expiryReportService) {
        this.expiryReportService = expiryReportService;
    }

    /**
     * GET /api/stock/expiry-report?days=7/14/30
     */
    @GetMapping
    public ResponseEntity<ApiResponse<List<ExpiryReportItemDto>>> getExpiryReport(
            @RequestParam(value = "days", defaultValue = "30") Integer days) {
        List<ExpiryReportItemDto> items = expiryReportService.getExpiryReport(days);
        return ResponseEntity.ok(ApiResponse.ok(items));
    }
}
`);

// ==========================================
// 4. CycleCountController.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/controller/CycleCountController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.service.CycleCountService;
import org.springframework.http.ResponseEntity;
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
     * List all cycle count sessions.
     */
    @GetMapping
    public ResponseEntity<ApiResponse<List<CycleCountSessionDto>>> listSessions() {
        return ResponseEntity.ok(ApiResponse.ok(cycleCountService.listSessions()));
    }

    /**
     * GET /api/cycle-counts/{id}
     * Get session details with count lines.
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
    public ResponseEntity<ApiResponse<CycleCountSessionDto>> startCounting(@PathVariable("id") String id) {
        try {
            return ResponseEntity.ok(ApiResponse.ok("Counting started", cycleCountService.startCounting(id)));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/cycle-counts/{id}/record
     * Record counted quantities.
     */
    @PostMapping("/{id}/record")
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
    public ResponseEntity<ApiResponse<CycleCountSessionDto>> submitForReview(@PathVariable("id") String id) {
        try {
            return ResponseEntity.ok(ApiResponse.ok("Session submitted for review", cycleCountService.submitForReview(id)));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/cycle-counts/{id}/approve
     * Manager approval: creates ADJUST movements with variance reasons.
     */
    @PostMapping("/{id}/approve")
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
     */
    @DeleteMapping("/{id}")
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

// ==========================================
// 5. DashboardMetricsController.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/controller/DashboardMetricsController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.ApiResponse;
import com.bgroceries.mapping.dto.DashboardMetricsDto;
import com.bgroceries.mapping.service.DashboardMetricsService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping({"/api/stock/dashboard-metrics", "/api/dashboard/metrics"})
public class DashboardMetricsController {

    private final DashboardMetricsService dashboardMetricsService;

    public DashboardMetricsController(DashboardMetricsService dashboardMetricsService) {
        this.dashboardMetricsService = dashboardMetricsService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<DashboardMetricsDto>> getMetrics() {
        return ResponseEntity.ok(ApiResponse.ok(dashboardMetricsService.getMetrics()));
    }
}
`);

console.log('Phase 4 Controllers updated.');
