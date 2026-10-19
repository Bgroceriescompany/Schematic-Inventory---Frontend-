const fs = require('fs');
const path = require('path');

const targetRelPath = process.argv[2];
const contentBase64 = process.argv[3];

if (!targetRelPath || !contentBase64) {
  console.error('Usage: node write-backend-file.cjs <relPath> <base64Content>');
  process.exit(1);
}

const targetPath = path.resolve(__dirname, '../../Mapping-Backend', targetRelPath);
fs.mkdirSync(path.dirname(targetPath), { recursive: true });
const buffer = Buffer.from(contentBase64, 'base64');
fs.writeFileSync(targetPath, buffer);
console.log('Successfully wrote', targetPath, '(', buffer.length, 'bytes)');
