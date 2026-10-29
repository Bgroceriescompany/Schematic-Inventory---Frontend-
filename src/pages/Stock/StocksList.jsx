import { readImportBuffer, readImportWorkbook, readImportTable } from '../../utils/excelImport';
import { STOCK_AREAS, loadAllLocationStock, buildProductLocationIndex, getProductLocationRows, selectLocationStock, sumLocationStock, locationQuantity, locationStockKey, getLocationOptions } from '../../utils/productLocationStock'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { useLanguage } from '../../../context/LanguageContext'
import { useNotifications } from '../../../context/NotificationContext'
import {
  adminProductAPI,
  adminLocationCodeAPI,
  adminBrandAPI,
  adminCategoryAPI,
  adminUnitAPI,
  adminProductGroupAPI,
  adminAdjustmentDocAPI,
  stockAPI,
  receivingAPI,
} from '../../../api/api'
import { useRoles } from '../../../mapping/roles'
import { useAuth } from '../../../mapping/auth'
import { invalidateQuantitiesCache } from './ProductsQuantitiesSection'
import { loadCollection, saveCollection } from './stockStore'
import { ConfirmModal } from './stockUI'
import { PageLoader } from '../../../components/PageLoader'
import { exportStyledExcel } from '../../../utils/excelExport'
import { useTheme } from '../../../context/ThemeContext'
import { CameraBarcodeScannerModal } from '../../../components/CameraBarcodeScannerModal'
import './StocksList.css'
import { PRODUCTS as DEMO_PRODUCTS, CATEGORIES, formatPrice } from '../../../data/products'

// Theme constants — B'Groceries dark admin palette.
const GREEN = 'var(--primary)'
const ORANGE = 'var(--accent)'
const LOW_STOCK_THRESHOLD = 5
const PAGE_SIZE = 10

// Every column offered in the "Choose Column" modal. Field names match the
// backend ProductDto so exports round-trip straight back through Import.
// `get` reads the normalized row object built in useEffect below.
const COLUMN_DEFS = [
  { key: 'code', dto: 'code', label: { en: 'Code', kh: 'កូដ' } },
  { key: 'barcode', dto: 'barCode', label: { en: 'Bar Code', kh: 'បារកូដ' } },
  { key: 'nameKh', dto: 'nameKh', label: { en: 'Second Language', kh: 'ភាសាទី២' } },
  { key: 'name', dto: 'name', label: { en: 'Description', kh: 'ការពិពណ៌នា' }, always: true },
  { key: 'productGroup', dto: 'productGroup', label: { en: 'Product Group', kh: 'ក្រុមផលិតផល' } },
  { key: 'category', dto: 'category', label: { en: 'Category', kh: 'ប្រភេទ' } },
  { key: 'onHand', dto: 'onHand', label: { en: 'Onhand', kh: 'ស្តុកនៅសល់' } },
  { key: 'shelfStock', dto: 'shelfStock', label: { en: 'Store Shelf', kh: 'ស្តុកលើធ្នើ' } },
  { key: 'stockRoomStock', dto: 'stockRoomStock', label: { en: 'Stock Room', kh: 'ស្តុកឃ្លាំង' } },
  { key: 'warehouseStock', dto: 'warehouseStock', label: { en: 'Warehouse', kh: 'ឃ្លាំង' } },
  { key: 'uom', dto: 'uom', label: { en: 'UOM', kh: 'ឯកតាវាស់' } },
  { key: 'basePrice', dto: 'basePrice', label: { en: 'Base Price', kh: 'តម្លៃដើម' } },
  { key: 'averageCost', dto: 'averageCost', label: { en: 'Ava Cost', kh: 'ចំណាយមធ្យម' } },
  { key: 'standardCost', dto: 'standardCost', label: { en: 'Standard Cost', kh: 'ចំណាយស្តង់ដារ' } },
  { key: 'createDate', dto: 'createDate', label: { en: 'Create Date', kh: 'កាលបរិច្ឆេទបង្កើត' } },
  { key: 'country', dto: 'country', label: { en: 'Country', kh: 'ប្រទេស' } },
  { key: 'supplier', dto: 'supplier', label: { en: 'Supplier', kh: 'អ្នកផ្គត់ផ្គង់' } },
  { key: 'partNumber', dto: 'partNumber', label: { en: 'Part Number', kh: 'លេខផ្នែក' } },
  { key: 'brand', dto: 'brand', label: { en: 'Brand', kh: 'ម៉ាក' } },
  { key: 'onPo', dto: 'onPo', label: { en: 'On PO', kh: 'លើ PO' } },
  { key: 'onSo', dto: 'onSo', label: { en: 'On SO', kh: 'លើ SO' } },
  { key: 'availableStock', dto: 'availableStock', label: { en: 'Ava Stock', kh: 'ស្តុកដែលមាន' } },
  { key: 'active', dto: 'active', label: { en: 'Active', kh: 'ដំណើរការ' }, bool: true },
  { key: 'serial', dto: 'serial', label: { en: 'Serial', kh: 'សៀរៀល' } },
  { key: 'expiryDate', dto: 'expiryDate', label: { en: 'Expiry Date', kh: 'ថ្ងៃផុតកំណត់' } },
  { key: 'allowDiscount', dto: 'allowDiscount', label: { en: 'Allow Discount', kh: 'អនុញ្ញាតបញ្ចុះតម្លៃ' }, bool: true },
  { key: 'tax', dto: 'tax', label: { en: 'Tax', kh: 'ពន្ធ' } },
  { key: 'outOfStock', dto: 'outOfStock', label: { en: 'Is Out of Stock', kh: 'អស់ស្តុក' }, bool: true },
  { key: 'stageStatus', label: { en: 'Stage & Location', kh: 'ដំណាក់កាល & ទីតាំង' } },
  { key: 'favorite', dto: 'favorite', label: { en: 'Favorite', kh: 'ដែលចូលចិត្ត' }, bool: true },
]

// Columns shown before the user customizes anything.
const DEFAULT_COLS = ['barcode', 'name', 'category', 'basePrice', 'onHand', 'status']
const LOCATION_COLUMNS = [
  { key: 'matchingLocationCodes', label: { en: 'Matching locations', kh: 'ទីតាំងដែលត្រូវគ្នា' } },
  { key: 'selectedLocationQty', label: { en: 'Qty at selected location', kh: 'បរិមាណនៅទីតាំងដែលបានជ្រើស' } },
]

// Flexible CSV header → DTO field. Our own exports round-trip because the
// normalized header ("barcode", "baseprice"…) hits the same aliases.
const HEADER_ALIASES = {
  // Code variations
  code: 'code',
  productcode: 'code',
  itemcode: 'code',
  sku: 'code',
  id: 'code',

  // Barcode variations
  barcode: 'barCode',
  bar: 'barCode',
  bcode: 'barCode',

  // Name/Description variations (most flexible)
  description: 'name',
  name: 'name',
  productname: 'name',
  itemname: 'name',
  product: 'name',
  item: 'name',
  title: 'name',

  // Second language variations
  secondlanguage: 'nameKh',
  namekh: 'nameKh',
  khmer: 'nameKh',
  khmername: 'nameKh',
  cambodian: 'nameKh',

  // Product group variations
  productgroup: 'productGroup',
  group: 'productGroup',

  // Category variations
  category: 'category',
  cat: 'category',
  type: 'category',

  // Stock quantity variations
  onhand: 'onHand',
  stock: 'onHand',
  quantity: 'onHand',
  qty: 'onHand',
  instock: 'onHand',

  // Unit of measure variations
  uom: 'uom',
  unit: 'uom',
  measure: 'uom',

  // Price variations
  baseprice: 'basePrice',
  price: 'basePrice',
  unitprice: 'basePrice',
  cost: 'basePrice',

  // Average cost variations
  avacost: 'averageCost',
  averagecost: 'averageCost',
  avgcost: 'averageCost',

  // Standard cost variations
  standardcost: 'standardCost',
  stdcost: 'standardCost',

  // Date variations
  createdate: 'createDate',
  date: 'createDate',
  created: 'createDate',

  // Other fields
  country: 'country',
  supplier: 'supplier',
  vendor: 'supplier',
  partnumber: 'partNumber',
  part: 'partNumber',
  brand: 'brand',
  make: 'brand',
  onpo: 'onPo',
  po: 'onPo',
  onso: 'onSo',
  so: 'onSo',
  avastock: 'availableStock',
  availablestock: 'availableStock',
  available: 'availableStock',
  active: 'active',
  status: 'active',
  serial: 'serial',
  serialnumber: 'serial',
  expirydate: 'expiryDate',
  expiredate: 'expiryDate',
  expiry: 'expiryDate',
  allowdiscount: 'allowDiscount',
  discount: 'allowDiscount',
  tax: 'tax',
  isoutofstock: 'outOfStock',
  outofstock: 'outOfStock',
  favorite: 'favorite',
}


// Parse an uploaded .xlsx/.xls/.csv file into { headers, rows } (arrays of strings).
// Intelligently detects the header row by skipping title/banner rows.
async function readExcel(file) {
  return readImportTable(readImportWorkbook(await readImportBuffer(file)), HEADER_ALIASES)
}

const truthy = (v) => /^(true|1|yes|y)$/i.test(String(v).trim())
const numOrEmpty = (v) => (v === '' || v == null ? null : Number(String(v).replace(/,/g, '')))

// Module-level in-memory cache for ultra-fast instant rendering
let cachedProductsList = null
let cachedProductsSource = 'live'
let cachedLocationError = ''
let lastFetchTimestamp = 0
const PRODUCTS_CACHE_TTL = 60000 // 60 seconds fresh cache

export const invalidateProductsCache = () => {
  cachedProductsList = null
  lastFetchTimestamp = 0
}

