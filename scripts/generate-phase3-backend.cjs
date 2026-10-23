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
// 1. Repositories
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/repository/FixtureRepository.java', `
package com.bgroceries.mapping.repository;

import com.bgroceries.mapping.entity.Fixture;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FixtureRepository extends JpaRepository<Fixture, String> {
    Optional<Fixture> findByFixtureCode(String fixtureCode);
    Optional<Fixture> findByFixtureCodeIgnoreCase(String fixtureCode);
    List<Fixture> findByAreaTypeOrderByFixtureCodeAsc(String areaType);
    List<Fixture> findByZoneId(String zoneId);
    List<Fixture> findByFixtureType(String fixtureType);
    boolean existsByFixtureCodeIgnoreCase(String fixtureCode);
}
`);

writeFile('src/main/java/com/bgroceries/mapping/repository/LocationAliasRepository.java', `
package com.bgroceries.mapping.repository;

import com.bgroceries.mapping.entity.LocationAlias;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface LocationAliasRepository extends JpaRepository<LocationAlias, String> {
    Optional<LocationAlias> findByAliasCodeIgnoreCase(String aliasCode);
    List<LocationAlias> findByLocationId(String locationId);
    List<LocationAlias> findByScheme(String scheme);
    boolean existsByAliasCodeIgnoreCase(String aliasCode);
    void deleteByLocationId(String locationId);
}
`);

// ==========================================
// 2. DTOs
// ==========================================
writeFile('src/main/java/com/bgroceries/mapping/dto/FixtureDto.java', `
package com.bgroceries.mapping.dto;

import com.bgroceries.mapping.entity.Fixture;
import java.time.LocalDateTime;

public class FixtureDto {
    private String id;
    private String zoneId;
    private String zoneCode;
    private String zoneName;
    private String areaType;
    private String fixtureCode;
    private String fixtureType;
    private String modelNo;
    private Integer lengthMm;
    private Integer depthMm;
    private Integer heightMm;
    private Double tempMinC;
    private Double tempMaxC;
    private Integer tiers;
    private Integer bays;
    private String faces;
    private String name;
    private String nameKm;
    private boolean active;
    private int generatedLocationCount;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public FixtureDto() {}

    public static FixtureDto fromEntity(Fixture f) {
        if (f == null) return null;
        FixtureDto dto = new FixtureDto();
        dto.setId(f.getId());
        dto.setZoneId(f.getZoneId());
        dto.setAreaType(f.getAreaType());
        dto.setFixtureCode(f.getFixtureCode());
        dto.setFixtureType(f.getFixtureType());
        dto.setModelNo(f.getModelNo());
        dto.setLengthMm(f.getLengthMm());
        dto.setDepthMm(f.getDepthMm());
        dto.setHeightMm(f.getHeightMm());
        dto.setTempMinC(f.getTempMinC());
        dto.setTempMaxC(f.getTempMaxC());
        dto.setTiers(f.getTiers());
        dto.setBays(f.getBays());
        dto.setFaces(f.getFaces());
        dto.setName(f.getName());
        dto.setNameKm(f.getNameKm());
        dto.setActive(f.isActive());
        dto.setCreatedAt(f.getCreatedAt());
        dto.setUpdatedAt(f.getUpdatedAt());
        return dto;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getZoneId() { return zoneId; }
    public void setZoneId(String zoneId) { this.zoneId = zoneId; }

    public String getZoneCode() { return zoneCode; }
    public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }

    public String getZoneName() { return zoneName; }
    public void setZoneName(String zoneName) { this.zoneName = zoneName; }

    public String getAreaType() { return areaType; }
    public void setAreaType(String areaType) { this.areaType = areaType; }

    public String getFixtureCode() { return fixtureCode; }
    public void setFixtureCode(String fixtureCode) { this.fixtureCode = fixtureCode; }

    public String getFixtureType() { return fixtureType; }
    public void setFixtureType(String fixtureType) { this.fixtureType = fixtureType; }

    public String getModelNo() { return modelNo; }
    public void setModelNo(String modelNo) { this.modelNo = modelNo; }

    public Integer getLengthMm() { return lengthMm; }
    public void setLengthMm(Integer lengthMm) { this.lengthMm = lengthMm; }

    public Integer getDepthMm() { return depthMm; }
    public void setDepthMm(Integer depthMm) { this.depthMm = depthMm; }

    public Integer getHeightMm() { return heightMm; }
    public void setHeightMm(Integer heightMm) { this.heightMm = heightMm; }

    public Double getTempMinC() { return tempMinC; }
    public void setTempMinC(Double tempMinC) { this.tempMinC = tempMinC; }

