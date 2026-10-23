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
// 1. CanonicalCodeService.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/service/CanonicalCodeService.java', `
package com.bgroceries.mapping.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.regex.Pattern;

@Service
public class CanonicalCodeService {

    @Value("\${app.location.canonical.store-prefix:BG01}")
    private String storePrefix;

    @Value("\${app.location.canonical.pattern:BG01-{zone}-{fixture}-{face}-B{bay}-{level}{pos}}")
    private String patternTemplate;

    @Value("\${app.location.canonical.regex:^BG01-[A-Z]{2,4}-[A-Z0-9]+-[A-Z]-B\\\\d{2}-[A-Z](-P\\\\d{2})?$}")
    private String regexPattern;

    private static final Pattern CANONICAL_REGEX = Pattern.compile("^BG01-[A-Z]{2,4}-[A-Z0-9]+-[A-Z]-B\\\\d{2}-[A-Z](-P\\\\d{2})?$");

    public String getStorePrefix() { return storePrefix; }
    public String getPatternTemplate() { return patternTemplate; }
    public String getRegexPattern() { return regexPattern; }

    public String cleanZone(String rawZone) {
        if (rawZone == null || rawZone.trim().isEmpty()) {
            throw new IllegalArgumentException("Zone cannot be empty");
        }
        String clean = rawZone.replaceAll("[^A-Za-z0-9]", "").toUpperCase();
        if (clean.equals("DD") || clean.equals("DND")) return "DND";
        if (clean.equals("SRWAREHOUSE") || clean.equals("WAREHOUSE") || clean.equals("SR")) return "SR";
        if (clean.length() > 4) clean = clean.substring(0, 4);
        if (clean.length() < 2) {
            throw new IllegalArgumentException("Zone must be between 2 and 4 uppercase letters, got: " + rawZone);
        }
        return clean;
    }

    public String cleanFixture(String rawFixture) {
        if (rawFixture == null || rawFixture.trim().isEmpty()) {
            return "G01";
        }
        String clean = rawFixture.replaceAll("[^A-Za-z0-9]", "").toUpperCase();
        return clean.isEmpty() ? "G01" : clean;
    }

    public String cleanFace(String rawFace) {
        if (rawFace == null || rawFace.trim().isEmpty()) {
            return "A";
        }
        String clean = rawFace.replaceAll("[^A-Za-z]", "").toUpperCase();
        return clean.isEmpty() ? "A" : clean.substring(0, 1);
    }

    public String formatBay(int bay) {
        return String.format("%02d", Math.max(1, bay));
    }

    public String formatLevel(String rawLevel) {
        if (rawLevel == null || rawLevel.trim().isEmpty()) {
            return "A";
        }
        String trimmed = rawLevel.trim().toUpperCase();
        // If it's already a single letter
        if (trimmed.matches("^[A-Z]$")) {
            return trimmed;
        }
        // If it's numeric or like S01, S1, S2
        String digits = trimmed.replaceAll("[^0-9]", "");
        if (!digits.isEmpty()) {
            int num = Integer.parseInt(digits);
            if (num >= 1 && num <= 26) {
                return String.valueOf((char) ('A' + num - 1));
            }
        }
        return "A";
    }

    public String formatPosition(Integer pos) {
        if (pos == null || pos <= 0) {
            return "";
        }
        return "-P" + String.format("%02d", pos);
    }

    public String buildCanonicalCode(String zone, String fixture, String face, int bay, String level, Integer pos) {
        String z = cleanZone(zone);
        String fix = cleanFixture(fixture);
        String fc = cleanFace(face);
        String b = formatBay(bay);
        String lvl = formatLevel(level);
        String p = formatPosition(pos);

        return String.format("%s-%s-%s-%s-B%s-%s%s", storePrefix, z, fix, fc, b, lvl, p);
    }

    public String buildStaffGuideName(String zone, String fixture, String face, int bay, String level, Integer pos) {
        String z = cleanZone(zone);
        String fix = cleanFixture(fixture);
        String fc = cleanFace(face);
        String b = formatBay(bay);
        String lvl = formatLevel(level);
        String pStr = (pos != null && pos > 0) ? (" Pos " + String.format("%02d", pos)) : "";

        return String.format("%s • %s Face %s Bay %s Shelf %s%s", z, fix, fc, b, lvl, pStr);
    }

