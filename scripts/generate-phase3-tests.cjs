const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '../../Mapping-Backend');

function writeFile(relPath, content) {
  const fullPath = path.join(backendRoot, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.trim() + '\n', 'utf8');
  console.log('Wrote:', relPath);
}

// 1. CanonicalCodeServiceTest.java
writeFile('src/test/java/com/bgroceries/mapping/service/CanonicalCodeServiceTest.java', `
package com.bgroceries.mapping.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;

class CanonicalCodeServiceTest {

    private CanonicalCodeService service;

    @BeforeEach
    void setUp() {
        service = new CanonicalCodeService();
        ReflectionTestUtils.setField(service, "storePrefix", "BG01");
        ReflectionTestUtils.setField(service, "patternTemplate", "BG01-{zone}-{fixture}-{face}-B{bay}-{level}{pos}");
        ReflectionTestUtils.setField(service, "regexPattern", "^BG01-[A-Z]{2,4}-[A-Z0-9]+-[A-Z]-B\\\\d{2}-[A-Z](-P\\\\d{2})?$");
    }

    @Test
    void testBuildCanonicalCodeWithoutPosition() {
        String code = service.buildCanonicalCode("GRC", "G01", "A", 2, "C", null);
        assertEquals("BG01-GRC-G01-A-B02-C", code);
        assertTrue(service.validateCanonicalCode(code));
    }

    @Test
    void testBuildCanonicalCodeWithPosition() {
        String code = service.buildCanonicalCode("BEV", "CH01", "B", 5, "B", 3);
        assertEquals("BG01-BEV-CH01-B-B05-B-P03", code);
        assertTrue(service.validateCanonicalCode(code));
    }

    @Test
    void testCleanZoneHandlesSpecialCases() {
        assertEquals("DND", service.cleanZone("D&D"));
        assertEquals("DND", service.cleanZone("DD"));
        assertEquals("SR", service.cleanZone("SR-WAREHOUSE"));
        assertEquals("PRO", service.cleanZone("PRO"));
        assertEquals("HBC", service.cleanZone("hbc"));
        assertThrows(IllegalArgumentException.class, () -> service.cleanZone("A"));
    }

    @Test
    void testFormatLevelStartsFromBottomAUpward() {
        assertEquals("A", service.formatLevel("1"));
        assertEquals("B", service.formatLevel("2"));
        assertEquals("C", service.formatLevel("S03"));
        assertEquals("D", service.formatLevel("s4"));
        assertEquals("E", service.formatLevel("E"));
    }

    @Test
    void testBuildStaffGuideName() {
        String guide = service.buildStaffGuideName("GRC", "G01", "A", 2, "C", null);
        assertEquals("GRC • G01 Face A Bay 02 Shelf C", guide);

        String guideWithPos = service.buildStaffGuideName("BEV", "CH01", "B", 5, "B", 3);
        assertEquals("BEV • CH01 Face B Bay 05 Shelf B Pos 03", guideWithPos);
    }
}
`);

