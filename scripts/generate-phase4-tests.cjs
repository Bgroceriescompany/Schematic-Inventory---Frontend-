const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '../../Mapping-Backend');

function writeFile(relPath, content) {
  const fullPath = path.join(backendRoot, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.trim() + '\n', 'utf8');
  console.log('Wrote test:', relPath);
}

// 1. StockSaleServiceTest.java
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
        // Shelf A has stock expiring 2026-03-01 (older)
        StockOnHand batch1 = new StockOnHand();
        batch1.setId("soh-1");
        batch1.setProduct(milk);
        batch1.setLocation(shelfA);
        batch1.setQty(5);
        batch1.setBatchNo("BATCH-MAR");
        batch1.setExpiryDate("2026-03-01");

        // Shelf B has stock expiring 2026-05-01 (newer)
        StockOnHand batch2 = new StockOnHand();
        batch2.setId("soh-2");
        batch2.setProduct(milk);
        batch2.setLocation(shelfB);
        batch2.setQty(10);
        batch2.setBatchNo("BATCH-MAY");
        batch2.setExpiryDate("2026-05-01");

        when(stockMovementRepository.findByRefDocAndType("ORDER-101", "SALE")).thenReturn(Collections.emptyList());
        when(productRepository.findBySku("MILK-001")).thenReturn(Optional.of(milk));
        when(stockOnHandRepository.findByProductId("prod-milk-1")).thenReturn(Arrays.asList(batch2, batch1)); // returned unsorted

        when(stockMovementRepository.save(any(StockMovement.class))).thenAnswer(invocation -> invocation.getArgument(0));

        SaleStockRequest req = new SaleStockRequest();
        req.setRefDoc("ORDER-101");
        SaleOrderItemDto item = new SaleOrderItemDto();
        item.setSku("MILK-001");
        item.setQty(7); // Needs all 5 from batch1 (March) + 2 from batch2 (May)
        req.setItems(Collections.singletonList(item));

        SaleOrderResponse res = stockSaleService.processSale(req);

        assertNotNull(res);
        assertFalse(res.isIdempotentReplay());
        assertEquals("COMPLETED", res.getStatus());
        assertEquals(7, res.getTotalQty());

        // First pick MUST be from the older batch (BATCH-MAR)
        assertEquals(2, res.getPickList().size());
        assertEquals("BATCH-MAR", res.getPickList().get(0).getBatchNo());
        assertEquals(5, res.getPickList().get(0).getPickQty());

        // Second pick MUST be from the newer batch (BATCH-MAY)
        assertEquals("BATCH-MAY", res.getPickList().get(1).getBatchNo());
        assertEquals(2, res.getPickList().get(1).getPickQty());

        // Stock levels deducted properly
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
        // Verify no new movements saved or stock updated
        verify(stockOnHandRepository, never()).save(any());
    }
}
`);

// 2. CycleCountServiceTest.java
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

        // 1. Record Count: counted 12 (system was 10, variance +2)
        RecordCountRequest recReq = new RecordCountRequest();
        recReq.setCounts(Collections.singletonMap("cl-1", 12));

        cycleCountService.recordCounts("cs-test-1", recReq);

        assertEquals(12, line.getCountedQty());
        assertEquals(2, line.getVarianceQty());
        assertEquals("DISCREPANCY", line.getStatus());

        // 2. Manager Approval: creates ADJUST movement
        StockOnHand existingSoh = new StockOnHand();
        existingSoh.setProduct(prod);
        existingSoh.setLocation(loc);
        existingSoh.setBatchNo("B123");
        existingSoh.setQty(10);

        when(stockOnHandRepository.findByProductAndLocationAndBatch("prod-1", "loc-1", "B123"))
                .thenReturn(Optional.of(existingSoh));

        CycleCountSessionDto approvedDto = cycleCountService.approveSession("cs-test-1", "Manager Dave", "Variance verified");

        assertEquals("APPROVED", approvedDto.getStatus());
        assertEquals("Manager Dave", approvedDto.getApprovedBy());

        // Verify ADJUST movement was created with variance qty 2
        verify(stockMovementRepository).save(argThat(m ->
                "ADJUST".equals(m.getType()) &&
                m.getQty() == 2 &&
                m.getToLocation() != null && // positive adjustment into location
                m.getRefDoc().equals("CC-20261015-001")
        ));

        // Verify StockOnHand was updated to counted qty 12
        assertEquals(12, existingSoh.getQty());
    }
}
`);