// "All Products" landing page for the Stocks menu — inventory dashboard on
// the dark admin theme. Tries the live backend first and falls back to the
// bundled demo catalog so the page is never empty.
export const StocksList = () => {
  const { isDark } = useTheme()
  const { lang } = useLanguage()
  const { addNotification } = useNotifications()
  const navigate = useNavigate()
  const importRef = useRef(null)
  const searchInputRef = useRef(null)

  // Clicking a row jumps into the edit form pre-filled with that product.
  // The edit page reads ?id= and loads the full record from the backend.
  const onEditProduct = (product) => navigate(`/admin/products/edit?id=${product.id}`)

  const [confirmAction, setConfirmAction] = useState(null)

  // Delete with a confirm dialog; on success removes the row locally (and
  // clears it from any active filters' source list) without a full reload.
  const onDeleteProduct = (product) => {
    const name = typeof product.name === 'object' ? product.name?.en : product.name
    setConfirmAction({
      title: { en: 'Delete Product', kh: 'លុបផលិតផល' },
      message: {
        en: `Are you sure you want to permanently delete "${name || `#${product.id}`}"? This action cannot be undone.`,
        kh: `តើអ្នកពិតជាចង់លុប "${name || `#${product.id}`}" ចេញជាអចិន្ត្រៃយ៍មែនទេ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។`,
      },
      confirmText: { en: 'Confirm Delete', kh: 'យល់ព្រមលុប' },
      cancelText: { en: 'Cancel', kh: 'បោះបង់' },
      type: 'danger',
      onConfirm: () => {
        setConfirmAction(null)
        setDeletingId(String(product.id))
        adminProductAPI
          .delete(product.id)
          .then(() => {
            setProducts((prev) => {
              const next = prev.filter((p) => String(p.id) !== String(product.id))
              cachedProductsList = next
              return next
            })
            setSelected((prev) => {
              const next = new Set(prev)
              next.delete(String(product.id))
              return next
            })
            invalidateQuantitiesCache()
            window.dispatchEvent(new CustomEvent('products_updated'))
            window.dispatchEvent(new CustomEvent('stock_locations_updated'))
            addNotification({
              type: 'product',
              action: 'delete',
              title: lang === 'en' ? 'Product deleted' : 'បានលុបផលិតផល',
              detail: name,
            })
          })
          .catch((err) => {
            console.error(err)
            // If product was already deleted on server or was a local demo item, remove locally
            if (
              err?.message?.toLowerCase().includes('not found') ||
              err?.message?.includes('404') ||
              err?.status === 404
            ) {
              setProducts((prev) => {
                const next = prev.filter((p) => String(p.id) !== String(product.id))
                cachedProductsList = next
                return next
              })
              setSelected((prev) => {
                const next = new Set(prev)
                next.delete(String(product.id))
                return next
              })
              invalidateQuantitiesCache()
              window.dispatchEvent(new CustomEvent('products_updated'))
              addNotification({
                type: 'product',
                action: 'delete',
                title: lang === 'en' ? 'Product removed' : 'បានដកផលិតផលចេញ',
                detail: name,
              })
            } else {
              addNotification({
                type: 'product',
                action: 'error',
                title: lang === 'en' ? 'Failed to delete product' : 'បរាជ័យក្នុងការលុបផលិតផល',
                detail: err?.message || String(err),
              })
              alert(lang === 'kh' ? `បរាជ័យក្នុងការលុបផលិតផល៖ ${err?.message || err}` : `Failed to delete product: ${err?.message || err}`)
            }
          })
          .finally(() => setDeletingId(null))
      },
    })
  }

  const normalizeDemoProduct = (p, idx) => ({
    ...p,
    id: p.id ?? idx,
    code: p.code || `PRD-${String(p.id ?? idx).padStart(4, '0')}`,
    barCode: p.barCode || p.barcode || `884${String(p.id ?? idx).padStart(10, '0')}`,
    barcode: p.barCode || p.barcode || `884${String(p.id ?? idx).padStart(10, '0')}`,
    nameKh: typeof p.nameKh === 'string' ? p.nameKh : (p.name?.kh || ''),
    description: typeof p.description === 'string' ? p.description : (p.name?.en || ''),
    name: p.name || { en: p.description || '', kh: p.nameKh || '' },
    onHand: Number(p.onHand ?? p.stock ?? 12),
    basePrice: Number(p.basePrice ?? p.price ?? 0),
    image: p.image || p.imageUrl || null,
    imageUrl: p.imageUrl || p.image || null,
  })

  const [products, setProducts] = useState(() => cachedProductsList || [])
  const [source, setSource] = useState(() => cachedProductsSource || 'live')
  const [query, setQuery] = useState('')
  const [scannerOpen, setScannerOpen] = useState(false)
  const [searchBy, setSearchBy] = useState('any') // any | barcode | name | code | secondLanguage
  const [status, setStatus] = useState('all') // all | in | low | out
  const [category, setCategory] = useState('all')
  const [locationAreaFilter, setLocationAreaFilter] = useState('ALL')
  const [locationFilter, setLocationFilter] = useState('ALL')
  const [locationError, setLocationError] = useState(() => cachedLocationError)
  const [locationLoading, setLocationLoading] = useState(false)
  const loadSequence = useRef(0)
  // advanced filter panel
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [brand, setBrand] = useState('all')
  const [supplier, setSupplier] = useState('all')
  const [productType, setProductType] = useState('all')
  const [receiveStageFilter, setReceiveStageFilter] = useState('all') // all | receive_unassigned | receive_all | unassigned | assigned
  // search dropdown & suggestions state
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const searchContainerRef = useRef(null)
  // row selection + pagination
  const [selected, setSelected] = useState(new Set())
  const [page, setPage] = useState(1)
  // choose-column modal: draft edits live here until "Apply"
  const [showColModal, setShowColModal] = useState(false)
  const [visibleCols, setVisibleCols] = useState(() => new Set(DEFAULT_COLS))
  const [colDraft, setColDraft] = useState(visibleCols)
  // excel (CSV) import feedback
  const [importResult, setImportResult] = useState(null) // { ok, fail, errors[] }
  const [importing, setImporting] = useState(false)
  // delete flow: id currently being deleted (shows a spinner on its button)
  const [deletingId, setDeletingId] = useState(null)
  const [pageLoading, setPageLoading] = useState(() => !cachedProductsList)
  const { user } = useAuth()
  const { isRoleAdmin } = useRoles()
  const isAdmin = Boolean(isRoleAdmin?.(user?.role) || user?.role === 'STORE_MANAGER' || user?.role === 'ADMIN' || user?.role === 'IT_DEV')
  const [resetting, setResetting] = useState(false)
  const [selectedStockProduct, setSelectedStockProduct] = useState(null)
  const [stockLocationsModalOpen, setStockLocationsModalOpen] = useState(false)

  const mapBackendItem = (item, index, locationIndex = new Map(), ledgerAvailable = true) => {
    const locs = getProductLocationRows(item, locationIndex)
    const areaQty = area => {
      const rows = selectLocationStock(locs, area)
      return ledgerAvailable ? (rows.length ? locationQuantity(rows) : 0) : null
    }
    const shelfQty = areaQty('STORE')
    const roomQty = areaQty('STOCK_ROOM')
    const warehouseQty = areaQty('WAREHOUSE')
    const recorded = locs.filter(row => !row.assignmentOnly)
    const calculatedOnHand = ledgerAvailable && recorded.length ? sumLocationStock(recorded) : (Number(item.onHand ?? item.stock ?? 0) || 0)

    return {
      id: item.id ?? index,
      name:
        typeof item.name === 'object' && item.name !== null
          ? { en: item.name.en ?? '', kh: item.name.kh ?? item.name.en ?? '' }
          : {
              en: String(item.description ?? item.name ?? ''),
              kh: String(item.secondLanguage ?? item.nameKh ?? item.name ?? ''),
            },
      category: item.category || 'other',
      oldPrice: item.oldPrice ? Number(item.oldPrice) : null,
      // blob: URLs died with the page that created them — drop them so the
      // placeholder shows instead of a permanently broken <img>
      image:
        typeof item.imageUrl === 'string' && item.imageUrl && !item.imageUrl.startsWith('blob:')
          ? item.imageUrl
          : null,
      // full ProductDto passthrough for the extended columns
      code: item.code ?? item.sku ?? '',
      sku: item.sku ?? item.code ?? '',
      barCode: item.barCode ?? item.barcode ?? item.code ?? item.sku ?? '',
      barcode: item.barCode ?? item.barcode ?? item.code ?? item.sku ?? '',
      nameKh: typeof item.nameKh === 'string' ? item.nameKh : (item.secondLanguage ?? ''),
      description: typeof item.description === 'string' ? item.description : (typeof item.name === 'string' ? item.name : ''),
      secondLanguage: typeof item.secondLanguage === 'string' ? item.secondLanguage : (typeof item.nameKh === 'string' ? item.nameKh : ''),
      mainStoreLocationCode: item.mainStoreLocationCode ?? item.storeLocationCode ?? '',
      stockRoomLocationCode: item.stockRoomLocationCode ?? item.stockLocationCode ?? '',
      locationCode: item.locationCode ?? '',
      // Per-location stock quantities
      onHand: calculatedOnHand,
      shelfStock: shelfQty,
      stockRoomStock: roomQty,
      warehouseStock: warehouseQty,
      ledgerAvailable,
      stockLocations: locs,
      uom: item.uom ?? item.unit ?? '',
      basePrice: Number(item.basePrice ?? item.price) || 0,
      averageCost: item.averageCost ?? '',
      standardCost: item.standardCost ?? '',
      createDate: item.createDate ?? '',
      country: item.country ?? '',
      supplier: item.supplier ?? '',
      partNumber: item.partNumber ?? '',
      brand: item.brand ?? '',
      onPo: item.onPo ?? '',
      onSo: item.onSo ?? '',
      availableStock: item.availableStock ?? '',
      active: item.active !== false,
      serial: item.serial ?? '',
      expiryDate: item.expiryDate ?? '',
      allowDiscount: item.allowDiscount !== false,
      tax: item.tax ?? '',
      outOfStock: !!item.outOfStock,
      favorite: !!item.favorite,
    }
  }

  // Read every stock page and merge location assignments without inventing quantities.
  const loadProducts = async (force = false) => {
    const sequence = ++loadSequence.current
    const isFresh = cachedProductsList && (Date.now() - lastFetchTimestamp < PRODUCTS_CACHE_TTL)
    if (!force && isFresh) {
      setProducts(cachedProductsList)
      setSource(cachedProductsSource)
      setLocationError(cachedLocationError)
      setPageLoading(false)
      return
    }
    if (!cachedProductsList) setPageLoading(true)
    setLocationLoading(true)
    try {
      const [prodRes, stockRes, locRes, stagingRes] = await Promise.allSettled([
        adminProductAPI.getAll(),
        loadAllLocationStock(params => stockAPI.getOnHand(params)),
        adminLocationCodeAPI.getAll(),
        typeof receivingAPI?.getStagingInventory === 'function'
          ? receivingAPI.getStagingInventory()
          : Promise.resolve({ data: [] }),
      ])
      if (sequence !== loadSequence.current) return
      const stockAvailable = stockRes.status === 'fulfilled'
      const locationsAvailable = locRes.status === 'fulfilled' && Array.isArray(locRes.value?.data)
      const stagingAvailable = stagingRes.status === 'fulfilled'
      const stagingItems = stagingAvailable && Array.isArray(stagingRes.value?.data || stagingRes.value)
        ? (stagingRes.value?.data || stagingRes.value)
        : []
      const stagingSet = new Set(
        stagingItems.map(s => String(s.productId || s.productSku || '')).filter(Boolean)
      )
      const error = !stockAvailable ? 'Location quantities are unavailable. Retry to load current balances.' : !locationsAvailable ? 'Location assignments are unavailable. Only recorded stock is shown.' : ''
      setLocationError(error)
      if (prodRes.status === 'fulfilled' && Array.isArray(prodRes.value?.data)) {
        const index = buildProductLocationIndex(stockAvailable ? stockRes.value : [], locationsAvailable ? locRes.value.data : [])
        const mapped = prodRes.value.data.map((item, idx) => {
          const m = mapBackendItem(item, idx, index, stockAvailable)
          if (stagingSet.has(String(item.id)) || stagingSet.has(String(item.sku)) || stagingSet.has(String(item.code))) {
            m.inStaging = true
          }
          return m
        })
        cachedProductsList = mapped
        cachedProductsSource = 'live'
        cachedLocationError = error
        lastFetchTimestamp = error ? 0 : Date.now()
        setProducts(mapped)
        setSource('live')
      } else {
        setLocationError('Products could not be refreshed. Previously loaded data may be out of date.')
        lastFetchTimestamp = 0
      }
    } finally {
      if (sequence === loadSequence.current) { setPageLoading(false); setLocationLoading(false) }
    }
  }

  useEffect(() => {
    loadProducts()
    const handleSync = () => loadProducts(true)
    const events = ['products_updated', 'stock_locations_updated', 'refill_history_updated', 'storage']
    events.forEach(event => window.addEventListener(event, handleSync))
    return () => { loadSequence.current++; events.forEach(event => window.removeEventListener(event, handleSync)) }
  }, [])

  const handleResetAllProducts = () => {
    if (!isAdmin) return
    setConfirmAction({
      title: { en: 'Reset All Products', kh: 'កំណត់ផលិតផលទាំងអស់ឡើងវិញ' },
      message: {
        en: `Are you sure you want to reset all ${products.length} products? This will permanently delete all products in the catalog. This action cannot be undone.`,
        kh: `តើអ្នកពិតជាចង់កំណត់ផលិតផលទាំងអស់ទាំង ${products.length} ឡើងវិញមែនទេ? សកម្មភាពនេះនឹងលុបផលិតផលទាំងអស់ចេញពីកាតាឡុក។ សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។`,
      },
      confirmText: { en: 'Yes, Reset All', kh: 'យល់ព្រម កំណត់ឡើងវិញទាំងអស់' },
      cancelText: { en: 'Cancel', kh: 'បោះបង់' },
      type: 'danger',
      onConfirm: async () => {
        setConfirmAction(null)
        setResetting(true)
        try {
          // Delete all current products
          const deletePromises = products.map((p) =>
            adminProductAPI.delete(p.id).catch((err) => console.warn('Delete product error:', p.id, err))
          )
          await Promise.allSettled(deletePromises)

          // Reset memory caches
          cachedProductsList = []
          invalidateQuantitiesCache()

          // Notify all components
          window.dispatchEvent(new CustomEvent('products_updated'))

          // Reload products
          await loadProducts(true)
          setSelected(new Set())

          addNotification({
            type: 'product',
            action: 'delete',
            title: lang === 'en' ? '✅ All products have been reset' : '✅ ផលិតផលទាំងអស់ត្រូវបានកំណត់ឡើងវិញ',
            detail: lang === 'en' ? 'The catalog has been cleared.' : 'កាតាឡុកត្រូវបានសម្អាតរួចរាល់។',
          })
        } catch (err) {
          console.error('Reset all products error:', err)
          addNotification({
            type: 'error',
            action: 'delete',
            title: lang === 'en' ? '❌ Failed to reset products' : '❌ បរាជ័យក្នុងការកំណត់ផលិតផលឡើងវិញ',
            detail: err?.message || String(err),
          })
        } finally {
          setResetting(false)
        }
      },
    })
  }

  // stock state helper: out → low (≤ threshold) → in
  const stockState = (stock) => {
    const n = Number(stock) || 0
    if (n <= 0) return 'out'
    if (n <= LOW_STOCK_THRESHOLD) return 'low'
    return 'in'
  }

  // Location Stage & Assignment helpers
  const isStagingLocation = (loc) => {
    if (!loc) return false
    const code = String(loc.locationCode || loc.locationFullCode || loc.code || '').toUpperCase().trim()
    const id = String(loc.locationId || loc.id || '').toLowerCase().trim()
    if (id === 'loc-staging-rcv') return true
    if (code === 'RECEIVING-STAGE' || code === 'RECEIVE-STAGE' || code === 'STAGE-RECEIVE') return true
    if (code.includes('RCV') || code.includes('RECEIV') || code.includes('STAGE') || code.includes('STAGING')) return true
    return false
  }

  const isStorageLocation = (loc) => {
    if (!loc) return false
    const code = String(loc.locationCode || loc.locationFullCode || loc.code || '').toUpperCase().trim()
    if (!code) return false
    if (isStagingLocation(loc)) return false
    return true
  }

  const getProductStageInfo = (product) => {
    if (!product) return { hasReceiveStage: false, stagingQty: 0, hasAssignedLocation: false, isReceiveUnassigned: false, assignedCodes: '', stagingCode: '' }
    const locs = product.stockLocations || []
    const stagingRows = locs.filter(isStagingLocation)
    const stagingQty = stagingRows.reduce((sum, r) => sum + (Number.isFinite(r.qty) && r.qty > 0 ? r.qty : 0), 0)
    const hasReceiveStage = stagingQty > 0

    const storageRows = locs.filter(r => isStorageLocation(r) && !r.assignmentOnly && r.qty > 0)
    const hasStorageRows = storageRows.length > 0
    const hasMainStore = Boolean(product.mainStoreLocationCode && !isStagingLocation({ code: product.mainStoreLocationCode }))
    const hasStockRoom = Boolean(product.stockRoomLocationCode && !isStagingLocation({ code: product.stockRoomLocationCode }))
    const hasStoreLoc = Boolean(product.storeLocationCode && !isStagingLocation({ code: product.storeLocationCode }))
    const hasStockLoc = Boolean(product.stockLocationCode && !isStagingLocation({ code: product.stockLocationCode }))
    const hasLocationProp = Boolean(product.locationCode && !isStagingLocation({ code: product.locationCode }))

    const hasAssignedLocation = hasStorageRows
    const isReceiveUnassigned = hasReceiveStage

    const assignedCodes = [
      ...new Set([
        ...storageRows.map(r => r.locationCode || r.locationFullCode).filter(Boolean),
        product.mainStoreLocationCode,
        product.stockRoomLocationCode,
        product.storeLocationCode,
        product.stockLocationCode,
        product.locationCode,
      ].filter(c => c && !isStagingLocation({ code: c })))
    ].join(', ')

    return {
      hasReceiveStage,
      stagingQty,
      hasAssignedLocation,
      isReceiveUnassigned,
      assignedCodes,
      stagingCode: stagingRows[0]?.locationCode || 'RECEIVING-STAGE',
    }
  }

  // distinct non-empty values of a field, for the advanced filter dropdowns
  const uniqueValues = (field) =>
    [...new Set(products.map((p) => p[field]).filter(Boolean))].sort()

  const getBarcode = (p) => {
    return p.barCode || p.barcode || p.code || (p.id != null ? String(p.id) : '')
  }

  const getDescription = (p) => {
    if (typeof p.name === 'object' && p.name !== null) return p.name.en || p.name.kh || ''
    return p.description || p.name || ''
  }

  const getSecondLanguage = (p) => {
    if (typeof p.name === 'object' && p.name !== null) return p.name.kh || ''
    return p.secondLanguage || p.nameKh || ''
  }

  const getProductCode = (p) => {
    return p.code || (p.id != null ? String(p.id) : '')
  }

  const locationScoped = locationAreaFilter !== 'ALL' || locationFilter !== 'ALL'
  const locationOptions = useMemo(() => getLocationOptions(products, locationAreaFilter), [products, locationAreaFilter])
  const scopedProducts = useMemo(() => products.flatMap(product => {
    const matchingLocations = selectLocationStock(product.stockLocations, locationAreaFilter, locationFilter)
    if (locationScoped && !matchingLocations.some(r => !r.assignmentOnly && r.qty > 0)) return []
    return [{ ...product, matchingLocations,
      selectedLocationQty: product.ledgerAvailable === false ? null : locationQuantity(matchingLocations),
      matchingLocationCodes: [...new Set(matchingLocations.map(row => row.locationCode || row.locationFullCode || row.locationId))].join(', '),
    }]
  }), [products, locationAreaFilter, locationFilter, locationScoped])
  const displayedQuantity = product => locationScoped ? product.selectedLocationQty : product.onHand

  // Real-time stage counts for filter badges
  const receiveCounts = useMemo(() => {
    let unassigned = 0
    let totalReceive = 0
    let noLocation = 0
    let assigned = 0
    products.forEach((p) => {
      const info = getProductStageInfo(p)
      if (info.isReceiveUnassigned) unassigned++
      if (info.hasReceiveStage) totalReceive++
      if (!info.hasAssignedLocation) noLocation++
      if (info.hasAssignedLocation) assigned++
    })
    return { unassigned, totalReceive, noLocation, assigned }
  }, [products])

  // Search Autocomplete Suggestions logic
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const searchSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const results = []
    for (const p of scopedProducts) {
      const barcodeStr = String(getBarcode(p)).toLowerCase()
      const descStr = String(getDescription(p)).toLowerCase()
      const secondLangStr = String(getSecondLanguage(p)).toLowerCase()
      const codeStr = String(getProductCode(p)).toLowerCase()
      const idStr = String(p.id != null ? p.id : '').toLowerCase()

      let match = false
      if (searchBy === 'barcode') match = barcodeStr.includes(q)
      else if (searchBy === 'code') match = codeStr.includes(q) || idStr.includes(q)
      else if (searchBy === 'name' || searchBy === 'description') match = descStr.includes(q) || secondLangStr.includes(q)
      else if (searchBy === 'secondLanguage') match = secondLangStr.includes(q)
      else match = barcodeStr.includes(q) || descStr.includes(q) || secondLangStr.includes(q) || codeStr.includes(q) || idStr.includes(q)

      if (match) {
        results.push(p)
        if (results.length >= 8) break
      }
    }
    return results
  }, [scopedProducts, query, searchBy])

  const handleSelectSuggestion = (p) => {
    if (searchBy === 'barcode') {
      setQuery(getBarcode(p))
    } else if (searchBy === 'code') {
      setQuery(getProductCode(p))
    } else {
      setQuery(getDescription(p))
    }
    setShowSuggestions(false)
    setHighlightedIndex(-1)
    setPage(1)
  }

  const handleSearchKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!showSuggestions && query.trim()) {
        setShowSuggestions(true)
        setHighlightedIndex(0)
      } else if (searchSuggestions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % searchSuggestions.length)
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (searchSuggestions.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + searchSuggestions.length) % searchSuggestions.length)
      }
    } else if (e.key === 'Enter') {
      if (showSuggestions && highlightedIndex >= 0 && highlightedIndex < searchSuggestions.length) {
        e.preventDefault()
        handleSelectSuggestion(searchSuggestions[highlightedIndex])
      } else {
        setShowSuggestions(false)
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false)
      setHighlightedIndex(-1)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return scopedProducts.filter((product) => {
      const matchesCategory = category === 'all' || product.category === category
      const qty = displayedQuantity(product)
      const matchesStatus = status === 'all' || (qty !== null && stockState(qty) === status)
      const matchesBrand = brand === 'all' || (product.brand || '') === brand
      const matchesSupplier = supplier === 'all' || (product.supplier || '') === supplier

      // Receive Stage & Location filter
      const stageInfo = getProductStageInfo(product)
      let matchesStage = true
      if (receiveStageFilter === 'receive_unassigned') {
        matchesStage = stageInfo.isReceiveUnassigned
      } else if (receiveStageFilter === 'receive_all') {
        matchesStage = stageInfo.hasReceiveStage
      } else if (receiveStageFilter === 'unassigned') {
        matchesStage = !stageInfo.hasAssignedLocation
      } else if (receiveStageFilter === 'assigned') {
        matchesStage = stageInfo.hasAssignedLocation
      }

      if (!matchesCategory || !matchesStatus || !matchesBrand || !matchesSupplier || !matchesStage) {
        return false
      }

      if (!q) {
        return true
      }

      const barcodeStr = String(getBarcode(product)).toLowerCase()
      const descStr = String(getDescription(product)).toLowerCase()
      const secondLangStr = String(getSecondLanguage(product)).toLowerCase()
      const codeStr = String(getProductCode(product)).toLowerCase()
      const idStr = String(product.id != null ? product.id : '').toLowerCase()

      let matchesQuery = false
      if (searchBy === 'barcode') {
        matchesQuery = barcodeStr.includes(q)
      } else if (searchBy === 'code') {
        matchesQuery = codeStr.includes(q) || idStr.includes(q)
      } else if (searchBy === 'name' || searchBy === 'description') {
        matchesQuery = descStr.includes(q) || secondLangStr.includes(q)
      } else if (searchBy === 'secondLanguage') {
        matchesQuery = secondLangStr.includes(q)
      } else {
        // 'any' default: barcode, description/name (en & kh), code, id
        matchesQuery =
          barcodeStr.includes(q) ||
          descStr.includes(q) ||
          secondLangStr.includes(q) ||
          codeStr.includes(q) ||
          idStr.includes(q)
      }

      return matchesQuery
    })
  }, [scopedProducts, query, searchBy, category, status, brand, supplier, receiveStageFilter, locationScoped])

  // Catalog KPIs follow the selected area/location; table summary follows every filter.
  const kpis = useMemo(() => {
    let totalValue = 0
    let lowStock = 0
    let outOfStock = 0
    scopedProducts.forEach((product) => {
      if (displayedQuantity(product) === null) return
      totalValue += (Number(product.basePrice) || 0) * (Number(displayedQuantity(product)) || 0)
      const state = stockState(displayedQuantity(product))
      if (state === 'low') lowStock += 1
      if (state === 'out') outOfStock += 1
    })
    return [
      { key: 'total', label: { en: 'Total Products', kh: 'ផលិតផលសរុប' }, value: String(scopedProducts.length), icon: <BoxIcon />, tone: 'green', clickable: true },
      { key: 'low', label: { en: 'Low Stock', kh: 'ស្តុកតិច' }, value: String(lowStock), icon: <AlertIcon />, tone: 'orange', clickable: true },
      { key: 'out', label: { en: 'Out of Stock', kh: 'អស់ស្តុក' }, value: String(outOfStock), icon: <XCircleIcon />, tone: 'red', clickable: true },
      { key: 'value', label: { en: 'Total Value', kh: 'តម្លៃសរុប' }, value: formatPrice(totalValue), icon: <DollarIcon />, tone: 'navy', clickable: false },
    ]
  }, [scopedProducts, locationScoped])

  // KPI widgets act as one-click filters on the table.
  const onKpiClick = (key) => {
    if (key === 'total') { setStatus('all'); setPage(1); return }
    if (key === 'value') return
    setStatus(key)
    setPage(1)
  }

  const usedCategories = useMemo(() => {
    const keys = [...new Set(products.map((product) => product.category).filter(Boolean))]
    return CATEGORIES.filter((c) => keys.includes(c.key))
  }, [products])

  const locationSummary = useMemo(() => {
    const quantities = new Map()
    let unknown = 0
    let totalQty = 0
    for (const product of filtered) {
      const qty = displayedQuantity(product)
      if (qty === null) { unknown++; continue }
      totalQty += qty
      const rawUnit = (product.uom || 'units').trim()
      // Group case-insensitively so "Bottle" and "BOTTLE" or "Pack" and "PACK" combine nicely
      const existingKey = [...quantities.keys()].find(k => k.toLowerCase() === rawUnit.toLowerCase())
      const targetKey = existingKey || rawUnit
      quantities.set(targetKey, (quantities.get(targetKey) || 0) + qty)
    }

    // Only include positive quantities to eliminate zero-quantity spam
    const positiveEntries = [...quantities.entries()].filter(([, qty]) => qty > 0)
    positiveEntries.sort((a, b) => b[1] - a[1]) // largest quantities first

    let displayEntries = positiveEntries
    if (displayEntries.length === 0 && quantities.size > 0) {
      // If all items have 0 quantity, pick the first unit
      const firstUnit = [...quantities.keys()][0] || 'units'
      displayEntries = [[firstUnit, 0]]
    }

    const text = displayEntries.map(([unit, qty]) => `${qty.toLocaleString()} ${unit}`).join(' · ') || '—'
    const breakdown = displayEntries.map(([unit, qty]) => ({
      unit,
      qty,
      formatted: `${qty.toLocaleString()} ${unit}`
    }))

    return { unknown, text, breakdown, totalQty }
  }, [filtered, locationScoped])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const allOnPageSelected = paged.length > 0 && paged.every((p) => selected.has(String(p.id)))

  const toggleAllOnPage = () =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (allOnPageSelected) paged.forEach((p) => next.delete(String(p.id)))
      else paged.forEach((p) => next.add(String(p.id)))
      return next
    })

  const toggleOne = (id) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  // keep at least one column visible so the table never renders empty-headed
  const toggleColDraft = (key) =>
    setColDraft((prev) => {
      const next = new Set(prev)
      if (next.has(key)) {
        if (next.size > 1) next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })

  const openColModal = () => {
    setColDraft(new Set(visibleCols))
    setShowColModal(true)
  }

  const applyColumns = () => {
    setVisibleCols(new Set(colDraft))
    setShowColModal(false)
  }

  // restore the default column selection inside the open modal
  const resetColumns = () => setColDraft(new Set(DEFAULT_COLS))

  const clearFilters = () => {
    setLocationAreaFilter('ALL')
    setLocationFilter('ALL')
    setQuery('')
    setSearchBy('any')
    setStatus('all')
    setCategory('all')
    setBrand('all')
    setSupplier('all')
    setProductType('all')
    setReceiveStageFilter('all')
    setPage(1)
  }

  const activeFilterCount =
    (locationAreaFilter !== 'ALL' ? 1 : 0) +
    (locationFilter !== 'ALL' ? 1 : 0) +
    (query ? 1 : 0) +
    (status !== 'all' ? 1 : 0) +
    (category !== 'all' ? 1 : 0) +
    (brand !== 'all' ? 1 : 0) +
    (supplier !== 'all' ? 1 : 0) +
    (productType !== 'all' ? 1 : 0) +
    (receiveStageFilter !== 'all' ? 1 : 0)

  /* ---------- Excel import / export ---------- */

  // Blank template = every DTO column header + multiple example rows with instructions.
  const exportTemplate = () => {
    const header = COLUMN_DEFS.map((c) => c.dto)

    // Instruction row (will appear as first data row)
    const instructions = [
      '← Required',                                    // code
      'Product barcode',                               // barCode
      'ឈ្មោះភាសាខ្មែរ',                               // nameKh
      '← Required: Product name in English',           // name
      'Optional group',                                // productGroup
      'Fruits, Meat, Dairy, etc.',                    // category
      '100 (number)',                                  // onHand
      'kg, L, piece, box, etc.',                      // uom
      '5.50 (number)',                                 // basePrice
      '4.20 (number)',                                 // averageCost
      '4.50 (number)',                                 // standardCost
      '2026-10-14',                                    // createDate
      'Cambodia, Thailand, etc.',                      // country
      'Supplier name',                                 // supplier
      'Part number',                                   // partNumber
      'Brand name',                                    // brand
      '0',                                             // onPo
      '0',                                             // onSo
      '100',                                           // availableStock
      'true/false',                                    // active
      'Serial if needed',                              // serial
      '2027-12-31',                                    // expiryDate
      'true/false',                                    // allowDiscount
      '0',                                             // tax
      'true/false',                                    // outOfStock
      'true/false',                                    // favorite
    ]

    // Example 1: Fresh produce
    const example1 = [
      'PRD-001',
      '8886459000015',
      'ក្រូចពោធិ៍ស្វាយ',
      'Fresh Orange (imported)',
      'Fresh Fruits',
      'Fruits & Vegetables',
      150,
      'kg',
      3.99,
      2.80,
      3.00,
      '2026-10-14',
      'Thailand',
      'Fresh Harvest Co.',
      '',
      'Farm Fresh',
      20,
      5,
      165,
      true,
      '',
      '2026-10-21',
      true,
      0,
      false,
      false
    ]

    // Example 2: Packaged goods
    const example2 = [
      'PRD-002',
      '8850123456789',
      'នំបុ័ងសណ្តែក',
      'Peanut Butter Cookies (500g)',
      'Snacks',
      'Bakery & Bread',
      80,
      'pack',
      4.50,
      3.20,
      3.50,
      '2026-10-14',
      'Cambodia',
      'BG Suppliers Ltd.',
      'PB-500',
      "B'Groceries",
      0,
      0,
      80,
      true,
      '',
      '2027-06-30',
      true,
      0,
      false,
      true
    ]

    // Example 3: Beverage
    const example3 = [
      'PRD-003',
      '8992753100028',
      'ទឹកក្រូចពិសេស',
      'Premium Orange Juice (1L)',
      'Beverages',
      'Drinks',
      200,
      'bottle',
      2.99,
      1.80,
      2.00,
      '2026-10-14',
      'Vietnam',
      'Tropical Drinks Inc.',
      'TRO-1000',
      'Tropicana',
      50,
      10,
      240,
      true,
      '',
      '2026-12-31',
      true,
      0,
      false,
      false
    ]

    exportStyledExcel({
      filename: 'b-groceries-product-import-template.xlsx',
      sheetName: 'Products Template',
      title: 'B\'GROCERIES PRODUCT IMPORT TEMPLATE',
      subtitle: 'Fill in this template with your products and import it to add bulk inventory. First row shows field descriptions.',
      headers: header,
      data: [instructions, example1, example2, example3],
    })
  }

  const exportCurrent = () => {
    const cols = [...COLUMN_DEFS.filter((c) => visibleCols.has(c.key)), ...(locationScoped ? LOCATION_COLUMNS : [])]
    const header = cols.map((c) => (typeof c.label === 'object' ? c.label.en : c.label || c.dto))
    const rows = filtered.map((p) =>
      cols.map((c) => (c.bool ? (p[c.key] ? 'Active' : 'Inactive') : p[c.key] ?? ''))
    )
    exportStyledExcel({
      filename: 'b-groceries-products-inventory.xlsx',
      sheetName: 'Products',
      title: 'PRODUCTS & INVENTORY CATALOG REPORT',
      subtitle: `Category: ${category} · Brand: ${brand} · Supplier: ${supplier} · Status: ${status} · Stage: ${receiveStageFilter} · Area: ${locationAreaFilter} · Location: ${locationOptions.find(option => option.key === locationFilter)?.code || locationFilter}`,
      headers: header,
      data: rows,
      summary: {
        'Total Products': rows.length,
        ...(locationScoped ? { 'Recorded quantity at selection': locationSummary.text, 'Products without recorded quantity': locationSummary.unknown } : {}),
        'Active': filtered.filter((p) => p.status === 'active' || p.active !== false).length,
      },
    })
  }

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow re-selecting the same file
    if (!file) return

    console.log('📥 Starting product import from:', file.name)
    setImporting(true)
    setImportResult(null)

    try {
      // Validate file type
      const validExtensions = ['.xlsx', '.xls', '.csv']
      const fileExt = file.name.toLowerCase().substring(file.name.lastIndexOf('.'))
      if (!validExtensions.includes(fileExt)) {
        throw new Error(lang === 'en'
          ? `Invalid file type. Please upload ${validExtensions.join(', ')} files only.`
          : `ប្រភេទឯកសារមិនត្រឹមត្រូវ។ សូមបង្ហោះតែឯកសារ ${validExtensions.join(', ')} ប៉ុណ្ណោះ។`)
      }

      console.log('📋 Reading Excel file...')
      const { headers, rows, rowNumbers } = await readExcel(file)

      if (!headers || headers.length === 0) {
        throw new Error(lang === 'en' ? 'File has no header row. Please use the template format.' : 'ឯកសារគ្មានក្បាល។ សូមប្រើទម្រង់គំរូ។')
      }

      if (rows.length < 1) {
        throw new Error(lang === 'en' ? 'File has no data rows. Please add at least one product.' : 'ឯកសារគ្មានទិន្នន័យ។ សូមបន្ថែមផលិតផលយ៉ាងហោចណាស់មួយ។')
      }

      console.log(`✅ Excel parsed: ${headers.length} columns, ${rows.length} rows`)
      console.log('📊 Original Headers:', headers)

      // map header row → DTO fields via aliases; unknown headers are skipped
      const colMap = headers.map((h) => {
        const normalized = h.toLowerCase().replace(/[^a-z0-9]/g, '')
        const mapped = HEADER_ALIASES[normalized] || null
        return mapped
      })

      console.log('🔄 Column mapping:', colMap.map((dto, idx) => dto ? `${headers[idx]} → ${dto}` : `${headers[idx]} → (ignored)`))

      // Check if we have at least one name/description field
      const hasDescription = colMap.includes('name')
      const mappedColumns = colMap.filter(Boolean)

      console.log(`✓ Mapped ${mappedColumns.length} of ${headers.length} columns`)

      // More flexible validation - just need ANY data field
      if (mappedColumns.length === 0) {
        throw new Error(lang === 'en'
          ? `No recognized columns found in Excel file. Found columns: [${headers.join(', ')}]. Please check the file format or use the template.`
          : `រកមិនឃើញជួរឈរដែលស្គាល់នៅក្នុងឯកសារ Excel។ ជួរឈរដែលរកឃើញ: [${headers.join(', ')}]។ សូមពិនិត្យទម្រង់ឯកសារ ឬប្រើគំរូ។`)
      }

      if (!hasDescription) throw new Error('A Product Name / Description column is required. Use the import template.');

      console.log(`🚀 Processing ${rows.length} products...`)

      const errors = []
      const warnings = []
      const createdProducts = []
      let ok = 0
      let skipped = 0

      for (let i = 0; i < rows.length; i++) {
        const rowNum = rowNumbers[i]
        const cells = rows[i]

        // Skip completely empty rows
        if (cells.every(c => !c || String(c).trim() === '')) {
          skipped++
          warnings.push(`Row ${rowNum}: Empty row skipped`)
          continue
        }

        const record = {}
        colMap.forEach((dto, idx) => {
          if (dto && cells[idx] !== undefined && cells[idx] !== '') {
            record[dto] = String(cells[idx]).trim()
          }
        })

        // Try to find a name from any available field
        let name = String(record.name || '').trim()
        if (!name) {
          // Try to use code as name if name is missing
          name = String(record.code || '').trim()
          if (name) {
            record.name = name
            console.log(`  ℹ️ Row ${rowNum}: Using code "${name}" as product name`)
          }
        }

        if (!name) {
          errors.push(`Row ${rowNum}: Cannot determine product name/description from available data`)
          continue
        }

        // Auto-generate code if missing
        if (!record.code) {
          const timestamp = Date.now()
          const random = Math.floor(Math.random() * 1000)
          record.code = `PRD-${timestamp}-${random}`
          console.log(`  ℹ️ Row ${rowNum}: Auto-generated code: ${record.code}`)
        }

        // Invalid stock values must reject a row instead of becoming zero during conversion.
        const rawQty = String(record.onHand ?? '').trim().replace(/,/g, '');
        if (rawQty && (!Number.isSafeInteger(Number(rawQty)) || Number(rawQty) < 0)) {
          errors.push(`Row ${rowNum} (${name}): QTY must be a non-negative whole number`);
          continue;
        }
        // Convert numeric fields
        const numeric = ['onHand', 'basePrice', 'averageCost', 'standardCost', 'tax']
        const invalidNumber = numeric.find(f => record[f] != null && record[f] !== '' && (!Number.isFinite(numOrEmpty(record[f])) || numOrEmpty(record[f]) < 0));
        if (invalidNumber) { errors.push(`Row ${rowNum}: ${invalidNumber} must be a non-negative number`); continue; }
        numeric.forEach((f) => {
          if (f in record) {
            const val = numOrEmpty(record[f])
            if (record[f] && val === null) {
              warnings.push(`Row ${rowNum}: Invalid number for ${f}: "${record[f]}"`)
            }
            record[f] = val
          }
        })

        // Convert boolean fields
        ;['active', 'allowDiscount'].forEach((f) => {
          if (f in record) record[f] = truthy(record[f])
        })
        ;['outOfStock', 'favorite'].forEach((f) => {
          if (f in record) record[f] = truthy(record[f])
        })

        try {
          console.log(`  → Processing row ${rowNum}: ${name}`)
          const importedQty = Number(record.onHand ?? 0);
          if (!Number.isSafeInteger(importedQty) || importedQty < 0) {
            throw new Error('QTY must be a non-negative whole number');
          }
          const createdRes = await adminProductAPI.importStock({
            product: { active: true, allowDiscount: true, ...record, onHand: 0, stockQty: 0 },
            qty: importedQty, reference: 'IMP-' + file.name + '-' + rowNum + '-' + record.code,
            expiryDate: record.expiryDate || null,
          });
          if (createdRes?.success === false || !createdRes?.data?.id) throw new Error(createdRes?.message || 'Import was not confirmed');
          const createdItem = { ...record, ...createdRes.data, onHand: importedQty };
          createdProducts.push(createdItem)
          ok += 1
          console.log(`    ✓ Created: ${name}`)
        } catch (err) {
          const errorMsg = err.message || String(err)
          errors.push(`Row ${rowNum} (${name}): ${errorMsg}`)
          console.error(`    ✗ Failed row ${rowNum}:`, errorMsg)
        }
      }

      console.log(`✅ Import completed: ${ok} success, ${errors.length} failed, ${skipped} skipped`)

      // --- Post-Import Sync: Brands, Categories, UOM, Groups, Quantities, Adjustment Docs ---
      if (ok > 0) {
        // 1. Sync Brands
        const importedBrands = [...new Set(createdProducts.map((p) => p.brand).filter((b) => b && String(b).trim() !== ''))]
        if (importedBrands.length > 0) {
          try {
            const bRes = await adminBrandAPI.getAll()
            const existingBrands = Array.isArray(bRes?.data) ? bRes.data : []
            const existingBrandNames = new Set(existingBrands.map((b) => (b.description || '').trim().toLowerCase()))
            for (const brandName of importedBrands) {
              const clean = String(brandName).trim()
              if (!existingBrandNames.has(clean.toLowerCase())) {
                await adminBrandAPI.create({
                  description: clean,
                  nameKh: clean,
                  active: true,
                })
                existingBrandNames.add(clean.toLowerCase())
              }
            }
            window.dispatchEvent(new CustomEvent('brands_updated'))
          } catch (bErr) {
            console.warn('Brand auto-sync error:', bErr)
          }
        }

        // 2. Sync Categories
        const importedCategories = [...new Set(createdProducts.map((p) => p.category).filter((c) => c && String(c).trim() !== '' && c !== 'other'))]
        if (importedCategories.length > 0) {
          try {
            const cRes = await adminCategoryAPI.getAll()
            const existingCats = Array.isArray(cRes?.data) ? cRes.data : []
            const existingCatNames = new Set(existingCats.map((c) => (c.description || '').trim().toLowerCase()))
            for (const catName of importedCategories) {
              const clean = String(catName).trim()
              if (!existingCatNames.has(clean.toLowerCase())) {
                await adminCategoryAPI.create({
                  description: clean,
                  nameKh: clean,
                  categoryType: 'PRODUCT',
                  active: true,
                })
                existingCatNames.add(clean.toLowerCase())
              }
            }
            window.dispatchEvent(new CustomEvent('stock_categories_updated'))
          } catch (cErr) {
            console.warn('Category auto-sync error:', cErr)
          }
        }

        // 3. Sync Unit of Measure (UOM)
        const importedUoms = [...new Set(createdProducts.map((p) => p.uom).filter((u) => u && String(u).trim() !== ''))]
        if (importedUoms.length > 0) {
          try {
            const uRes = await adminUnitAPI.getAll()
            const existingUnits = Array.isArray(uRes?.data) ? uRes.data : []
            const existingUnitNames = new Set(existingUnits.map((u) => (u.description || u.code || '').trim().toLowerCase()))
            for (const uomName of importedUoms) {
              const clean = String(uomName).trim()
              if (!existingUnitNames.has(clean.toLowerCase())) {
                await adminUnitAPI.create({
                  description: clean,
                  nameKh: clean,
                  factor: 1,
                  active: true,
                })
                existingUnitNames.add(clean.toLowerCase())
              }
            }
            window.dispatchEvent(new CustomEvent('units_updated'))
          } catch (uErr) {
            console.warn('Unit auto-sync error:', uErr)
          }
        }

        // 4. Sync Product Groups
        const importedGroups = [...new Set(createdProducts.map((p) => p.productGroup).filter((g) => g && String(g).trim() !== ''))]
        if (importedGroups.length > 0) {
          try {
            const gRes = await adminProductGroupAPI.getAll()
            const existingGrps = Array.isArray(gRes?.data) ? gRes.data : []
            const existingGrpNames = new Set(existingGrps.map((g) => (g.description || '').trim().toLowerCase()))
            for (const grpName of importedGroups) {
              const clean = String(grpName).trim()
              if (!existingGrpNames.has(clean.toLowerCase())) {
                await adminProductGroupAPI.create({
                  description: clean,
                  nameKh: clean,
                  active: true,
                })
                existingGrpNames.add(clean.toLowerCase())
              }
            }
            window.dispatchEvent(new CustomEvent('product_groups_updated'))
          } catch (gErr) {
            console.warn('Product group auto-sync error:', gErr)
          }
        }

        // 5. Invalidate Quantities Cache & Notify
        invalidateQuantitiesCache()
        window.dispatchEvent(new CustomEvent('products_updated'))

        // Opening quantities were already received transactionally into the stock ledger.
        window.dispatchEvent(new CustomEvent('stock_locations_updated'))
      }

      const allMessages = [
        ...errors.slice(0, 10), // Show first 10 errors
        ...(errors.length > 10 ? [`... and ${errors.length - 10} more errors`] : []),
        ...warnings.slice(0, 5), // Show first 5 warnings
      ]

      setImportResult({
        ok,
        fail: errors.length,
        skipped,
        errors: allMessages
      })

      if (ok > 0) {
        addNotification({
          type: 'product',
          action: 'add',
          title: lang === 'en'
            ? `✅ ${ok} product(s) imported successfully`
            : `✅ បាននាំចូលផលិតផល ${ok} ដោយជោគជ័យ`,
          detail: `${file.name}${errors.length > 0 ? ` (${errors.length} failed)` : ''}`,
        })
        // refresh the table with the newly created products
        cachedProductsList = null
        loadProducts(true)
      } else {
        addNotification({
          type: 'error',
          action: 'import',
          title: lang === 'en' ? '❌ Import failed' : '❌ ការនាំចូលបានបរាជ័យ',
          detail: errors[0] || 'Unknown error',
        })
      }
    } catch (err) {
      console.error('❌ Import error:', err)
      setImportResult({ ok: 0, fail: 1, skipped: 0, errors: [err.message || String(err)] })
      addNotification({
        type: 'error',
        action: 'import',
        title: lang === 'en' ? '❌ Import failed' : '❌ ការនាំចូលបានបរាជ័យ',
        detail: err.message || String(err),
      })
    } finally {
      setImporting(false)
    }
  }

  const categoryLabel = (key) => {
    const cat = CATEGORIES.find((c) => c.key === key)
    if (!cat) return key
    return lang === 'kh' ? cat.kh : cat.en
  }

  const STATUS_META = {
    in: { label: { en: 'In Stock', kh: 'មានស្តុក' }, color: 'var(--primary-400)', bg: 'rgba(var(--primary-rgb),0.15)' },
    low: { label: { en: 'Low Stock', kh: 'ស្តុកតិច' }, color: ORANGE, bg: 'rgba(var(--accent-rgb),0.15)' },
    out: { label: { en: 'Out of Stock', kh: 'អស់ស្តុក' }, color: '#FB7185', bg: 'rgba(244,63,94,0.15)' },
  }

  const TEXTS = {
    back: { en: 'Stocks', kh: 'ស្តុក' },
    heroTitle: { en: 'All Products', kh: 'ផលិតផលទាំងអស់' },
    heroSub: {
      en: 'Every product in the B\'Groceries catalog — search, filter, import and export.',
      kh: 'ផលិតផលទាំងអស់ក្នុងកាតាឡុក — ស្វែងរក ត្រង នាំចូល និងនាំចេញ។',
    },
    liveData: { en: 'Live data', kh: 'ទិន្នន័យផ្ទាល់' },
    demoData: { en: 'Demo catalog', kh: 'កាតាឡុកសាកល្បង' },
    createProduct: { en: 'Create Product', kh: 'បង្កើតផលិតផល' },
    importBtn: { en: 'Import Excel', kh: 'នាំចូល Excel' },
    templateBtn: { en: 'Export Template', kh: 'នាំចេញទំព័រគំរូ' },
    exportBtn: { en: 'Export', kh: 'នាំចេញ' },
    importing: { en: 'Importing…', kh: 'កំពុងនាំចូល…' },
    searchByLabel: { en: 'Search By', kh: 'ស្វែងរកដោយ' },
    searchPlaceholder: { en: 'Search by Barcode, Description, or Code…', kh: 'ស្វែងរកតាមបារកូដ ការពិពណ៌នា ឬកូដ…' },
    byAny: { en: 'Any', kh: 'ទាំងអស់' },
    byBarcode: { en: 'Barcode', kh: 'បារកូដ' },
    byName: { en: 'Description / Name', kh: 'ការពិពណ៌នា / ឈ្មោះ' },
    byCode: { en: 'Code / ID', kh: 'កូដ / លេខសម្គាល់' },
    bySecondLang: { en: 'Second Language', kh: 'ភាសាទី២ (ខ្មែរ)' },
    onhandLabel: { en: 'Onhand', kh: 'ស្តុកនៅសល់' },
    allCats: { en: 'All categories', kh: 'ប្រភេទទាំងអស់' },
    allOnhand: { en: 'All onhand', kh: 'ស្តុកទាំងអស់' },
    filters: { en: 'Filters', kh: 'តម្រង' },
    clearFilters: { en: 'Clear Filters', kh: 'សម្អាតតម្រង' },
    productType: { en: 'Product Type', kh: 'ប្រភេទផលិតផល' },
    brand: { en: 'Brand', kh: 'ម៉ាក' },
    supplier: { en: 'Supplier', kh: 'អ្នកផ្គត់ផ្គង់' },
    receiveStage: { en: 'Receive & Location Stage', kh: 'ដំណាក់កាលទទួល & ទីតាំង' },
    allStageStatuses: { en: 'All Stages & Locations', kh: 'គ្រប់ដំណាក់កាល និងទីតាំង' },
    receiveUnassigned: { en: 'Receive Stage (No Location Code)', kh: 'ដំណាក់កាលទទួល (មិនទាន់មានកូដទីតាំង)' },
    receiveUnassignedShort: { en: 'Receive Stage (Awaiting Transfer)', kh: 'ដំណាក់កាលទទួល (មិនទាន់ចាត់ទីតាំង)' },
    receiveAll: { en: 'In Receive Stage (All)', kh: 'ក្នុងដំណាក់កាលទទួល (ទាំងអស់)' },
    unassignedLocation: { en: 'Unassigned Location Code', kh: 'មិនទាន់កំណត់កូដទីតាំង' },
    assignedLocation: { en: 'Assigned Location Code', kh: 'បានកំណត់កូដទីតាំងរួច' },
    quickSuggestions: { en: 'Matching Products', kh: 'ផលិតផលដែលត្រូវគ្នា' },
    noSuggestions: { en: 'No matching products found', kh: 'រកមិនឃើញផលិតផលដែលត្រូវគ្នាទេ' },
    pressEnterToSearch: { en: 'Press Enter or continue typing to see all in table', kh: 'ចុច Enter ឬវាយបន្តដើម្បីមើលក្នុងតារាង' },
    searchByAnyPlaceholder: { en: 'Search by Barcode, Description, or Code…', kh: 'ស្វែងរកតាមបារកូដ ការពិពណ៌នា ឬកូដ…' },
    searchByBarcodePlaceholder: { en: 'Search by Barcode number…', kh: 'ស្វែងរកតាមលេខបារកូដ…' },
    searchByNamePlaceholder: { en: 'Search by Product Description / Name…', kh: 'ស្វែងរកតាមការពិពណ៌នា ឬឈ្មោះផលិតផល…' },
    searchByCodePlaceholder: { en: 'Search by Product Code / SKU…', kh: 'ស្វែងរកតាមកូដផលិតផល ឬ SKU…' },
    searchBySecondLangPlaceholder: { en: 'Search by Second Language (Khmer)…', kh: 'ស្វែងរកតាមភាសាទី២ (ខ្មែរ)…' },
    allTypes: { en: 'All types', kh: 'ប្រភេទទាំងអស់' },
    allBrands: { en: 'All brands', kh: 'ម៉ាកទាំងអស់' },
    allSuppliers: { en: 'All suppliers', kh: 'អ្នកផ្គត់ផ្គង់ទាំងអស់' },
    chooseColumn: { en: 'Choose Column', kh: 'ជ្រើសរើសជួរឈរ' },
    resetCols: { en: 'Reset to Normal', kh: 'កំណត់ឡើងវិញតាមដើម' },
    cancel: { en: 'Cancel', kh: 'បោះបង់' },
    apply: { en: 'Apply', kh: 'អនុវត្ត' },
    colProduct: { en: 'Product', kh: 'ផលិតផល' },
    colCategory: { en: 'Category', kh: 'ប្រភេទ' },
    colStatus: { en: 'Status', kh: 'ស្ថានភាព' },
    showing: { en: 'Showing', kh: 'បង្ហាញ' },
    of: { en: 'of', kh: 'ក្នុងចំណោម' },
    productsWord: { en: 'products', kh: 'ផលិតផល' },
    selected: { en: 'selected', kh: 'បានជ្រើសរើស' },
    noResults: { en: 'No products match your filters.', kh: 'គ្មានផលិតផលត្រូវនឹងការត្រងទេ។' },
    prev: { en: 'Previous', kh: 'មុន' },
    next: { en: 'Next', kh: 'បន្ទាប់' },
    units: { en: 'units', kh: 'ឯកតា' },
    edit: { en: 'Edit', kh: 'កែប្រែ' },
    delete: { en: 'Delete', kh: 'លុប' },
    importOk: { en: 'imported', kh: 'បាននាំចូល' },
    importFail: { en: 'failed', kh: 'បរាជ័យ' },
  }

  const getDynamicPlaceholder = () => {
    switch (searchBy) {
      case 'barcode':
        return TEXTS.searchByBarcodePlaceholder[lang] || TEXTS.searchPlaceholder[lang]
      case 'name':
        return TEXTS.searchByNamePlaceholder[lang] || TEXTS.searchPlaceholder[lang]
      case 'code':
        return TEXTS.searchByCodePlaceholder[lang] || TEXTS.searchPlaceholder[lang]
      case 'secondLanguage':
        return TEXTS.searchBySecondLangPlaceholder[lang] || TEXTS.searchPlaceholder[lang]
      default:
        return TEXTS.searchByAnyPlaceholder[lang] || TEXTS.searchPlaceholder[lang]
    }
  }

  // shared adaptive select styling — green focus ring
  const selectCls = isDark
    ? 'w-full rounded-lg border border-slate-700/70 bg-slate-950/60 pl-3 pr-10 py-2.5 text-sm font-medium text-white outline-none transition focus:border-green-400 focus:bg-slate-950 focus:ring-4 focus:ring-green-500/10 hover:border-slate-600 cursor-pointer'
    : 'w-full rounded-lg border border-slate-300 bg-white pl-3 pr-10 py-2.5 text-sm font-semibold text-slate-950 outline-none transition focus:border-green-500 focus:bg-white focus:ring-4 focus:ring-green-500/10 hover:border-slate-400 shadow-xs cursor-pointer'

  const ghostBtnCls = isDark
    ? 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-3.5 py-2.5 text-xs font-bold text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40'
    : 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-950 transition hover:border-slate-400 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 shadow-xs'

  // cell renderer per column key (used by both thead labels and tbody cells)
  const renderCell = (product, key) => {
    switch (key) {
      case 'name': {
        const enName = (typeof product.name === 'object' ? product.name?.en : product.name) || product.description || ''
        const khName = product.nameKh || (typeof product.name === 'object' ? product.name?.kh : '') || product.secondLanguage || ''
        const primaryName = (lang === 'kh' ? khName : enName) || enName || khName || '—'
        const secondaryName = lang === 'kh' ? enName : khName
        const showSecondary = Boolean(
          secondaryName &&
          secondaryName.trim().length > 0 &&
          secondaryName.trim().toLowerCase() !== primaryName.trim().toLowerCase()
        )
        return (
          <button
            type="button"
            onClick={() => onEditProduct(product)}
            className="flex items-center gap-3 text-left group"
            title={lang === 'en' ? 'Click to edit this product' : 'ចុចដើម្បីកែប្រែផលិតផលនេះ'}
          >
            {product.image ? (
              <img
                src={product.image}
                alt=""
                className={`h-11 w-11 flex-shrink-0 rounded-xl object-cover ring-2 transition-all group-hover:scale-105 group-hover:shadow-md ${isDark ? 'ring-slate-700 group-hover:ring-green-500/50' : 'ring-slate-200 group-hover:ring-green-400/60'}`}
                onError={(e) => {
                  e.currentTarget.outerHTML = '<span class="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl text-lg ring-2 ring-slate-700" style="background-color:rgba(var(--primary-rgb),0.15)">🥫</span>'
                }}
              />
            ) : (
              <span className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl text-lg ring-2 ${isDark ? 'ring-slate-700' : 'ring-slate-200'}`} style={{ backgroundColor: 'rgba(var(--primary-rgb),0.15)' }}>🥫</span>
            )}
            <span className="min-w-0 flex-1">
              <span className={`block max-w-[280px] truncate font-bold text-sm transition-colors ${isDark ? 'text-white group-hover:text-green-300' : 'text-slate-950 group-hover:text-green-700'}`}>
                {primaryName}
              </span>
              {showSecondary && (
                <span className={`block text-xs mt-0.5 truncate max-w-[280px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {secondaryName}
                </span>
              )}
            </span>
          </button>
        )
      }
      case 'category':
        return <span className={`font-semibold ${isDark ? 'text-slate-400' : 'text-slate-900'}`}>{categoryLabel(product.category)}</span>
      case 'status': {
        if (displayedQuantity(product) === null) return <span>—</span>
        const meta = STATUS_META[stockState(displayedQuantity(product))]
        return (
          <span className="inline-block rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ backgroundColor: meta.bg, color: meta.color }}>
            {meta.label[lang]}
          </span>
        )
      }
      case 'selectedLocationQty':
      case 'onHand': {
        const scoped = key === 'selectedLocationQty'
        const qty = scoped ? product.selectedLocationQty : product.onHand
        const locs = scoped ? product.matchingLocations : product.stockLocations || []
        const stageInfo = getProductStageInfo(product)
        return <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <strong>{qty === null ? '—' : qty} <small>{product.uom || TEXTS.units[lang]}</small></strong>
            {locs.length > 0 && <button type="button" className="rounded border px-2 py-1 text-xs" title="View location quantities" onClick={() => { setSelectedStockProduct({ ...product, stockLocations: locs }); setStockLocationsModalOpen(true) }}>📍 {new Set(locs.map(locationStockKey)).size}</button>}
            {stageInfo.isReceiveUnassigned && (
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 shadow-xs" title={lang === 'en' ? 'Stock in Receive Stage without assigned location code' : 'ស្តុកក្នុងដំណាក់កាលទទួល មិនទាន់កំណត់កូដទីតាំង'}>
                📥 {TEXTS.receiveUnassignedShort[lang]}
              </span>
            )}
          </div>
          {qty === null && <small>{lang === 'en' ? 'No quantity recorded' : 'មិនទាន់មានបរិមាណ'}</small>}
          {!scoped && <div className="flex flex-wrap gap-1 text-xs">
            {stageInfo.hasReceiveStage && stageInfo.stagingQty > 0 && (
              <span className="rounded border border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300 font-bold px-1.5 py-0.5">
                📥 {lang === 'en' ? 'Receive Stage' : 'ដំណាក់កាលទទួល'}: {stageInfo.stagingQty}
              </span>
            )}
            {STOCK_AREAS.map(area => {
              const rows = selectLocationStock(locs, area.id).filter(r => !isStagingLocation(r))
              if (!rows.length) return null
              return <span key={area.id} className="rounded border px-1.5 py-0.5">{area[lang] || area.en}: {product.ledgerAvailable === false ? '—' : locationQuantity(rows) ?? '—'}</span>
            })}
          </div>}
        </div>
      }
      case 'stageStatus': {
        const stageInfo = getProductStageInfo(product)
        if (stageInfo.isReceiveUnassigned) {
          return (
            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-black bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 shadow-xs">
              <span>📥</span> {TEXTS.receiveUnassignedShort[lang]}
            </span>
          )
        }
        if (stageInfo.hasReceiveStage) {
          return (
            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
              <span>🚚</span> {TEXTS.receiveAll[lang]} ({stageInfo.stagingQty})
            </span>
          )
        }
        if (stageInfo.hasAssignedLocation) {
          return (
            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <span>✅</span> {TEXTS.assignedLocation[lang]}
            </span>
          )
        }
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30">
            <span>⚠️</span> {TEXTS.unassignedLocation[lang]}
          </span>
        )
      }
      case 'shelfStock':
      case 'stockRoomStock':
      case 'warehouseStock':
        return <span className="font-mono font-bold">{product[key] ?? '—'} <small>{product.uom || TEXTS.units[lang]}</small></span>
      case 'matchingLocationCodes': {
        const stageInfo = getProductStageInfo(product)
        return (
          <div className="flex flex-col gap-1 max-w-[260px]">
            <span className="whitespace-normal font-mono text-xs">{product.matchingLocationCodes || '—'}</span>
            {stageInfo.isReceiveUnassigned && (
              <span className="inline-block rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                📥 {lang === 'en' ? 'Awaiting Location Code' : 'រង់ចាំកំណត់កូដទីតាំង'}
              </span>
            )}
          </div>
        )
      }
      case 'basePrice':
        return (
          <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-950'}`}>
            {formatPrice(product.basePrice)}
            {product.oldPrice > product.basePrice && (
              <span className={`ml-1.5 text-xs line-through ${isDark ? 'text-slate-600' : 'text-slate-500'}`}>{formatPrice(product.oldPrice)}</span>
            )}
          </span>
        )
      case 'barcode':
        return <span className={`font-mono text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-950'}`}>{product.barCode || product.barcode || (product.code ? product.code : `#${product.id}`)}</span>
      default: {
        const def = COLUMN_DEFS.find((c) => c.key === key)
        const value = def?.bool ? (product[key] ? '✓' : '✗') : (product[key] ?? '')
        return <span className={def?.bool ? 'font-bold' : (isDark ? 'text-slate-200' : 'text-slate-950 font-semibold')} style={{ color: def?.bool ? (product[key] ? GREEN : '#FB7185') : undefined }}>{value || '—'}</span>
      }
    }
  }

  // columns actually rendered: user-picked defs first, then the Status pill
  const activeCols = [
    ...COLUMN_DEFS.filter((c) => visibleCols.has(c.key)),
    ...(locationScoped ? LOCATION_COLUMNS : []),
    ...(visibleCols.has('status') ? [{ key: 'status', label: TEXTS.colStatus }] : []),
  ]

  return (
    <PageLoader loading={pageLoading} message={lang === 'en' ? 'Loading products…' : 'កំពុងផ្ទុកផលិតផល…'}>
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Link to="/admin/products" className={`mb-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] transition ${isDark ? 'text-green-400 hover:text-green-300' : 'text-green-700 hover:text-green-800'}`}>
            <ChevronLeftIcon /> {TEXTS.back[lang]}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className={`text-2xl font-extrabold tracking-tight md:text-3xl ${isDark ? 'text-white' : 'text-slate-950'}`}>{TEXTS.heroTitle[lang]}</h1>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
              style={source === 'live'
                ? { backgroundColor: 'rgba(var(--primary-rgb),0.15)', color: GREEN }
                : { backgroundColor: 'rgba(var(--accent-rgb),0.15)', color: ORANGE }}
            >
              ● {source === 'live' ? TEXTS.liveData[lang] : TEXTS.demoData[lang]}
            </span>
          </div>
          <p className={`mt-1 max-w-2xl text-sm font-medium ${isDark ? 'text-slate-400' : 'text-slate-700'}`}>{TEXTS.heroSub[lang]}</p>
        </div>
        {/* Import / Template / Export / Create */}
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={handleResetAllProducts}
              disabled={resetting || products.length === 0}
              title={lang === 'kh' ? 'កំណត់ផលិតផលទាំងអស់ឡើងវិញ (សម្រាប់តែ Admin)' : 'Reset All Products (Admin Only)'}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-bold transition disabled:opacity-40 disabled:cursor-not-allowed ${
                isDark
                  ? 'border-rose-900/60 bg-rose-950/30 text-rose-400 hover:bg-rose-900/50 hover:border-rose-600'
                  : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 hover:border-rose-300 shadow-sm'
              }`}
            >
              <ResetIcon /> {resetting ? (lang === 'kh' ? 'កំពុងកំណត់ឡើងវិញ…' : 'Resetting…') : (lang === 'kh' ? 'កំណត់ផលិតផលឡើងវិញ' : 'Reset All Products')}
            </button>
          )}
          <input ref={importRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleImportFile} className="hidden" />
          <button type="button" onClick={() => importRef.current?.click()} disabled={importing} className={ghostBtnCls}>
            <UploadIcon /> {importing ? TEXTS.importing[lang] : TEXTS.importBtn[lang]}
          </button>
          <button type="button" onClick={exportTemplate} className={ghostBtnCls}>
            <TemplateIcon /> {TEXTS.templateBtn[lang]}
          </button>
          <button type="button" onClick={exportCurrent} className={ghostBtnCls}>
            <DownloadIcon /> {TEXTS.exportBtn[lang]}
          </button>
          <Link
            to="/admin/products/add"
            style={{ backgroundColor: GREEN }}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-black text-white shadow-lg shadow-primary/20 transition hover:-translate-y-0.5 hover:brightness-110 active:scale-95"
          >
            <PlusIcon /> {TEXTS.createProduct[lang]}
          </Link>
        </div>
      </div>

      {/* Import result banner */}
      {importResult && (
        <div className={`rounded-xl border px-4 py-3 text-sm ${importResult.fail > 0 ? 'border-orange-500/40 bg-orange-500/10' : 'border-green-500/40 bg-green-500/10'}`}>
          <p className="font-bold" style={{ color: importResult.fail > 0 ? ORANGE : GREEN }}>
            {importResult.ok > 0 ? '✅' : '❌'} {importResult.ok} {TEXTS.importOk[lang]}
            {importResult.fail > 0 && ` · ${importResult.fail} ${TEXTS.importFail[lang]}`}
            {importResult.skipped > 0 && ` · ${importResult.skipped} skipped`}
          </p>
          {importResult.errors && importResult.errors.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs text-slate-400">
              {importResult.errors.map((err, i) => <li key={i}>• {err}</li>)}
            </ul>
          )}
        </div>
      )}

      {/* KPI widgets */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <button
            key={kpi.key}
            type="button"
            onClick={() => onKpiClick(kpi.key)}
            disabled={!kpi.clickable}
            className={`flex items-center gap-4 rounded-2xl border p-5 text-left shadow-xl transition ${
              isDark
                ? 'border-slate-700/60 bg-slate-900/80 shadow-black/20'
                : 'border-slate-200 bg-white shadow-slate-200/50'
            } ${kpi.clickable ? (isDark ? 'cursor-pointer hover:-translate-y-0.5 hover:border-green-500/40' : 'cursor-pointer hover:-translate-y-0.5 hover:border-green-500/50 hover:shadow-md') : 'cursor-default'}`}
          >
            <span
              className="flex h-12 w-12 min-w-[48px] items-center justify-center rounded-xl"
              style={{
                backgroundColor:
                  kpi.tone === 'orange' ? 'rgba(var(--accent-rgb),0.15)'
                    : kpi.tone === 'red' ? 'rgba(244,63,94,0.15)'
                      : kpi.tone === 'navy' ? (isDark ? 'rgba(148,163,184,0.12)' : 'rgba(var(--navy-rgb),0.08)')
                        : 'rgba(var(--primary-rgb),0.15)',
                color:
                  kpi.tone === 'orange' ? ORANGE
                    : kpi.tone === 'red' ? '#FB7185'
                      : kpi.tone === 'navy' ? (isDark ? '#CBD5E1' : '#0f172a')
                        : GREEN,
              }}
            >
              {kpi.icon}
            </span>
            <span className="min-w-0">
              <span className={`block truncate text-2xl font-black leading-tight ${isDark ? 'text-white' : 'text-slate-950'}`}>{kpi.value}</span>
              <span className={`block text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-700'}`}>{kpi.label[lang]}</span>
            </span>
          </button>
        ))}
      </div>

      {/* Data table card */}
      <section className={`overflow-hidden rounded-2xl border shadow-xl ${
        isDark
          ? 'border-slate-700/60 bg-slate-900/80 shadow-black/20'
          : 'border-slate-200 bg-white shadow-slate-200/50'
      }`}>
        {/* Modern Command & Filter bar */}
        <div className={`flex flex-wrap items-center gap-3 border-b p-4 ${isDark ? 'border-slate-700/60' : 'border-slate-200'}`}>
          {/* Dropdown Search Textbox (Unified Search Bar with Integrated Select + Live Autocomplete Dropdown) */}
          <div className="relative basis-full w-full min-w-0 flex-none" ref={searchContainerRef}>
            <div
              className={`group flex items-stretch rounded-xl border transition shadow-xs focus-within:ring-4 focus-within:ring-green-500/15 focus-within:border-green-500 ${
                isDark
                  ? 'border-slate-700/80 bg-slate-950/70 hover:border-slate-600'
                  : 'border-slate-300 bg-white hover:border-slate-400'
              }`}
            >
              {/* Integrated Search By Scope Dropdown */}
              <div className={`relative flex shrink-0 items-center border-r rounded-l-xl ${isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-slate-50/90'}`}>
                <label className="sr-only" htmlFor="all-products-search-scope">{TEXTS.searchByLabel[lang]}</label>
                <select
                  id="all-products-search-scope"
                  value={searchBy}
                  onChange={(e) => {
                    setSearchBy(e.target.value)
                    setPage(1)
                    searchInputRef.current?.focus()
                  }}
                  aria-label={TEXTS.searchByLabel[lang]}
                  className={`h-12 w-36 max-w-[38vw] appearance-none rounded-l-xl bg-transparent pl-3 pr-8 text-xs sm:w-40 sm:text-sm font-semibold outline-none cursor-pointer transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-500 ${
                    isDark
                      ? 'text-slate-200 hover:text-white'
                      : 'text-slate-800 hover:text-slate-950'
                  }`}
                >
                  <option value="any" className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>{TEXTS.byAny[lang]}</option>
                  <option value="barcode" className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>{TEXTS.byBarcode[lang]}</option>
                  <option value="name" className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>{TEXTS.byName[lang]}</option>
                  <option value="code" className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>{TEXTS.byCode[lang]}</option>
                  <option value="secondLanguage" className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>{TEXTS.bySecondLang[lang]}</option>
                </select>
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
                  ▾
                </span>
              </div>

              {/* Textbox input */}
              <div className="relative flex min-w-0 flex-1 items-center">
                <span className="pointer-events-none absolute left-3 text-slate-400" aria-hidden="true"></span>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setPage(1)
                    setShowSuggestions(true)
                  }}
                  onFocus={() => {
                    if (query.trim()) setShowSuggestions(true)
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={getDynamicPlaceholder()}
                  className={`h-12 w-full min-w-0 bg-transparent py-2.5 pl-10 pr-10 text-sm font-medium outline-none transition ${
                    isDark
                      ? 'text-white placeholder:text-slate-500'
                      : 'text-slate-950 placeholder:text-slate-400'
                  }`}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('')
                      setPage(1)
                      setShowSuggestions(false)
                      searchInputRef.current?.focus()
                    }}
                    className={`absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-xs transition ${
                      isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                    title={lang === 'kh' ? 'សម្អាត' : 'Clear'}
                    aria-label="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Live Autocomplete Suggestions Dropdown */}
            {showSuggestions && query.trim() && searchSuggestions.length > 0 && (
              <div
                className={`absolute left-0 right-0 top-full mt-1.5 z-50 max-h-96 overflow-y-auto rounded-xl border shadow-2xl backdrop-blur-md ${
                  isDark
                    ? 'border-slate-700 bg-slate-900/95 text-white divide-y divide-slate-800 shadow-black/60'
                    : 'border-slate-200 bg-white/95 text-slate-900 divide-y divide-slate-100 shadow-slate-300/50'
                }`}
              >
                <div className={`px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-wider flex items-center justify-between ${
                  isDark ? 'bg-slate-800/60 text-slate-400' : 'bg-slate-100/70 text-slate-500'
                }`}>
                  <span>{TEXTS.quickSuggestions[lang]} ({searchSuggestions.length})</span>
                  <span className="text-[10px] font-normal opacity-75">↑↓ {lang === 'kh' ? 'រុករក' : 'navigate'} · Enter {lang === 'kh' ? 'ជ្រើស' : 'select'} · Esc {lang === 'kh' ? 'បិទ' : 'close'}</span>
                </div>
                {searchSuggestions.map((item, idx) => {
                  const stageInfo = getProductStageInfo(item)
                  const isHighlighted = idx === highlightedIndex
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelectSuggestion(item)}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 cursor-pointer transition ${
                        isHighlighted
                          ? (isDark ? 'bg-green-500/15 text-white' : 'bg-green-50 text-slate-950')
                          : (isDark ? 'hover:bg-slate-800/70' : 'hover:bg-slate-50')
                      }`}
                    >
                      {item.image ? (
                        <img src={item.image} alt="" className="h-9 w-9 flex-shrink-0 rounded-lg object-cover ring-1 ring-slate-300 dark:ring-slate-700" />
                      ) : (
                        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-base ring-1 ring-slate-300 dark:ring-slate-700" style={{ backgroundColor: 'rgba(var(--primary-rgb),0.15)' }}>🥫</span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold">
                            {(lang === 'kh' ? item.name?.kh : item.name?.en) || getDescription(item) || '—'}
                          </span>
                          {stageInfo.isReceiveUnassigned && (
                            <span className="flex-shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                              📥 {TEXTS.receiveUnassignedShort[lang]}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs opacity-75 font-mono">
                          <span>{getBarcode(item)}</span>
                          {item.code && item.code !== getBarcode(item) && <span>· SKU: {item.code}</span>}
                          {stageInfo.hasAssignedLocation && stageInfo.assignedCodes && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">· 📍 {stageInfo.assignedCodes}</span>
                          )}
                          {!stageInfo.hasAssignedLocation && !stageInfo.isReceiveUnassigned && (
                            <span className="text-slate-400">· ⚠️ {lang === 'en' ? 'No Location' : 'គ្មានទីតាំង'}</span>
                          )}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <span className="block text-xs font-bold text-green-600 dark:text-green-400">
                          {item.onHand ?? 0} {item.uom || 'units'}
                        </span>
                        {item.basePrice > 0 && (
                          <span className="block text-[11px] font-semibold opacity-60">
                            {formatPrice(item.basePrice)}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
                <div className={`px-3 py-2 text-center text-xs font-medium ${
                  isDark ? 'bg-slate-950/60 text-slate-400' : 'bg-slate-50 text-slate-500'
                }`}>
                  {TEXTS.pressEnterToSearch[lang]}
                </div>
              </div>
            )}
          </div>

          {/* Dedicated Scan Barcode Button */}
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition shadow-xs active:scale-95 shrink-0 ${
              isDark
                ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500 hover:text-white'
                : 'bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600'
            }`}
            title={lang === 'kh' ? 'បើកកាមេរ៉ាស្កេនបារកូដ ឬ QR' : 'Open phone camera to scan QR or Barcode'}
            aria-label="Scan QR or Barcode with camera"
          >
            <CameraScanIcon />
            <span>{lang === 'kh' ? 'ស្កេនបារកូដ' : 'Scan barcode'}</span>
          </button>

          {/* Onhand dropdown */}
          <select
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1) }}
            aria-label={TEXTS.onhandLabel[lang]}
            className={`${selectCls} w-full sm:w-auto sm:min-w-[140px]`}
          >
            <option value="all">{TEXTS.allOnhand[lang]}</option>
            <option value="in">{STATUS_META.in.label[lang]}</option>
            <option value="low">{STATUS_META.low.label[lang]}</option>
            <option value="out">{STATUS_META.out.label[lang]}</option>
          </select>

          {/* Quick Filter: Receive Stage (Awaiting Transfer) */}
          <button
            type="button"
            onClick={() => {
              setReceiveStageFilter(prev => prev === 'receive_unassigned' ? 'all' : 'receive_unassigned')
              setPage(1)
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition shadow-xs shrink-0 ${
              receiveStageFilter === 'receive_unassigned'
                ? 'bg-amber-500 text-white border-amber-600 shadow-amber-500/20 ring-2 ring-amber-400/50'
                : isDark
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 hover:border-amber-400'
                  : 'border-amber-300 bg-amber-50/90 text-amber-900 hover:bg-amber-100 hover:border-amber-400'
            }`}
            title={lang === 'kh' ? 'ត្រងយកផលិតផលក្នុងដំណាក់កាលទទួលដែលមិនទាន់កំណត់កូដទីតាំង' : 'Quickly filter products in Receive Stage without assigned Location Code'}
          >
            <span className="text-sm">📥</span>
            <span className="hidden sm:inline">{TEXTS.receiveUnassignedShort[lang]}</span>
            <span className="sm:hidden">{lang === 'kh' ? 'ទទួល' : 'Receive'}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-black leading-none ${
              receiveStageFilter === 'receive_unassigned'
                ? 'bg-white text-amber-700'
                : 'bg-amber-500 text-white'
            }`}>
              {receiveCounts.unassigned}
            </span>
          </button>

          {/* Advanced filters toggle + active-count badge */}
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-bold transition shrink-0 ${
              showAdvanced || activeFilterCount > 0
                ? (isDark ? 'border-green-400 bg-green-500/10 text-green-300 ring-2 ring-green-500/20' : 'border-green-600 text-green-800 bg-green-50 ring-2 ring-green-500/20')
                : (isDark ? 'border-slate-700 text-slate-300 hover:border-slate-600 hover:bg-slate-800' : 'border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 shadow-xs')
            }`}
          >
            <FunnelIcon /> {TEXTS.filters[lang]}
            {activeFilterCount > 0 && (
              <span className="rounded-full px-1.5 py-0.5 text-[10px] font-black leading-none text-white" style={{ backgroundColor: GREEN }}>{activeFilterCount}</span>
            )}
          </button>

          {/* Choose Column trigger */}
          <button
            type="button"
            onClick={openColModal}
            title={TEXTS.chooseColumn[lang]}
            className={ghostBtnCls}
          >
            <ColumnsIcon /> <span className="hidden xl:inline">{TEXTS.chooseColumn[lang]}</span>
          </button>
        </div>

        {/* Location & Area Control Toolbar + Live Metrics Strip */}
        <div className={`border-b p-4 ${isDark ? 'border-slate-700/60 bg-slate-900/60' : 'border-slate-200/90 bg-slate-50/80'}`}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[200px]">
              <label className="flex items-center gap-2">
                <span className="text-xs font-bold shrink-0 flex items-center gap-1 opacity-75">
                  <span>🏢</span>
                  <span>{lang === 'en' ? 'Area:' : 'តំបន់:'}</span>
                </span>
                <select
                  aria-label="Location area"
                  className={selectCls}
                  value={locationAreaFilter}
                  onChange={e => { setLocationAreaFilter(e.target.value); setLocationFilter('ALL'); setPage(1); setSelected(new Set()) }}
                >
                  <option value="ALL">{lang === 'en' ? 'All areas' : 'តំបន់ទាំងអស់'}</option>
                  {STOCK_AREAS.map(area => <option key={area.id} value={area.id}>{area[lang] || area.en}</option>)}
                </select>
              </label>
            </div>

            <div className="flex-[2] min-w-[240px]">
              <label className="flex items-center gap-2">
                <span className="text-xs font-bold shrink-0 flex items-center gap-1 opacity-75">
                  <span>📍</span>
                  <span>{lang === 'en' ? 'Code:' : 'កូដទីតាំង:'}</span>
                </span>
                <select
                  aria-label="Location code"
                  className={selectCls}
                  value={locationFilter}
                  onChange={e => { setLocationFilter(e.target.value); setPage(1); setSelected(new Set()) }}
                >
                  <option value="ALL">{lang === 'en' ? 'All location codes' : 'កូដទីតាំងទាំងអស់'}</option>
                  {locationFilter !== 'ALL' && !locationOptions.some(option => option.key === locationFilter) && <option value={locationFilter}>{locationFilter} (no assignments)</option>}
                  {locationOptions.map(option => <option key={option.key} value={option.key}>{option.code} · {STOCK_AREAS.find(area => area.id === option.area)?.[lang] || option.area}</option>)}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {locationScoped && (
                <button
                  type="button"
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition ${
                    isDark ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700 shadow-xs'
                  }`}
                  onClick={() => { setLocationAreaFilter('ALL'); setLocationFilter('ALL'); setPage(1) }}
                >
                  <span>✕</span> {lang === 'en' ? 'Clear location' : 'សម្អាតទីតាំង'}
                </button>
              )}
              <button
                type="button"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition disabled:opacity-50 ${
                  isDark ? 'border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-slate-200' : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-900 shadow-xs'
                }`}
                disabled={locationLoading}
                onClick={() => loadProducts(true)}
              >
                <RefreshIcon spin={locationLoading} />
                <span>{locationLoading ? (lang === 'en' ? 'Refreshing…' : 'កំពុងផ្ទុក…') : (lang === 'en' ? 'Refresh stock' : 'ផ្ទុកស្តុកឡើងវិញ')}</span>
              </button>
            </div>
          </div>

          {/* Clean Metrics Ribbon */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/60 dark:border-slate-800/60">
            {/* Left: Product count & Status pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
                isDark ? 'bg-slate-800 text-slate-200 border border-slate-700' : 'bg-white text-slate-900 border border-slate-200 shadow-xs'
              }`}>
                <span>📦</span>
                <span><strong>{filtered.length.toLocaleString()}</strong> {lang === 'en' ? 'Products' : 'ផលិតផល'}</span>
              </span>

              {locationScoped && (
                <span className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  isDark ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30' : 'bg-blue-50 text-blue-800 border border-blue-200'
                }`}>
                  <span>📍</span>
                  <span>{locationFilter !== 'ALL' ? (locationOptions.find(o => o.key === locationFilter)?.code || locationFilter) : locationAreaFilter}</span>
                </span>
              )}

              {receiveCounts.unassigned > 0 && receiveStageFilter !== 'receive_unassigned' && (
                <button
                  type="button"
                  onClick={() => { setReceiveStageFilter('receive_unassigned'); setPage(1) }}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition cursor-pointer"
                  title={lang === 'en' ? 'Click to filter products in Receive Stage without location code' : 'ចុចដើម្បីត្រងផលិតផលក្នុងដំណាក់កាលទទួល'}
                >
                  <span>📥</span>
                  <span>{receiveCounts.unassigned} {lang === 'en' ? 'Awaiting Location' : 'រង់ចាំកូដទីតាំង'}</span>
                </button>
              )}
            </div>

            {/* Right: Positive Quantities Badge Ribbon */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold opacity-75 mr-1">
                {lang === 'en' ? 'Stock Breakdown:' : 'បរិមាណស្តុក:'}
              </span>
              {locationSummary.breakdown && locationSummary.breakdown.length > 0 ? (
                locationSummary.breakdown.slice(0, 6).map((item, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${
                      isDark ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    <span>{item.qty.toLocaleString()}</span>
                    <span className="text-[10px] font-semibold opacity-80 uppercase">{item.unit}</span>
                  </span>
                ))
              ) : (
                <span className="text-xs opacity-60">—</span>
              )}
              {locationSummary.breakdown && locationSummary.breakdown.length > 6 && (
                <span className="text-xs font-bold opacity-60">+{locationSummary.breakdown.length - 6} more</span>
              )}
              {locationSummary.unknown > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                  {locationSummary.unknown} {lang === 'en' ? 'unrecorded' : 'គ្មានបរិមាណ'}
                </span>
              )}
            </div>
          </div>

          {/* Accessible status text (preserves exact format for screen readers and tests) */}
          <p className="sr-only" role="status">
            <strong>{filtered.length}</strong> {lang === 'en' ? 'matching products' : 'ផលិតផលដែលត្រូវគ្នា'} · {lang === 'en' ? 'Quantity' : 'បរិមាណ'}: <strong>{locationSummary.text}</strong>
            {locationSummary.unknown > 0 && <span> · {locationSummary.unknown} {lang === 'en' ? 'without a recorded quantity' : 'មិនទាន់មានបរិមាណ'}</span>}
          </p>

          {locationScoped && <p className="mt-2 text-xs opacity-75">{lang === 'en' ? 'Selected quantity counts only matching locations. Onhand shows the product total across all areas. Only products with a positive recorded quantity appear in the selected area.' : 'បរិមាណដែលបានជ្រើសគិតតែទីតាំងដែលត្រូវគ្នា។ Onhand បង្ហាញស្តុកសរុបគ្រប់តំបន់។'}</p>}
          {locationError && <p role="alert" className="mt-2 text-sm text-amber-600 font-semibold">{locationError}</p>}
        </div>

        {/* Advanced filter panel */}
        {showAdvanced && (
          <div className={`border-b p-4 ${isDark ? 'border-slate-700/60 bg-slate-800/30' : 'border-slate-200 bg-slate-50'}`}>
            <div className="mb-3 flex items-center justify-between">
              <p className={`text-xs font-bold uppercase tracking-[0.16em] ${isDark ? 'text-slate-500' : 'text-slate-900'}`}>{TEXTS.filters[lang]}</p>
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-bold underline-offset-2 transition hover:underline"
                style={{ color: ORANGE }}
              >
                {TEXTS.clearFilters[lang]}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {/* Receive Stage & Location Filter */}
              <label className="block space-y-1.5">
                <span className={`text-xs font-bold uppercase tracking-wide flex items-center justify-between ${
                  receiveStageFilter !== 'all' ? (isDark ? 'text-amber-400 font-extrabold' : 'text-amber-700 font-extrabold') : (isDark ? 'text-slate-400' : 'text-slate-900')
                }`}>
                  <span className="flex items-center gap-1.5">
                    <span>📥</span> {TEXTS.receiveStage[lang]}
                  </span>
                  {receiveCounts.unassigned > 0 && (
                    <span className="rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-black text-amber-600 dark:text-amber-400">
                      {receiveCounts.unassigned}
                    </span>
                  )}
                </span>
                <select
                  value={receiveStageFilter}
                  onChange={(e) => { setReceiveStageFilter(e.target.value); setPage(1) }}
                  className={`${selectCls} ${
                    receiveStageFilter !== 'all'
                      ? (isDark ? 'border-amber-400 text-amber-300 ring-2 ring-amber-400/20 font-bold' : 'border-amber-500 text-amber-900 bg-amber-50/60 ring-2 ring-amber-500/20 font-bold')
                      : 'font-semibold'
                  }`}
                >
                  <option value="all">{TEXTS.allStageStatuses[lang]}</option>
                  <option value="receive_unassigned">📥 {TEXTS.receiveUnassigned[lang]} ({receiveCounts.unassigned})</option>
                  <option value="receive_all">🚚 {TEXTS.receiveAll[lang]} ({receiveCounts.totalReceive})</option>
                  <option value="unassigned">⚠️ {TEXTS.unassignedLocation[lang]} ({receiveCounts.noLocation})</option>
                  <option value="assigned">✅ {TEXTS.assignedLocation[lang]} ({receiveCounts.assigned})</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className={`text-xs font-bold uppercase tracking-wide ${isDark ? 'text-slate-400' : 'text-slate-900'}`}>{TEXTS.productType[lang]}</span>
                <select value={productType} onChange={(e) => { setProductType(e.target.value); setPage(1) }} className={selectCls}>
                  <option value="all">{TEXTS.allTypes[lang]}</option>
                  {uniqueValues('productGroup').map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className={`text-xs font-bold uppercase tracking-wide ${isDark ? 'text-slate-400' : 'text-slate-900'}`}>{TEXTS.brand[lang]}</span>
                <select value={brand} onChange={(e) => { setBrand(e.target.value); setPage(1) }} className={selectCls}>
                  <option value="all">{TEXTS.allBrands[lang]}</option>
                  {uniqueValues('brand').map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className={`text-xs font-bold uppercase tracking-wide ${isDark ? 'text-slate-400' : 'text-slate-900'}`}>{TEXTS.colCategory[lang]}</span>
                <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }} className={selectCls}>
                  <option value="all">{TEXTS.allCats[lang]}</option>
                  {usedCategories.map((cat) => (
                    <option key={cat.key} value={cat.key}>{lang === 'kh' ? cat.kh : cat.en}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className={`text-xs font-bold uppercase tracking-wide ${isDark ? 'text-slate-400' : 'text-slate-900'}`}>{TEXTS.supplier[lang]}</span>
                <select value={supplier} onChange={(e) => { setSupplier(e.target.value); setPage(1) }} className={selectCls}>
                  <option value="all">{TEXTS.allSuppliers[lang]}</option>
                  {uniqueValues('supplier').map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
            </div>
          </div>
        )}

        {/* Active Receive Stage Filter banner */}
        {receiveStageFilter === 'receive_unassigned' && (
          <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b text-xs font-bold ${
            isDark ? 'border-amber-500/30 bg-amber-500/10 text-amber-300' : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}>
            <div className="flex items-center gap-2">
              <span className="text-base">📥</span>
              <span>
                {lang === 'kh'
                  ? `កំពុងត្រងផលិតផលក្នុងដំណាក់កាលទទួល (មិនទាន់ចាត់កូដទីតាំង): រកឃើញ ${filtered.length} ផលិតផល`
                  : `Filtering products in Receive Stage without assigned Location Code: found ${filtered.length} product(s)`}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link
                to="/admin/products/receive-products"
                className="underline hover:brightness-125 transition inline-flex items-center gap-1"
              >
                <span>📦</span>
                <span>{lang === 'kh' ? 'ទៅកាន់ការទទួលទំនិញ & Put-Away' : 'Go to Receiving & Put-Away'}</span>
              </Link>
              <button
                type="button"
                onClick={() => { setReceiveStageFilter('all'); setPage(1) }}
                className="rounded px-2 py-0.5 text-xs bg-amber-500/20 hover:bg-amber-500/30 transition text-current"
              >
                {lang === 'kh' ? 'សម្អាតតម្រងដំណាក់កាល' : 'Clear stage filter'}
              </button>
            </div>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className={`border-b text-xs font-black uppercase tracking-wide ${
                isDark ? 'border-slate-700/60 bg-slate-800/40 text-slate-300' : 'border-slate-200 bg-slate-100 text-slate-950'
              }`}>
                <th className="w-12 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleAllOnPage}
                    aria-label={lang === 'en' ? 'Select all on page' : 'ជ្រើសរើសទាំងអស់'}
                    className="h-4 w-4 cursor-pointer rounded accent-green-500"
                  />
                </th>
                {activeCols.map((col) => (
                  <th key={col.key} className={`whitespace-nowrap px-3 py-3 ${isDark ? 'text-slate-300' : 'text-slate-950'}`}>
                    {typeof col.label === 'object' ? col.label[lang] : col.label}
                  </th>
                ))}
                <th className="w-20 px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={2 + activeCols.length} className="px-4 py-16 text-center">
                    <span className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full ${
                      isDark ? 'bg-slate-800 text-slate-500' : 'bg-slate-200 text-slate-400'
                    }`}></span>
                    <p className={`text-sm font-semibold ${isDark ? 'text-slate-400' : 'text-slate-900'}`}>{TEXTS.noResults[lang]}</p>
                  </td>
                </tr>
              ) : (
                paged.map((product) => {
                  const idStr = String(product.id)
                  return (
                    <tr key={product.id} className={`border-b transition last:border-0 ${
                      isDark ? 'border-slate-800/60' : 'border-slate-100'
                    } ${
                      selected.has(idStr)
                        ? 'bg-green-500/[0.08]'
                        : (isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/80')
                    }`}>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selected.has(idStr)}
                          onChange={() => toggleOne(idStr)}
                          aria-label={(lang === 'en' ? 'Select ' : 'ជ្រើសរើស ') + (product.name?.en || '')}
                          className="h-4 w-4 cursor-pointer rounded accent-green-500"
                        />
                      </td>
                      {activeCols.map((col) => (
                        <td key={col.key} className="whitespace-nowrap px-3 py-3">
                          {renderCell(product, col.key)}
                        </td>
                      ))}
                      <td className="px-3 py-3">
                        <span className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditProduct(product)}
                            aria-label={TEXTS.edit[lang]}
                            title={TEXTS.edit[lang]}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition ${
                              isDark ? 'hover:bg-slate-800 hover:text-green-300' : 'hover:bg-slate-100 hover:text-green-700'
                            }`}
                          >
                            <EditIcon />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProduct(product)}
                            disabled={deletingId === String(product.id)}
                            aria-label={TEXTS.delete[lang]}
                            title={TEXTS.delete[lang]}
                            style={{ color: ORANGE }}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:scale-110 disabled:cursor-not-allowed disabled:opacity-40 ${
                              isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                            }`}
                          >
                            {deletingId === String(product.id) ? <SpinnerIcon /> : <TrashIcon />}
                          </button>
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className={`flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${isDark ? 'border-slate-700/60' : 'border-slate-200'}`}>
          <p className={`text-xs font-semibold ${isDark ? 'text-slate-500' : 'text-slate-800'}`}>
            {filtered.length > 0
              ? `${TEXTS.showing[lang]} ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filtered.length)} ${TEXTS.of[lang]} ${filtered.length} ${TEXTS.productsWord[lang]}`
              : ''}
            {selected.size > 0 && (
              <span className="ml-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'rgba(var(--primary-rgb),0.15)', color: GREEN }}>
                {selected.size} {TEXTS.selected[lang]}
              </span>
            )}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage(Math.max(1, safePage - 1))}
              disabled={safePage <= 1}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 bg-white text-slate-950 hover:bg-slate-100 shadow-xs'
              }`}
            >
              {TEXTS.prev[lang]}
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((n) => n === 1 || n === totalPages || Math.abs(n - safePage) <= 1)
              .map((n, idx, arr) => (
                <span key={n} className="flex items-center gap-1.5">
                  {idx > 0 && arr[idx - 1] !== n - 1 && <span className={`px-0.5 text-xs ${isDark ? 'text-slate-600' : 'text-slate-400'}`}>…</span>}
                  <button
                    type="button"
                    onClick={() => setPage(n)}
                    aria-current={safePage === n ? 'page' : undefined}
                    style={safePage === n ? { backgroundColor: GREEN } : undefined}
                    className={`h-8 min-w-8 rounded-lg px-2 text-xs font-bold transition ${
                      safePage === n
                        ? 'text-white shadow-md shadow-primary/20'
                        : isDark
                          ? 'border border-slate-700 text-slate-300 hover:bg-slate-800'
                          : 'border border-slate-300 bg-white text-slate-950 hover:bg-slate-100 shadow-xs'
                    }`}
                  >
                    {n}
                  </button>
                </span>
              ))}
            <button
              type="button"
              onClick={() => setPage(Math.min(totalPages, safePage + 1))}
              disabled={safePage >= totalPages}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 bg-white text-slate-950 hover:bg-slate-100 shadow-xs'
              }`}
            >
              {TEXTS.next[lang]}
            </button>
          </div>
        </div>
      </section>

      {/* Choose Column modal */}
      {showColModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center modal-overlay p-3 sm:p-4"
          onClick={() => setShowColModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={TEXTS.chooseColumn[lang]}
            className={`max-h-[85vh] w-full max-w-xl overflow-hidden rounded-2xl border shadow-2xl modal-panel ${
              isDark ? 'border-slate-700/80 bg-slate-900 shadow-black/60' : 'border-slate-200 bg-white shadow-slate-300/60'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* header */}
            <div className={`flex items-center justify-between border-b px-5 py-4 ${isDark ? 'border-slate-700/60' : 'border-slate-200'}`}>
              <h3 className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-950'}`}>{TEXTS.chooseColumn[lang]}</h3>
              <button
                type="button"
                onClick={() => setShowColModal(false)}
                aria-label={TEXTS.cancel[lang]}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  isDark ? 'text-slate-500 hover:bg-slate-800 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <XSmallIcon />
              </button>
            </div>

            {/* two-column checkbox grid (scrollable — 27 columns) */}
            <div className="grid max-h-[55vh] grid-cols-1 gap-x-6 gap-y-1 overflow-y-auto p-5 sm:grid-cols-2">
              {/* Status pill column (derived, not a DTO field) */}
              <label className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-bold transition ${
                colDraft.has('status') ? (isDark ? 'text-white' : 'text-slate-950') : (isDark ? 'text-slate-400' : 'text-slate-700')
              } ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                <input type="checkbox" checked={colDraft.has('status')} onChange={() => toggleColDraft('status')} className="h-4 w-4 cursor-pointer rounded accent-green-500" />
                {TEXTS.colStatus[lang]}
              </label>
              {COLUMN_DEFS.map((col) => {
                const checked = colDraft.has(col.key)
                return (
                  <label
                    key={col.key}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-bold transition ${
                      checked ? (isDark ? 'text-white' : 'text-slate-950') : (isDark ? 'text-slate-400' : 'text-slate-700')
                    } ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColDraft(col.key)}
                      className="h-4 w-4 cursor-pointer rounded accent-green-500"
                    />
                    {col.label[lang]}
                  </label>
                )
              })}
            </div>

            {/* footer actions */}
            <div className={`flex items-center justify-between gap-3 border-t px-5 py-4 ${isDark ? 'border-slate-700/60' : 'border-slate-200'}`}>
              <button
                type="button"
                onClick={resetColumns}
                title={TEXTS.resetCols[lang]}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                style={{ color: ORANGE }}
              >
                <ResetIcon /> {TEXTS.resetCols[lang]}
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowColModal(false)}
                  className={`rounded-lg border px-5 py-2 text-sm font-bold transition ${
                    isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 bg-white text-slate-950 hover:bg-slate-100 shadow-xs'
                  }`}
                >
                  {TEXTS.cancel[lang]}
                </button>
              <button
                type="button"
                onClick={applyColumns}
                style={{ backgroundColor: GREEN }}
                className="rounded-lg px-5 py-2 text-sm font-black text-white shadow-md shadow-primary/20 transition hover:brightness-110 active:scale-95"
              >
                {TEXTS.apply[lang]}
              </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <ConfirmModal
          {...confirmAction}
          open={Boolean(confirmAction)}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => {
            const fn = confirmAction.onConfirm
            setConfirmAction(null)
            fn?.()
          }}
        />
      )}

      {scannerOpen && (
        <CameraBarcodeScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={(scanned) => {
            setQuery(scanned)
            setSearchBy('barcode')
            setPage(1)
          }}
          title={lang === 'kh' ? 'ស្កេនបារកូដ ឬ QR តាមកាមេរ៉ា' : 'Scan Product Barcode or QR'}
        />
      )}

      {/* Stock On Hand per Location Breakdown Modal */}
      {stockLocationsModalOpen && selectedStockProduct && (() => {
        const tr = (en, kh) => (lang === 'en' ? en : kh)
        const locs = Array.isArray(selectedStockProduct.stockLocations) ? selectedStockProduct.stockLocations : []
        const AREA_STYLE = {
          STORE: { icon: '🏬', color: '#16a34a' },
          STOCK_ROOM: { icon: '📦', color: '#7c3aed' },
          WAREHOUSE: { icon: '🏭', color: '#d97706' },
        }
        const areaTotals = STOCK_AREAS.map((ar) => {
          const rows = locs.filter((l) => l.locationArea === ar.id)
          return {
            ...ar,
            ...(AREA_STYLE[ar.id] || { icon: '📍', color: '#64748b' }),
            count: rows.length,
            qty: rows.reduce((s, l) => s + (Number(l.qty) || 0), 0),
          }
        })
        const grandTotal = areaTotals.reduce((s, a) => s + a.qty, 0)
        const maxQty = Math.max(1, ...locs.map((l) => Number(l.qty) || 0))
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        const expiryState = (d) => {
          if (!d) return null
          const dt = new Date(d)
          if (Number.isNaN(dt.getTime())) return null
          const days = Math.round((dt - today) / 86400000)
          if (days < 0) return { tone: 'red', label: tr('Expired', 'ផុតកំណត់') }
          if (days <= 30) return { tone: 'amber', label: tr(`${days}d left`, `នៅសល់ ${days} ថ្ងៃ`) }
          return null
        }
        const sorted = [...locs].sort((a, b) => {
          const order = { STORE: 0, STOCK_ROOM: 1, WAREHOUSE: 2 }
          return (order[a.locationArea] ?? 9) - (order[b.locationArea] ?? 9) || (Number(b.qty) || 0) - (Number(a.qty) || 0)
        })
        const productTitle = (lang === 'kh' ? selectedStockProduct.name?.kh : selectedStockProduct.name?.en) || selectedStockProduct.description || '—'
        const unit = selectedStockProduct.uom || selectedStockProduct.unit?.en || ''
        const muted = isDark ? 'text-slate-400' : 'text-slate-500'
        const surface = isDark ? 'bg-slate-800/50 border-slate-700/70' : 'bg-slate-50 border-slate-200'

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setStockLocationsModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl ${
                isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              {/* Header */}
              <div className={`flex items-start gap-4 px-6 py-5 border-b ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                {selectedStockProduct.image ? (
                  <img
                    src={selectedStockProduct.image}
                    alt=""
                    className={`h-14 w-14 shrink-0 rounded-xl object-cover border ${isDark ? 'border-slate-700' : 'border-slate-200'}`}
                    onError={(e) => { e.currentTarget.style.display = 'none' }}
                  />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-2xl" style={{ background: 'rgba(var(--primary-rgb),0.15)' }}>📍</span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
                    {tr('Stock On Hand per Location', 'ស្តុកនៅសល់តាមទីតាំង')}
                  </p>
                  <h3 className="mt-0.5 truncate text-lg font-black" title={productTitle}>{productTitle}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    {selectedStockProduct.code && (
                      <span className={`rounded-md px-2 py-0.5 ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                        {tr('Code', 'កូដ')}: {selectedStockProduct.code}
                      </span>
                    )}
                    {selectedStockProduct.barcode && (
                      <span className={`rounded-md px-2 py-0.5 ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                        ║▌ {selectedStockProduct.barcode}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStockLocationsModalOpen(false)}
                  aria-label={tr('Close', 'បិទ')}
                  style={{ width: 34, height: 34, padding: 0 }}
                  className={`shrink-0 rounded-lg flex items-center justify-center transition ${
                    isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                {/* Area summary cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {areaTotals.map((ar) => (
                    <div key={ar.id} className={`rounded-xl border p-3 ${surface}`} style={{ borderLeft: `4px solid ${ar.color}` }}>
                      <div className={`flex items-center gap-1.5 text-[11px] font-bold ${muted}`}>
                        <span>{ar.icon}</span>
                        <span className="truncate">{ar[lang] || ar.en}</span>
                      </div>
                      <div className="mt-1 text-xl font-black" style={{ color: ar.qty > 0 ? ar.color : undefined }}>
                        {ar.qty}
                      </div>
                      <div className={`text-[10px] ${muted}`}>
                        {ar.count} {tr(ar.count === 1 ? 'location' : 'locations', 'ទីតាំង')}
                      </div>
                    </div>
                  ))}
                  <div className="rounded-xl p-3 text-white" style={{ background: 'linear-gradient(135deg, var(--primary), var(--primary-600))' }}>
                    <div className="text-[11px] font-bold opacity-90">∑ {tr('Total On Hand', 'សរុប')}</div>
                    <div className="mt-1 text-xl font-black">{grandTotal}</div>
                    <div className="text-[10px] opacity-90">{unit || tr('units', 'ឯកតា')} · {locs.length} {tr('rows', 'ជួរ')}</div>
                  </div>
                </div>

                {/* Location rows */}
                {sorted.length === 0 ? (
                  <div className={`rounded-xl border border-dashed py-10 text-center ${isDark ? 'border-slate-700' : 'border-slate-300'}`}>
                    <div className="text-3xl">📭</div>
                    <p className={`mt-2 text-sm font-semibold ${muted}`}>
                      {tr('No location records found for this product.', 'មិនមានទិន្នន័យទីតាំងសម្រាប់ផលិតផលនេះទេ។')}
                    </p>
                  </div>
                ) : (
                  <div className={`overflow-hidden rounded-xl border ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                    <div className={`hidden sm:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.2fr)] gap-3 px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider ${
                      isDark ? 'bg-slate-800/60 text-slate-400' : 'bg-slate-100 text-slate-500'
                    }`}>
                      <span>{tr('Location Code', 'កូដទីតាំង')}</span>
                      <span>{tr('Area', 'តំបន់')}</span>
                      <span>{tr('Batch / Expiry', 'ឡូត៍ / ផុតកំណត់')}</span>
                      <span className="text-right">{tr('Qty On Hand', 'ចំនួន')}</span>
                    </div>
                    <ul className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                      {sorted.map((loc, idx) => {
                        const ar = areaTotals.find((a) => a.id === loc.locationArea)
                        const color = ar?.color || '#64748b'
                        const qty = Number(loc.qty)
                        const hasQty = loc.qty !== null && loc.qty !== undefined && !Number.isNaN(qty)
                        const exp = expiryState(loc.expiryDate)
                        return (
                          <li
                            key={loc.id || idx}
                            className={`grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.2fr)] sm:items-center sm:gap-3 transition ${
                              isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-mono text-[13px] font-bold" title={loc.locationCode || loc.locationFullCode}>
                                {loc.locationCode || loc.locationFullCode || '—'}
                              </div>
                              <div className={`text-[10px] font-mono ${muted}`}>v{loc.version ?? 0}</div>
                            </div>
                            <div>
                              <span
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold"
                                style={{ color, background: `color-mix(in srgb, ${color} 12%, transparent)` }}
                              >
                                {ar?.icon || '📍'} {ar?.[lang] || ar?.en || tr('Unknown', 'មិនស្គាល់')}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                              <span className={`whitespace-nowrap rounded-md px-2 py-0.5 ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                                🏷️ {loc.batchNo || '—'}
                              </span>
                              {loc.expiryDate && (
                                <span
                                  className="whitespace-nowrap rounded-md px-2 py-0.5"
                                  style={exp
                                    ? { color: exp.tone === 'red' ? '#dc2626' : '#d97706', background: exp.tone === 'red' ? 'rgba(220,38,38,0.12)' : 'rgba(217,119,6,0.12)', fontWeight: 700 }
                                    : { color: isDark ? '#cbd5e1' : '#334155', background: isDark ? 'rgba(51,65,85,0.6)' : '#f1f5f9' }}
                                  title={exp?.label}
                                >
                                  📅 {loc.expiryDate}{exp ? ` · ${exp.label}` : ''}
                                </span>
                              )}
                            </div>
                            <div className="sm:text-right">
                              {hasQty ? (
                                <>
                                  <div className="text-base font-black">
                                    {qty} <span className={`text-[11px] font-semibold ${muted}`}>{unit}</span>
                                  </div>
                                  <div className={`mt-1 h-1.5 w-full overflow-hidden rounded-full sm:ml-auto sm:max-w-[120px] ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                                    <div className="h-full rounded-full" style={{ width: `${Math.max(4, (qty / maxQty) * 100)}%`, background: color }} />
                                  </div>
                                </>
                              ) : (
                                <span className={`text-[11px] italic ${muted}`}>{tr('No quantity recorded', 'មិនទាន់មានបរិមាណ')}</span>
                              )}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className={`flex items-center justify-between gap-3 px-6 py-4 border-t ${isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-200 bg-slate-50/70'}`}>
                <span className={`text-xs ${muted}`}>
                  {tr('Total across all locations', 'សរុបគ្រប់ទីតាំង')}: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{grandTotal} {unit}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setStockLocationsModalOpen(false)}
                  className="rounded-xl px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-110"
                  style={{ background: 'var(--primary)', width: 'auto' }}
                >
                  {tr('Close', 'បិទ')}
                </button>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
    </PageLoader>
  )
}

/* ---------- icons ---------- */

const CameraScanIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 7V5a2 2 0 0 1 2-2h2" />
    <path d="M17 3h2a2 2 0 0 1 2 2v2" />
    <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
    <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
    <rect x="7" y="7" width="10" height="10" rx="1.5" />
    <line x1="7" y1="12" x2="17" y2="12" strokeDasharray="2 2" />
  </svg>
)

const ChevronLeftIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <polyline points="15 18 9 12 15 6" />
  </svg>
)

const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
)

