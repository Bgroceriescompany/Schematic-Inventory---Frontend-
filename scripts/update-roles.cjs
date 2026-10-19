const fs = require('fs');
const path = require('path');

const scriptFile = path.resolve(__dirname, 'apply-senior-fixes.cjs');
let scriptContent = fs.readFileSync(scriptFile, 'utf8');

scriptContent = scriptContent.replaceAll(
  "hasAnyRole('ADMIN', 'MANAGER', 'STAFF')",
  "hasAnyRole('IT_DEV', 'ADMIN', 'STORE_MANAGER', 'STOCK_CONTROLLER', 'SHELF_STAFF')"
);

scriptContent = scriptContent.replaceAll(
  "hasAnyRole('ADMIN', 'MANAGER')",
  "hasAnyRole('IT_DEV', 'ADMIN', 'STORE_MANAGER')"
);

fs.writeFileSync(scriptFile, scriptContent, 'utf8');
console.log('Successfully updated apply-senior-fixes.cjs with all active system roles!');
