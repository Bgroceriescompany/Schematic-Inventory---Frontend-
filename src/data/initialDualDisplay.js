// Initial fallback data for Dual Display & Customer-Facing Signage Manager
export const INITIAL_DUAL_DISPLAY_SLIDES = [
  {
    id: 1,
    mode: 'ADVERTISE',
    warehouse: 'MAIN-OUTLET',
    imageUrl: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1024&q=80',
    description: 'Fresh Organic Fruits & Veggies - Up to 25% Off Today',
    displayOrder: 1,
  },
  {
    id: 2,
    mode: 'ADVERTISE',
    warehouse: 'MAIN-OUTLET',
    imageUrl: 'https://images.unsplash.com/photo-1608686207856-001b95cf60ca?auto=format&fit=crop&w=1024&q=80',
    description: 'Weekend Grocery Deals & Loyalty Points Multiplier',
    displayOrder: 2,
  },
  {
    id: 3,
    mode: 'DUAL_PAYMENT',
    warehouse: 'MAIN-OUTLET',
    imageUrl: 'https://images.unsplash.com/photo-1556742049-0a67c5574f73?auto=format&fit=crop&w=1024&q=80',
    description: 'Scan ABA KHQR code on the secondary terminal to pay',
    displayOrder: 1,
  },
  {
    id: 4,
    mode: 'AFTER_PAYMENT',
    warehouse: 'MAIN-OUTLET',
    imageUrl: 'https://images.unsplash.com/photo-1583258292688-d0213dc5a3a8?auto=format&fit=crop&w=1024&q=80',
    description: "Thank you for shopping with B'Groceries Supermarket!",
    displayOrder: 1,
  },
]

export const DUAL_DISPLAY_WAREHOUSES = [
  'MAIN-OUTLET',
  'Koh Norea Branch',
  'Main Mart Toul Kork',
  "B'mart Warehouse 271",
  'Boeung Keng Kang 1',
]

export const DUAL_DISPLAY_MODES = [
  {
    id: 'ADVERTISE',
    name: 'Advertise',
    subtitle: 'Upload image to display on advertise slide 1MB screen (1024x768)',
    listSubtitle: 'Choosing slide image for advertise',
    aspect: '4:3',
  },
  {
    id: 'DUAL_PAYMENT',
    name: 'Dual Payment',
    subtitle: 'Upload image to display on payment slide 1MB screen (1024x768)',
    listSubtitle: 'Choosing slide image for payment',
    aspect: '4:3',
  },
  {
    id: 'AFTER_PAYMENT',
    name: 'After Payment',
    subtitle: 'Upload image to display on thank-you slide 1MB screen (1024x768)',
    listSubtitle: 'Choosing slide image for after payment',
    aspect: '4:3',
  },
]