const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.5" y2="16.5" />
  </svg>
)

const FunnelIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
  </svg>
)

const ColumnsIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <line x1="9" y1="3" x2="9" y2="21" />
    <line x1="15" y1="3" x2="15" y2="21" />
  </svg>
)

const XSmallIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
)

const UploadIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
)

const DownloadIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
)

const TemplateIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <line x1="3" y1="9" x2="21" y2="9" />
    <line x1="9" y1="9" x2="9" y2="21" />
  </svg>
)

const ResetIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" />
    <polyline points="3 3 3 8 8 8" />
  </svg>
)

const BoxIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="16.5" y1="9.4" x2="7.5" y2="4.21" />
    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
    <line x1="12" y1="22.08" x2="12" y2="12" />
  </svg>
)

const AlertIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
)

const XCircleIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="15" y1="9" x2="9" y2="15" />
    <line x1="9" y1="9" x2="15" y2="15" />
  </svg>
)

const DollarIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="12" y1="1" x2="12" y2="23" />
    <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
  </svg>
)

const EditIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
  </svg>
)

const TrashIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
)

const SpinnerIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="animate-spin">
    <path d="M21 12a9 9 0 1 1-6.2-8.56" />
  </svg>
)

const RefreshIcon = ({ spin = false }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={spin ? 'animate-spin' : ''}>
    <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
  </svg>
)

