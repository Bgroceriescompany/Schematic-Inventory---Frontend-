#!/usr/bin/env python3
"""
Script to add onHand (stock quantities) to all 80 products in products.js
"""

import re

# Realistic stock quantities based on product type and popularity
stock_quantities = {
    # Drinks (1-16) - High turnover, larger stock
    1: 245, 2: 180, 3: 156, 4: 134, 5: 98, 6: 125, 7: 88, 8: 310,
    9: 142, 10: 165, 11: 138, 12: 520, 13: 76, 14: 124, 15: 92, 16: 148,

    # Fruits & Veg (17-26) - Fresh, moderate stock
    17: 64, 18: 78, 19: 85, 20: 112, 21: 56, 22: 48, 23: 34, 24: 72, 25: 58, 26: 28,

    # Dairy & Eggs (27-36) - Perishable, controlled stock
    27: 42, 28: 86, 29: 54, 30: 96, 31: 68, 32: 38, 33: 78, 34: 82, 35: 44, 36: 36,

    # Bakery (37-44) - Daily fresh
    37: 24, 38: 48, 39: 18, 40: 32, 41: 28, 42: 16, 43: 26, 44: 38,

    # Meat & Seafood (45-52) - Premium, lower stock
    45: 18, 46: 22, 47: 36, 48: 14, 49: 52, 50: 28, 51: 34, 52: 42,

    # Snacks (53-70) - Variety
    53: 38, 54: 24, 55: 28, 56: 44, 57: 68, 58: 72, 59: 52, 60: 26,
    61: 48, 62: 54, 63: 86, 64: 62, 65: 58, 66: 46, 67: 64, 68: 48, 69: 42, 70: 36,

    # Rice & Pantry (71-80) - Staples, high stock
    71: 186, 72: 240, 73: 32, 74: 48, 75: 28, 76: 84, 77: 96, 78: 74, 79: 164, 80: 38
}

# Read the file
products_file = r'src\data\products.js'
with open(products_file, 'r', encoding='utf-8') as f:
    content = f.read()

# Add onHand to each product that doesn't have it
for product_id in range(1, 81):
    qty = stock_quantities[product_id]

    # Pattern to match product lines without onHand already
    # Matches from { id: X through desc: B(...) } but not if followed by ", onHand:"
    pattern = rf'(\{{ id: {product_id}, category:.*?desc: B\([^)]+\)[^)]*\)\s*}})'

    def add_quantity(match):
        product_obj = match.group(1)
        # Check if it already has onHand
        if ', onHand:' in product_obj:
            return product_obj
        # Add onHand before the closing brace
        return product_obj[:-2] + f', onHand: {qty}' + ' }'

    content = re.sub(pattern, add_quantity, content, flags=re.DOTALL)

# Write back
with open(products_file, 'w', encoding='utf-8') as f:
    f.write(content)

print('✅ Successfully added onHand quantities to all 80 products!')
print(f'📦 Stock levels: {min(stock_quantities.values())} to {max(stock_quantities.values())} units')
print('🔄 Your demo products now have realistic inventory quantities')
