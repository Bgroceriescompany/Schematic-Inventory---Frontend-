const fs = require('fs');
const path = require('path');

const target = path.resolve(__dirname, '../../Mapping-Backend/src/test/java/com/bgroceries/mapping/service/ReceivingPutAwayServiceTest.java');
let code = fs.readFileSync(target, 'utf8');

code = code.replace(
  'when(stockOnHandRepository.findByLocationId("loc-chill-1")).thenReturn(Collections.emptyList());',
  'when(stockOnHandRepository.findByLocationIds(anyList())).thenReturn(Collections.emptyList());'
);

fs.writeFileSync(target, code, 'utf8');
console.log('Successfully updated ReceivingPutAwayServiceTest.java');
