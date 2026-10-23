const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '../../Mapping-Backend');

function writeFile(relPath, content) {
  const fullPath = path.join(backendRoot, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.trim() + '\n', 'utf8');
  console.log('Wrote test:', relPath);
}

// 1. Hardened StockSaleServiceTest.java
writeFile('src/test/java/com/bgroceries/mapping/service/StockSaleServiceTest.java', `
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
import org.springframework.dao.DataIntegrityViolationException;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class StockSaleServiceTest {

    @Mock
    private StockMovementRepository stockMovementRepository;

    @Mock
    private StockOnHandRepository stockOnHandRepository;

    @Mock
    private LocationCodeRepository locationCodeRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private SaleIdempotencyLockRepository saleIdempotencyLockRepository;

    @InjectMocks
    private StockSaleService stockSaleService;

    private Product milk;
    private LocationCode shelfA;
    private LocationCode shelfB;

    @BeforeEach
    void setUp() {
        milk = new Product();
        milk.setId("prod-milk-1");
        milk.setSku("MILK-001");
        milk.setNameEn("Fresh Whole Milk 1L");
        milk.setTemperatureClass("CHILLED");

        shelfA = new LocationCode();
        shelfA.setId("loc-shelf-a");
        shelfA.setCode("GRC-01-A");
        shelfA.setCanonicalCode("BG01-GRC-GOND-A-B01-A");
        shelfA.setArea("STORE");
        shelfA.setWalkingSequence(10);

        shelfB = new LocationCode();
        shelfB.setId("loc-shelf-b");
        shelfB.setCode("GRC-01-B");
        shelfB.setCanonicalCode("BG01-GRC-GOND-A-B01-B");
        shelfB.setArea("STORE");
        shelfB.setWalkingSequence(20);
    }

    @Test
    void testSaleFefoOldestExpiryPickedFirst() {
        StockOnHand batch1 = new StockOnHand();
        batch1.setId("soh-1");
        batch1.setProduct(milk);
        batch1.setLocation(shelfA);
        batch1.setQty(5);
        batch1.setBatchNo("BATCH-MAR");
        batch1.setExpiryDate("2026-03-01");

        StockOnHand batch2 = new StockOnHand();
        batch2.setId("soh-2");
        batch2.setProduct(milk);
        batch2.setLocation(shelfB);
        batch2.setQty(10);
        batch2.setBatchNo("BATCH-MAY");
        batch2.setExpiryDate("2026-05-01");

        when(stockMovementRepository.findByRefDocAndType("ORDER-101", "SALE")).thenReturn(Collections.emptyList());
        when(productRepository.findBySku("MILK-001")).thenReturn(Optional.of(milk));
        when(stockOnHandRepository.findByProductId("prod-milk-1")).thenReturn(Arrays.asList(batch2, batch1));

        when(stockOnHandRepository.findForUpdateByProductAndLocationAndBatch("prod-milk-1", "loc-shelf-a", "BATCH-MAR"))
                .thenReturn(Optional.of(batch1));
        when(stockOnHandRepository.findForUpdateByProductAndLocationAndBatch("prod-milk-1", "loc-shelf-b", "BATCH-MAY"))
                .thenReturn(Optional.of(batch2));

        when(stockMovementRepository.save(any(StockMovement.class))).thenAnswer(invocation -> invocation.getArgument(0));

        SaleStockRequest req = new SaleStockRequest();
        req.setRefDoc("ORDER-101");
        SaleOrderItemDto item = new SaleOrderItemDto();
        item.setSku("MILK-001");
        item.setQty(7);
        req.setItems(Collections.singletonList(item));

        SaleOrderResponse res = stockSaleService.processSale(req);

        assertNotNull(res);
        assertFalse(res.isIdempotentReplay());
        assertEquals("COMPLETED", res.getStatus());
        assertEquals(7, res.getTotalQty());

        assertEquals(2, res.getPickList().size());
        assertEquals("BATCH-MAR", res.getPickList().get(0).getBatchNo());
        assertEquals(5, res.getPickList().get(0).getPickQty());

        assertEquals("BATCH-MAY", res.getPickList().get(1).getBatchNo());
        assertEquals(2, res.getPickList().get(1).getPickQty());

        assertEquals(0, batch1.getQty());
        assertEquals(8, batch2.getQty());
    }

    @Test
    void testSaleIdempotencyReplayDoesNotDoubleDeduct() {
        StockMovement existingMovement = new StockMovement();
        existingMovement.setId("mv-existing");
        existingMovement.setRefDoc("ORDER-REPEAT");
        existingMovement.setType("SALE");
        existingMovement.setQty(3);
        existingMovement.setProduct(milk);
        existingMovement.setFromLocation(shelfA);

        when(stockMovementRepository.findByRefDocAndType("ORDER-REPEAT", "SALE"))
                .thenReturn(Collections.singletonList(existingMovement));

        SaleStockRequest req = new SaleStockRequest();
        req.setRefDoc("ORDER-REPEAT");
        SaleOrderItemDto item = new SaleOrderItemDto();
        item.setSku("MILK-001");
        item.setQty(3);
        req.setItems(Collections.singletonList(item));

        SaleOrderResponse res = stockSaleService.processSale(req);

        assertNotNull(res);
        assertTrue(res.isIdempotentReplay());
        assertEquals("COMPLETED", res.getStatus());
        assertEquals(3, res.getTotalQty());
        verify(stockOnHandRepository, never()).save(any());
    }

    @Test
    void testSaleRejectsInsufficientStockAndPreventsNegativeStock() {
        StockOnHand batch1 = new StockOnHand();
        batch1.setId("soh-1");
        batch1.setProduct(milk);
        batch1.setLocation(shelfA);
        batch1.setQty(2); // Only 2 in stock
        batch1.setBatchNo("BATCH-MAR");
        batch1.setExpiryDate("2026-03-01");

        when(stockMovementRepository.findByRefDocAndType("ORDER-DEFICIT", "SALE")).thenReturn(Collections.emptyList());
        when(productRepository.findBySku("MILK-001")).thenReturn(Optional.of(milk));
        when(stockOnHandRepository.findByProductId("prod-milk-1")).thenReturn(Collections.singletonList(batch1));

        SaleStockRequest req = new SaleStockRequest();
        req.setRefDoc("ORDER-DEFICIT");
        SaleOrderItemDto item = new SaleOrderItemDto();
        item.setSku("MILK-001");
        item.setQty(10); // Requests 10
        req.setItems(Collections.singletonList(item));

        // Must reject and never allow negative stock
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> stockSaleService.processSale(req));
        assertTrue(ex.getMessage().contains("Insufficient shelf stock"));
        assertEquals(2, batch1.getQty()); // Stock uncorrupted
    }

    @Test
    void testSaleConcurrentIdempotencyLockReplaysWhenClaimFails() {
        StockMovement existingMovement = new StockMovement();
        existingMovement.setId("mv-concurrent");
        existingMovement.setRefDoc("ORDER-RACE");
        existingMovement.setType("SALE");
        existingMovement.setQty(4);
        existingMovement.setProduct(milk);
        existingMovement.setFromLocation(shelfA);

        // 1st check returns empty (simulating concurrent race)
        when(stockMovementRepository.findByRefDocAndType("ORDER-RACE", "SALE"))
                .thenReturn(Collections.emptyList())
                .thenReturn(Collections.singletonList(existingMovement)); // 2nd check after lock exception returns movement

        // Idempotency lock throws DataIntegrityViolationException (another instance just inserted it)
        when(saleIdempotencyLockRepository.saveAndFlush(any()))
                .thenThrow(new DataIntegrityViolationException("Duplicate key violation"));

        SaleStockRequest req = new SaleStockRequest();
        req.setRefDoc("ORDER-RACE");
        SaleOrderItemDto item = new SaleOrderItemDto();
        item.setSku("MILK-001");
        item.setQty(4);
        req.setItems(Collections.singletonList(item));

        SaleOrderResponse res = stockSaleService.processSale(req);

        assertNotNull(res);
        assertTrue(res.isIdempotentReplay());
        assertEquals(4, res.getTotalQty());
    }
}
`);

