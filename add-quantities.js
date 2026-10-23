// Script to add onHand quantities to all products
const fs = require('fs');
const path = require('path');

const productsFilePath = path.join(__dirname, 'src', 'data', 'products.js');

// Read the file
let content = fs.readFileSync(productsFilePath, 'utf8');

// Generate realistic stock quantities based on product popularity/type
const quantities = {
  // Drinks (1-16) - High turnover items
  1: 245, 2: 180, 3: 156, 4: 134, 5: 98, 6: 125, 7: 88, 8: 310,
  9: 142, 10: 165, 11: 138, 12: 520, 13: 76, 14: 124, 15: 92, 16: 148,

  // Fruits & Veg (17-26) - Fresh items, moderate stock
  17: 64, 18: 78, 19: 85, 20: 112, 21: 56, 22: 48, 23: 34, 24: 72, 25: 58, 26: 28,

  // Dairy & Eggs (27-36) - Perishable, controlled stock
  27: 42, 28: 86, 29: 54, 30: 96, 31: 68, 32: 38, 33: 78, 34: 82, 35: 44, 36: 36,

  // Bakery (37-44) - Daily fresh items
  37: 24, 38: 48, 39: 18, 40: 32, 41: 28, 42: 16, 43: 26, 44: 38,

  // Meat & Seafood (45-52) - Premium items, lower stock
  45: 18, 46: 22, 47: 36, 48: 14, 49: 52, 50: 28, 51: 34, 52: 42,

  // Snacks (53-70) - Variety items
  53: 38, 54: 24, 55: 28, 56: 44, 57: 68, 58: 72, 59: 52, 60: 26,
  61: 48, 62: 54, 63: 86, 64: 62, 65: 58, 66: 46, 67: 64, 68: 48, 69: 42, 70: 36,

  // Rice & Pantry (71-80) - Staple items, high stock
  71: 186, 72: 240, 73: 32, 74: 48, 75: 28, 76: 84, 77: 96, 78: 74, 79: 164, 80: 38
};

// Replace each product line to add onHand
for (let id = 1; id <= 80; id++) {
  // Match product lines that don't already have onHand
  const regex = new RegExp(
    `(\\{ id: ${id}, category:.*?desc: B\\([^)]+\\)\\))(?!, onHand:)`,
    'g'
  );

  content = content.replace(regex, `$1, onHand: ${quantities[id]}`);
}

// Write back to file
fs.writeFileSync(productsFilePath, content, 'utf8');

console.log('✅ Successfully added onHand quantities to all 80 products!');
console.log('📦 Stock levels range from 14 (premium items) to 520 (high-turnover essentials)');
