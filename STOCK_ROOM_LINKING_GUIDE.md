# Stock Room Linking & Refill Management System

## Overview
This system allows you to link store location codes with stock room location codes for faster product refilling.

## Features Implemented

### 1. **Refill Management Module** (`RefillManagement.jsx`)
Located at: `src/pages/Stock/RefillManagement.jsx`

**Key Features:**
- 🔍 **Barcode/Location Scanning**: Search for products or location codes
- 📍 **Location Linking Display**: Shows store location linked to stock room location
- 📷 **Photo Capture**: Take photos of products that need refilling
- ✅ **Refill Confirmation**: Confirm refills with quantity and notes
- 📋 **Refill History**: Track all refill activities
- 📊 **Audit Integration**: Automatically logs refill activities

**How It Works:**
1. User scans or searches for a product/location code
2. System displays:
   - Store location (where product is displayed)
   - Linked stock room location (where to get refill stock)
   - Product information
3. User takes a photo of the shelf/product
4. User enters quantity and notes
5. System confirms and logs the refill in history and audit feed

### 2. **Location Code Enhancement**

To link stock room locations to store locations, update the `EMPTY_FORM` in `LocationCodes.jsx`:

**Add this field to EMPTY_FORM (around line 133):**
```javascript
const EMPTY_FORM = {
  id: null,
  store: 'BG01',
  zone: 'GRC',
  customZone: '',
  zoneName: 'Grocery',
  zoneNameKm: 'គ្រឿងទេស និងអាហារស្ងួត',
  aisle: 'A01',
  side: 'L',
  bay: 'B01',
  shelf: 'S01',
  position: 'P01',
  code: '',
  isAutoCode: true,
  categoryDesc: '',
  categoryKm: '',
  barcode: '',
  area: 'STORE',
  remark: '',
  active: true,
  stockRoomLocation: '',  // ADD THIS LINE
  linkedStockRoom: '',    // ADD THIS LINE
}
```

**Add Stock Room Dropdown in Form (around line 900):**

Add this section after the "Barcode" field in the form:

```jsx
{/* Stock Room Location Link - Only show for STORE area */}
{form.area === 'STORE' && (
  <Field label={isKh ? 'ភ្ជាប់ឃ្លាំងស្តុក (Linked Stock Room)' : 'Linked Stock Room Location'}>
    <SelectInput
      value={form.stockRoomLocation || form.linkedStockRoom || ''}
      onChange={(e) => setForm((prev) => ({ 
        ...prev, 
        stockRoomLocation: e.target.value,
        linkedStockRoom: e.target.value 
      }))}
    >
      <option value="">{isKh ? '-- គ្មានភ្ជាប់ --' : '-- No Link --'}</option>
      {items
        .filter(loc => 
          (loc.area === 'STOCK_ROOM' || loc.area === 'WAREHOUSE') &&
          (loc.categoryDesc || '').toLowerCase().includes((form.categoryDesc || '').toLowerCase())
        )
        .map(loc => (
          <option key={loc.id || loc.code} value={loc.code}>
            {loc.code} - {loc.zone} ({loc.categoryDesc || loc.categoryEn})
          </option>
        ))
      }
    </SelectInput>
    <p className="text-xs text-slate-400 mt-1">
      {isKh 
        ? 'ជ្រើសរើសទីតាំងឃ្លាំងស្តុកដែលផ្ទុកផលិតផលដូចគ្នាសម្រាប់ការបំពេញស្តុករហ័ស'
        : 'Select the stock room location that holds the same product for quick refilling'
      }
    </p>
  </Field>
)}
```

**Update the saveForm function (around line 356):**

Add these fields to the payload:

```javascript
const payload = {
  code: cleanCode,
  fullCode: cleanCode,
  store: form.store.trim() || 'BG01',
  zone: form.zone === 'OTHER' ? (form.customZone.trim() || 'GEN') : form.zone,
  zoneName: form.zoneName.trim(),
  zoneNameKm: form.zoneNameKm.trim(),
  aisle: form.aisle.trim(),
  round: form.aisle.trim(),
  side: form.side.trim(),
  bay: form.bay.trim(),
  block: form.bay.trim(),
  shelf: form.shelf.trim(),
  cell: form.shelf.trim(),
  position: form.position.trim(),
  categoryDesc: form.categoryDesc.trim(),
  categoryEn: form.categoryDesc.trim(),
  categoryKm: form.categoryKm.trim(),
  barcode: (form.barcode || cleanCode).trim(),
  area: form.area,
  remark: form.remark.trim(),
  active: form.active,
  status: form.active ? 'ACTIVE' : 'INACTIVE',
  stockRoomLocation: form.stockRoomLocation || '',  // ADD THIS
  linkedStockRoom: form.linkedStockRoom || '',      // ADD THIS
}
```

**Update openEdit function (around line 329):**

Add these fields when opening edit:

```javascript
const openEdit = (item) => {
  const isMatchingAuto = item.code === buildStandardLocationCode(item)
  setForm({
    id: item.id,
    store: item.store || 'BG01',
    zone: item.zone || 'GRC',
    customZone: item.zone || '',
    zoneName: item.zoneName || item.zone || 'Grocery',
    zoneNameKm: item.zoneNameKm || item.zoneName || '',
    aisle: item.aisle || item.round || 'A01',
    side: item.side || 'L',
    bay: item.bay || item.block || 'B01',
    shelf: item.shelf || item.cell || 'S01',
    position: item.position || 'P01',
    code: item.code || item.fullCode || '',
    isAutoCode: isMatchingAuto,
    categoryDesc: item.categoryDesc || item.categoryEn || '',
    categoryKm: item.categoryKm || '',
    barcode: item.barcode || item.code || '',
    area: item.area || 'STORE',
    remark: item.remark || '',
    active: item.active !== false && item.status !== 'INACTIVE',
    stockRoomLocation: item.stockRoomLocation || '',  // ADD THIS
    linkedStockRoom: item.linkedStockRoom || '',      // ADD THIS
  })
  setFormOpen(true)
}
```