    public Double getTempMaxC() { return tempMaxC; }
    public void setTempMaxC(Double tempMaxC) { this.tempMaxC = tempMaxC; }

    public Integer getTiers() { return tiers; }
    public void setTiers(Integer tiers) { this.tiers = tiers; }

    public Integer getBays() { return bays; }
    public void setBays(Integer bays) { this.bays = bays; }

    public String getFaces() { return faces; }
    public void setFaces(String faces) { this.faces = faces; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getNameKm() { return nameKm; }
    public void setNameKm(String nameKm) { this.nameKm = nameKm; }

    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }

    public int getGeneratedLocationCount() { return generatedLocationCount; }
    public void setGeneratedLocationCount(int generatedLocationCount) { this.generatedLocationCount = generatedLocationCount; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/LocationAliasDto.java', `
package com.bgroceries.mapping.dto;

import com.bgroceries.mapping.entity.LocationAlias;
import java.time.LocalDateTime;

public class LocationAliasDto {
    private String id;
    private String locationId;
    private String aliasCode;
    private String scheme;
    private LocalDateTime createdAt;

    public LocationAliasDto() {}

    public static LocationAliasDto fromEntity(LocationAlias a) {
        if (a == null) return null;
        LocationAliasDto dto = new LocationAliasDto();
        dto.setId(a.getId());
        dto.setLocationId(a.getLocationId());
        dto.setAliasCode(a.getAliasCode());
        dto.setScheme(a.getScheme());
        dto.setCreatedAt(a.getCreatedAt());
        return dto;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getLocationId() { return locationId; }
    public void setLocationId(String locationId) { this.locationId = locationId; }

    public String getAliasCode() { return aliasCode; }
    public void setAliasCode(String aliasCode) { this.aliasCode = aliasCode; }

    public String getScheme() { return scheme; }
    public void setScheme(String scheme) { this.scheme = scheme; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/ResolvedLocationDto.java', `
package com.bgroceries.mapping.dto;

import com.bgroceries.mapping.entity.Fixture;
import com.bgroceries.mapping.entity.LocationCode;
import java.util.List;

public class ResolvedLocationDto {
    private LocationCode location;
    private String canonicalCode;
    private String staffGuideName;
    private String matchedCode;
    private String matchedScheme;
    private List<LocationAliasDto> aliases;
    private FixtureDto fixture;
    private List<StockOnHandDto> stockOnHand;

    public ResolvedLocationDto() {}

    public LocationCode getLocation() { return location; }
    public void setLocation(LocationCode location) { this.location = location; }

    public String getCanonicalCode() { return canonicalCode; }
    public void setCanonicalCode(String canonicalCode) { this.canonicalCode = canonicalCode; }

    public String getStaffGuideName() { return staffGuideName; }
    public void setStaffGuideName(String staffGuideName) { this.staffGuideName = staffGuideName; }

    public String getMatchedCode() { return matchedCode; }
    public void setMatchedCode(String matchedCode) { this.matchedCode = matchedCode; }

    public String getMatchedScheme() { return matchedScheme; }
    public void setMatchedScheme(String matchedScheme) { this.matchedScheme = matchedScheme; }

    public List<LocationAliasDto> getAliases() { return aliases; }
    public void setAliases(List<LocationAliasDto> aliases) { this.aliases = aliases; }

    public FixtureDto getFixture() { return fixture; }
    public void setFixture(FixtureDto fixture) { this.fixture = fixture; }

    public List<StockOnHandDto> getStockOnHand() { return stockOnHand; }
    public void setStockOnHand(List<StockOnHandDto> stockOnHand) { this.stockOnHand = stockOnHand; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/GenerateLocationsRequest.java', `
package com.bgroceries.mapping.dto;

import java.util.List;

public class GenerateLocationsRequest {
    private String fixtureId;
    private String zoneCode;
    private Integer bayCount;
    private Integer startBay = 1;
    private List<String> faces; // e.g. ["A", "B"] or ["A"] or ["A", "B", "C"]
    private List<String> levels; // e.g. ["A", "B", "C", "D", "E"]
    private Integer positionsPerShelf = 1;
    private String storePrefix = "BG01";

    public GenerateLocationsRequest() {}

    public String getFixtureId() { return fixtureId; }
    public void setFixtureId(String fixtureId) { this.fixtureId = fixtureId; }

    public String getZoneCode() { return zoneCode; }
    public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }

    public Integer getBayCount() { return bayCount; }
    public void setBayCount(Integer bayCount) { this.bayCount = bayCount; }

    public Integer getStartBay() { return startBay; }
    public void setStartBay(Integer startBay) { this.startBay = startBay; }

    public List<String> getFaces() { return faces; }
    public void setFaces(List<String> faces) { this.faces = faces; }

    public List<String> getLevels() { return levels; }
    public void setLevels(List<String> levels) { this.levels = levels; }

    public Integer getPositionsPerShelf() { return positionsPerShelf; }
    public void setPositionsPerShelf(Integer positionsPerShelf) { this.positionsPerShelf = positionsPerShelf; }

    public String getStorePrefix() { return storePrefix; }
    public void setStorePrefix(String storePrefix) { this.storePrefix = storePrefix; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/ImportLocationRowDto.java', `
package com.bgroceries.mapping.dto;

import java.util.ArrayList;
import java.util.List;

public class ImportLocationRowDto {
    private int rowNumber;
    private String rawCode;
    private String zone;
    private String fixture;
    private String face;
    private String bay;
    private String level;
    private String position;
    private String area; // STORE or STOCK_ROOM
    private String category;
    private String canonicalCode;
    private String staffGuideName;
    private boolean valid = true;
    private List<String> errors = new ArrayList<>();
    private List<String> warnings = new ArrayList<>();

    public ImportLocationRowDto() {}

    public int getRowNumber() { return rowNumber; }
    public void setRowNumber(int rowNumber) { this.rowNumber = rowNumber; }

    public String getRawCode() { return rawCode; }
    public void setRawCode(String rawCode) { this.rawCode = rawCode; }

    public String getZone() { return zone; }
    public void setZone(String zone) { this.zone = zone; }

    public String getFixture() { return fixture; }
    public void setFixture(String fixture) { this.fixture = fixture; }

    public String getFace() { return face; }
    public void setFace(String face) { this.face = face; }

    public String getBay() { return bay; }
    public void setBay(String bay) { this.bay = bay; }

    public String getLevel() { return level; }
    public void setLevel(String level) { this.level = level; }

    public String getPosition() { return position; }
    public void setPosition(String position) { this.position = position; }

    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public String getCanonicalCode() { return canonicalCode; }
    public void setCanonicalCode(String canonicalCode) { this.canonicalCode = canonicalCode; }

    public String getStaffGuideName() { return staffGuideName; }
    public void setStaffGuideName(String staffGuideName) { this.staffGuideName = staffGuideName; }

    public boolean isValid() { return valid; }
    public void setValid(boolean valid) { this.valid = valid; }

    public List<String> getErrors() { return errors; }
    public void setErrors(List<String> errors) { this.errors = errors; }

    public List<String> getWarnings() { return warnings; }
    public void setWarnings(List<String> warnings) { this.warnings = warnings; }

    public void addError(String err) {
        this.errors.add(err);
        this.valid = false;
    }

    public void addWarning(String warn) {
        this.warnings.add(warn);
    }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/DryRunImportResult.java', `
package com.bgroceries.mapping.dto;

import java.util.ArrayList;
import java.util.List;

public class DryRunImportResult {
    private int totalRows;
    private int validRowsCount;
    private int errorRowsCount;
    private int duplicateCount;
    private boolean canConfirm;
    private String summary;
    private List<ImportLocationRowDto> rows = new ArrayList<>();

    public DryRunImportResult() {}

    public int getTotalRows() { return totalRows; }
    public void setTotalRows(int totalRows) { this.totalRows = totalRows; }

    public int getValidRowsCount() { return validRowsCount; }
    public void setValidRowsCount(int validRowsCount) { this.validRowsCount = validRowsCount; }

    public int getErrorRowsCount() { return errorRowsCount; }
    public void setErrorRowsCount(int errorRowsCount) { this.errorRowsCount = errorRowsCount; }

    public int getDuplicateCount() { return duplicateCount; }
    public void setDuplicateCount(int duplicateCount) { this.duplicateCount = duplicateCount; }

    public boolean isCanConfirm() { return canConfirm; }
    public void setCanConfirm(boolean canConfirm) { this.canConfirm = canConfirm; }

    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }

    public List<ImportLocationRowDto> getRows() { return rows; }
    public void setRows(List<ImportLocationRowDto> rows) { this.rows = rows; }
}
`);

writeFile('src/main/java/com/bgroceries/mapping/dto/ConfirmImportRequest.java', `
package com.bgroceries.mapping.dto;

import java.util.List;

public class ConfirmImportRequest {
    private List<ImportLocationRowDto> rows;
    private String confirmedBy;

    public ConfirmImportRequest() {}

    public List<ImportLocationRowDto> getRows() { return rows; }
    public void setRows(List<ImportLocationRowDto> rows) { this.rows = rows; }

    public String getConfirmedBy() { return confirmedBy; }
    public void setConfirmedBy(String confirmedBy) { this.confirmedBy = confirmedBy; }
}
`);

console.log('DTOs and Repositories written successfully.');
