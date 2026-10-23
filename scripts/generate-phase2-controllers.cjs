const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping');

function writeFile(relPath, content) {
  const fullPath = path.join(backendRoot, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.trim() + '\n', 'utf8');
  console.log('Wrote', fullPath);
}

// 1. ReplenishmentController.java
writeFile('controller/ReplenishmentController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.entity.ReplenishmentStatus;
import com.bgroceries.mapping.service.ReplenishmentService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/api/replenish", "/api/admin/replenish"})
public class ReplenishmentController {

    private final ReplenishmentService replenishmentService;

    public ReplenishmentController(ReplenishmentService replenishmentService) {
        this.replenishmentService = replenishmentService;
    }

    /**
     * GET /api/replenish/suggestions
     * Slots where shelf qty < min_qty and stock room has stock,
     * with suggested quantity (up to max_qty) and source rack ordered by oldest expiry first.
     */
    @GetMapping("/suggestions")
    public ResponseEntity<ApiResponse<List<ReplenishSuggestionDto>>> getSuggestions() {
        List<ReplenishSuggestionDto> list = replenishmentService.getSuggestions();
        return ResponseEntity.ok(ApiResponse.ok(list));
    }

    /**
     * GET /api/replenish/tasks
     */
    @GetMapping("/tasks")
    public ResponseEntity<ApiResponse<List<ReplenishmentTaskDto>>> getTasks(
            @RequestParam(value = "status", required = false) ReplenishmentStatus status,
            @RequestParam(value = "assignedTo", required = false) String assignedTo,
            @RequestParam(value = "productId", required = false) String productId,
            @RequestParam(value = "shelfLocId", required = false) String shelfLocId) {
        List<ReplenishmentTaskDto> tasks = replenishmentService.getTasks(status, assignedTo, productId, shelfLocId);
        return ResponseEntity.ok(ApiResponse.ok(tasks));
    }

    /**
     * POST /api/replenish/tasks
     */
    @PostMapping("/tasks")
    public ResponseEntity<ApiResponse<ReplenishmentTaskDto>> createTask(@Valid @RequestBody CreateReplenishTaskRequest req) {
        try {
            ReplenishmentTaskDto dto = replenishmentService.createTask(req);
            return ResponseEntity.ok(ApiResponse.ok("Replenishment task created", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/replenish/tasks/{id}/assign
     */
    @PostMapping("/tasks/{id}/assign")
    public ResponseEntity<ApiResponse<ReplenishmentTaskDto>> assignTask(
            @PathVariable("id") String id,
            @RequestParam("assignedTo") String assignedTo) {
        try {
            ReplenishmentTaskDto dto = replenishmentService.assignTask(id, assignedTo);
            return ResponseEntity.ok(ApiResponse.ok("Task assigned successfully", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/replenish/tasks/{id}/start
     */
    @PostMapping("/tasks/{id}/start")
    public ResponseEntity<ApiResponse<ReplenishmentTaskDto>> startTask(
            @PathVariable("id") String id,
            @RequestParam(value = "operator", defaultValue = "Stock Staff") String operator) {
        try {
            ReplenishmentTaskDto dto = replenishmentService.startTask(id, operator);
            return ResponseEntity.ok(ApiResponse.ok("Task started", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/replenish/tasks/{id}/scan-source
     * Confirms that the stock-room rack barcode/QR was physically scanned.
     */
    @PostMapping("/tasks/{id}/scan-source")
    public ResponseEntity<ApiResponse<ReplenishmentTaskDto>> scanSource(
            @PathVariable("id") String id,
            @Valid @RequestBody ScanConfirmationRequest req) {
        try {
            ReplenishmentTaskDto dto = replenishmentService.scanSourceRack(id, req.getScannedCode());
            return ResponseEntity.ok(ApiResponse.ok("Stock-room rack scan confirmed", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/replenish/tasks/{id}/scan-shelf
     * Confirms that the target shelf label barcode/QR was physically scanned.
     */
    @PostMapping("/tasks/{id}/scan-shelf")
    public ResponseEntity<ApiResponse<ReplenishmentTaskDto>> scanShelf(
            @PathVariable("id") String id,
            @Valid @RequestBody ScanConfirmationRequest req) {
        try {
            ReplenishmentTaskDto dto = replenishmentService.scanShelfLabel(id, req.getScannedCode());
            return ResponseEntity.ok(ApiResponse.ok("Shelf label scan confirmed", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * POST /api/replenish/tasks/{id}/complete
     * Completes task and executes REPLENISH movement.
     * Enforces that BOTH source rack AND shelf label have been scanned.
     */
    @PostMapping("/tasks/{id}/complete")
    public ResponseEntity<ApiResponse<ReplenishmentTaskDto>> completeTask(
            @PathVariable("id") String id,
            @RequestBody(required = false) CompleteReplenishTaskRequest req) {
        try {
            ReplenishmentTaskDto dto = replenishmentService.completeTask(id, req);
            return ResponseEntity.ok(ApiResponse.ok("Replenishment task completed successfully", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(ApiResponse.error("Failed to complete task: " + e.getMessage()));
        }
    }

    /**
     * POST /api/replenish/tasks/{id}/cancel
     */
    @PostMapping("/tasks/{id}/cancel")
    public ResponseEntity<ApiResponse<ReplenishmentTaskDto>> cancelTask(
            @PathVariable("id") String id,
            @RequestParam(value = "reason", defaultValue = "Cancelled by user") String reason) {
        try {
            ReplenishmentTaskDto dto = replenishmentService.cancelTask(id, reason);
            return ResponseEntity.ok(ApiResponse.ok("Task cancelled", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }
}
`);

// 2. PlanogramController.java
writeFile('controller/PlanogramController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.entity.Product;
import com.bgroceries.mapping.service.PlanogramAssignmentService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/api/planogram", "/api/admin/planogram"})
public class PlanogramController {

    private final PlanogramAssignmentService planogramAssignmentService;

    public PlanogramController(PlanogramAssignmentService planogramAssignmentService) {
        this.planogramAssignmentService = planogramAssignmentService;
    }

    /**
     * GET /api/planogram/assignments?locationId=&productId=&activeOnly=
     */
    @GetMapping("/assignments")
    public ResponseEntity<ApiResponse<List<PlanogramAssignmentDto>>> getAssignments(
            @RequestParam(value = "locationId", required = false) String locationId,
            @RequestParam(value = "productId", required = false) String productId,
            @RequestParam(value = "activeOnly", defaultValue = "false") boolean activeOnly) {
        List<PlanogramAssignmentDto> list = planogramAssignmentService.getAssignments(locationId, productId, activeOnly);
        return ResponseEntity.ok(ApiResponse.ok(list));
    }

    /**
     * POST /api/planogram/assignments
     * Blocks overlapping validity for the same product and location.
     */
    @PostMapping("/assignments")
    public ResponseEntity<ApiResponse<PlanogramAssignmentDto>> createAssignment(
            @Valid @RequestBody CreatePlanogramAssignmentRequest req) {
        try {
            PlanogramAssignmentDto dto = planogramAssignmentService.createAssignment(req);
            return ResponseEntity.ok(ApiResponse.ok("Planogram assignment created", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * PUT /api/planogram/assignments/{id}
     */
    @PutMapping("/assignments/{id}")
    public ResponseEntity<ApiResponse<PlanogramAssignmentDto>> updateAssignment(
            @PathVariable("id") String id,
            @Valid @RequestBody UpdatePlanogramAssignmentRequest req) {
        try {
            PlanogramAssignmentDto dto = planogramAssignmentService.updateAssignment(id, req);
            return ResponseEntity.ok(ApiResponse.ok("Planogram assignment updated", dto));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * DELETE /api/planogram/assignments/{id}
     */
    @DeleteMapping("/assignments/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteAssignment(@PathVariable("id") String id) {
        try {
            planogramAssignmentService.deleteAssignment(id);
            return ResponseEntity.ok(ApiResponse.ok("Planogram assignment deleted", null));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    /**
     * GET /api/planogram/grid?zone=&aisle=
     * Returns visual grid of bays x levels for manager editor.
     */
    @GetMapping("/grid")
    public ResponseEntity<ApiResponse<PlanogramGridDto>> getGrid(
            @RequestParam(value = "zone", required = false) String zone,
            @RequestParam(value = "aisle", required = false) String aisle) {
        PlanogramGridDto grid = planogramAssignmentService.getGrid(zone, aisle);
        return ResponseEntity.ok(ApiResponse.ok(grid));
    }

    /**
     * GET /api/planogram/reports/unassigned-products
     * Products without a location assignment.
     */
    @GetMapping("/reports/unassigned-products")
    public ResponseEntity<ApiResponse<List<Product>>> getUnassignedProducts() {
        List<Product> products = planogramAssignmentService.getUnassignedProducts();
        return ResponseEntity.ok(ApiResponse.ok(products));
    }

    /**
     * GET /api/planogram/reports/empty-locations
     * Store locations with no products assigned.
     */
    @GetMapping("/reports/empty-locations")
    public ResponseEntity<ApiResponse<List<LocationCode>>> getEmptyLocations() {
        List<LocationCode> locations = planogramAssignmentService.getEmptyLocations();
        return ResponseEntity.ok(ApiResponse.ok(locations));
    }
}
`);

console.log('Finished writing Phase 2 controllers');