// 2. Hardened CycleCountServiceTest.java
writeFile('src/test/java/com/bgroceries/mapping/service/CycleCountServiceTest.java', `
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

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class CycleCountServiceTest {

    @Mock
    private CountSessionRepository countSessionRepository;

    @Mock
    private CountLineRepository countLineRepository;

    @Mock
    private LocationCodeRepository locationCodeRepository;

    @Mock
    private StockOnHandRepository stockOnHandRepository;

    @Mock
    private StockMovementRepository stockMovementRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private PlanogramAssignmentRepository planogramAssignmentRepository;

    @InjectMocks
    private CycleCountService cycleCountService;

    private LocationCode loc;
    private Product prod;

    @BeforeEach
    void setUp() {
        loc = new LocationCode();
        loc.setId("loc-1");
        loc.setCode("GRC-01-A");
        loc.setZone("GRC");

        prod = new Product();
        prod.setId("prod-1");
        prod.setSku("COKE-330");
        prod.setNameEn("Coca Cola 330ml");
    }

    @Test
    void testRecordCountsAndManagerApprovalCreatesAdjustMovements() {
        CountSession session = new CountSession();
        session.setId("cs-test-1");
        session.setSessionNo("CC-20261015-001");
        session.setStatus("COUNTING");

        CountLine line = new CountLine();
        line.setId("cl-1");
        line.setSessionId("cs-test-1");
        line.setLocation(loc);
        line.setProduct(prod);
        line.setSystemQty(10);
        line.setBatchNo("B123");

        when(countSessionRepository.findById("cs-test-1")).thenReturn(Optional.of(session));
        when(countLineRepository.findBySessionId("cs-test-1")).thenReturn(Collections.singletonList(line));
        when(countLineRepository.findBySessionIdWithLocationAndProduct("cs-test-1")).thenReturn(Collections.singletonList(line));

        RecordCountRequest recReq = new RecordCountRequest();
        recReq.setCounts(Collections.singletonMap("cl-1", 12));

        cycleCountService.recordCounts("cs-test-1", recReq);

        assertEquals(12, line.getCountedQty());
        assertEquals(2, line.getVarianceQty());
        assertEquals("DISCREPANCY", line.getStatus());

        StockOnHand existingSoh = new StockOnHand();
        existingSoh.setProduct(prod);
        existingSoh.setLocation(loc);
        existingSoh.setBatchNo("B123");
        existingSoh.setQty(10);

        when(stockOnHandRepository.findForUpdateByProductAndLocationAndBatch("prod-1", "loc-1", "B123"))
                .thenReturn(Optional.of(existingSoh));

        CycleCountSessionDto approvedDto = cycleCountService.approveSession("cs-test-1", "Manager Dave", "Variance verified");

        assertEquals("APPROVED", approvedDto.getStatus());
        assertEquals("Manager Dave", approvedDto.getApprovedBy());

        verify(stockMovementRepository).save(argThat(m ->
                "ADJUST".equals(m.getType()) &&
                m.getQty() == 2 &&
                m.getToLocation() != null &&
                m.getRefDoc().equals("CC-20261015-001")
        ));

        assertEquals(12, existingSoh.getQty());
    }

    @Test
    void testRecordCountsRejectsNegativeCountedQuantity() {
        CountSession session = new CountSession();
        session.setId("cs-neg");
        session.setStatus("COUNTING");

        CountLine line = new CountLine();
        line.setId("cl-neg");
        line.setSessionId("cs-neg");
        line.setLocation(loc);
        line.setProduct(prod);
        line.setSystemQty(5);

        when(countSessionRepository.findById("cs-neg")).thenReturn(Optional.of(session));
        when(countLineRepository.findBySessionId("cs-neg")).thenReturn(Collections.singletonList(line));

        RecordCountRequest recReq = new RecordCountRequest();
        recReq.setCounts(Collections.singletonMap("cl-neg", -3)); // Negative input!

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                cycleCountService.recordCounts("cs-neg", recReq));
        assertTrue(ex.getMessage().contains("cannot be negative"));
    }

    @Test
    void testCannotModifyAlreadyApprovedSession() {
        CountSession session = new CountSession();
        session.setId("cs-approved");
        session.setStatus("APPROVED");

        when(countSessionRepository.findById("cs-approved")).thenReturn(Optional.of(session));

        RecordCountRequest recReq = new RecordCountRequest();
        recReq.setCounts(Collections.singletonMap("cl-1", 10));

        assertThrows(IllegalStateException.class, () ->
                cycleCountService.recordCounts("cs-approved", recReq));

        assertThrows(IllegalStateException.class, () ->
                cycleCountService.startCounting("cs-approved"));

        assertThrows(IllegalStateException.class, () ->
                cycleCountService.submitForReview("cs-approved"));

        assertThrows(IllegalStateException.class, () ->
                cycleCountService.approveSession("cs-approved", "Mgr", ""));

        assertThrows(IllegalStateException.class, () ->
                cycleCountService.deleteSession("cs-approved"));
    }
}
`);

