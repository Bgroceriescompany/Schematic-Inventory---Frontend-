const fs = require('fs');
const path = require('path');

// 1. Update PlanogramAssignmentRepository.java
const repoPath = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping/repository/PlanogramAssignmentRepository.java');
let repo = fs.readFileSync(repoPath, 'utf8');
if (!repo.includes('findByLocationIdAndProductId')) {
  repo = repo.replace(
    'List<PlanogramAssignment> findByProductId(String productId);',
    'List<PlanogramAssignment> findByProductId(String productId);\n\n    List<PlanogramAssignment> findByLocationIdAndProductId(String locationId, String productId);'
  );
  fs.writeFileSync(repoPath, repo, 'utf8');
  console.log('Added findByLocationIdAndProductId to PlanogramAssignmentRepository');
}

// 2. Update PlanogramAssignmentService.java
const servPath = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping/service/PlanogramAssignmentService.java');
let serv = fs.readFileSync(servPath, 'utf8');

// Replace findOverlapping call in createAssignment
const oldCreateCall = `        // Check overlapping validity for the same product and location
        List<PlanogramAssignment> overlapping = planogramAssignmentRepository.findOverlapping(
                location.getId(), product.getId(), validFrom, validTo, null);

        if (!overlapping.isEmpty()) {
            throw new IllegalStateException("Overlapping planogram assignment exists for product " + product.getSku() +
                    " at location " + location.getCode() + " during " + validFrom + " to " + (validTo != null ? validTo : "indefinite"));
        }`;

const newCreateCall = `        // Check overlapping validity for the same product and location
        List<PlanogramAssignment> existing = planogramAssignmentRepository.findByLocationIdAndProductId(location.getId(), product.getId());
        LocalDateTime reqFrom = validFrom;
        LocalDateTime reqTo = validTo != null ? validTo : LocalDateTime.of(2099, 12, 31, 23, 59, 59);
        boolean hasOverlap = existing.stream().anyMatch(pa -> {
            LocalDateTime paFrom = pa.getValidFrom() != null ? pa.getValidFrom() : LocalDateTime.MIN;
            LocalDateTime paTo = pa.getValidTo() != null ? pa.getValidTo() : LocalDateTime.of(2099, 12, 31, 23, 59, 59);
            return reqFrom.isBefore(paTo) && reqTo.isAfter(paFrom);
        });

        if (hasOverlap) {
            throw new IllegalStateException("Overlapping planogram assignment exists for product " + product.getSku() +
                    " at location " + location.getCode() + " during " + validFrom + " to " + (validTo != null ? validTo : "indefinite"));
        }`;

serv = serv.replace(oldCreateCall, newCreateCall);

// Replace findOverlapping call in updateAssignment
const oldUpdateCall = `        // Check overlapping excluding this id
        List<PlanogramAssignment> overlapping = planogramAssignmentRepository.findOverlapping(
                pa.getLocation().getId(), pa.getProduct().getId(), validFrom, validTo, id);

        if (!overlapping.isEmpty()) {
            throw new IllegalStateException("Update causes overlapping validity for product " + pa.getProduct().getSku() +
                    " at location " + pa.getLocation().getCode());
        }`;

const newUpdateCall = `        // Check overlapping excluding this id
        List<PlanogramAssignment> existing = planogramAssignmentRepository.findByLocationIdAndProductId(pa.getLocation().getId(), pa.getProduct().getId());
        LocalDateTime reqFrom = validFrom;
        LocalDateTime reqTo = validTo != null ? validTo : LocalDateTime.of(2099, 12, 31, 23, 59, 59);
        boolean hasOverlap = existing.stream().anyMatch(other -> {
            if (other.getId().equals(id)) return false;
            LocalDateTime otherFrom = other.getValidFrom() != null ? other.getValidFrom() : LocalDateTime.MIN;
            LocalDateTime otherTo = other.getValidTo() != null ? other.getValidTo() : LocalDateTime.of(2099, 12, 31, 23, 59, 59);
            return reqFrom.isBefore(otherTo) && reqTo.isAfter(otherFrom);
        });

        if (hasOverlap) {
            throw new IllegalStateException("Update causes overlapping validity for product " + pa.getProduct().getSku() +
                    " at location " + pa.getLocation().getCode());
        }`;

serv = serv.replace(oldUpdateCall, newUpdateCall);

fs.writeFileSync(servPath, serv, 'utf8');
console.log('Updated PlanogramAssignmentService');
