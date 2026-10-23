const fs = require('fs');

let s = fs.readFileSync('scripts/generate-phase2-services.cjs', 'utf8');
const lines = s.split('\n');
lines[283] = '            if (product == null || shelfLoc == null || "INACTIVE".equalsIgnoreCase(shelfLoc.getStatus())) {';
lines[288] = '            List<StockOnHand> shelfStocks = stockOnHandRepository.findByProductAndLocation(product.getId(), shelfLoc.getId());';
lines[299] = '                        .filter(s -> !"INACTIVE".equalsIgnoreCase(s.getLocation().getStatus()))';
fs.writeFileSync('scripts/generate-phase2-services.cjs', lines.join('\n'), 'utf8');
console.log('Fixed generate-phase2-services.cjs');