### 3. **Add Refill Management to Navigation**

Update your navigation/routing to include the Refill Management page:

**In `Stock.jsx` or main routing file:**

```javascript
import RefillManagement from './RefillManagement'

// Add to your routes:
{
  path: 'refill-management',
  element: <RefillManagement />
}
```

**Add menu item in Stock module navigation:**

```javascript
{
  id: 'refill',
  name: { en: 'Refill Management', kh: 'ការគ្រប់គ្រងការបំពេញស្តុក' },
  icon: '🔄',
  path: '/admin/stock/refill-management',
}
```

## Usage Workflow

### Step 1: Set Up Location Codes with Stock Room Links

1. Go to **Stock → Location Codes**
2. Edit a **STORE** location code
3. In the form, you'll see **"Linked Stock Room Location"** dropdown
4. Select the matching stock room location that holds the same product
5. Save the location code

**Example:**
- Store Location: `BG01-GRC-A01-L-B01-S01-P01` (Grocery Aisle 1, Bay 1)
- Linked Stock Room: `SR-GRC-R01-B05` (Stock Room Grocery, Round 1, Block 5)

### Step 2: Use Refill Management

1. Go to **Stock → Refill Management**
2. **Scan or Search** for a product barcode or location code
3. System displays:
   - 🏪 **Store Location** (green card) - Where the product is displayed
   - 📦 **Stock Room Location** (orange card) - Where to get refill stock
   - 📋 **Product Information** - Product details
4. **Take a Photo** of the empty shelf or product
5. Enter **Quantity** to refill
6. Add **Notes** if needed
7. Click **"Confirm Refill"**
8. Refill is logged in history and audit feed

### Step 3: View Refill History

- Scroll down on Refill Management page to see recent refills
- Each entry shows:
  - Photo of the refill
  - Store → Stock Room locations
  - Product name
  - Quantity refilled
  - Timestamp and staff name
  - Notes

### Step 4: Check Audit Feed

- Go to **Audit Reports** to see all refill activities
- Filter by `REFILL` entity type
- Export reports for analysis

## Data Storage

### LocalStorage Keys:
- `refill_history` - Stores refill history
- `audit_logs` - Stores audit logs including refills
- `store-mapping-db-v2` / `store_mapping_db` - Stores location codes with links

### Refill Record Structure:
```javascript
{
  id: 'refill-1728123456789',
  timestamp: '2026-10-12T03:42:42.598Z',
  storeLocation: 'BG01-GRC-A01-L-B01-S01-P01',
  stockRoomLocation: 'SR-GRC-R01-B05',
  product: 'Coca Cola 330ml',
  productKh: 'កូកា កូឡា 330ml',
  quantity: 24,
  notes: 'Refilled before lunch rush',
  photo: 'data:image/jpeg;base64,...',
  refillBy: 'john_doe'
}
```

## API Integration (Future)

The system is designed to work with both:
1. **LocalStorage** (current) - For offline/local operation
2. **Backend API** (future) - When connected to backend

To connect to backend:
1. Add API endpoints in `src/api/api.js`:
```javascript
export const refillAPI = {
  getAll: () => request('/admin/refills'),
  create: (data) => request('/admin/refills', { method: 'POST', body: JSON.stringify(data) }),
  getByLocation: (locationCode) => request(`/admin/refills/location/${locationCode}`),
}
```

2. Update RefillManagement.jsx to use API instead of localStorage

## Benefits

✅ **Faster Refilling** - Staff know exactly where to find stock  
✅ **Better Tracking** - All refills are logged with photos  
✅ **Reduced Errors** - Clear linking between store and stock room  
✅ **Audit Trail** - Complete history of all refill activities  
✅ **Mobile Friendly** - Works on phones and tablets  
✅ **Photo Evidence** - Visual confirmation of refills  
✅ **Offline Capable** - Works without internet connection  

## Troubleshooting

### Issue: Stock Room dropdown is empty
**Solution:** Make sure you have created location codes with `area: 'STOCK_ROOM'` or `area: 'WAREHOUSE'`

### Issue: Camera not working
**Solution:** 
- Check browser permissions for camera access
- Use HTTPS (cameras require secure connection)
- Try different browser

### Issue: Refill history not showing
**Solution:** Check browser localStorage is not full or disabled

### Issue: Location codes not linked
**Solution:** 
- Edit store location code
- Select stock room location from dropdown
- Save the location code

## File Structure

```
src/
├── pages/
│   └── Stock/
│       ├── RefillManagement.jsx      (NEW - Main refill module)
│       ├── RefillManagement.css      (NEW - Styles)
│       ├── LocationCodes.jsx         (UPDATE - Add stock room linking)
│       └── Stock.jsx                 (UPDATE - Add refill route)
├── api/
│   └── api.js                        (UPDATE - Add refill API)
└── context/
    └── (existing context files)
```

## Next Steps

1. ✅ Apply the code changes outlined above
2. ✅ Test the location code linking
3. ✅ Test the refill workflow
4. ✅ Train staff on the new system
5. 🔄 Consider backend API integration
6. 🔄 Add barcode scanner hardware support
7. 🔄 Generate reports and analytics

---

**Created:** 2026-10-12  
**Version:** 1.0  
**Status:** Ready for Implementation
