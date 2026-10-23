const fs = require('fs');
const path = require('path');

const repoPath = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping/repository/PlanogramAssignmentRepository.java');
let s = fs.readFileSync(repoPath, 'utf8');
s = s.replace('l.active = true', "l.status = 'ACTIVE'");
fs.writeFileSync(repoPath, s, 'utf8');
console.log('Fixed PlanogramAssignmentRepository');

// Also add convenience constructor to PlanogramAssignment.java
const entityPath = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping/entity/PlanogramAssignment.java');
let e = fs.readFileSync(entityPath, 'utf8');
if (!e.includes('public PlanogramAssignment(String id,')) {
  const ctor = `
    public PlanogramAssignment(String id, LocationCode location, Product product, Integer facings, Integer minQty, Integer maxQty, Boolean isPrimary, LocalDateTime validFrom, LocalDateTime validTo) {
        this.id = id;
        this.location = location;
        this.product = product;
        this.facings = facings;
        this.minQty = minQty;
        this.maxQty = maxQty;
        this.isPrimary = isPrimary;
        this.validFrom = validFrom;
        this.validTo = validTo;
    }
`;
  e = e.replace('public PlanogramAssignment() {}', 'public PlanogramAssignment() {}\n' + ctor);
  fs.writeFileSync(entityPath, e, 'utf8');
  console.log('Added constructor to PlanogramAssignment');
}