    public String buildWorkbookAlias(String zone, String fixture, String face, int bay, String level) {
        String z = cleanZone(zone);
        String fix = cleanFixture(fixture);
        String fc = cleanFace(face);
        String b = formatBay(bay);
        String lvl = formatLevel(level);

        return String.format("%s-%s-%s-B%s-%s", z, fix, fc, b, lvl);
    }

    public boolean validateCanonicalCode(String code) {
        if (code == null) return false;
        return Pattern.compile(regexPattern).matcher(code.trim()).matches();
    }
}
`);

// ==========================================
// 2. LocationAliasService.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/service/LocationAliasService.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.FixtureDto;
import com.bgroceries.mapping.dto.LocationAliasDto;
import com.bgroceries.mapping.dto.ResolvedLocationDto;
import com.bgroceries.mapping.dto.StockOnHandDto;
import com.bgroceries.mapping.entity.Fixture;
import com.bgroceries.mapping.entity.LocationAlias;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.repository.FixtureRepository;
import com.bgroceries.mapping.repository.LocationAliasRepository;
import com.bgroceries.mapping.repository.LocationCodeRepository;
import com.bgroceries.mapping.repository.StockOnHandRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class LocationAliasService {

    private final LocationAliasRepository aliasRepository;
    private final LocationCodeRepository locationCodeRepository;
    private final FixtureRepository fixtureRepository;
    private final StockOnHandRepository stockOnHandRepository;

    public LocationAliasService(LocationAliasRepository aliasRepository,
                                LocationCodeRepository locationCodeRepository,
                                FixtureRepository fixtureRepository,
                                StockOnHandRepository stockOnHandRepository) {
        this.aliasRepository = aliasRepository;
        this.locationCodeRepository = locationCodeRepository;
        this.fixtureRepository = fixtureRepository;
        this.stockOnHandRepository = stockOnHandRepository;
    }

    @Transactional(readOnly = true)
    public ResolvedLocationDto resolveCode(String code) {
        if (code == null || code.trim().isEmpty()) {
            throw new IllegalArgumentException("Location code cannot be empty");
        }
        String trimmed = code.trim();
        LocationCode location = null;
        String matchedScheme = "UNKNOWN";
        String matchedCode = trimmed;

        // 1. Try finding in location_alias
        Optional<LocationAlias> aliasOpt = aliasRepository.findByAliasCodeIgnoreCase(trimmed);
        if (aliasOpt.isPresent()) {
            LocationAlias alias = aliasOpt.get();
            location = locationCodeRepository.findById(alias.getLocationId()).orElse(null);
            matchedScheme = alias.getScheme();
            matchedCode = alias.getAliasCode();
        }

        // 2. If not found in alias, search location_codes directly
        if (location == null) {
            Optional<LocationCode> locOpt = locationCodeRepository.findByCanonicalCodeIgnoreCase(trimmed);
            if (locOpt.isPresent()) {
                location = locOpt.get();
                matchedScheme = "CANONICAL";
            } else {
                locOpt = locationCodeRepository.findByCodeIgnoreCase(trimmed);
                if (locOpt.isPresent()) {
                    location = locOpt.get();
                    matchedScheme = "OLD_APP";
                } else {
                    locOpt = locationCodeRepository.findByFullCode(trimmed);
                    if (locOpt.isPresent()) {
                        location = locOpt.get();
                        matchedScheme = "WORKBOOK";
                    } else {
                        List<LocationCode> byBc = locationCodeRepository.findByBarcode(trimmed);
                        if (!byBc.isEmpty()) {
                            location = byBc.get(0);
                            matchedScheme = "BARCODE";
                        }
                    }
                }
            }
        }

        if (location == null) {
            throw new IllegalArgumentException("Unknown location or alias code: '" + trimmed + "'");
        }

        ResolvedLocationDto result = new ResolvedLocationDto();
        result.setLocation(location);
        result.setCanonicalCode(location.getCanonicalCode() != null ? location.getCanonicalCode() : location.getCode());
        result.setStaffGuideName(location.getStaffGuideName());
        result.setMatchedCode(matchedCode);
        result.setMatchedScheme(matchedScheme);

        // Fetch aliases
        List<LocationAlias> aliases = aliasRepository.findByLocationId(location.getId());
        result.setAliases(aliases.stream().map(LocationAliasDto::fromEntity).collect(Collectors.toList()));

        // Fetch fixture if available
        if (location.getFixtureId() != null) {
            fixtureRepository.findById(location.getFixtureId())
                    .ifPresent(f -> result.setFixture(FixtureDto.fromEntity(f)));
        }

        // Fetch stock on hand
        List<StockOnHandDto> stocks = stockOnHandRepository.findByLocationId(location.getId())
                .stream().map(StockOnHandDto::fromEntity).collect(Collectors.toList());
        result.setStockOnHand(stocks);

        return result;
    }

    @Transactional
    public LocationAliasDto registerAlias(String locationId, String aliasCode, String scheme) {
        if (aliasCode == null || aliasCode.trim().isEmpty()) {
            throw new IllegalArgumentException("Alias code cannot be empty");
        }
        String cleanAlias = aliasCode.trim();
        if (aliasRepository.existsByAliasCodeIgnoreCase(cleanAlias)) {
            throw new IllegalArgumentException("Alias code already exists: " + cleanAlias);
        }
        if (!locationCodeRepository.existsById(locationId)) {
            throw new IllegalArgumentException("Location not found with id: " + locationId);
        }

        LocationAlias alias = new LocationAlias(
                "alias-" + UUID.randomUUID().toString().substring(0, 8),
                locationId,
                cleanAlias,
                scheme != null ? scheme.toUpperCase() : "CUSTOM"
        );
        return LocationAliasDto.fromEntity(aliasRepository.save(alias));
    }

    @Transactional(readOnly = true)
    public List<LocationAliasDto> getAliasesForLocation(String locationId) {
        return aliasRepository.findByLocationId(locationId)
                .stream().map(LocationAliasDto::fromEntity).collect(Collectors.toList());
    }
}
`);

