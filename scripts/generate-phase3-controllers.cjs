const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '../../Mapping-Backend');

function writeFile(relPath, content) {
  const fullPath = path.join(backendRoot, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.trim() + '\n', 'utf8');
  console.log('Wrote:', relPath);
}

// 1. LocationAliasController.java
writeFile('src/main/java/com/bgroceries/mapping/controller/LocationAliasController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.ApiResponse;
import com.bgroceries.mapping.dto.LocationAliasDto;
import com.bgroceries.mapping.dto.ResolvedLocationDto;
import com.bgroceries.mapping.service.LocationAliasService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/locations")
public class LocationAliasController {

    private final LocationAliasService aliasService;

    public LocationAliasController(LocationAliasService aliasService) {
        this.aliasService = aliasService;
    }

    @GetMapping("/resolve")
    public ResponseEntity<ApiResponse<ResolvedLocationDto>> resolveLocation(@RequestParam("code") String code) {
        try {
            ResolvedLocationDto resolved = aliasService.resolveCode(code);
            return ResponseEntity.ok(ApiResponse.ok(resolved));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    @GetMapping("/{locationId}/aliases")
    public ResponseEntity<ApiResponse<List<LocationAliasDto>>> getAliases(@PathVariable String locationId) {
        return ResponseEntity.ok(ApiResponse.ok(aliasService.getAliasesForLocation(locationId)));
    }

    @PostMapping("/{locationId}/aliases")
    public ResponseEntity<ApiResponse<LocationAliasDto>> addAlias(@PathVariable String locationId,
                                                                  @RequestBody Map<String, String> body) {
        try {
            String aliasCode = body.get("aliasCode");
            String scheme = body.getOrDefault("scheme", "CUSTOM");
            LocationAliasDto created = aliasService.registerAlias(locationId, aliasCode, scheme);
            return ResponseEntity.ok(ApiResponse.ok(created));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }
}
`);

// 2. FixtureController.java
writeFile('src/main/java/com/bgroceries/mapping/controller/FixtureController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.ApiResponse;
import com.bgroceries.mapping.dto.FixtureDto;
import com.bgroceries.mapping.dto.GenerateLocationsRequest;
import com.bgroceries.mapping.entity.LocationCode;
import com.bgroceries.mapping.service.FixtureService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/fixtures")
public class FixtureController {

    private final FixtureService fixtureService;

    public FixtureController(FixtureService fixtureService) {
        this.fixtureService = fixtureService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<FixtureDto>>> getAllFixtures() {
        return ResponseEntity.ok(ApiResponse.ok(fixtureService.getAllFixtures()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<FixtureDto>> getFixtureById(@PathVariable String id) {
        try {
            return ResponseEntity.ok(ApiResponse.ok(fixtureService.getFixtureById(id)));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    @PostMapping
    public ResponseEntity<ApiResponse<FixtureDto>> createFixture(@RequestBody FixtureDto dto) {
        try {
            return ResponseEntity.ok(ApiResponse.ok(fixtureService.createFixture(dto)));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<FixtureDto>> updateFixture(@PathVariable String id, @RequestBody FixtureDto dto) {
        try {
            return ResponseEntity.ok(ApiResponse.ok(fixtureService.updateFixture(id, dto)));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteFixture(@PathVariable String id) {
        try {
            fixtureService.deleteFixture(id);
            return ResponseEntity.ok(ApiResponse.ok(null));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }

    @PostMapping("/{id}/generate-locations")
    public ResponseEntity<ApiResponse<Map<String, Object>>> generateLocations(@PathVariable String id,
                                                                             @RequestBody(required = false) GenerateLocationsRequest req) {
        try {
            if (req == null) {
                req = new GenerateLocationsRequest();
            }
            req.setFixtureId(id);
            List<LocationCode> generated = fixtureService.generateLocations(id, req);
            Map<String, Object> resp = new HashMap<>();
            resp.put("generatedCount", generated.size());
            resp.put("locations", generated);
            return ResponseEntity.ok(ApiResponse.ok(resp));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        }
    }
}
`);

// 3. LocationImportController.java
writeFile('src/main/java/com/bgroceries/mapping/controller/LocationImportController.java', `
package com.bgroceries.mapping.controller;

import com.bgroceries.mapping.dto.ApiResponse;
import com.bgroceries.mapping.dto.ConfirmImportRequest;
import com.bgroceries.mapping.dto.DryRunImportResult;
import com.bgroceries.mapping.dto.ImportLocationRowDto;
import com.bgroceries.mapping.service.CanonicalCodeService;
import com.bgroceries.mapping.service.LocationImportService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/locations")
public class LocationImportController {

    private final LocationImportService importService;
    private final CanonicalCodeService canonicalCodeService;

    public LocationImportController(LocationImportService importService,
                                    CanonicalCodeService canonicalCodeService) {
        this.importService = importService;
        this.canonicalCodeService = canonicalCodeService;
    }

    @PostMapping("/import/dry-run")
    public ResponseEntity<ApiResponse<DryRunImportResult>> dryRun(@RequestBody List<ImportLocationRowDto> rows) {
        try {
            DryRunImportResult result = importService.dryRun(rows);
            return ResponseEntity.ok(ApiResponse.ok(result));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(ApiResponse.error("Dry run validation failed: " + e.getMessage()));
        }
    }

    @PostMapping("/import/confirm")
    public ResponseEntity<ApiResponse<Map<String, Object>>> confirmImport(@RequestBody ConfirmImportRequest req) {
        try {
            Map<String, Object> result = importService.confirmImport(req);
            return ResponseEntity.ok(ApiResponse.ok(result));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(ApiResponse.error(e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(ApiResponse.error("Import failed: " + e.getMessage()));
        }
    }

    @GetMapping("/canonical-config")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getCanonicalConfig() {
        Map<String, Object> config = new HashMap<>();
        config.put("storePrefix", canonicalCodeService.getStorePrefix());
        config.put("patternTemplate", canonicalCodeService.getPatternTemplate());
        config.put("regexPattern", canonicalCodeService.getRegexPattern());
        config.put("formatDescription", "BG01-<ZONE>-<FIXTURE>-<FACE>-B<bay>-<LEVEL>[-P<pos>]");
        config.put("zoneRules", "2-4 uppercase letters, no spaces, no symbols");
        config.put("levelRules", "Letter starting from bottom shelf A upward (A, B, C...)");
        config.put("bayRules", "2-digit zero-padded number (e.g. B01, B02...)");
        return ResponseEntity.ok(ApiResponse.ok(config));
    }
}
`);

console.log('Controllers written successfully.');