// 3. ReceivingPutAwayServiceTest.java
writeFile('src/test/java/com/bgroceries/mapping/service/ReceivingPutAwayServiceTest.java', `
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
public class ReceivingPutAwayServiceTest {

    @Mock
    private StockMovementService stockMovementService;

    @Mock
    private StockOnHandRepository stockOnHandRepository;

    @Mock
    private LocationCodeRepository locationCodeRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private PlanogramAssignmentRepository planogramAssignmentRepository;

    @InjectMocks
    private ReceivingPutAwayService receivingPutAwayService;

    private LocationCode stagingLoc;
    private Product chilledYogurt;

    @BeforeEach
    void setUp() {
        stagingLoc = new LocationCode();
        stagingLoc.setId("loc-staging-rcv");
        stagingLoc.setCode("RECEIVING-STAGE");
        stagingLoc.setArea("STOCK_ROOM");

        chilledYogurt = new Product();
        chilledYogurt.setId("prod-yogurt");
        chilledYogurt.setSku("YOG-01");
        chilledYogurt.setNameEn("Greek Yogurt 500g");
        chilledYogurt.setTemperatureClass("CHILLED");
        chilledYogurt.setStockRoomLocationCode("SR-CHILL-01");
    }

    @Test
    void testReceiveIntoStagingCallsStockMovementService() {
        when(locationCodeRepository.findById("loc-staging-rcv")).thenReturn(Optional.of(stagingLoc));

        StockMovement mockMovement = new StockMovement();
        mockMovement.setId("mv-rcv-1");
        mockMovement.setProduct(chilledYogurt);
        mockMovement.setToLocation(stagingLoc);
        mockMovement.setQty(50);
        mockMovement.setType("RECEIVE");

        when(stockMovementService.receive(any(ReceiveStockRequest.class))).thenReturn(mockMovement);

        ReceiveStagingRequest req = new ReceiveStagingRequest();
        req.setProductId("prod-yogurt");
        req.setQty(50);
        req.setBatchNo("BATCH-YOG-2026");
        req.setExpiryDate("2026-11-01");

        StockMovementDto result = receivingPutAwayService.receiveIntoStaging(req);

        assertNotNull(result);
        assertEquals(50, result.getQty());
        assertEquals("RECEIVE", result.getType());
        verify(stockMovementService).receive(argThat(r ->
                "loc-staging-rcv".equals(r.getLocationId()) &&
                "prod-yogurt".equals(r.getProductId()) &&
                r.getQty() == 50
        ));
    }

    @Test
    void testPutAwaySuggestionsRanksChilledLocations() {
        when(productRepository.findById("prod-yogurt")).thenReturn(Optional.of(chilledYogurt));
        when(locationCodeRepository.findById("loc-staging-rcv")).thenReturn(Optional.of(stagingLoc));

        LocationCode chilledLoc1 = new LocationCode();
        chilledLoc1.setId("loc-chill-1");
        chilledLoc1.setCode("SR-CHILL-01");
        chilledLoc1.setArea("STOCK_ROOM");
        chilledLoc1.setTemperatureClass("CHILLED");

        LocationCode ambientLoc = new LocationCode();
        ambientLoc.setId("loc-amb-1");
        ambientLoc.setCode("SR-AMB-01");
        ambientLoc.setArea("STOCK_ROOM");
        ambientLoc.setTemperatureClass("AMBIENT");

        when(locationCodeRepository.findStockRoomLocations()).thenReturn(Arrays.asList(chilledLoc1, ambientLoc));
        when(stockOnHandRepository.findByLocationId("loc-chill-1")).thenReturn(Collections.emptyList());

        PutAwaySuggestionDto dto = receivingPutAwayService.getPutAwaySuggestions("prod-yogurt", "BATCH-YOG-2026");

        assertNotNull(dto);
        assertEquals("CHILLED", dto.getTemperatureClass());
        // Only chilled location should be suggested, not ambient
        assertEquals(1, dto.getSuggestions().size());
        assertEquals("SR-CHILL-01", dto.getSuggestions().get(0).getCode());
        assertTrue(dto.getSuggestions().get(0).isLinked());
    }
}
`);

console.log('Phase 4 Unit tests written.');
