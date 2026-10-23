const fs = require('fs');
const path = require('path');

// 1. LocationCodeRepository
const locRepoPath = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping/repository/LocationCodeRepository.java');
let locRepo = fs.readFileSync(locRepoPath, 'utf8');

if (!locRepo.includes('findByCanonicalCode')) {
  const marker = 'Optional<LocationCode> findByCode(String code);';
  const additions = `Optional<LocationCode> findByCode(String code);
    Optional<LocationCode> findByCodeIgnoreCase(String code);
    Optional<LocationCode> findByCanonicalCode(String canonicalCode);
    Optional<LocationCode> findByCanonicalCodeIgnoreCase(String canonicalCode);
    boolean existsByCanonicalCodeIgnoreCase(String canonicalCode);
    boolean existsByCodeIgnoreCase(String code);
    List<LocationCode> findByFixtureId(String fixtureId);`;
  locRepo = locRepo.replace(marker, additions);
  fs.writeFileSync(locRepoPath, locRepo, 'utf8');
  console.log('Patched LocationCodeRepository.java');
}

// 2. ZoneRepository
const zoneRepoPath = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping/repository/ZoneRepository.java');
let zoneRepo = fs.readFileSync(zoneRepoPath, 'utf8');

if (!zoneRepo.includes('findByCodeIgnoreCase')) {
  const marker = 'Optional<Zone> findByCode(String code);';
  const additions = `Optional<Zone> findByCode(String code);
    Optional<Zone> findByCodeIgnoreCase(String code);
    boolean existsByCodeIgnoreCase(String code);`;
  zoneRepo = zoneRepo.replace(marker, additions);
  fs.writeFileSync(zoneRepoPath, zoneRepo, 'utf8');
  console.log('Patched ZoneRepository.java');
}
