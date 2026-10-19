const fs = require('fs');
const path = require('path');

const testDir = path.resolve(__dirname, '../../Mapping-Backend/src/test/java/com/bgroceries/mapping/service');

function writeTest(filename, content) {
  const p = path.join(testDir, filename);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content.trim() + '\n', 'utf8');
  console.log('Wrote test:', p);
}

// 1. PlanogramAssignmentServiceTest.java
writeTest('PlanogramAssignmentServiceTest.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.entity.PlanogramAssignment;
import com.bgroceries.mapping.entity.Product;
import com.bgroceries.mapping.repository.LocationCodeRepository;
import com.bgroceries.mapping.repository.PlanogramAssignmentRepository;
import com.bgroceries.mapping.repository.ProductRepository;
import com.bgroceries.mapping.repository.StockOnHandRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class PlanogramAssignmentServiceTest {

    @Mock
    private PlanogramAssignmentRepository planogramAssignmentRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private LocationCodeRepository locationCodeRepository;

    @Mock
    private StockOnHandRepository stockOnHandRepository;

    @InjectMocks
    private PlanogramAssignmentService planogramAssignmentService;

    private Product prod1;
    private Product prod2;
    private LocationCode storeLoc1;
    private LocationCode storeLoc2;
    private LocationCode stockRoomLoc;

    @BeforeEach
    void setUp() {
        prod1 = new Product("p1", "SKU-001", "Coca Cola 330ml", "Coca Cola KH");
        prod2 = new Product("p2", "SKU-002", "Pepsi 330ml", "Pepsi KH");

        storeLoc1 = new LocationCode();
        storeLoc1.setId("loc1");
        storeLoc1.setCode("BG01-BEV-A01-L-B01-S01-P01");
        storeLoc1.setArea("STORE");
        storeLoc1.setZone("BEV");
        storeLoc1.setAisle("A01");
        storeLoc1.setBay("B01");
        storeLoc1.setShelf("S01");
        storeLoc1.setPosition("P01");
        storeLoc1.setStatus("ACTIVE");

        storeLoc2 = new LocationCode();
        storeLoc2.setId("loc2");
        storeLoc2.setCode("BG01-BEV-A01-L-B01-S02-P01");
        storeLoc2.setArea("STORE");
        storeLoc2.setZone("BEV");
        storeLoc2.setAisle("A01");
        storeLoc2.setBay("B01");
        storeLoc2.setShelf("S02");
        storeLoc2.setPosition("P01");
        storeLoc2.setStatus("ACTIVE");

        stockRoomLoc = new LocationCode();
        stockRoomLoc.setId("sr1");
        stockRoomLoc.setCode("BG01-SR-R01-01-01");
        stockRoomLoc.setArea("STOCK_ROOM");
    }

    @Test
    void testCreateAssignmentSuccess() {
        when(productRepository.findById("p1")).thenReturn(Optional.of(prod1));
        when(locationCodeRepository.findById("loc1")).thenReturn(Optional.of(storeLoc1));
        when(planogramAssignmentRepository.findOverlapping(eq("loc1"), eq("p1"), any(), any(), isNull()))
                .thenReturn(List.of());

        when(planogramAssignmentRepository.save(any(PlanogramAssignment.class))).thenAnswer(i -> {
            PlanogramAssignment p = i.getArgument(0);
            p.setId("pga-1");
            return p;
        });

        CreatePlanogramAssignmentRequest req = new CreatePlanogramAssignmentRequest();
        req.setProductId("p1");
        req.setLocationId("loc1");
        req.setFacings(2);
        req.setMinQty(5);
        req.setMaxQty(24);
        req.setIsPrimary(true);

        PlanogramAssignmentDto dto = planogramAssignmentService.createAssignment(req);

        assertNotNull(dto);
        assertEquals("p1", dto.getProductId());
        assertEquals("loc1", dto.getLocationId());
        assertEquals(2, dto.getFacings());
        assertEquals(5, dto.getMinQty());
        assertEquals(24, dto.getMaxQty());
    }

    @Test
    void testRejectOverlappingAssignment() {
        when(productRepository.findById("p1")).thenReturn(Optional.of(prod1));
        when(locationCodeRepository.findById("loc1")).thenReturn(Optional.of(storeLoc1));

        PlanogramAssignment existing = new PlanogramAssignment();
        existing.setId("pga-existing");
        when(planogramAssignmentRepository.findOverlapping(eq("loc1"), eq("p1"), any(), any(), isNull()))
                .thenReturn(List.of(existing));

        CreatePlanogramAssignmentRequest req = new CreatePlanogramAssignmentRequest();
        req.setProductId("p1");
        req.setLocationId("loc1");
        req.setFacings(1);
        req.setMinQty(2);
        req.setMaxQty(10);

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> {
            planogramAssignmentService.createAssignment(req);
        });

        assertTrue(ex.getMessage().contains("Overlapping planogram assignment exists"));
    }

    @Test
    void testRejectNonStoreLocation() {
        when(productRepository.findById("p1")).thenReturn(Optional.of(prod1));
        when(locationCodeRepository.findById("sr1")).thenReturn(Optional.of(stockRoomLoc));

        CreatePlanogramAssignmentRequest req = new CreatePlanogramAssignmentRequest();
        req.setProductId("p1");
        req.setLocationId("sr1");

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> {
            planogramAssignmentService.createAssignment(req);
        });

        assertTrue(ex.getMessage().contains("Planogram assignment can only be made to STORE floor locations"));
    }

    @Test
    void testBayLevelGridAggregation() {
        when(locationCodeRepository.findAll()).thenReturn(List.of(storeLoc1, storeLoc2));

        PlanogramAssignment pa1 = new PlanogramAssignment("pga-1", storeLoc1, prod1, 2, 5, 20, true, LocalDateTime.now().minusDays(1), null);
        when(planogramAssignmentRepository.findActiveByLocation(eq("loc1"), any()))
                .thenReturn(List.of(pa1));
        when(planogramAssignmentRepository.findActiveByLocation(eq("loc2"), any()))
                .thenReturn(List.of());

        PlanogramGridDto grid = planogramAssignmentService.getGrid("BEV", "A01");

        assertNotNull(grid);
        assertTrue(grid.getBays().contains("B01"));
        assertTrue(grid.getLevels().contains("S01"));
        assertTrue(grid.getLevels().contains("S02"));
        assertTrue(grid.getSlots().containsKey("B01_S01"));
    }

    @Test
    void testReportsUnassignedAndEmpty() {
        when(planogramAssignmentRepository.findProductIdsWithoutStoreAssignment(any()))
                .thenReturn(List.of("p2"));
        when(productRepository.findAllById(List.of("p2"))).thenReturn(List.of(prod2));

        List<Product> unassigned = planogramAssignmentService.getUnassignedProducts();
        assertEquals(1, unassigned.size());
        assertEquals("p2", unassigned.get(0).getId());

        when(planogramAssignmentRepository.findStoreLocationIdsWithoutAssignment(any()))
                .thenReturn(List.of("loc2"));
        when(locationCodeRepository.findAllById(List.of("loc2"))).thenReturn(List.of(storeLoc2));

        List<LocationCode> emptyLocs = planogramAssignmentService.getEmptyLocations();
        assertEquals(1, emptyLocs.size());
        assertEquals("loc2", emptyLocs.get(0).getId());
    }
}
`);

// 2. ReplenishmentServiceTest.java
writeTest('ReplenishmentServiceTest.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.*;
import com.bgroceries.mapping.entity.*;
import com.bgroceries.mapping.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class ReplenishmentServiceTest {

    @Mock
    private ReplenishmentTaskRepository replenishmentTaskRepository;

    @Mock
    private PlanogramAssignmentRepository planogramAssignmentRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private LocationCodeRepository locationCodeRepository;

    @Mock
    private StockOnHandRepository stockOnHandRepository;

    @Mock
    private StockMovementService stockMovementService;

    @Mock
    private RefillLogRepository refillLogRepository;

    @InjectMocks
    private ReplenishmentService replenishmentService;

    private Product product;
    private LocationCode shelfLoc;
    private LocationCode stockRoomLoc1;
    private LocationCode stockRoomLoc2;
    private PlanogramAssignment assignment;

    @BeforeEach
    void setUp() {
        product = new Product("prod-1", "SKU-BEV-01", "Milk 1L", "Milk 1L KH");
        product.setTemperatureClass("CHILLED");

        shelfLoc = new LocationCode();
        shelfLoc.setId("loc-shelf");
        shelfLoc.setCode("BG01-DAIRY-A01-L-B01-S01-P01");
        shelfLoc.setArea("STORE");
        shelfLoc.setStatus("ACTIVE");

        stockRoomLoc1 = new LocationCode();
        stockRoomLoc1.setId("loc-sr-1");
        stockRoomLoc1.setCode("BG01-SR-R01-01-01");
        stockRoomLoc1.setArea("STOCK_ROOM");
        stockRoomLoc1.setStatus("ACTIVE");

        stockRoomLoc2 = new LocationCode();
        stockRoomLoc2.setId("loc-sr-2");
        stockRoomLoc2.setCode("BG01-SR-R02-01-01");
        stockRoomLoc2.setArea("STOCK_ROOM");
        stockRoomLoc2.setStatus("ACTIVE");

        assignment = new PlanogramAssignment("pga-1", shelfLoc, product, 2, 5, 20, true, LocalDateTime.now().minusDays(5), null);
    }

    @Test
    void testGetSuggestionsFefoOrdering() {
        when(planogramAssignmentRepository.findAllActiveStoreAssignments(any()))
                .thenReturn(List.of(assignment));

        // Shelf has 2 units (min is 5, max is 20 -> deficit 18 needed)
        StockOnHand shelfSoh = new StockOnHand("soh-shelf", product, shelfLoc, null, null, 2);
        when(stockOnHandRepository.findByProductAndLocation("prod-1", "loc-shelf"))
                .thenReturn(List.of(shelfSoh));

        // Stock room has 2 batches: batchB expires in 2026-11, batchA expires earlier in 2026-10
        StockOnHand srBatchB = new StockOnHand("soh-sr-2", product, stockRoomLoc2, "BATCH-B", "2026-11-20", 30);
        StockOnHand srBatchA = new StockOnHand("soh-sr-1", product, stockRoomLoc1, "BATCH-A", "2026-10-25", 15);

        when(stockOnHandRepository.findByProductId("prod-1"))
                .thenReturn(List.of(srBatchB, srBatchA));

        List<ReplenishSuggestionDto> suggestions = replenishmentService.getSuggestions();

        assertNotNull(suggestions);
        assertEquals(1, suggestions.size());
        ReplenishSuggestionDto sug = suggestions.get(0);
        assertEquals(2, sug.getCurrentShelfQty());
        assertEquals(5, sug.getMinQty());
        assertEquals(20, sug.getMaxQty());
        assertEquals(18, sug.getSuggestedQty()); // up to max_qty (20 - 2 = 18)
        assertEquals("loc-sr-1", sug.getSourceLocationId()); // Oldest expiry batch (2026-10-25) chosen first!
        assertEquals("BATCH-A", sug.getBatchNo());
        assertEquals("2026-10-25", sug.getExpiryDate());
    }

    @Test
    void testCreateTaskAndStart() {
        when(productRepository.findById("prod-1")).thenReturn(Optional.of(product));
        when(locationCodeRepository.findById("loc-shelf")).thenReturn(Optional.of(shelfLoc));
        when(locationCodeRepository.findById("loc-sr-1")).thenReturn(Optional.of(stockRoomLoc1));

        when(replenishmentTaskRepository.save(any(ReplenishmentTask.class))).thenAnswer(i -> {
            ReplenishmentTask t = i.getArgument(0);
            t.setId("task-001");
            return t;
        });

        CreateReplenishTaskRequest req = new CreateReplenishTaskRequest();
        req.setProductId("prod-1");
        req.setShelfLocationId("loc-shelf");
        req.setSourceLocationId("loc-sr-1");
        req.setSuggestedQty(10);
        req.setRequestedQty(10);

        ReplenishmentTaskDto taskDto = replenishmentService.createTask(req);
        assertNotNull(taskDto);
        assertEquals("OPEN", taskDto.getStatus());

        // Start task
        ReplenishmentTask task = new ReplenishmentTask();
        task.setId("task-001");
        task.setProduct(product);
        task.setShelfLocation(shelfLoc);
        task.setSourceLocation(stockRoomLoc1);
        task.setStatus(ReplenishmentStatus.OPEN);

        when(replenishmentTaskRepository.findById("task-001")).thenReturn(Optional.of(task));

        ReplenishmentTaskDto startedDto = replenishmentService.startTask("task-001", "Sokheng Staff");
        assertEquals("IN_PROGRESS", startedDto.getStatus());
        assertEquals("Sokheng Staff", startedDto.getAssignedTo());
    }

    @Test
    void testCompleteTaskRequiresBothScans() {
        ReplenishmentTask task = new ReplenishmentTask();
        task.setId("task-002");
        task.setProduct(product);
        task.setShelfLocation(shelfLoc);
        task.setSourceLocation(stockRoomLoc1);
        task.setStatus(ReplenishmentStatus.IN_PROGRESS);
        task.setSourceRackScanned(true); // rack scanned
        task.setShelfLabelScanned(false); // shelf NOT yet scanned

        when(replenishmentTaskRepository.findById("task-002")).thenReturn(Optional.of(task));

        // Attempt completion with shelf unscanned -> MUST FAIL
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> {
            replenishmentService.completeTask("task-002", null);
        });

        assertTrue(ex.getMessage().contains("Both stock-room rack AND shelf label must be scanned"));
    }

    @Test
    void testCompleteTaskSuccessWhenBothScanned() {
        ReplenishmentTask task = new ReplenishmentTask();
        task.setId("task-003");
        task.setProduct(product);
        task.setShelfLocation(shelfLoc);
        task.setSourceLocation(stockRoomLoc1);
        task.setRequestedQty(15);
        task.setStatus(ReplenishmentStatus.IN_PROGRESS);
        task.setSourceRackScanned(true);
        task.setShelfLabelScanned(true);

        when(replenishmentTaskRepository.findById("task-003")).thenReturn(Optional.of(task));

        StockMovement mov = new StockMovement();
        mov.setId("mov-rep-1");
        mov.setType("REPLENISH");
        when(stockMovementService.transfer(any(TransferStockRequest.class))).thenReturn(mov);
        when(replenishmentTaskRepository.save(any(ReplenishmentTask.class))).thenAnswer(i -> i.getArgument(0));

        CompleteReplenishTaskRequest compReq = new CompleteReplenishTaskRequest();
        compReq.setConfirmedQty(15);
        compReq.setOperator("Sokheng");

        ReplenishmentTaskDto doneDto = replenishmentService.completeTask("task-003", compReq);

        assertNotNull(doneDto);
        assertEquals("DONE", doneDto.getStatus());
        assertEquals(15, doneDto.getConfirmedQty());
        assertEquals("mov-rep-1", doneDto.getMovementId());

        // Verify movement transfer was called with REPLENISH reason
        verify(stockMovementService).transfer(argThat(r -> 
            r.getType().equals("REPLENISH") && r.getQty() == 15 && r.getFromLocationId().equals("loc-sr-1")
        ));
    }
}
`);
console.log('Finished writing updated test files');
