const fs = require('fs');
const path = require('path');

const target = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping/controller/CycleCountController.java');
let code = fs.readFileSync(target, 'utf8');

code = code.replace(
  '@RequestMapping({"/api/cycle-counts", "/api/admin/cycle-counts"})',
  '@RequestMapping({"/api/cycle-counts", "/api/cycle-count", "/api/admin/cycle-counts"})'
);

fs.writeFileSync(target, code, 'utf8');
console.log('Successfully updated CycleCountController.java with singular and plural mappings!');