// 3. ExpiryReportServiceTest.java
writeFile('src/test/java/com/bgroceries/mapping/service/ExpiryReportServiceTest.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.ExpiryReportItemDto;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.entity.Product;
import com.bgroceries.mapping.entity.StockOnHand;
import com.bgroceries.mapping.repository.StockOnHandRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class ExpiryReportServiceTest {

    @Mock
    private StockOnHandRepository stockOnHandRepository;

    @InjectMocks
    private ExpiryReportService expiryReportService;

    private Product prodA;
    private Product prodB;
    private LocationCode loc;

    @BeforeEach
    void setUp() {
        prodA = new Product();
        prodA.setId("p1");
        prodA.setSku("YOG-01");
        prodA.setNameEn("Greek Yogurt");
        prodA.setTemperatureClass("CHILLED");

        prodB = new Product();
        prodB.setId("p2");
        prodB.setSku("APPLE-01");
        prodB.setNameEn("Fuji Apples");
        prodB.setTemperatureClass("CHILLED");

        loc = new LocationCode();
        loc.setId("loc-1");
        loc.setCode("CHILL-01-A");
        loc.setArea("STORE");
    }

    @Test
    void testExpiryReportFiltersCorrectlyByThresholds() {
        LocalDate today = LocalDate.now();

        // Expired 2 days ago
        StockOnHand sExpired = new StockOnHand();
        sExpired.setProduct(prodA);
        sExpired.setLocation(loc);
        sExpired.setQty(5);
        sExpired.setBatchNo("B-EXP");
        sExpired.setExpiryDate(today.minusDays(2).toString());

        // Expiring in 4 days (CRITICAL <= 7)
        StockOnHand sCritical = new StockOnHand();
        sCritical.setProduct(prodA);
        sCritical.setLocation(loc);
        sCritical.setQty(10);
        sCritical.setBatchNo("B-CRIT");
        sCritical.setExpiryDate(today.plusDays(4).toString());

        // Expiring in 10 days (WARNING <= 14)
        StockOnHand sWarning = new StockOnHand();
        sWarning.setProduct(prodB);
        sWarning.setLocation(loc);
        sWarning.setQty(15);
        sWarning.setBatchNo("B-WARN");
        sWarning.setExpiryDate(today.plusDays(10).toString());

        // Expiring in 25 days (UPCOMING <= 30)
        StockOnHand sUpcoming = new StockOnHand();
        sUpcoming.setProduct(prodB);
        sUpcoming.setLocation(loc);
        sUpcoming.setQty(20);
        sUpcoming.setBatchNo("B-UP");
        sUpcoming.setExpiryDate(today.plusDays(25).toString());

        // Expiring in 60 days (Should be excluded for days=30)
        StockOnHand sFar = new StockOnHand();
        sFar.setProduct(prodB);
        sFar.setLocation(loc);
        sFar.setQty(30);
        sFar.setBatchNo("B-FAR");
        sFar.setExpiryDate(today.plusDays(60).toString());

        when(stockOnHandRepository.findAll())
                .thenReturn(Arrays.asList(sUpcoming, sFar, sExpired, sCritical, sWarning));

        // Test <= 7 days limit: only expired and critical
        List<ExpiryReportItemDto> report7 = expiryReportService.getExpiryReport(7);
        assertEquals(2, report7.size());
        assertEquals("EXPIRED", report7.get(0).getStatus());
        assertEquals("CRITICAL", report7.get(1).getStatus());

        // Test <= 30 days limit: expired, critical, warning, upcoming (excludes 60d)
        List<ExpiryReportItemDto> report30 = expiryReportService.getExpiryReport(30);
        assertEquals(4, report30.size());
        // Verify sorted by daysRemaining ascending
        assertTrue(report30.get(0).getDaysRemaining() < report30.get(1).getDaysRemaining());
        assertTrue(report30.get(1).getDaysRemaining() < report30.get(2).getDaysRemaining());
        assertTrue(report30.get(2).getDaysRemaining() < report30.get(3).getDaysRemaining());
    }
}
`);

// 4. DashboardMetricsServiceTest.java
writeFile('src/test/java/com/bgroceries/mapping/service/DashboardMetricsServiceTest.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.DashboardMetricsDto;
import com.bgroceries.mapping.dto.ExpiryReportItemDto;
import com.bgroceries.mapping.entity.*;
import com.bgroceries.mapping.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class DashboardMetricsServiceTest {

    @Mock
    private LocationCodeRepository locationCodeRepository;

    @Mock
    private StockOnHandRepository stockOnHandRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private PlanogramAssignmentRepository planogramAssignmentRepository;

    @Mock
    private ReplenishmentTaskRepository replenishmentTaskRepository;

    @Mock
    private CountSessionRepository countSessionRepository;

    @Mock
    private ExpiryReportService expiryReportService;

    @InjectMocks
    private DashboardMetricsService dashboardMetricsService;

    @Test
    void testMetricsCalculation() {
        when(locationCodeRepository.count()).thenReturn(100L);

        LocationCode loc1 = new LocationCode();
        loc1.setId("loc-1");
        StockOnHand s1 = new StockOnHand();
        s1.setLocation(loc1);
        s1.setQty(10);

        when(stockOnHandRepository.findAll()).thenReturn(Collections.singletonList(s1));
        when(planogramAssignmentRepository.findProductIdsWithoutStoreAssignment(any()))
                .thenReturn(Arrays.asList("p-unmapped-1", "p-unmapped-2"));

        // Store stock sums mock
        List<Object[]> sumList = new ArrayList<>();
        sumList.add(new Object[]{"prod-1", "loc-1", 3L}); // current qty is 3
        when(stockOnHandRepository.sumStoreQtyGroupedByProductAndLocation()).thenReturn(sumList);

        // Planogram assignment mock: min_qty = 5, current = 3 -> below min!
        Product prod1 = new Product();
        prod1.setId("prod-1");
        PlanogramAssignment pa1 = new PlanogramAssignment();
        pa1.setProduct(prod1);
        pa1.setLocation(loc1);
        pa1.setMinQty(5);
        when(planogramAssignmentRepository.findAllActiveStoreAssignments(any()))
                .thenReturn(Collections.singletonList(pa1));

        // Expiry report mock
        ExpiryReportItemDto expItem = new ExpiryReportItemDto();
        expItem.setDaysRemaining(5); // <= 7d
        when(expiryReportService.getExpiryReport(30)).thenReturn(Collections.singletonList(expItem));

        when(replenishmentTaskRepository.findByStatusOrderByCreatedAtDesc(ReplenishmentStatus.OPEN))
                .thenReturn(Collections.emptyList());
        when(replenishmentTaskRepository.findByStatusOrderByCreatedAtDesc(ReplenishmentStatus.IN_PROGRESS))
                .thenReturn(Collections.emptyList());

        when(countSessionRepository.findByStatus("DRAFT")).thenReturn(Collections.emptyList());
        when(countSessionRepository.findByStatus("COUNTING")).thenReturn(Collections.emptyList());
        when(countSessionRepository.findByStatus("REVIEW")).thenReturn(Collections.emptyList());

        DashboardMetricsDto dto = dashboardMetricsService.getMetrics();

        assertNotNull(dto);
        assertEquals(100, dto.getTotalLocations());
        assertEquals(1, dto.getOccupiedLocations());
        assertEquals(1.0, dto.getLocationsOccupiedPct());
        assertEquals(99, dto.getEmptySlotsCount());
        assertEquals(2, dto.getProductsWithoutLocationCount());
        assertEquals(1, dto.getBelowMinSlotsCount());
        assertEquals(1, dto.getExpiring7Days());
    }
}
`);

console.log('Senior unit tests written.');