// ==========================================
// 3. FixtureService.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/service/FixtureService.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.FixtureDto;
import com.bgroceries.mapping.dto.GenerateLocationsRequest;
import com.bgroceries.mapping.entity.Fixture;
import com.bgroceries.mapping.entity.LocationAlias;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.entity.Zone;
import com.bgroceries.mapping.repository.FixtureRepository;
import com.bgroceries.mapping.repository.LocationAliasRepository;
import com.bgroceries.mapping.repository.LocationCodeRepository;
import com.bgroceries.mapping.repository.ZoneRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class FixtureService {

    private final FixtureRepository fixtureRepository;
    private final LocationCodeRepository locationCodeRepository;
    private final LocationAliasRepository aliasRepository;
    private final ZoneRepository zoneRepository;
    private final CanonicalCodeService canonicalCodeService;

    public FixtureService(FixtureRepository fixtureRepository,
                          LocationCodeRepository locationCodeRepository,
                          LocationAliasRepository aliasRepository,
                          ZoneRepository zoneRepository,
                          CanonicalCodeService canonicalCodeService) {
        this.fixtureRepository = fixtureRepository;
        this.locationCodeRepository = locationCodeRepository;
        this.aliasRepository = aliasRepository;
        this.zoneRepository = zoneRepository;
        this.canonicalCodeService = canonicalCodeService;
    }

    @Transactional(readOnly = true)
    public List<FixtureDto> getAllFixtures() {
        List<Fixture> list = fixtureRepository.findAll();
        Map<String, Zone> zoneMap = zoneRepository.findAll().stream()
                .collect(Collectors.toMap(Zone::getId, z -> z, (a, b) -> a));

        return list.stream().map(f -> {
            FixtureDto dto = FixtureDto.fromEntity(f);
            if (f.getZoneId() != null && zoneMap.containsKey(f.getZoneId())) {
                Zone z = zoneMap.get(f.getZoneId());
                dto.setZoneCode(z.getCode());
                dto.setZoneName(z.getNameEn());
            }
            int locCount = locationCodeRepository.findByFixtureId(f.getId()).size();
            dto.setGeneratedLocationCount(locCount);
            return dto;
        }).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public FixtureDto getFixtureById(String id) {
        Fixture f = fixtureRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Fixture not found with id: " + id));
        FixtureDto dto = FixtureDto.fromEntity(f);
        if (f.getZoneId() != null) {
            zoneRepository.findById(f.getZoneId()).ifPresent(z -> {
                dto.setZoneCode(z.getCode());
                dto.setZoneName(z.getNameEn());
            });
        }
        dto.setGeneratedLocationCount(locationCodeRepository.findByFixtureId(f.getId()).size());
        return dto;
    }

    @Transactional
    public FixtureDto createFixture(FixtureDto dto) {
        if (dto.getFixtureCode() == null || dto.getFixtureCode().trim().isEmpty()) {
            throw new IllegalArgumentException("Fixture code cannot be empty");
        }
        String cleanCode = dto.getFixtureCode().trim().toUpperCase();
        if (fixtureRepository.existsByFixtureCodeIgnoreCase(cleanCode)) {
            throw new IllegalArgumentException("Fixture code already exists: " + cleanCode);
        }

        Fixture f = new Fixture();
        f.setId("fix-" + UUID.randomUUID().toString().substring(0, 8));
        f.setFixtureCode(cleanCode);
        f.setFixtureType(dto.getFixtureType() != null ? dto.getFixtureType().toUpperCase() : "GONDOLA");
        f.setAreaType(dto.getAreaType() != null ? dto.getAreaType() : "MAIN");
        f.setZoneId(dto.getZoneId());
        f.setModelNo(dto.getModelNo());
        f.setLengthMm(dto.getLengthMm());
        f.setDepthMm(dto.getDepthMm());
        f.setHeightMm(dto.getHeightMm());
        f.setTempMinC(dto.getTempMinC());
        f.setTempMaxC(dto.getTempMaxC());
        f.setTiers(dto.getTiers() != null ? dto.getTiers() : 1);
        f.setBays(dto.getBays() != null ? dto.getBays() : 1);
        f.setFaces(dto.getFaces() != null ? dto.getFaces().toUpperCase() : "A");
        f.setName(dto.getName());
        f.setNameKm(dto.getNameKm());
        f.setActive(true);
        f.setCreatedAt(LocalDateTime.now());
        f.setUpdatedAt(LocalDateTime.now());

        return FixtureDto.fromEntity(fixtureRepository.save(f));
    }

    @Transactional
    public FixtureDto updateFixture(String id, FixtureDto dto) {
        Fixture f = fixtureRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Fixture not found with id: " + id));

        if (dto.getFixtureCode() != null && !dto.getFixtureCode().trim().equalsIgnoreCase(f.getFixtureCode())) {
            String newCode = dto.getFixtureCode().trim().toUpperCase();
            if (fixtureRepository.existsByFixtureCodeIgnoreCase(newCode)) {
                throw new IllegalArgumentException("Fixture code already exists: " + newCode);
            }
            f.setFixtureCode(newCode);
        }

        if (dto.getFixtureType() != null) f.setFixtureType(dto.getFixtureType().toUpperCase());
        if (dto.getAreaType() != null) f.setAreaType(dto.getAreaType());
        if (dto.getZoneId() != null) f.setZoneId(dto.getZoneId());
        if (dto.getModelNo() != null) f.setModelNo(dto.getModelNo());
        if (dto.getLengthMm() != null) f.setLengthMm(dto.getLengthMm());
        if (dto.getDepthMm() != null) f.setDepthMm(dto.getDepthMm());
        if (dto.getHeightMm() != null) f.setHeightMm(dto.getHeightMm());
        f.setTempMinC(dto.getTempMinC());
        f.setTempMaxC(dto.getTempMaxC());
        if (dto.getTiers() != null) f.setTiers(dto.getTiers());
        if (dto.getBays() != null) f.setBays(dto.getBays());
        if (dto.getFaces() != null) f.setFaces(dto.getFaces().toUpperCase());
        if (dto.getName() != null) f.setName(dto.getName());
        if (dto.getNameKm() != null) f.setNameKm(dto.getNameKm());
        f.setActive(dto.isActive());
        f.setUpdatedAt(LocalDateTime.now());

        return FixtureDto.fromEntity(fixtureRepository.save(f));
    }

    @Transactional
    public void deleteFixture(String id) {
        if (!fixtureRepository.existsById(id)) {
            throw new IllegalArgumentException("Fixture not found with id: " + id);
        }
        fixtureRepository.deleteById(id);
    }

    @Transactional
    public List<LocationCode> generateLocations(String fixtureId, GenerateLocationsRequest req) {
        Fixture fixture = fixtureRepository.findById(fixtureId)
                .orElseThrow(() -> new IllegalArgumentException("Fixture not found with id: " + fixtureId));

        // 1. Determine zone code
        String zoneCode = req.getZoneCode();
        String zoneName = "General";
        String zoneNameKm = "ទូទៅ";
        if (zoneCode == null || zoneCode.trim().isEmpty()) {
            if (fixture.getZoneId() != null) {
                Zone z = zoneRepository.findById(fixture.getZoneId()).orElse(null);
                if (z != null) {
                    zoneCode = z.getCode();
                    zoneName = z.getNameEn();
                    zoneNameKm = z.getNameKm();
                }
            }
        }
        if (zoneCode == null || zoneCode.trim().isEmpty()) {
            zoneCode = "GRC";
        }
        String cleanZone = canonicalCodeService.cleanZone(zoneCode);

        // 2. Determine bay count and start bay
        int bayCount = (req.getBayCount() != null && req.getBayCount() > 0) ? req.getBayCount() : (fixture.getBays() != null ? fixture.getBays() : 1);
        int startBay = (req.getStartBay() != null && req.getStartBay() > 0) ? req.getStartBay() : 1;

        // 3. Determine faces
        List<String> faces = req.getFaces();
        if (faces == null || faces.isEmpty()) {
            if (fixture.getFaces() != null && !fixture.getFaces().trim().isEmpty()) {
                faces = Arrays.stream(fixture.getFaces().split(","))
                        .map(String::trim)
                        .filter(s -> !s.isEmpty())
                        .collect(Collectors.toList());
            } else {
                faces = Collections.singletonList("A");
            }
        }

        // 4. Determine levels (letters A, B, C...)
        List<String> levels = req.getLevels();
        if (levels == null || levels.isEmpty()) {
            int tiers = (fixture.getTiers() != null && fixture.getTiers() > 0) ? fixture.getTiers() : 5;
            levels = new ArrayList<>();
            for (int i = 0; i < tiers; i++) {
                levels.add(String.valueOf((char) ('A' + i)));
            }
        }

        // 5. Positions per shelf
        int positionsPerShelf = (req.getPositionsPerShelf() != null && req.getPositionsPerShelf() > 0) ? req.getPositionsPerShelf() : 1;

        // Temperature class
        String tempClass = "AMBIENT";
        if (fixture.getTempMinC() != null && fixture.getTempMinC() < 0) {
            tempClass = "FROZEN";
        } else if (fixture.getTempMinC() != null && fixture.getTempMinC() <= 10.0) {
            tempClass = "CHILLED";
        }

        String area = "STOCK_ROOM".equalsIgnoreCase(fixture.getAreaType()) ? "STOCK_ROOM" : "STORE";
        String locType = "STOCK_ROOM".equalsIgnoreCase(area) ? "STOCK_ROOM" : "MAIN_STORE";

        List<LocationCode> createdLocations = new ArrayList<>();

        for (int bay = startBay; bay < startBay + bayCount; bay++) {
            for (String face : faces) {
                for (String level : levels) {
                    for (int pos = 1; pos <= positionsPerShelf; pos++) {
                        Integer posVal = (positionsPerShelf > 1) ? pos : null;
                        String canonical = canonicalCodeService.buildCanonicalCode(cleanZone, fixture.getFixtureCode(), face, bay, level, posVal);
                        String staffGuide = canonicalCodeService.buildStaffGuideName(cleanZone, fixture.getFixtureCode(), face, bay, level, posVal);
                        String wbAlias = canonicalCodeService.buildWorkbookAlias(cleanZone, fixture.getFixtureCode(), face, bay, level);

                        // If already exists by canonicalCode, skip
                        if (locationCodeRepository.existsByCanonicalCodeIgnoreCase(canonical)) {
                            continue;
                        }

                        String locId = "loc-" + UUID.randomUUID().toString().substring(0, 8);
                        LocationCode loc = new LocationCode();
                        loc.setId(locId);
                        loc.setCode(canonical);
                        loc.setFullCode(canonical);
                        loc.setCanonicalCode(canonical);
                        loc.setStore(canonicalCodeService.getStorePrefix());
                        loc.setStoreName("B'Groceries Central");
                        loc.setZone(cleanZone);
                        loc.setZoneName(zoneName);
                        loc.setZoneNameKm(zoneNameKm);
                        loc.setAisle(fixture.getFixtureCode());
                        loc.setBay("B" + canonicalCodeService.formatBay(bay));
                        loc.setShelf(level);
                        loc.setFace(face);
                        loc.setPosition(posVal != null ? String.format("%02d", posVal) : null);
                        loc.setBarcode(canonical);
                        loc.setStaffGuideName(staffGuide);
                        loc.setArea(area);
                        loc.setLocationType(locType);
                        loc.setStatus("ACTIVE");
                        loc.setFixtureId(fixture.getId());
                        loc.setTemperatureClass(tempClass);

                        LocationCode savedLoc = locationCodeRepository.save(loc);

                        // Save aliases
                        aliasRepository.save(new LocationAlias("alias-" + UUID.randomUUID().toString().substring(0, 8), locId, canonical, "CANONICAL"));
                        aliasRepository.save(new LocationAlias("alias-" + UUID.randomUUID().toString().substring(0, 8), locId, staffGuide, "STAFF_GUIDE"));
                        if (!wbAlias.equalsIgnoreCase(canonical)) {
                            aliasRepository.save(new LocationAlias("alias-" + UUID.randomUUID().toString().substring(0, 8), locId, wbAlias, "WORKBOOK"));
                        }

                        createdLocations.add(savedLoc);
                    }
                }
            }
        }

        return createdLocations;
    }
}
`);

// ==========================================
// 4. LocationImportService.java
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/service/LocationImportService.java', `
package com.bgroceries.mapping.service;

import com.bgroceries.mapping.dto.ConfirmImportRequest;
import com.bgroceries.mapping.dto.DryRunImportResult;
import com.bgroceries.mapping.dto.ImportLocationRowDto;
import com.bgroceries.mapping.entity.LocationAlias;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.entity.Zone;
import com.bgroceries.mapping.repository.LocationAliasRepository;
import com.bgroceries.mapping.repository.LocationCodeRepository;
import com.bgroceries.mapping.repository.ZoneRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class LocationImportService {

    private final LocationCodeRepository locationCodeRepository;
    private final LocationAliasRepository aliasRepository;
    private final ZoneRepository zoneRepository;
    private final CanonicalCodeService canonicalCodeService;

    private static final List<String> FORMULA_ERRORS = Arrays.asList("#REF!", "#VALUE!", "#N/A", "#NAME?", "#DIV/0!", "#NULL!", "#NUM!");

    public LocationImportService(LocationCodeRepository locationCodeRepository,
                                 LocationAliasRepository aliasRepository,
                                 ZoneRepository zoneRepository,
                                 CanonicalCodeService canonicalCodeService) {
        this.locationCodeRepository = locationCodeRepository;
        this.aliasRepository = aliasRepository;
        this.zoneRepository = zoneRepository;
        this.canonicalCodeService = canonicalCodeService;
    }

    @Transactional(readOnly = true)
    public DryRunImportResult dryRun(List<ImportLocationRowDto> rows) {
        DryRunImportResult result = new DryRunImportResult();
        if (rows == null || rows.isEmpty()) {
            result.setTotalRows(0);
            result.setSummary("No rows provided for import.");
            result.setCanConfirm(false);
            return result;
        }

        // Preload existing zones
        Map<String, Zone> zoneMap = zoneRepository.findAll().stream()
                .collect(Collectors.toMap(z -> z.getCode().toUpperCase(), z -> z, (a, b) -> a));

        // Preload existing codes & aliases from DB
        Set<String> existingDbCodes = new HashSet<>();
        locationCodeRepository.findAll().forEach(l -> {
            if (l.getCode() != null) existingDbCodes.add(l.getCode().trim().toUpperCase());
            if (l.getCanonicalCode() != null) existingDbCodes.add(l.getCanonicalCode().trim().toUpperCase());
            if (l.getFullCode() != null) existingDbCodes.add(l.getFullCode().trim().toUpperCase());
            if (l.getBarcode() != null) existingDbCodes.add(l.getBarcode().trim().toUpperCase());
        });
        aliasRepository.findAll().forEach(a -> {
            if (a.getAliasCode() != null) existingDbCodes.add(a.getAliasCode().trim().toUpperCase());
        });

        Set<String> seenInFile = new HashSet<>();
        int validCount = 0;
        int errorCount = 0;
        int dupCount = 0;

        List<ImportLocationRowDto> evaluatedRows = new ArrayList<>();

        for (int i = 0; i < rows.size(); i++) {
            ImportLocationRowDto row = rows.get(i);
            row.setRowNumber(i + 1);
            row.setValid(true);
            row.getErrors().clear();
            row.getWarnings().clear();

            // 1. Check for formula error strings
            checkFormulaErrors(row);

            // 2. Check for leading/trailing spaces
            checkWhitespace(row);

            // 3. Validate Zone
            String zoneStr = row.getZone();
            if (zoneStr == null || zoneStr.trim().isEmpty()) {
                row.addError("Zone is required.");
            } else {
                String cleanZone = zoneStr.trim().toUpperCase();
                // Check illegal characters
                if (cleanZone.contains(" ") || !cleanZone.matches("^[A-Z0-9&]{2,10}$")) {
                    row.addError("Illegal characters in zone: '" + zoneStr + "'. Zone must contain only uppercase alphanumeric characters.");
                } else {
                    String normZone = cleanZone.replace("&", "");
                    if (normZone.equals("DD")) normZone = "DND";
                    if (!zoneMap.containsKey(normZone) && !zoneMap.containsKey(cleanZone)) {
                        row.addError("Unknown zone: '" + zoneStr + "'. Zone does not exist in store configuration.");
                    }
                }
            }

            // 4. Validate Fixture / Bay / Shelf / Face
            String fixture = row.getFixture() != null ? row.getFixture().trim().toUpperCase() : "G01";
            String face = (row.getFace() != null && !row.getFace().trim().isEmpty()) ? row.getFace().trim().toUpperCase() : "A";
            if (!face.matches("^[A-Z]$")) {
                row.addError("Invalid face: '" + face + "'. Must be a single letter (e.g. A, B, C).");
            }

            int bayNum = 1;
            if (row.getBay() != null && !row.getBay().trim().isEmpty()) {
                try {
                    String digits = row.getBay().replaceAll("[^0-9]", "");
                    bayNum = Integer.parseInt(digits);
                    if (bayNum <= 0) {
                        row.addError("Bay number must be positive (got: " + row.getBay() + ").");
                    }
                } catch (Exception e) {
                    row.addError("Shelf/bay mismatch: invalid bay format '" + row.getBay() + "'.");
                }
            }

            String shelf = row.getLevel();
            if (shelf == null || shelf.trim().isEmpty()) {
                row.addError("Shelf/level letter is required.");
            } else {
                String lvl = canonicalCodeService.formatLevel(shelf);
                row.setLevel(lvl);
            }

            // 5. Construct Canonical Code
            if (row.isValid()) {
                try {
                    String cleanZ = canonicalCodeService.cleanZone(row.getZone());
                    Integer posVal = null;
                    if (row.getPosition() != null && !row.getPosition().trim().isEmpty()) {
                        String pDigits = row.getPosition().replaceAll("[^0-9]", "");
                        if (!pDigits.isEmpty()) posVal = Integer.parseInt(pDigits);
                    }
                    String canonical = canonicalCodeService.buildCanonicalCode(cleanZ, fixture, face, bayNum, row.getLevel(), posVal);
                    String staffGuide = canonicalCodeService.buildStaffGuideName(cleanZ, fixture, face, bayNum, row.getLevel(), posVal);
                    row.setCanonicalCode(canonical);
                    row.setStaffGuideName(staffGuide);

                    // 6. Check duplicate in file
                    if (seenInFile.contains(canonical)) {
                        row.addError("Duplicate code in import file: '" + canonical + "' appears more than once.");
                        dupCount++;
                    } else {
                        seenInFile.add(canonical);
                    }

                    // 7. Reject duplicate against database (CRITICAL RULE: Reject duplicates instead of upserting)
                    if (existingDbCodes.contains(canonical) || (row.getRawCode() != null && existingDbCodes.contains(row.getRawCode().trim().toUpperCase()))) {
                        row.addError("Duplicate code rejected: '" + canonical + "' already exists in database. System rejects duplicates instead of upserting.");
                        dupCount++;
                    }

                } catch (Exception e) {
                    row.addError("Failed to generate canonical code: " + e.getMessage());
                }
            }

            if (row.isValid()) {
                validCount++;
            } else {
                errorCount++;
            }
            evaluatedRows.add(row);
        }

        result.setTotalRows(rows.size());
        result.setValidRowsCount(validCount);
        result.setErrorRowsCount(errorCount);
        result.setDuplicateCount(dupCount);
        result.setRows(evaluatedRows);

        boolean canConfirm = (errorCount == 0 && dupCount == 0 && validCount > 0);
        result.setCanConfirm(canConfirm);

        if (canConfirm) {
            result.setSummary(String.format("All %d rows passed safe import validation. No duplicates detected. Ready for manager confirmation.", validCount));
        } else {
            result.setSummary(String.format("Import validation failed with %d error row(s) and %d duplicate(s). Duplicates and errors must be resolved before import.", errorCount, dupCount));
        }

        return result;
    }

    private void checkFormulaErrors(ImportLocationRowDto row) {
        for (String cellVal : Arrays.asList(row.getRawCode(), row.getZone(), row.getFixture(), row.getFace(), row.getBay(), row.getLevel(), row.getPosition())) {
            if (cellVal != null) {
                for (String errStr : FORMULA_ERRORS) {
                    if (cellVal.toUpperCase().contains(errStr)) {
                        row.addError("Formula error detected in cell: contains '" + errStr + "'.");
                        return;
                    }
                }
            }
        }
    }

    private void checkWhitespace(ImportLocationRowDto row) {
        if (row.getRawCode() != null && !row.getRawCode().equals(row.getRawCode().trim())) {
            row.addWarning("Leading/trailing whitespace detected in code.");
        }
        if (row.getZone() != null && !row.getZone().equals(row.getZone().trim())) {
            row.addWarning("Leading/trailing whitespace detected in zone.");
        }
        if (row.getFixture() != null && !row.getFixture().equals(row.getFixture().trim())) {
            row.addWarning("Leading/trailing whitespace detected in fixture.");
        }
    }

    @Transactional
    public Map<String, Object> confirmImport(ConfirmImportRequest req) {
        if (req == null || req.getRows() == null || req.getRows().isEmpty()) {
            throw new IllegalArgumentException("No valid rows provided for import.");
        }

        // Re-run strict dry-run to ensure absolutely no duplicates or invalid rows can be confirmed
        DryRunImportResult check = dryRun(req.getRows());
        if (!check.isCanConfirm()) {
            throw new IllegalArgumentException("Safe import rejected: " + check.getSummary());
        }

        List<LocationCode> savedList = new ArrayList<>();
        for (ImportLocationRowDto row : check.getRows()) {
            String locId = "loc-" + UUID.randomUUID().toString().substring(0, 8);
            String area = "STOCK_ROOM".equalsIgnoreCase(row.getArea()) ? "STOCK_ROOM" : "STORE";
            String locType = "STOCK_ROOM".equalsIgnoreCase(area) ? "STOCK_ROOM" : "MAIN_STORE";

            LocationCode loc = new LocationCode();
            loc.setId(locId);
            loc.setCode(row.getCanonicalCode());
            loc.setFullCode(row.getCanonicalCode());
            loc.setCanonicalCode(row.getCanonicalCode());
            loc.setStore(canonicalCodeService.getStorePrefix());
            loc.setStoreName("B'Groceries Central");
            loc.setZone(canonicalCodeService.cleanZone(row.getZone()));
            loc.setZoneName(row.getZone());
            loc.setAisle(row.getFixture() != null ? row.getFixture().trim().toUpperCase() : "G01");
            loc.setBay("B" + canonicalCodeService.formatBay(row.getBay() != null ? Integer.parseInt(row.getBay().replaceAll("[^0-9]", "")) : 1));
            loc.setShelf(row.getLevel());
            loc.setFace(row.getFace() != null ? row.getFace().trim().toUpperCase() : "A");
            loc.setPosition(row.getPosition());
            loc.setBarcode(row.getCanonicalCode());
            loc.setStaffGuideName(row.getStaffGuideName());
            loc.setArea(area);
            loc.setLocationType(locType);
            loc.setStatus("ACTIVE");

            LocationCode savedLoc = locationCodeRepository.save(loc);

            // Save canonical alias
            aliasRepository.save(new LocationAlias("alias-" + UUID.randomUUID().toString().substring(0, 8), locId, row.getCanonicalCode(), "CANONICAL"));
            aliasRepository.save(new LocationAlias("alias-" + UUID.randomUUID().toString().substring(0, 8), locId, row.getStaffGuideName(), "STAFF_GUIDE"));
            if (row.getRawCode() != null && !row.getRawCode().trim().isEmpty() && !row.getRawCode().trim().equalsIgnoreCase(row.getCanonicalCode())) {
                aliasRepository.save(new LocationAlias("alias-" + UUID.randomUUID().toString().substring(0, 8), locId, row.getRawCode().trim(), "WORKBOOK"));
            }

            savedList.add(savedLoc);
        }

        Map<String, Object> resp = new HashMap<>();
        resp.put("importedCount", savedList.size());
        resp.put("confirmedBy", req.getConfirmedBy() != null ? req.getConfirmedBy() : "MANAGER");
        resp.put("status", "SUCCESS");
        return resp;
    }
}
`);

console.log('Services written successfully.');