// 2. LocationAliasServiceTest.java
writeFile('src/test/java/com/bgroceries/mapping/service/LocationAliasServiceTest.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.ResolvedLocationDto;
import com.bgroceries.mapping.entity.LocationAlias;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.repository.FixtureRepository;
import com.bgroceries.mapping.repository.LocationAliasRepository;
import com.bgroceries.mapping.repository.LocationCodeRepository;
import com.bgroceries.mapping.repository.StockOnHandRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Collections;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LocationAliasServiceTest {

    @Mock
    private LocationAliasRepository aliasRepository;
    @Mock
    private LocationCodeRepository locationCodeRepository;
    @Mock
    private FixtureRepository fixtureRepository;
    @Mock
    private StockOnHandRepository stockOnHandRepository;

    private LocationAliasService service;

    @BeforeEach
    void setUp() {
        service = new LocationAliasService(aliasRepository, locationCodeRepository, fixtureRepository, stockOnHandRepository);
    }

    @Test
    void testResolveByAlias() {
        LocationAlias alias = new LocationAlias("a-1", "loc-1", "R1-G1-S1", "OLD_APP");
        LocationCode loc = new LocationCode();
        loc.setId("loc-1");
        loc.setCode("BG01-SR-R01-A-B01-A");
        loc.setCanonicalCode("BG01-SR-R01-A-B01-A");

        when(aliasRepository.findByAliasCodeIgnoreCase("R1-G1-S1")).thenReturn(Optional.of(alias));
        when(locationCodeRepository.findById("loc-1")).thenReturn(Optional.of(loc));
        when(aliasRepository.findByLocationId("loc-1")).thenReturn(Collections.singletonList(alias));
        when(stockOnHandRepository.findByLocationId("loc-1")).thenReturn(Collections.emptyList());

        ResolvedLocationDto resolved = service.resolveCode("R1-G1-S1");

        assertNotNull(resolved);
        assertEquals("BG01-SR-R01-A-B01-A", resolved.getCanonicalCode());
        assertEquals("OLD_APP", resolved.getMatchedScheme());
        assertEquals("R1-G1-S1", resolved.getMatchedCode());
    }

    @Test
    void testResolveUnknownThrows() {
        when(aliasRepository.findByAliasCodeIgnoreCase("UNKNOWN-CODE")).thenReturn(Optional.empty());
        when(locationCodeRepository.findByCanonicalCodeIgnoreCase("UNKNOWN-CODE")).thenReturn(Optional.empty());
        when(locationCodeRepository.findByCodeIgnoreCase("UNKNOWN-CODE")).thenReturn(Optional.empty());
        when(locationCodeRepository.findByFullCode("UNKNOWN-CODE")).thenReturn(Optional.empty());
        when(locationCodeRepository.findByBarcode("UNKNOWN-CODE")).thenReturn(Collections.emptyList());

        assertThrows(IllegalArgumentException.class, () -> service.resolveCode("UNKNOWN-CODE"));
    }
}
`);

// 3. LocationImportServiceTest.java
writeFile('src/test/java/com/bgroceries/mapping/service/LocationImportServiceTest.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.DryRunImportResult;
import com.bgroceries.mapping.dto.ImportLocationRowDto;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.entity.Zone;
import com.bgroceries.mapping.repository.LocationAliasRepository;
import com.bgroceries.mapping.repository.LocationCodeRepository;
import com.bgroceries.mapping.repository.ZoneRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LocationImportServiceTest {

    @Mock
    private LocationCodeRepository locationCodeRepository;
    @Mock
    private LocationAliasRepository aliasRepository;
    @Mock
    private ZoneRepository zoneRepository;

    private CanonicalCodeService canonicalCodeService;
    private LocationImportService service;

    @BeforeEach
    void setUp() {
        canonicalCodeService = new CanonicalCodeService();
        ReflectionTestUtils.setField(canonicalCodeService, "storePrefix", "BG01");
        ReflectionTestUtils.setField(canonicalCodeService, "patternTemplate", "BG01-{zone}-{fixture}-{face}-B{bay}-{level}{pos}");
        ReflectionTestUtils.setField(canonicalCodeService, "regexPattern", "^BG01-[A-Z]{2,4}-[A-Z0-9]+-[A-Z]-B\\\\d{2}-[A-Z](-P\\\\d{2})?$");

        service = new LocationImportService(locationCodeRepository, aliasRepository, zoneRepository, canonicalCodeService);

        Zone grcZone = new Zone("z-grc", "STORE", 1, "GRC", "Grocery", "គ្រឿងទេស", "AMBIENT");
        when(zoneRepository.findAll()).thenReturn(Collections.singletonList(grcZone));
    }

    @Test
    void testDryRunDetectsFormulaErrors() {
        ImportLocationRowDto row = new ImportLocationRowDto();
        row.setZone("GRC");
        row.setFixture("#REF!");
        row.setBay("1");
        row.setLevel("A");

        DryRunImportResult res = service.dryRun(Collections.singletonList(row));

        assertFalse(res.isCanConfirm());
        assertEquals(1, res.getErrorRowsCount());
        assertTrue(row.getErrors().stream().anyMatch(e -> e.contains("#REF!")));
    }

    @Test
    void testDryRunRejectsUnknownZone() {
        ImportLocationRowDto row = new ImportLocationRowDto();
        row.setZone("XYZ");
        row.setFixture("G01");
        row.setBay("1");
        row.setLevel("A");

        DryRunImportResult res = service.dryRun(Collections.singletonList(row));

        assertFalse(res.isCanConfirm());
        assertTrue(row.getErrors().stream().anyMatch(e -> e.contains("Unknown zone")));
    }

    @Test
    void testDryRunRejectsIllegalCharactersInZone() {
        ImportLocationRowDto row = new ImportLocationRowDto();
        row.setZone("BAD_ZONE!");
        row.setFixture("G01");
        row.setBay("1");
        row.setLevel("A");

        DryRunImportResult res = service.dryRun(Collections.singletonList(row));

        assertFalse(res.isCanConfirm());
        assertTrue(row.getErrors().stream().anyMatch(e -> e.contains("Illegal characters in zone")));
    }

    @Test
    void testDryRunRejectsDuplicateInDbWithoutUpserting() {
        LocationCode existing = new LocationCode();
        existing.setId("loc-ex");
        existing.setCode("BG01-GRC-G01-A-B01-A");
        existing.setCanonicalCode("BG01-GRC-G01-A-B01-A");

        when(locationCodeRepository.findAll()).thenReturn(Collections.singletonList(existing));

        ImportLocationRowDto row = new ImportLocationRowDto();
        row.setZone("GRC");
        row.setFixture("G01");
        row.setFace("A");
        row.setBay("1");
        row.setLevel("A");

        DryRunImportResult res = service.dryRun(Collections.singletonList(row));

        assertFalse(res.isCanConfirm());
        assertEquals(1, res.getDuplicateCount());
        assertTrue(row.getErrors().stream().anyMatch(e -> e.contains("Duplicate code rejected")));
    }

    @Test
    void testDryRunAcceptsValidRow() {
        when(locationCodeRepository.findAll()).thenReturn(Collections.emptyList());
        when(aliasRepository.findAll()).thenReturn(Collections.emptyList());

        ImportLocationRowDto row = new ImportLocationRowDto();
        row.setZone("GRC");
        row.setFixture("G01");
        row.setFace("A");
        row.setBay("1");
        row.setLevel("A");

        DryRunImportResult res = service.dryRun(Collections.singletonList(row));

        assertTrue(res.isCanConfirm());
        assertEquals(1, res.getValidRowsCount());
        assertEquals(0, res.getErrorRowsCount());
        assertEquals("BG01-GRC-G01-A-B01-A", row.getCanonicalCode());
        assertEquals("GRC • G01 Face A Bay 01 Shelf A", row.getStaffGuideName());
    }
}
`);

console.log('Unit tests written successfully.');
