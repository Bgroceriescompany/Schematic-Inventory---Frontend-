const fs = require('fs');
const path = require('path');

const testPath = path.resolve(__dirname, '../../Mapping-Backend/src/test/java/com/bgroceries/mapping/service/PlanogramAssignmentServiceTest.java');
let s = fs.readFileSync(testPath, 'utf8');

// Replace findOverlapping with findByLocationIdAndProductId
s = s.replaceAll(
  'planogramAssignmentRepository.findOverlapping(eq("loc1"), eq("p1"), any(), any(), isNull())',
  'planogramAssignmentRepository.findByLocationIdAndProductId("loc1", "p1")'
);

fs.writeFileSync(testPath, s, 'utf8');
console.log('Updated PlanogramAssignmentServiceTest');
