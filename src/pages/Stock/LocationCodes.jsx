import { mainStoreCode } from '../../utils/mainStoreCode';
import { mainStoreTemplateForm, workbookLocationCode, validateMainStoreCode } from '../../utils/mainStoreLocationForm';
import SearchableFilterSelect from '../../components/SearchableFilterSelect';
import { locationArea } from '../../utils/locationArea';
import { useLocationDeletion } from '../../hooks/useLocationDeletion';
import { requestDeleteConfirmation } from '../../utils/confirmDelete';
import { readImportBuffer } from '../../utils/excelImport';
import { useStockAccess } from '../../mapping/useStockAccess'
import { saveLinkedLocation } from '../../services/locationAssignment'
import { ListPagination, useListPagination } from '../../components/ListPagination'
import { CameraBarcodeScannerModal } from '../../components/CameraBarcodeScannerModal'
import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLanguage } from '../../../context/LanguageContext'
import { useTheme } from '../../../context/ThemeContext'
import { adminCategoryAPI, adminLocationCodeAPI } from '../../../api/api'
import { SectionShell, Field, TextInput, SelectInput, PrimaryButton, GhostButton, Modal, Pill } from './stockUI'
import locationIcon from '../../../assets/icon/3dicons-location-dynamic-color.png'
import * as XLSX from 'xlsx'
import {
  buildPlanogramDB,
  extractCleanLocationCode,
  inspectPlanogramExcelWorkbook,
  parseLocationCode,
  toLocationArray,
} from '../../../utils/planogramData'
import ImportPlanogramModal from './ImportPlanogramModal'
import './LocationCodes.css'
import LocationLinkField from './LocationLinkField'

function normalizeKey(k) {
  return String(k || '').trim().toLowerCase().replace(/[\s_\-\r\n]+/g, '')
}

function getRowField(row, patterns) {
  if (!row) return ''
  const rowKeys = Object.keys(row)
  // Exact match
  for (const pat of patterns) {
    const patNorm = normalizeKey(pat)
    for (const rk of rowKeys) {
      if (normalizeKey(rk) === patNorm) {
        const val = String(row[rk] ?? '').trim()
        if (val) return val
      }
    }
  }
  // Substring match
  for (const pat of patterns) {
    const patNorm = normalizeKey(pat)
    for (const rk of rowKeys) {
      const rkNorm = normalizeKey(rk)
      if (rkNorm.includes(patNorm)) {
        if (patNorm === 'category' && rkNorm.includes('location')) continue
        const val = String(row[rk] ?? '').trim()
        if (val) return val
      }
    }
  }
  return ''
}

function extractLocationCodeFromRow(row) {
  let val = getRowField(row, [
    'locationcode',
    'fulllocationcode',
    'fulllocation',
    'locationcode&category',
    'barcodescan',
    'barcode',
    'location',
    'code',
    'stockroomlocation',
    'stockroom',
    'stocklocation',
    'កូដទីតាំង',
  ])
  if (val) {
    val = val.replace(/^\*+|\*+$/g, '').trim()
    const match = val.match(/(BG\d{2}-[A-Z0-9]+-[A-Z0-9]+-[LR]-[A-Z0-9]+-[A-Z0-9]+-[A-Z0-9]+|R\d+[-_][A-Z0-9]+[-_][A-Z0-9]+|SR-[A-Z0-9\-]+)/i)
    if (match) return match[1].toUpperCase()
    if (val.includes('-')) return val.toUpperCase()
    return val.toUpperCase()
  }
  // Search all row values for a code pattern
  for (const v of Object.values(row)) {
    if (typeof v === 'string') {
      const match = v.match(/(BG\d{2}-[A-Z0-9]+-[A-Z0-9]+-[LR]-[A-Z0-9]+-[A-Z0-9]+-[A-Z0-9]+|R\d+[-_][A-Z0-9]+[-_][A-Z0-9]+|SR-[A-Z0-9\-]+)/i)
      if (match) return match[1].toUpperCase()
    }
  }
  return ''
}

function findBestSheetAndData(workbook, targetArea = 'STORE') {
  let bestSheet = null
  let maxValidCount = -1

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName]
    if (!ws || !ws['!ref']) continue

    let rows = XLSX.utils.sheet_to_json(ws, { defval: '' })
    let validCount = 0

    if (rows.length > 0) {
      for (const r of rows) {
        const c = extractLocationCodeFromRow(r)
        if (c) {
          if (targetArea === 'STOCK_ROOM') {
            if (/^R\d+[-_]/i.test(c) || /^SR-/i.test(c) || !c.startsWith('BG')) validCount++
          } else {
            if (c.startsWith('BG') || c.split('-').length >= 4) validCount++
          }
        }
      }
    }

    // Try range scanning for header offset if initial parse found 0 codes
    if (validCount === 0) {
      const rawMatrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' })
      for (let rIdx = 0; rIdx < Math.min(rawMatrix.length, 6); rIdx++) {
        const rowArr = rawMatrix[rIdx]
        if (!Array.isArray(rowArr)) continue
        const hasCodeHeader = rowArr.some(c => typeof c === 'string' && /location|code|barcode/i.test(c))
        if (hasCodeHeader) {
          const subRows = XLSX.utils.sheet_to_json(ws, { range: rIdx, defval: '' })
          let subCount = 0
          for (const r of subRows) {
            const c = extractLocationCodeFromRow(r)
            if (c) {
              if (targetArea === 'STOCK_ROOM') {
                if (/^R\d+[-_]/i.test(c) || /^SR-/i.test(c) || !c.startsWith('BG')) subCount++
              } else {
                if (c.startsWith('BG') || c.split('-').length >= 4) subCount++
              }
            }
          }
          if (subCount > validCount) {
            validCount = subCount
            rows = subRows
          }
          break
        }
      }
    }

    if (validCount > maxValidCount) {
      maxValidCount = validCount
      bestSheet = { sheetName, rows, validCount }
    }
  }

  if (bestSheet && bestSheet.validCount > 0) {
    return bestSheet
  }

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName]
    if (!ws || !ws['!ref']) continue
    const rows = XLSX.utils.sheet_to_json(ws, { defval: '' })
    if (rows.length > 0) {
      return { sheetName, rows, validCount: 0 }
    }
  }

  return { sheetName: workbook.SheetNames[0] || 'Sheet1', rows: [], validCount: 0 }
}

const ORANGE = 'var(--accent)'
const GREEN = 'var(--primary)'

// Columns available in "Choose Column" modal.
// "code" is the identity column and is always shown.
const COLUMN_DEFS = [
  { key: 'zone', label: { en: 'Zone / Dept', kh: 'តំបន់ / ផ្នែក' } },
  { key: 'aisle', label: { en: 'Aisle / Round', kh: 'ជួរដើរ / ជុំ' } },
  { key: 'side', label: { en: 'Side', kh: 'ចំហៀង' } },
  { key: 'bay', label: { en: 'Bay / Block', kh: 'ប្លុក / Bay' } },
  { key: 'shelf', label: { en: 'Shelf / Level', kh: 'ថ្នាក់ធ្នើ' } },
  { key: 'position', label: { en: 'Position', kh: 'ទីតាំងរាប់' } },
  { key: 'categoryDesc', label: { en: 'Category / Merchandise', kh: 'ប្រភេទ / ទំនិញ' } },
  { key: 'barcode', label: { en: 'Barcode', kh: 'បារកូដ' } },
  { key: 'area', label: { en: 'Area', kh: 'តំបន់ហាង' } },
  { key: 'status', label: { en: 'Status', kh: 'ស្ថានភាព' } },
]

const DEFAULT_COLS = ['zone', 'aisle', 'side', 'bay', 'shelf', 'categoryDesc', 'barcode', 'status']

const ZONE_PRESETS = [
  { code: 'GRC', icon: '🛒', en: 'Grocery', km: 'គ្រឿងទេស និងអាហារស្ងួត' },
  { code: 'PERA', icon: '🍎', en: 'Perishable', km: 'ទំនិញស្រស់ (បន្លែ ផ្លែឈើ សាច់)' },
  { code: 'D& D', icon: '🥛', en: 'Daily & Dairy', km: 'ទឹកដោះគោ និងអាហារត្រជាក់' },
  { code: 'NF', icon: '🧴', en: 'Non-Food', km: 'ទំនិញមិនមែនអាហារ' },
  { code: 'HBC', icon: '💄', en: 'Health & Beauty', km: 'សុខភាព និងសម្ផស្ស' },
  { code: 'HH', icon: '🧹', en: 'Household', km: 'សម្ភារៈផ្ទះបាយ និងប្រើប្រាស់' },
  { code: 'PRO', icon: '⭐', en: 'Special Promotion', km: 'ប្រូម៉ូសិនពិសេស' },
  { code: 'BABI', icon: '👶', en: 'Baby Care', km: 'ផលិតផលទារក' },
  { code: 'TOY', icon: '🧸', en: 'Toys', km: 'ប្រដាប់ក្មេងលេង' },
  { code: 'STA', icon: '✏️', en: 'Stationery', km: 'សម្ភារៈការិយាល័យ និងសិក្សា' },
  { code: 'DYI', icon: '🔨', en: 'DIY & Hardware', km: 'សម្ភារៈជួសជុល និងសួនច្បារ' },
  { code: 'SR-GRC', icon: '📦', en: 'Stock Room Reserve', km: 'ឃ្លាំងស្តុកគ្រឿងទេស' },
  { code: 'OTHER', icon: '📍', en: 'Other / Custom Zone', km: 'តំបន់ផ្សេងទៀត' },
]

const T = {
  subtitle: {
    en: 'Manage store physical shelf slots, aisles, zones and location barcode codes.',
    kh: 'គ្រប់គ្រងទីតាំងធ្នើទំនិញជាក់ស្តែង ផ្លូវដើរ តំបន់ និងកូដទីតាំងបារកូដក្នុងហាង។',
  },
  newBtn: { en: '+ New Location Code', kh: '+ កូដទីតាំងថ្មី' },
  newStoreBtn: { en: '+ New Main Store Location', kh: '+ ទីតាំងហាងសំខាន់ថ្មី' },
  newStockRoomBtn: { en: '+ New Stock Room Location', kh: '+ ទីតាំងឃ្លាំងស្តុកថ្មី' },
  mainStoreTitle: { en: 'Main Store Locations', kh: 'ទីតាំងហាងសំខាន់' },
  stockRoomTitle: { en: 'Stock Room Locations', kh: 'ទីតាំងឃ្លាំងស្តុក' },
  mainStoreDesc: { en: 'Store floor shelf locations where products are displayed for customers', kh: 'ទីតាំងធ្នើទំនិញលើហាង ដែលផលិតផលត្រូវបានដាក់តាំងបង្ហាញសម្រាប់អតិថិជន' },
  stockRoomDesc: { en: 'Warehouse and reserve rack locations for stock replenishment', kh: 'ទីតាំងឃ្លាំង និងធ្នើរក្សាទុកសម្រាប់ការបំពេញស្តុក' },
  searchByLabel: { en: 'Search By', kh: 'ស្វែងរកដោយ' },
  byCode: { en: 'Code', kh: 'កូដទីតាំង' },
  byZone: { en: 'Zone / Dept', kh: 'តំបន់ / ផ្នែក' },
  byAisle: { en: 'Aisle / Round', kh: 'ជួរដើរ' },
  byCategory: { en: 'Category / Product', kh: 'ប្រភេទ' },
  byBarcode: { en: 'Barcode', kh: 'បារកូដ' },
  anyField: { en: 'Any Field (All)', kh: 'គ្រប់ជួរ (ទាំងអស់)' },
  searchPlaceholder: {
    en: 'Search by location code, zone, aisle, category or barcode…',
    kh: 'ស្វែងរកកូដទីតាំង តំបន់ ផ្លូវដើរ ប្រភេទ ឬបារកូដ…',
  },
  areaLabel: { en: 'Area', kh: 'តំបន់' },
  allAreas: { en: 'All Areas', kh: 'តំបន់ទាំងអស់' },
  storeArea: { en: 'Store Floor (STORE)', kh: 'លើធ្នើហាង (STORE)' },
  stockRoomArea: { en: 'Stock Room', kh: 'ឃ្លាំងស្តុក (WAREHOUSE)' },
  promotionArea: { en: 'Special Promotion (PRO)', kh: 'តំបន់ប្រូម៉ូសិន (PRO)' },
  statusLabel: { en: 'Status', kh: 'ស្ថានភាព' },
  allStatus: { en: 'All Statuses', kh: 'ស្ថានភាពទាំងអស់' },
  activeOnly: { en: 'Active', kh: 'ដំណើរការ' },
  inactiveOnly: { en: 'Inactive', kh: 'អសកម្ម' },
  chooseColumn: { en: 'Choose Column', kh: 'ជ្រើសរើសជួរឈរ' },
  resetCols: { en: 'Reset to Normal', kh: 'កំណត់ឡើងវិញតាមដើម' },
  cancel: { en: 'Cancel', kh: 'បោះបង់' },
  apply: { en: 'Apply', kh: 'អនុវត្ត' },
  noResults: { en: 'No location codes match your filters.', kh: 'រកមិនឃើញកូដទីតាំងតាមតម្រូវការទេ។' },
  code: { en: 'Location Code', kh: 'កូដទីតាំង' },
  active: { en: 'Active', kh: 'ដំណើរការ' },
  newTitle: { en: 'Create Location Code', kh: 'បង្កើតកូដទីតាំង' },
  editTitle: { en: 'Edit Location Code', kh: 'កែកូដទីតាំង' },
  edit: { en: 'Edit', kh: 'កែ' },
  delete: { en: 'Delete', kh: 'លុប' },
  create: { en: 'Create Location Code', kh: 'បង្កើតកូដទីតាំង' },
  save: { en: 'Save Changes', kh: 'រក្សាទុកការកែប្រែ' },
  deleteConfirm: { en: 'Delete this location code?', kh: 'លុបកូដទីតាំងនេះ?' },
  empty: { en: 'Nothing here yet — create your first location code or sync from Planogram.', kh: 'មិនទាន់មានទិន្នន័យទេ — បង្កើតកូដទីតាំងដំបូង ឬសមកាលកម្មពីផែនទីធ្នើ។' },
  loadFailed: { en: 'Could not load location codes from the server.', kh: 'មិនអាចផ្ទុកកូដទីតាំងពីម៉ាស៊ីនមេបានទេ។' },
  autoCodeHint: {
    en: 'Auto-composed standard code: [Store]-[Zone]-[Aisle]-[Side]-[Bay]-[Shelf]-[Position]. You can also customize it below.',
    kh: 'កូដស្តង់ដាររួមបញ្ចូលស្វ័យប្រវត្តិ: [ហាង]-[តំបន់]-[ជួរ]-[ចំហៀង]-[ប្លុក]-[ថ្នាក់]-[ទីតាំង]។ អ្នកក៏អាចកែប្រែបានផងដែរ។',
  },
}

const t = (key, lang) => T[key]?.[lang] || T[key]?.en || ''

export const ToggleSwitch = ({ checked, onChange, label }) => {
  const { isDark } = useTheme()
  return (
    <span className="flex cursor-pointer select-none items-center gap-2.5" onClick={onChange}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        tabIndex={-1}
        className={`pointer-events-none relative block h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
          checked ? '' : isDark ? 'bg-slate-700' : 'bg-slate-300'
        }`}
        style={checked ? { backgroundColor: 'var(--primary)' } : {}}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${
            checked ? 'translate-x-[20px]' : 'translate-x-0'
          }`}
        />
      </button>
      {label && <span className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{label}</span>}
    </span>
  )
}

const Dot = ({ on }) => {
  const { isDark } = useTheme()
  return (
    <span
      className="inline-block h-2.5 w-2.5 rounded-full"
      style={{ backgroundColor: on ? 'var(--primary)' : isDark ? '#475569' : '#cbd5e1' }}
      title={on ? '✓' : '—'}
    />
  )
}

export function parseLinkedLocations(val) {
  if (Array.isArray(val)) return val.filter(Boolean).map((s) => String(s).trim());
  if (!val || typeof val !== 'string') return [];
  return val.split(',').map((s) => s.trim()).filter(Boolean);
}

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
  linkedStoreLocation: '',
  linkedStoreLocations: [],
  linkedStockRoom: '',
  stockRoomLocation: '',
  active: true,
}

export function buildStandardLocationCode(f) {
  if (f.codeFormat === 'workbook' && f.area === 'STORE') return workbookLocationCode(f)
  const s = (f.store || 'BG01').trim().toUpperCase()
  const z = (f.zone === 'OTHER' ? (f.customZone || 'GEN') : (f.zone || 'GRC')).trim().toUpperCase()
  const a = (f.aisle || 'A01').trim().toUpperCase()
  const sd = (f.side || 'L').trim().toUpperCase()
  const b = (f.bay || 'B01').trim().toUpperCase()
  const sh = (f.shelf || 'S01').trim().toUpperCase()
  const p = (f.position || 'P01').trim().toUpperCase()
  return `${s}-${z}-${a}-${sd}-${b}-${sh}-${p}`
}

export const LocationCodes = ({ areaFilter: propAreaFilter }) => {
  const { canArea, canImportAll, canOpen } = useStockAccess()
  const allow = (area, action) => { if (canArea(area, action)) return true; window.alert('Your role cannot perform this action in this location area.'); return false }

  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const isKh = lang === 'kh' || lang === 'km'
  const routerLocation = useLocation()
  const navigate = useNavigate()

  const handleQuickRefill = (item) => {
    if (!canOpen('/admin/products/stock-transfer')) return
    const code = item.code || item.fullCode || ''
    navigate('/admin/products/stock-transfer', {
      state: { locationCode: code, mode: 'transfer' }
    })
  }


  const [items, setItems] = useState([])
  const [loadError, setLoadError] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)

  // Filters
  const [query, setQuery] = useState('')
  const [searchBy, setSearchBy] = useState('any') // code | zone | aisle | categoryDesc | barcode | any
  // Use prop areaFilter if provided, otherwise default to 'all'
  const [areaFilter, setAreaFilter] = useState(propAreaFilter || 'all') // all | STORE | STOCK_ROOM
  const [statusFilter, setStatusFilter] = useState('all') // all | active | inactive

  // Update areaFilter when prop changes
  useEffect(() => {
    if (propAreaFilter) {
      setAreaFilter(propAreaFilter)
    }
  }, [propAreaFilter])

  // Column picker modal
  const [visibleCols, setVisibleCols] = useState(new Set(DEFAULT_COLS))
  const [showColModal, setShowColModal] = useState(false)
  const [colDraft, setColDraft] = useState(new Set(DEFAULT_COLS))

  // File input refs and states for Excel import
  const mainStoreFileInputRef = useRef(null)
  const stockRoomFileInputRef = useRef(null)
  const excelFileInputRef = useRef(null)
  const [importing, setImporting] = useState(false)
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, message: '' })
  const [showImportModal, setShowImportModal] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const [importTarget, setImportTarget] = useState('STORE') // 'STORE' | 'STOCK_ROOM'
  const [inspection, setInspection] = useState(null)
  const [selectedSheetName, setSelectedSheetName] = useState('')
  const [fileError, setFileError] = useState(null)
  const [selectedRack, setSelectedRack] = useState('all')
  const [showResetModal, setShowResetModal] = useState(false)
  const [isSavingLocation, setIsSavingLocation] = useState(false)
  const saveLocationInFlight = useRef(false)
  const [saveSuccessInfo, setSaveSuccessInfo] = useState(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scannerTarget, setScannerTarget] = useState('STORE') // 'STORE' | 'STOCK_ROOM' | 'FILTER_STORE' | 'FILTER_STOCK'

  const openScanner = (target = 'STORE') => {
    setScannerTarget(target)
    setScannerOpen(true)
  }

  const handleScanLocationCode = (decodedText) => {
    const clean = extractCleanLocationCode(decodedText) || String(decodedText || '').trim()
    if (!clean) return

    if (scannerTarget === 'STORE') {
      const storeItem = items.find(
        (l) => (l.code === clean || l.fullCode === clean) && (l.area || '').toUpperCase() === 'STORE'
      )
      if (!storeItem) {
        const matchAny = items.find(
          (l) => (l.code || '').toUpperCase() === clean.toUpperCase() || (l.fullCode || '').toUpperCase() === clean.toUpperCase()
        )
        if (matchAny && (matchAny.area || '').toUpperCase() !== 'STORE') {
          window.alert(
            isKh
              ? `កូដ "${clean}" មិនមែនជាទីតាំងហាងសំខាន់ (Main Store) ទេ!`
              : `Code "${clean}" is not a Main Store location!`
          )
          setScannerOpen(false)
          return
        }
      }
      const targetCode = storeItem ? (storeItem.code || storeItem.fullCode) : clean
      const curr = form.linkedStoreLocations || []
      if (!curr.includes(targetCode)) {
        const next = [...curr, targetCode]
        setForm((f) => ({
          ...f,
          linkedStoreLocations: next,
          linkedStoreLocation: next.join(', '),
        }))
      }
    } else if (scannerTarget === 'STOCK_ROOM') {
      const stockItem = items.find(
        (l) => (l.code === clean || l.fullCode === clean) && ['STOCK_ROOM'].includes((l.area || '').toUpperCase())
      )
      if (!stockItem) {
        const matchAny = items.find(
          (l) => (l.code || '').toUpperCase() === clean.toUpperCase() || (l.fullCode || '').toUpperCase() === clean.toUpperCase()
        )
        if (matchAny && !['STOCK_ROOM'].includes((matchAny.area || '').toUpperCase())) {
          window.alert(
            isKh
              ? `កូដ "${clean}" មិនមែនជាទីតាំងឃ្លាំងស្តុក (Stock Room) ទេ!`
              : `Code "${clean}" is not a Stock Room location!`
          )
          setScannerOpen(false)
          return
        }
      }
      const targetCode = stockItem ? (stockItem.code || stockItem.fullCode) : clean
      setForm((f) => ({
        ...f,
        stockRoomLocation: targetCode,
        linkedStockRoom: targetCode,
      }))
    } else if (scannerTarget === 'FILTER_STORE' || scannerTarget === 'FILTER_STOCK') {
      setQuery(clean)
    }

    setScannerOpen(false)
  }

  const scannerTitle = useMemo(() => {
    if (scannerTarget === 'STOCK_ROOM') {
      return isKh ? 'ស្កេន QR កូដទីតាំងឃ្លាំងស្តុក (Stock Room QR)' : 'Scan Stock Room Location QR'
    }
    if (scannerTarget === 'STORE') {
      return isKh ? 'ស្កេន QR កូដទីតាំងហាងសំខាន់ (Store QR)' : 'Scan Main Store Location QR'
    }
    return isKh ? 'ស្កេន QR ឬ Barcode កូដទីតាំង' : 'Scan Location QR or Barcode'
  }, [scannerTarget, isKh])

  const currentSheet = useMemo(() => {
    if (!inspection) return null
    if (selectedSheetName === '__COMBINED__' && inspection.combined) {
      return inspection.combined
    }
    return (
      inspection.sheets?.find((s) => s.name === selectedSheetName) ||
      inspection.sheets?.[0] ||
      null
    )
  }, [inspection, selectedSheetName])

  // Fetch list
  const refresh = useCallback(() => {
    console.log('🔄 Refreshing location codes...')

    // Read the server without emitting another sync event from a refresh.
    return adminLocationCodeAPI.getAll()
      .then((res) => {
        const locations = Array.isArray(res?.data) ? res.data : []
        console.log('📍 Loading location codes into Stock module:', locations.length)

        if (locations.length === 0) {
          console.warn('⚠️ No location codes loaded. Checking localStorage directly...')

          // Direct fallback check
          const directCheck = localStorage.getItem('bgs-stock-location-codes')
          if (directCheck) {
            try {
              const parsed = JSON.parse(directCheck)
              console.log('  → Found in bgs-stock-location-codes:', parsed?.length || 0)
              if (parsed && parsed.length > 0) {
                setItems(parsed)
                setLoadError(null)
                return
              }
            } catch (e) {
              console.error('  → Parse error:', e)
            }
          }

          // Check main db
          const mainDb = localStorage.getItem('store-mapping-db-v2')
          if (mainDb) {
            try {
              const db = JSON.parse(mainDb)
              console.log('  → Found in store-mapping-db-v2:', db?.locationCodes?.length || 0)
              if (db?.locationCodes && db.locationCodes.length > 0) {
                console.log('  → Forcing sync from main db...')
                localStorage.setItem('bgs-stock-location-codes', JSON.stringify(db.locationCodes))
                setItems(db.locationCodes)
                setLoadError(null)
                return
              }
            } catch (e) {
              console.error('  → Parse error:', e)
            }
          }

          console.error('❌ No location data found anywhere')
          setLoadError(lang === 'en'
            ? 'No location codes found. Please import planogram in Locations module first, then click "Sync from Locations" button.'
            : 'រកមិនឃើញកូដទីតាំង។ សូមនាំចូល planogram ក្នុង Locations module ជាមុនសិន បន្ទាប់មកចុចប៊ូតុង "ធ្វើសមកាល"។')
        } else {
          setItems(locations)
          setLoadError(null)
          console.log('✅ Successfully loaded', locations.length, 'location codes')
        }
      })
      .catch((err) => {
        console.error('❌ Load error:', err)
        setLoadError(err.message || t('loadFailed', lang))
      })
  }, [lang])

  useEffect(() => {
    refresh()
    const handleSync = event => {
      const rows = Array.isArray(event?.detail) ? event.detail : event?.detail?.locationCodes;
      if (Array.isArray(rows)) { setItems(rows); setLoadError(null); }
      else refresh();
    }
    window.addEventListener('stock_locations_updated', handleSync)
    window.addEventListener('store_mapping_db_updated', handleSync)
    window.addEventListener('storage', handleSync)
    return () => {
      window.removeEventListener('stock_locations_updated', handleSync)
      window.removeEventListener('store_mapping_db_updated', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [refresh])

  // Handle auto-open create modal if navigated from "Add Category / Zone"
  useEffect(() => {
    if (items.length === 0 && !loadError) return
    const shouldOpenCreate =
      routerLocation.state?.openCreate ||
      sessionStorage.getItem('stock_target_action') === 'create'

    if (shouldOpenCreate) {
      sessionStorage.removeItem('stock_target_action')
      const targetArea =
        routerLocation.state?.area ||
        sessionStorage.getItem('stock_target_area') ||
        'STORE'
      sessionStorage.removeItem('stock_target_area')
      if (targetArea === 'WAREHOUSE' || !canArea(targetArea, 'create')) return

      const initial = {
        ...EMPTY_FORM,
        area: targetArea === 'STOCK_ROOM' ? 'STOCK_ROOM' : 'STORE',
      }
      if (initial.area === 'STORE') Object.assign(initial, mainStoreTemplateForm(items.find(item => locationArea(item) === 'STORE'), items, EMPTY_FORM))
      else { initial.code = ''; initial.isAutoCode = false; initial.barcode = ''; }
      setForm(initial)
      setFormOpen(true)
    }
  }, [routerLocation.state, items, loadError])

  // Recalculate auto-generated code when parts change if isAutoCode is true
  const handlePartChange = (field, val) => {
    setForm((prev) => {
      const updated = { ...prev, [field]: val }
      if (field === 'zone') {
        const foundPreset = ZONE_PRESETS.find((z) => z.code === val)
        if (foundPreset && val !== 'OTHER') {
          updated.zoneName = foundPreset.en
          updated.zoneNameKm = foundPreset.km
        }
      }
      if (updated.isAutoCode) {
        const newCode = buildStandardLocationCode(updated)
        updated.code = newCode
        if (!prev.barcode || prev.barcode === prev.code) {
          updated.barcode = newCode
        }
      }
      return updated
    })
  }

  // Filtered dataset
  const filtered = useMemo(() => {
    return items.filter((it) => {
      // Area filter
      if (areaFilter !== 'all') {
        const itArea = (it.area || 'STORE').toUpperCase()
        if (areaFilter === 'STORE' && itArea !== 'STORE') return false
        if (areaFilter === 'STOCK_ROOM' && itArea !== 'STOCK_ROOM') return false
      }

      // Status filter
      if (statusFilter === 'active' && it.active === false && it.status === 'INACTIVE') return false
      if (statusFilter === 'inactive' && (it.active !== false && it.status !== 'INACTIVE')) return false

      // Search query
      if (query.trim()) {
        const needle = query.trim().toLowerCase()
        if (searchBy === 'any') {
          const c = String(it.code || it.fullCode || '').toLowerCase()
          const z = String(it.zone || it.zoneName || '').toLowerCase()
          const a = String(it.aisle || it.round || '').toLowerCase()
          const cat = String(it.categoryDesc || it.categoryEn || it.categoryKm || '').toLowerCase()
          const b = String(it.barcode || '').toLowerCase()
          if (!c.includes(needle) && !z.includes(needle) && !a.includes(needle) && !cat.includes(needle) && !b.includes(needle)) {
            return false
          }
        } else {
          const hay = String(it[searchBy] || '').toLowerCase()
          if (!hay.includes(needle)) return false
        }
      }

      return true
    })
  }, [items, areaFilter, statusFilter, query, searchBy])

  // Filtered dataset - split into main store and stock room
  const mainStoreLocations = useMemo(() => {
    return filtered.filter((it) => {
      const itArea = (it.area || 'STORE').toUpperCase()
      return itArea === 'STORE'
    })
  }, [filtered])

  const stockRoomLocations = useMemo(() => {
    return filtered.filter((it) => {
      const itArea = (it.area || 'STORE').toUpperCase()
      return itArea === 'STOCK_ROOM'
    })
  }, [filtered])

  // Sort stock room locations by Rack (R1, R2, R3...), Level (G1/R1...), Slot (S1, S2...)
  const sortedStockRoomLocations = useMemo(() => {
    return [...stockRoomLocations].sort((a, b) => {
      const codeA = (a.code || a.fullCode || '').toUpperCase()
      const codeB = (b.code || b.fullCode || '').toUpperCase()
      const pA = parseLocationCode(codeA)
      const pB = parseLocationCode(codeB)

      const rackA = (pA?.aisle || a.aisle || a.round || (codeA.startsWith('R') ? codeA.split('-')[0] : '')).toUpperCase()
      const rackB = (pB?.aisle || b.aisle || b.round || (codeB.startsWith('R') ? codeB.split('-')[0] : '')).toUpperCase()
      const rackNumA = parseInt(rackA.replace(/\D/g, '') || '0', 10)
      const rackNumB = parseInt(rackB.replace(/\D/g, '') || '0', 10)
      if (rackNumA !== rackNumB) return rackNumA - rackNumB
      if (rackA !== rackB) return rackA.localeCompare(rackB)

      const lvlA = (pA?.bay || a.bay || a.block || (codeA.startsWith('R') ? codeA.split('-')[1] : '')).toUpperCase()
      const lvlB = (pB?.bay || b.bay || b.block || (codeB.startsWith('R') ? codeB.split('-')[1] : '')).toUpperCase()
      const lvlNumA = parseInt(lvlA.replace(/\D/g, '') || '0', 10)
      const lvlNumB = parseInt(lvlB.replace(/\D/g, '') || '0', 10)
      if (lvlNumA !== lvlNumB) return lvlNumA - lvlNumB
      if (lvlA !== lvlB) return lvlA.localeCompare(lvlB)

      const slotA = (pA?.shelf || a.shelf || a.cell || (codeA.startsWith('R') ? codeA.split('-')[2] : '')).toUpperCase()
      const slotB = (pB?.shelf || b.shelf || b.cell || (codeB.startsWith('R') ? codeB.split('-')[2] : '')).toUpperCase()
      const slotNumA = parseInt(slotA.replace(/\D/g, '') || '0', 10)
      const slotNumB = parseInt(slotB.replace(/\D/g, '') || '0', 10)
      if (slotNumA !== slotNumB) return slotNumA - slotNumB
      if (slotA !== slotB) return slotA.localeCompare(slotB)

      return codeA.localeCompare(codeB)
    })
  }, [stockRoomLocations])

  // Extract all unique racks in Stock Room
  const availableRacks = useMemo(() => {
    const set = new Set()
    for (const it of sortedStockRoomLocations) {
      const code = (it.code || it.fullCode || '').toUpperCase()
      const p = parseLocationCode(code)
      const rack = (p?.aisle || it.aisle || it.round || (code.startsWith('R') ? code.split('-')[0] : '')).toUpperCase()
      if (rack) set.add(rack)
    }
    return Array.from(set).sort((a, b) => {
      const na = parseInt(a.replace(/\D/g, '') || '0', 10)
      const nb = parseInt(b.replace(/\D/g, '') || '0', 10)
      return na !== nb ? na - nb : a.localeCompare(b)
    })
  }, [sortedStockRoomLocations])

  // Locations filtered by rack selection
  const displayedStockRoomLocations = useMemo(() => {
    if (selectedRack === 'all') return sortedStockRoomLocations
    return sortedStockRoomLocations.filter((it) => {
      const code = (it.code || it.fullCode || '').toUpperCase()
      const p = parseLocationCode(code)
      const rack = (p?.aisle || it.aisle || it.round || (code.startsWith('R') ? code.split('-')[0] : '')).toUpperCase()
      return rack === selectedRack
    })
  }, [sortedStockRoomLocations, selectedRack])

  const locationFilterKey = JSON.stringify([areaFilter, statusFilter, query, searchBy])
  const storePagination = useListPagination(mainStoreLocations, locationFilterKey, 20)
  const roomPagination = useListPagination(displayedStockRoomLocations, locationFilterKey + selectedRack, 20)



  // Column picker modal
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

  const resetColumns = () => setColDraft(new Set(DEFAULT_COLS))

  // Open add - Main Store
  const openAddMainStore = () => {
    if (!allow('STORE', 'create')) return
    const initial = mainStoreTemplateForm(items.find(item => locationArea(item) === 'STORE'), items, EMPTY_FORM)
    setForm(initial)
    setFormOpen(true)
  }

  // Open add - Stock Room
  const openAddStockRoom = () => {
    if (!allow('STOCK_ROOM', 'create')) return
    const initial = {
      ...EMPTY_FORM,
      area: 'STOCK_ROOM',
      isAutoCode: false,
      code: '',
      linkedStoreLocation: '',
      linkedStoreLocations: [],
    }
    setForm(initial)
    setFormOpen(true)
  }

  // Open edit
  const openEdit = (item) => {
    if (!allow(item.area || 'STORE', 'edit')) return
    const workbook = mainStoreCode(item.code || item.fullCode, item)
    const isMatchingAuto = !!workbook || item.code === buildStandardLocationCode(item)
    const linkedStoreList = parseLinkedLocations(
      item.linkedStoreLocations || item.linkedStoreLocation || item.linkedStore
    )
    setForm({
      id: item.id,
      codeFormat: workbook ? 'workbook' : 'standard',
      bayWidth: (item.code || item.fullCode || '').match(/-[A-C](\d+)/)?.[1].length || 1,
      fixture: workbook?.fixture || '', face: workbook?.face || 'A', fixtureBay: Number(workbook?.bay || 1), level: workbook?.level || 'A',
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
      linkedStoreLocation: linkedStoreList.join(', '),
      linkedStoreLocations: linkedStoreList,
      linkedWarehouseLocations: toLocationArray(item.linkedWarehouseLocations ?? item.linkedWarehouse),
      linkedStockRoom: item.linkedStockRoom || item.stockRoomLocation || '',
      stockRoomLocation: item.stockRoomLocation || item.linkedStockRoom || '',
      active: item.active !== false && item.status !== 'INACTIVE',
    })
    setFormOpen(true)
  }

  // Save form
  const saveForm = async (e) => {
    e.preventDefault(); if (!allow(form.area, form.id ? 'edit' : 'create')) return
    e.preventDefault()
    if (saveLocationInFlight.current) return
    let cleanCode = (form.code || buildStandardLocationCode(form)).trim().toUpperCase()
    try { if (form.area === 'STORE') cleanCode = validateMainStoreCode(cleanCode, items, form.id) }
    catch (error) { window.alert(error.message); return }
    if (!cleanCode) {
      window.alert(lang === 'kh' ? 'សូមបញ្ចូលកូដទីតាំង!' : 'Location Code cannot be empty!')
      return
    }

    // Support multiple linked store locations
    const linkedStoreList = (
      Array.isArray(form.linkedStoreLocations) && form.linkedStoreLocations.length > 0
        ? form.linkedStoreLocations
        : parseLinkedLocations(form.linkedStoreLocation)
    )
      .map((s) => s.trim())
      .filter(Boolean)
    const linkedStoreLoc = linkedStoreList.join(', ')
    const linkedStockLoc = (form.linkedStockRoom || form.stockRoomLocation || '').trim()

    // Primary store location to inherit metadata if empty
    const primaryStore = linkedStoreList.length > 0
      ? items.find((l) => l.code === linkedStoreList[0] || l.fullCode === linkedStoreList[0])
      : null

    const payload = {
      code: cleanCode,
      fullCode: cleanCode,
      store: (form.store || primaryStore?.store || 'BG01').trim(),
      zone: form.zone === 'OTHER' ? (form.customZone.trim() || 'GEN') : (form.zone || primaryStore?.zone || 'STOCK'),
      zoneName: (form.zoneName || primaryStore?.zoneName || 'Stock Room').trim(),
      zoneNameKm: (form.zoneNameKm || primaryStore?.zoneNameKm || '').trim(),
      aisle: (form.aisle || primaryStore?.aisle || 'A01').trim(),
      round: (form.aisle || primaryStore?.round || 'A01').trim(),
      side: (form.side || primaryStore?.side || 'L').trim(),
      bay: (form.bay || primaryStore?.bay || 'B01').trim(),
      block: (form.bay || primaryStore?.block || 'B01').trim(),
      shelf: (form.shelf || primaryStore?.shelf || 'S01').trim(),
      cell: (form.shelf || primaryStore?.cell || 'S01').trim(),
      position: (form.position || primaryStore?.position || 'P01').trim(),
      categoryDesc: (form.categoryDesc || primaryStore?.categoryDesc || primaryStore?.categoryEn || '').trim(),
      categoryEn: (form.categoryDesc || primaryStore?.categoryEn || primaryStore?.categoryDesc || '').trim(),
      categoryKm: (form.categoryKm || primaryStore?.categoryKm || '').trim(),
      barcode: (form.barcode || cleanCode).trim(),
      area: form.area,
      remark: form.remark.trim(),
      linkedStoreLocation: linkedStoreLoc,
      linkedStoreLocations: linkedStoreList,
      linkedWarehouseLocations: toLocationArray(form.linkedWarehouseLocations ?? form.linkedWarehouse),
      linkedStockRoom: linkedStockLoc,
      stockRoomLocation: linkedStockLoc,
      active: form.active,
      status: form.active ? 'ACTIVE' : 'INACTIVE',
    }

    const parsedStore = form.area === 'STORE' ? mainStoreCode(cleanCode, { area: 'STORE' }) : null
    if (parsedStore) Object.assign(payload, { aisle: parsedStore.fixture, round: parsedStore.fixture,
      side: parsedStore.face, bay: parsedStore.bayCode, block: parsedStore.bayCode,
      shelf: parsedStore.level, cell: parsedStore.level, position: '' })
    else if (form.area === 'STORE') {
      const [store, zone, aisle, side, bay, shelf, position] = cleanCode.split('-')
      Object.assign(payload, { store, zone, aisle, round: aisle, side, bay, block: bay, shelf, cell: shelf, position })
    }
    try {
      saveLocationInFlight.current = true
      setIsSavingLocation(true)
      const currentItems = (await adminLocationCodeAPI.getAll()).data || items
      if (form.area === 'STORE') validateMainStoreCode(cleanCode, currentItems, form.id)
      await saveLinkedLocation({ ...payload, id: form.id }, currentItems, adminLocationCodeAPI, canArea)

      setFormOpen(false)
      refresh()

      // Show success modal popup
      setSaveSuccessInfo({
        code: cleanCode,
        area: form.area,
        isEdit: form.id != null,
        linkedStoreCount: linkedStoreList.length,
        linkedStockRoom: linkedStockLoc,
      })
    } catch (err) {
      window.alert(err.message || 'Error saving location code')
    } finally {
      saveLocationInFlight.current = false
      setIsSavingLocation(false)
    }
  }

  const deletion = useLocationDeletion({
    items, filterKey: locationFilterKey + selectedRack, isKh,
    canRemove: item => {
      if (!canArea(locationArea(item), 'delete')) throw new Error('Your role cannot delete this location.');
      if (!['STORE','STOCK_ROOM','WAREHOUSE'].every(a => canArea(a, 'link') && canArea(a, 'edit')) && (toLocationArray(item.linkedStockRoom || item.stockRoomLocationCode).length || toLocationArray(item.linkedWarehouseLocations || item.linkedWarehouse).length || toLocationArray(item.linkedStoreLocations || item.linkedStoreLocation).length)) throw new Error('Deleting linked locations requires permission for the connected areas.');
    },
    remove: id => adminLocationCodeAPI.delete(id), removeMany: (ids, progress) => adminLocationCodeAPI.deleteMany(ids, progress), refresh,
  });
  const removeItem = item => deletion.requestRemove([item]);

  // Sync from Planogram
  const handleSyncFromPlanogram = () => {
    if (!canImportAll || !canArea('WAREHOUSE', 'create') || !canArea('WAREHOUSE', 'edit')) return
    try {
      const raw = localStorage.getItem('store-mapping-db-v2') || localStorage.getItem('store_mapping_db')
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed?.locationCodes?.length > 0) {
          adminLocationCodeAPI.syncFromPlanogram(parsed)
          refresh()
          window.alert(
            isKh
              ? `បានធ្វើសមកាលកម្ម ${parsed.locationCodes.length} កូដទីតាំងពីផែនទីធ្នើជោគជ័យ!`
              : `Successfully synced ${parsed.locationCodes.length} location codes from Store Planogram!`
          )
          return
        }
      }
    } catch (err) {
      console.error(err)
    }
    refresh()
  }

  // Reset Main Store locations only
  const handleResetMainStore = async () => {
    if (!['STORE','STOCK_ROOM','WAREHOUSE'].every(a => canArea(a, 'delete') && canArea(a, 'link')) || !allow('STORE', 'reset')) return
    const confirmMsg = isKh
      ? `តើអ្នកពិតជាចង់កំណត់ឡើងវិញ ឬលុបកូដទីតាំងហាងទាំងអស់ (${mainStoreLocations.length} ទីតាំង) មែនទេ? កូដទីតាំងឃ្លាំងស្តុកនឹងមិនត្រូវបានប៉ះពាល់ទេ។`
      : `Are you sure you want to reset all Main Store location codes (${mainStoreLocations.length} locations)? Stock Room locations will NOT be affected.`
    if (!(await requestDeleteConfirmation(confirmMsg))) return
    try {
      await adminLocationCodeAPI.resetByArea('STORE')
      refresh()
      window.alert(
        isKh
          ? 'បានកំណត់កូដទីតាំងហាងឡើងវិញជោគជ័យ'
          : 'Main Store location codes have been reset successfully.'
      )
    } catch (err) {
      window.alert(err.message || 'Failed to reset main store locations')
    }
  }

  // Reset Stock Room locations only
  const handleResetStockRoom = async () => {
    if (!['STORE','STOCK_ROOM','WAREHOUSE'].every(a => canArea(a, 'delete') && canArea(a, 'link')) || !allow('STOCK_ROOM', 'reset')) return
    const confirmMsg = isKh
      ? `តើអ្នកពិតជាចង់កំណត់ឡើងវិញ ឬលុបកូដទីតាំងឃ្លាំងស្តុកទាំងអស់ (${stockRoomLocations.length} ទីតាំង) មែនទេ? កូដទីតាំងហាងនឹងមិនត្រូវបានប៉ះពាល់ទេ។`
      : `Are you sure you want to reset all Stock Room location codes (${stockRoomLocations.length} locations)? Main Store locations will NOT be affected.`
    if (!(await requestDeleteConfirmation(confirmMsg))) return
    try {
      await adminLocationCodeAPI.resetByArea('STOCK_ROOM')
      refresh()
      window.alert(
        isKh
          ? 'បានកំណត់កូដទីតាំងឃ្លាំងស្តុកឡើងវិញជោគជ័យ'
          : 'Stock Room location codes have been reset successfully.'
      )
    } catch (err) {
      window.alert(err.message || 'Failed to reset stock room locations')
    }
  }

  // Reset All locations (Both)
  const handleResetAllLocations = async () => {
    if (!['STORE','STOCK_ROOM','WAREHOUSE'].every(a => canArea(a, 'delete') && canArea(a, 'link')) || !canArea('STORE','reset') || !canArea('STOCK_ROOM','reset')) return
    const confirmMsg = isKh
      ? `តើអ្នកពិតជាចង់កំណត់ឡើងវិញ ឬលុបកូដទីតាំងទាំងអស់ (${items.length} ទីតាំង) មែនទេ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។`
      : `Are you sure you want to reset ALL location codes (${items.length} locations)? This action cannot be undone.`
    if (!(await requestDeleteConfirmation(confirmMsg))) return
    try {
      await adminLocationCodeAPI.resetByArea('ALL')
      refresh()
      window.alert(
        isKh
          ? 'បានកំណត់កូដទីតាំងទាំងអស់ឡើងវិញជោគជ័យ'
          : 'All location codes have been reset successfully.'
      )
    } catch (err) {
      window.alert(err.message || 'Failed to reset all location codes')
    }
  }

  // Open Excel Import Modal
  const openImportModal = (targetArea = 'ALL') => {
    if (!canImportAll) return
    setImportTarget(targetArea)
    setShowImportModal(true)
  }

  // Parse and inspect uploaded Excel workbook
  const processExcelFile = async (file, forcedTarget = null) => {
    if (!canImportAll) return
    if (!file) return
    const activeTarget = forcedTarget || importTarget
    setFileError(null)
    setImporting(true)
    setImportProgress({
      current: 0,
      total: 0,
      message: isKh ? 'កំពុងអានឯកសារ...' : 'Reading spreadsheet...'
    })

    try {
      const buffer = await readImportBuffer(file)
      const inspected = inspectPlanogramExcelWorkbook(buffer)

      if (!inspected.sheets || inspected.sheets.length === 0) {
        throw new Error(
          isKh
            ? 'រកមិនឃើញកូដទីតាំងត្រឹមត្រូវក្នុងឯកសារនេះទេ'
            : 'No valid location codes (starting with BG01-, SR-, or R#-) were found in this Excel file.'
        )
      }

      // Prioritize sheet based on targetArea:
      // If STOCK_ROOM: prioritize sheets whose name includes 'Stock' or 'Rack' or has stock codes
      // Else: prioritize sheet with highest valid slots
      let defaultSheet = null
      if (activeTarget === 'STOCK_ROOM') {
        const srSheet = inspected.sheets.find(
          (s) =>
            /stock|rack|reserve|ឃ្លាំង/i.test(s.name) ||
            s.items.some((it) => it.area === 'STOCK_ROOM')
        )
        defaultSheet = srSheet || inspected.sheets[0]
      } else {
        const sortedBySlots = [...inspected.sheets].sort(
          (a, b) => (b.validSlots || 0) - (a.validSlots || 0)
        )
        defaultSheet = sortedBySlots[0] || inspected.sheets[0]
      }

      setInspection({
        fileName: file.name,
        fileSize: (file.size / 1024).toFixed(1) + ' KB',
        sheets: inspected.sheets,
        combined: inspected.combined,
      })
      setSelectedSheetName(defaultSheet.name)
    } catch (err) {
      setFileError(
        isKh
          ? `បរាជ័យក្នុងការអានឯកសារ Excel: ${err.message}`
          : `Failed to parse Excel file: ${err.message}`
      )
      setInspection(null)
    } finally {
      setImporting(false)
    }
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      processExcelFile(file)
    }
    e.target.value = ''
  }

  // Confirm and persist inspected Excel items
  const handleConfirmImport = async () => {
    if (!canImportAll) return
    if (!currentSheet || !currentSheet.items || currentSheet.items.length === 0) return
    setImporting(true)
    setImportProgress({
      current: 0,
      total: currentSheet.items.length,
      sheetName: currentSheet.name,
      message: `${isKh ? 'កំពុងរៀបចំ' : 'Preparing'} ${currentSheet.items.length} ${isKh ? 'ទីតាំង...' : 'locations...'}`
    })

    try {
      const isStockRoomTarget = importTarget === 'STOCK_ROOM'
      const locationsToUpsert = []

      for (let i = 0; i < currentSheet.items.length; i++) {
        const item = currentSheet.items[i]
        const cleanCode = (item.code || '').toUpperCase()
        const parsed = parseLocationCode(cleanCode)
        const isSR = isStockRoomTarget || cleanCode.startsWith('SR-') || /^R\d+[-_]/i.test(cleanCode)

        // Strict isolation by import target:
        // If importing to STORE, skip items that are explicitly STOCK_ROOM
        if (!isStockRoomTarget && (cleanCode.startsWith('SR-') || /^R\d+[-_]/i.test(cleanCode))) {
          continue
        }
        // If importing to STOCK_ROOM, skip items that are explicitly STORE (starts with BG01-)
        if (isStockRoomTarget && cleanCode.startsWith('BG01-')) {
          continue
        }

        if (isSR) {
          const codeParts = cleanCode.split('-')
          const rackVal = item.round || parsed?.round || (cleanCode.startsWith('R') ? codeParts[0] : 'R1')
          const levelVal = item.block || parsed?.block || (cleanCode.startsWith('R') && codeParts.length > 1 ? codeParts[1] : 'R1')
          const slotVal = item.cell || parsed?.cell || (cleanCode.startsWith('R') && codeParts.length > 2 ? codeParts[2] : 'S1')
          const linkedStore = item.linkedStoreLocation || ''

          locationsToUpsert.push({
            code: cleanCode,
            linkedStoreLocation: linkedStore,
            linkedStoreLocations: linkedStore ? linkedStore.split(',').map((s) => s.trim()).filter(Boolean) : [],
            area: 'STOCK_ROOM',
            remark: item.remark || '',
            active: true,
            status: 'ACTIVE',
            store: 'BG01',
            zone: 'SR-WAREHOUSE',
            zoneName: 'Stock Room',
            zoneNameKm: 'ឃ្លាំងស្តុក',
            aisle: rackVal,
            round: rackVal,
            side: (item.side || parsed?.side || 'L').toUpperCase(),
            bay: levelVal,
            block: levelVal,
            shelf: slotVal,
            cell: slotVal,
            position: item.position || parsed?.position || 'P01',
            barcode: item.barcode || cleanCode,
            categoryDesc: item.categoryDesc || 'Stock Room Reserve',
            categoryEn: item.categoryEn || 'Stock Room Reserve',
            categoryKm: item.categoryKm || 'ឃ្លាំងស្តុកបម្រុង',
          })
        } else {
          locationsToUpsert.push({
            code: cleanCode,
            store: item.store || parsed?.store || 'BG01',
            zone: item.zone || parsed?.category || 'GRC',
            zoneName: item.zoneName || parsed?.zoneNameEn || 'General',
            zoneNameKm: item.zoneNameKm || parsed?.zoneNameKm || 'ទូទៅ',
            aisle: item.round || parsed?.round || 'A01',
            round: item.round || parsed?.round || 'A01',
            side: item.side || parsed?.side || 'L',
            bay: item.block || parsed?.block || 'B01',
            block: item.block || parsed?.block || 'B01',
            shelf: item.cell || parsed?.cell || 'S01',
            cell: item.cell || parsed?.cell || 'S01',
            position: item.position || parsed?.position || 'P01',
            categoryDesc: item.categoryDesc || '',
            categoryEn: item.categoryEn || item.categoryDesc || '',
            categoryKm: item.categoryKm || '',
            barcode: item.barcode || cleanCode,
            area: 'STORE',
            linkedStockRoom: item.stockRoomLocation || item.linkedStockRoom || '',
            stockRoomLocation: item.stockRoomLocation || item.linkedStockRoom || '',
            remark: item.remark || '',
            active: true,
            status: 'ACTIVE',
          })
        }
      }

      setImportProgress({
        current: locationsToUpsert.length,
        total: locationsToUpsert.length,
        sheetName: currentSheet.name,
        message: `${isKh ? 'កំពុងរក្សាទុក' : 'Saving'} ${locationsToUpsert.length} ${isKh ? 'ទីតាំង...' : 'locations...'}`
      })

      // 1. Bulk save to stock module
      await adminLocationCodeAPI.bulkCreate(locationsToUpsert)

      // 2. Synchronize categories to Stocks -> Categories
      if (currentSheet.items && currentSheet.items.length > 0) {
        adminCategoryAPI.syncFromPlanogram(currentSheet.items)
      }

      // 3. If Main Store, also build and sync Planogram DB to store-mapping-db
      if (!isStockRoomTarget) {
        try {
          const planogramDb = buildPlanogramDB(currentSheet.items, { includeStockRoom: false })
          if (planogramDb) {
            // Preserve existing stock room data from existing store-mapping-db
            let mergedDb = planogramDb
            try {
              const raw = localStorage.getItem('store-mapping-db-v2') || localStorage.getItem('store_mapping_db')
              if (raw) {
                const prev = JSON.parse(raw)
                const isStock = (x) => {
                  if (!x) return false
                  const a = (x.area || '').toUpperCase()
                  if (a === 'STOCK_ROOM' || a === 'WAREHOUSE') return true
                  if (a === 'STORE') return false
                  const c = String(x.code || x.fullCode || x.locationCode || '').toUpperCase()
                  return c.startsWith('SR-') || c === 'SR-WAREHOUSE' || /^R\d+[-_]/i.test(c) || /^R\d+$/i.test(c)
                }
                const prevStockZones = (prev.zones || []).filter(isStock)
                const prevStockZoneIds = new Set(prevStockZones.map((z) => z.id))
                const prevStockTables = (prev.tables || []).filter((t) => prevStockZoneIds.has(t.zoneId))
                const prevStockTableIds = new Set(prevStockTables.map((t) => t.id))
                const prevStockFloors = (prev.floors || []).filter((f) => prevStockTableIds.has(f.tableId))
                const prevStockFloorIds = new Set(prevStockFloors.map((f) => f.id))
                const prevStockBlocks = (prev.blocks || []).filter(
                  (b) => prevStockFloorIds.has(b.floorId) || isStock(b)
                )
                const prevStockBlockIds = new Set(prevStockBlocks.map((b) => b.id))
                const prevStockLocs = (prev.locationCodes || []).filter(isStock)
                const prevStockMappings = (prev.mappings || []).filter(
                  (m) => prevStockBlockIds.has(m.blockId) || prevStockBlockIds.has(m.stockBlockId)
                )

                if (prevStockZones.length > 0 || prevStockBlocks.length > 0 || prevStockLocs.length > 0) {
                  mergedDb = {
                    ...planogramDb,
                    zones: [...(planogramDb.zones || []), ...prevStockZones],
                    tables: [...(planogramDb.tables || []), ...prevStockTables],
                    floors: [...(planogramDb.floors || []), ...prevStockFloors],
                    blocks: [...(planogramDb.blocks || []), ...prevStockBlocks],
                    locationCodes: [...(planogramDb.locationCodes || []), ...prevStockLocs],
                    mappings: [...(planogramDb.mappings || []), ...prevStockMappings],
                  }
                }
              }
            } catch (mergeErr) {
              console.warn('Error preserving stock room in planogram db:', mergeErr)
            }

            localStorage.setItem('store-mapping-db-v2', JSON.stringify(mergedDb))
            localStorage.setItem('store_mapping_db', JSON.stringify(mergedDb))
            window.dispatchEvent(new CustomEvent('store_mapping_db_updated', { detail: mergedDb }))
          }
        } catch (syncErr) {
          console.warn('Planogram DB sync warning:', syncErr)
        }
      }

      setImportResult({
        success: true,
        sheetName: currentSheet.name === '__COMBINED__' ? 'Combined Aisles' : currentSheet.name,
        imported: locationsToUpsert.length,
        skipped: currentSheet.duplicatesCount || 0,
        total: currentSheet.totalRows,
        errors: [],
      })

      refresh()
    } catch (err) {
      setImportResult({
        success: false,
        error: err.message,
      })
    } finally {
      setImporting(false)
    }
  }

  // Direct file inputs trigger open modal & parse
  const handleMainStoreImport = (event) => {
    if (!canImportAll) return
    const file = event.target.files?.[0]
    if (!file) return
    openImportModal('STORE')
    processExcelFile(file, 'STORE')
    event.target.value = ''
  }

  const handleStockRoomImport = (event) => {
    if (!canImportAll) return
    const file = event.target.files?.[0]
    if (!file) return
    openImportModal('STOCK_ROOM')
    processExcelFile(file, 'STOCK_ROOM')
    event.target.value = ''
  }

  // Download Excel Template for Main Store
  const downloadMainStoreTemplate = () => {
    const template = [
      {
        'Location Code': 'BG01-GRC-A01-L-BE01-S01-P01',
        'Category': 'PET DRINK ភេសជ្ជៈដបជ័រ',
        'Stock Room Location': 'R1-G1-S1',
        'Remark': 'Hero Product Signature',
      },
      {
        'Location Code': 'BG01-GRC-A01-L-BE01-S02-P02',
        'Category': 'PACKET DRINK ភេសជ្ជៈប្រអប់',
        'Stock Room Location': 'R1-G1-S2',
        'Remark': '',
      },
      {
        'Location Code': 'BG01-GRC-A01-R-BE01-S01-P01',
        'Category': 'Canned Foods អាហារកំប៉ុង',
        'Stock Room Location': 'R1-G2-S1',
        'Remark': '',
      },
    ]

    const worksheet = XLSX.utils.json_to_sheet(template)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Main Store Locations')
    XLSX.writeFile(workbook, 'Main_Store_Locations_Template.xlsx')
  }

  // Download Excel Template for Stock Room
  const downloadStockRoomTemplate = () => {
    const template = [
      {
        'No.': 1,
        'Location Code': 'R1-G1-S1',
        'Linked Store Location': 'BG01-GRC-A01-L-BE01-S01-P01',
      },
      {
        'No.': 2,
        'Location Code': 'R1-G1-S2',
        'Linked Store Location': 'BG01-GRC-A01-L-BE01-S02-P02',
      },
      {
        'No.': 3,
        'Location Code': 'R1-G2-S1',
        'Linked Store Location': 'BG01-GRC-A01-R-BE01-S01-P01',
      },
      {
        'No.': 4,
        'Location Code': 'R2-G1-S1',
        'Linked Store Location': 'BG01-GRC-A02-L-B01-S01-P01',
      },
    ]

    const worksheet = XLSX.utils.json_to_sheet(template)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Stock Room Locations')
    XLSX.writeFile(workbook, 'Stock_Room_Locations_Template.xlsx')
  }

  // Export Main Store Locations to Excel
  const exportMainStoreLocations = () => {
    if (!allow('STORE', 'export')) return
    const data = mainStoreLocations.map((item, idx) => ({
      'No.': idx + 1,
      'Location Code': item.code || item.fullCode || '',
      'Store': item.store || 'BG01',
      'Zone': item.zone || '',
      'Zone Name (EN)': item.zoneName || '',
      'Zone Name (KH)': item.zoneNameKm || '',
      'Aisle/Round': item.aisle || item.round || '',
      'Side': item.side || '',
      'Bay/Block': item.bay || item.block || '',
      'Shelf/Level': item.shelf || item.cell || '',
      'Position': item.position || '',
      'Category Description': item.categoryDesc || item.categoryEn || '',
      'Category (KH)': item.categoryKm || '',
      'Barcode': item.barcode || '',
      'Remark': item.remark || '',
      'Status': item.active !== false && item.status !== 'INACTIVE' ? 'ACTIVE' : 'INACTIVE',
    }))

    const worksheet = XLSX.utils.json_to_sheet(data)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Main Store Locations')

    const timestamp = new Date().toISOString().split('T')[0]
    XLSX.writeFile(workbook, `Main_Store_Locations_${timestamp}.xlsx`)
  }

  // Export Stock Room Locations to Excel
  const exportStockRoomLocations = () => {
    if (!allow('STOCK_ROOM', 'export')) return
    const data = sortedStockRoomLocations.map((item, idx) => {
      const code = item.code || item.fullCode || ''
      const p = parseLocationCode(code)
      return {
        'No.': idx + 1,
        'Rack': (p?.aisle || item.aisle || item.round || (code.startsWith('R') ? code.split('-')[0] : '')).toUpperCase(),
        'Level': (p?.bay || item.bay || item.block || (code.startsWith('R') ? code.split('-')[1] : '')).toUpperCase(),
        'Slot': (p?.shelf || item.shelf || item.cell || (code.startsWith('R') ? code.split('-')[2] : '')).toUpperCase(),
        'Location Code': code,
        'Linked Store Location': item.linkedStoreLocation || '',
        'Remark': item.remark || '',
        'Status': item.active !== false && item.status !== 'INACTIVE' ? 'ACTIVE' : 'INACTIVE',
      }
    })

    const worksheet = XLSX.utils.json_to_sheet(data)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Stock Room Locations')

    const timestamp = new Date().toISOString().split('T')[0]
    XLSX.writeFile(workbook, `Stock_Room_Locations_${timestamp}.xlsx`)
  }

  // Table cell renderer
  const renderCell = (item, key) => {
    switch (key) {
      case 'code':
        return (
          <span
            className="font-mono font-bold px-2 py-1 rounded-md border"
            style={{
              color: 'var(--primary)',
              backgroundColor: 'rgba(var(--primary-rgb),0.1)',
              borderColor: 'rgba(var(--primary-rgb),0.25)',
            }}
          >
            {item.code || item.fullCode || '—'}
          </span>
        )
      case 'zone': {
        const zCode = item.zone || '—'
        const preset = ZONE_PRESETS.find((z) => z.code === zCode)
        return (
          <div className="flex items-center gap-1.5">
            <span className="text-base">{preset?.icon || '📍'}</span>
            <span className={`font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{zCode}</span>
            <span className={`text-xs hidden sm:inline ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>({item.zoneName || preset?.en || ''})</span>
          </div>
        )
      }
      case 'aisle':
        return <span className="font-mono font-semibold text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/20">{item.aisle || item.round || '—'}</span>
      case 'side':
        return (
          <span className={`font-mono text-xs font-bold px-1.5 py-0.5 rounded ${item.side === 'L' ? 'bg-amber-500/15 text-amber-300' : item.side === 'R' ? 'bg-blue-500/15 text-blue-300' : 'bg-purple-500/15 text-purple-300'}`}>
            {item.side || '—'}
          </span>
        )
      case 'bay':
        return <span className={`font-mono font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{item.bay || item.block || '—'}</span>
      case 'shelf':
        return <span className={`font-mono font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{item.shelf || item.cell || '—'}</span>
      case 'position':
        return <span className={`font-mono font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{item.position || '—'}</span>
      case 'categoryDesc':
        return (
          <div className="max-w-[240px] truncate" title={item.categoryDesc || item.categoryEn || ''}>
            <span className={`font-medium ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{item.categoryDesc || item.categoryEn || '—'}</span>
            {item.categoryKm && <span className={`text-xs block truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{item.categoryKm}</span>}
          </div>
        )
      case 'barcode':
        return (
          <span className={`font-mono text-xs px-2 py-0.5 rounded border ${
            isDark ? 'text-slate-300 bg-slate-950/60 border-slate-700/60' : 'text-slate-700 bg-slate-100 border-slate-200'
          }`}>
            {item.barcode || '—'}
          </span>
        )
      case 'area': {
        const a = (item.area || 'STORE').toUpperCase()
        const isStore = a === 'STORE'
        return (
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${isStore ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/15 text-amber-400 border border-amber-500/20'}`}>
            {isStore ? '🏬 Store' : '📦 Warehouse'}
          </span>
        )
      }
      case 'status':
        return <Dot on={item.active !== false && item.status !== 'INACTIVE'} />
      default:
        return null
    }
  }

  const selectCls = `w-full rounded-lg border px-3 pr-8 py-2 text-sm font-medium outline-none transition cursor-pointer appearance-none ${
    isDark
      ? 'border-slate-700/80 bg-slate-950/80 text-white hover:border-slate-600 focus:bg-slate-950'
      : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 focus:bg-white'
  } focus:border-primary focus:ring-2 focus:ring-primary/20`

  const ghostBtnCls = `inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
    isDark
      ? 'border-slate-700/80 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
      : 'border-slate-300 text-slate-700 bg-white hover:border-slate-400 hover:bg-slate-100'
  }`

  return (
    <SectionShell
      icon={locationIcon}
      color={GREEN}
      title={{ en: 'Location Codes', kh: 'កូដទីតាំង' }}
      subtitle={T.subtitle}
      actions={
        <div className="flex items-center gap-2">
          <PrimaryButton onClick={() => openImportModal('ALL')}>
            📥 {isKh ? 'នាំចូល Planogram Excel' : 'Import Planogram Excel'}
          </PrimaryButton>
          <GhostButton disabled={!(canImportAll)} onClick={handleSyncFromPlanogram} title={isKh ? 'ធ្វើសមកាលកម្មកូដទីតាំងពីផែនទីធ្នើ' : 'Sync all location codes from Store Planogram'}>
            🔄 {isKh ? 'សមកាលកម្មពីផែនទី' : 'Sync from Planogram'}
          </GhostButton>
          <GhostButton
            onClick={() => setShowResetModal(true)}
            title={isKh ? 'កំណត់ឡើងវិញទិន្នន័យកូដទីតាំង' : 'Reset Location Codes (Main Store / Stock Room / All)'}
            className="!text-red-500 hover:!text-red-400 hover:!border-red-500/40"
          >
            🗑️ {isKh ? 'កំណត់ឡើងវិញ' : 'Reset Data'} ▾
          </GhostButton>
        </div>
      }
    >
      {loadError && (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300">
          {loadError}
        </p>
      )}

      {/* SECTION 1: MAIN STORE LOCATIONS */}
      {canArea('STORE', 'view') && (!propAreaFilter || propAreaFilter === 'STORE') && (
        <section className={`overflow-hidden rounded-2xl border shadow-xl ${
          isDark ? 'border-slate-700/60 bg-slate-900/80 shadow-black/20' : 'border-slate-200 bg-white shadow-slate-200/50'
        }`}>
        {/* Section Header */}
        <div className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5 ${
          isDark ? 'border-slate-700/60 bg-slate-800/40' : 'border-slate-200 bg-slate-50'
        }`}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 border border-primary/30 text-xl shadow-xs">
              🏬
            </span>
            <div>
              <h2 className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {t('mainStoreTitle', lang)}
              </h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {t('mainStoreDesc', lang)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={mainStoreFileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleMainStoreImport}
              style={{ display: 'none' }}
            />
            <div className={`flex items-center gap-1.5 p-1 rounded-xl border ${
              isDark ? 'border-slate-700/60 bg-slate-900/60' : 'border-slate-200 bg-white'
            }`}>
              <GhostButton
                onClick={downloadMainStoreTemplate}
                title={isKh ? 'ទាញយកគំរូ Excel' : 'Download Excel Template'}
                disabled={importing}
              >
                📄 {isKh ? 'គំរូ' : 'Template'}
              </GhostButton>
              <GhostButton
                onClick={exportMainStoreLocations}
                title={isKh ? 'នាំចេញទិន្នន័យបច្ចុប្បន្ន' : 'Export Current Data'}
                disabled={!canArea('STORE','export') || mainStoreLocations.length === 0}
              >
                📤 {isKh ? 'នាំចេញ' : 'Export'}
              </GhostButton>
              <GhostButton
                onClick={() => openImportModal('STORE')}
                title={isKh ? 'នាំចូលពី Excel' : 'Import from Excel'}
                disabled={importing}
              >
                📥 {isKh ? 'នាំចូល' : 'Import'}
              </GhostButton>
              <GhostButton
                onClick={() => {
                  console.log('🔄 Manually syncing from Locations module...')
                  const synced = adminLocationCodeAPI.syncFromPlanogram()
                  if (synced && synced.length > 0) {
                    refresh()
                    alert(isKh
                      ? `✅ បានធ្វើសមកាលកម្ម ${synced.length} កូដទីតាំងពីម៉ូឌុល Locations ដោយជោគជ័យ`
                      : `✅ Successfully synced ${synced.length} location codes from Locations module`)
                  } else {
                    alert(isKh
                      ? '⚠️ រកមិនឃើញទិន្នន័យក្នុងម៉ូឌុល Locations។ សូមនាំចូលទីតាំងក្នុង Locations module ជាមុនសិន។'
                      : '⚠️ No location data found in Locations module. Please import planogram in Locations module first.')
                  }
                }}
                title={isKh ? 'ធ្វើសមកាលកម្មកូដទីតាំងពីម៉ូឌុល Locations' : 'Sync location codes from Locations module'}
              >
                🔄 {isKh ? 'ធ្វើសមកាល' : 'Sync from Locations'}
              </GhostButton>
              <GhostButton
                onClick={handleResetMainStore}
                title={isKh ? 'កំណត់ឡើងវិញ ឬលុបកូដទីតាំងហាងទាំងអស់' : 'Reset / Delete all Main Store locations'}
                disabled={!canArea('STORE','reset') || mainStoreLocations.length === 0}
                className="!text-red-500 hover:!text-red-400 hover:!border-red-500/40"
              >
                🗑️ {isKh ? 'កំណត់ឡើងវិញ' : 'Reset'}
              </GhostButton>
            </div>
            <PrimaryButton disabled={!(canArea('STORE','create'))} onClick={openAddMainStore}>{t('newStoreBtn', lang)}</PrimaryButton>
          </div>
        </div>

        {/* Filter Bar */}
        <div className={`flex flex-wrap items-center gap-2.5 border-b p-3.5 ${
          isDark ? 'border-slate-700/60 bg-slate-900/40' : 'border-slate-200 bg-slate-50/50'
        }`}>
          {/* Search By dropdown */}
          <div className="w-full sm:w-[170px] shrink-0">
            <select
              value={searchBy}
              onChange={(e) => setSearchBy(e.target.value)}
              aria-label={t('searchByLabel', lang)}
              className={selectCls}
            >
              <option value="any">{t('anyField', lang)}</option>
              <option value="code">{t('searchByLabel', lang)}: {t('byCode', lang)}</option>
              <option value="zone">{t('searchByLabel', lang)}: {t('byZone', lang)}</option>
              <option value="aisle">{t('searchByLabel', lang)}: {t('byAisle', lang)}</option>
              <option value="categoryDesc">{t('searchByLabel', lang)}: {t('byCategory', lang)}</option>
              <option value="barcode">{t('searchByLabel', lang)}: {t('byBarcode', lang)}</option>
            </select>
          </div>

          {/* Search text input with integrated Scan QR button & clear button */}
          <div className="relative flex-1 min-w-[260px] flex items-center">
            <span className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}>
              
            </span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchPlaceholder', lang)}
              className={`w-full rounded-lg border py-2 pl-10 pr-24 text-sm outline-none transition ${
                isDark
                  ? 'border-slate-700/80 bg-slate-950/80 text-white placeholder:text-slate-500 focus:bg-slate-950'
                  : 'border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:bg-white'
              } focus:border-primary focus:ring-2 focus:ring-primary/20`}
            />
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-200 transition"
                  title="Clear search"
                >
                  <XSmallIcon />
                </button>
              )}
              <button
                type="button"
                onClick={() => openScanner('FILTER_STORE')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md border font-bold text-xs shadow-xs transition hover:scale-105 active:scale-95 ${
                  isDark
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'border-emerald-500/40 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
                title={isKh ? 'ស្កេន QR កូដទីតាំងហាង' : 'Scan Store Location QR'}
              >
                <QrScanIcon />
                <span className="hidden md:inline">{isKh ? 'ស្កេន' : 'Scan'}</span>
              </button>
            </div>
          </div>

          {/* Status dropdown */}
          <div className="w-full sm:w-[145px] shrink-0">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label={t('statusLabel', lang)}
              className={selectCls}
            >
              <option value="all">{t('allStatus', lang)}</option>
              <option value="active">{t('activeOnly', lang)}</option>
              <option value="inactive">{t('inactiveOnly', lang)}</option>
            </select>
          </div>

          {/* Count badge */}
          <div className="flex items-center shrink-0">
            <span
              className={`rounded-lg px-3 py-2 border font-mono font-bold text-xs flex items-center gap-1.5 ${
                isDark ? 'bg-slate-950/70 border-slate-700/70' : 'bg-white border-slate-200 shadow-2xs'
              }`}
              style={{ color: 'var(--primary)' }}
            >
              <span className="inline-block w-2 h-2 rounded-full bg-primary" />
              {mainStoreLocations.length} {isKh ? 'ទីតាំង' : 'Locations'}
            </span>
          </div>

          {/* Choose Column button */}
          <button
            type="button"
            onClick={openColModal}
            title={t('chooseColumn', lang)}
            className={`${ghostBtnCls} shrink-0`}
          >
            <ColumnsIcon />
            <span className="hidden sm:inline">{t('chooseColumn', lang)}</span>
          </button>

          {/* Clear Filter button if active */}
          {(query || statusFilter !== 'all' || searchBy !== 'any') && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setStatusFilter('all')
                setSearchBy('any')
              }}
              className="shrink-0 flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition border border-rose-500/20"
              title="Reset filters"
            >
              <ResetIcon /> {isKh ? 'សម្អាត' : 'Reset'}
            </button>
          )}
        </div>

        {deletion.toolbar(mainStoreLocations)}
        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className={`border-b text-xs font-bold uppercase tracking-wide ${
                isDark ? 'border-slate-700/60 bg-slate-800/40 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-700 font-bold'
              }`}>
                <th className="px-3 py-3">{deletion.pageCheckbox(storePagination.items)}</th>
                <th className="w-12 px-3 py-3 text-center">#</th>
                <th className="whitespace-nowrap px-4 py-3">{t('code', lang)}</th>
                {COLUMN_DEFS.filter((col) => visibleCols.has(col.key)).map((col) => (
                  <th key={col.key} className="whitespace-nowrap px-4 py-3">
                    {col.label[lang] || col.label.en}
                  </th>
                ))}
                <th className="w-24 px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {mainStoreLocations.length === 0 ? (
                <tr>
                  <td colSpan={4 + visibleCols.size} className="px-4 py-14 text-center">
                    <span className={`mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full ${
                      isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                    }`}>
                      
                    </span>
                    <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {items.length === 0 ? t('empty', lang) : t('noResults', lang)}
                    </p>
                  </td>
                </tr>
              ) : (
                storePagination.items.map((item, idx) => (
                  <tr
                    key={item.id || item.code}
                    className={`location-row border-b transition last:border-0 ${
                      isDark ? 'border-slate-800/60 hover:bg-slate-800/40' : 'border-slate-200 hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="px-3 py-3">{deletion.rowCheckbox(item)}</td>
                    <td className={`w-12 px-3 py-3 text-center font-mono text-xs font-bold ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}>
                      {storePagination.offset + idx + 1}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{renderCell(item, 'code')}</td>
                    {COLUMN_DEFS.filter((col) => visibleCols.has(col.key)).map((col) => (
                      <td key={col.key} className="whitespace-nowrap px-4 py-3">
                        {renderCell(item, col.key)}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right">
                      <span className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQuickRefill(item)}
                          className="px-2 py-1 rounded-lg border border-primary/40 bg-primary/15 text-primary hover:bg-primary hover:text-white transition font-bold text-xs flex items-center gap-1 shadow-sm"
                          title={isKh ? 'បំពេញស្តុកលើធ្នើនេះ' : 'Transfer Stock to this Store Shelf'}
                        >
                          <span>🔄</span>
                          <span>{isKh ? 'បំពេញ' : 'Transfer'}</span>
                        </button>
                        
                        <GhostButton disabled={!canArea(item.area || 'STORE', 'edit')} onClick={() => openEdit(item)}>{t('edit', lang)}</GhostButton>
                        <button
                          type="button"
                          disabled={!canArea(item.area || 'STORE', 'delete')} onClick={() => removeItem(item)}
                          className={`transition hover:scale-110 p-1.5 rounded-lg ${
                            isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                          }`}
                          style={{ color: ORANGE }}
                          aria-label={t('delete', lang)}
                          title={t('delete', lang)}
                        >
                          <TrashIcon />
                        </button>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <ListPagination pagination={storePagination} isKh={isKh} />
        </div>
      </section>
      )}

      {/* SECTION 2: STOCK ROOM LOCATIONS */}
      {canArea('STOCK_ROOM', 'view') && (!propAreaFilter || propAreaFilter === 'STOCK_ROOM') && (
        <section className={`overflow-hidden rounded-2xl border shadow-xl ${propAreaFilter ? '' : 'mt-6'} ${
          isDark ? 'border-slate-700/60 bg-slate-900/80 shadow-black/20' : 'border-slate-200 bg-white shadow-slate-200/50'
        }`}>
        {/* Section Header */}
        <div className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5 ${
          isDark ? 'border-slate-700/60 bg-slate-800/40' : 'border-slate-200 bg-slate-50'
        }`}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 border border-accent/30 text-xl shadow-xs">
              📦
            </span>
            <div>
              <h2 className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {t('stockRoomTitle', lang)}
              </h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {t('stockRoomDesc', lang)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={stockRoomFileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleStockRoomImport}
              style={{ display: 'none' }}
            />
            <div className={`flex items-center gap-1.5 p-1 rounded-xl border ${
              isDark ? 'border-slate-700/60 bg-slate-900/60' : 'border-slate-200 bg-white'
            }`}>
              <GhostButton
                onClick={downloadStockRoomTemplate}
                title={isKh ? 'ទាញយកគំរូ Excel' : 'Download Excel Template'}
                disabled={importing}
              >
                📄 {isKh ? 'គំរូ' : 'Template'}
              </GhostButton>
              <GhostButton
                onClick={exportStockRoomLocations}
                title={isKh ? 'នាំចេញទិន្នន័យបច្ចុប្បន្ន' : 'Export Current Data'}
                disabled={!canArea('STOCK_ROOM','export') || stockRoomLocations.length === 0}
              >
                📤 {isKh ? 'នាំចេញ' : 'Export'}
              </GhostButton>
              <GhostButton
                onClick={() => openImportModal('STOCK_ROOM')}
                title={isKh ? 'នាំចូលពី Excel' : 'Import from Excel'}
                disabled={importing}
              >
                📥 {isKh ? 'នាំចូល' : 'Import'}
              </GhostButton>
              <GhostButton
                onClick={handleResetStockRoom}
                title={isKh ? 'កំណត់ឡើងវិញ ឬលុបកូដទីតាំងឃ្លាំងស្តុកទាំងអស់' : 'Reset / Delete all Stock Room locations'}
                disabled={!canArea('STOCK_ROOM','reset') || stockRoomLocations.length === 0}
                className="!text-red-500 hover:!text-red-400 hover:!border-red-500/40"
              >
                🗑️ {isKh ? 'កំណត់ឡើងវិញ' : 'Reset'}
              </GhostButton>
            </div>
            <PrimaryButton disabled={!(canArea('STOCK_ROOM','create'))} onClick={openAddStockRoom} color={ORANGE}>{t('newStockRoomBtn', lang)}</PrimaryButton>
          </div>
        </div>

        {/* Filter Bar */}
        <div className={`flex flex-col gap-2.5 border-b p-3.5 ${
          isDark ? 'border-slate-700/60 bg-slate-900/40' : 'border-slate-200 bg-slate-50/50'
        }`}>
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search text input with integrated Scan QR button & clear button */}
            <div className="relative flex-1 min-w-[260px] flex items-center">
              <span className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}>
                
              </span>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('searchPlaceholder', lang)}
                className={`w-full rounded-lg border py-2 pl-10 pr-24 text-sm outline-none transition ${
                  isDark
                    ? 'border-slate-700/80 bg-slate-950/80 text-white placeholder:text-slate-500 focus:bg-slate-950'
                    : 'border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:bg-white'
                } focus:border-accent focus:ring-2 focus:ring-accent/20`}
              />
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-200 transition"
                    title="Clear search"
                  >
                    <XSmallIcon />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openScanner('FILTER_STOCK')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md border font-bold text-xs shadow-xs transition hover:scale-105 active:scale-95 ${
                    isDark
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                      : 'border-amber-500/40 bg-amber-50 text-amber-700 hover:bg-amber-100'
                  }`}
                  title={isKh ? 'ស្កេន QR កូដឃ្លាំងស្តុក' : 'Scan Stock Room QR'}
                >
                  <QrScanIcon />
                  <span className="hidden md:inline">{isKh ? 'ស្កេន' : 'Scan'}</span>
                </button>
              </div>
            </div>

            {/* Status dropdown */}
            <div className="w-full sm:w-[145px] shrink-0">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label={t('statusLabel', lang)}
                className={selectCls}
              >
                <option value="all">{t('allStatus', lang)}</option>
                <option value="active">{t('activeOnly', lang)}</option>
                <option value="inactive">{t('inactiveOnly', lang)}</option>
              </select>
            </div>

            {/* Count badge */}
            <div className="flex items-center shrink-0">
              <span
                className={`rounded-lg px-3 py-2 border font-mono font-bold text-xs flex items-center gap-1.5 ${
                  isDark ? 'bg-slate-950/70 border-slate-700/70' : 'bg-white border-slate-200 shadow-2xs'
                }`}
                style={{ color: 'var(--accent)' }}
              >
                <span className="inline-block w-2 h-2 rounded-full bg-accent" />
                {displayedStockRoomLocations.length} {isKh ? 'ទីតាំង' : 'Locations'}
              </span>
            </div>

            {/* Clear Filter button if active */}
            {(query || statusFilter !== 'all' || selectedRack !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setStatusFilter('all')
                  setSelectedRack('all')
                }}
                className="shrink-0 flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition border border-rose-500/20"
                title="Reset filters"
              >
                <ResetIcon /> {isKh ? 'សម្អាត' : 'Reset'}
              </button>
            )}
          </div>

          {/* Rack Filter Chips / Grouping Selection */}
          {availableRacks.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className={`text-xs font-bold mr-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {isKh ? 'ក្រុមធ្នើរ (Rack):' : 'Group by Rack:'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedRack('all')}
                className={`px-3 py-1 text-xs rounded-full font-semibold transition border ${
                  selectedRack === 'all'
                    ? 'bg-accent text-black border-accent font-bold shadow-sm'
                    : isDark
                      ? 'bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-500'
                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                {isKh ? 'ធ្នើរទាំងអស់' : 'All Racks'} ({sortedStockRoomLocations.length})
              </button>
              {availableRacks.map((r) => {
                const count = sortedStockRoomLocations.filter((it) => {
                  const code = (it.code || it.fullCode || '').toUpperCase()
                  const p = parseLocationCode(code)
                  const rack = (p?.aisle || it.aisle || it.round || (code.startsWith('R') ? code.split('-')[0] : '')).toUpperCase()
                  return rack === r
                }).length
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRack(r)}
                    className={`px-3 py-1 text-xs rounded-full font-semibold transition border ${
                      selectedRack === r
                        ? 'bg-accent text-black border-accent font-bold shadow-sm'
                        : isDark
                          ? 'bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-500'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    📦 {isKh ? `ធ្នើរ ${r}` : `Rack ${r}`} ({count})
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {deletion.toolbar(displayedStockRoomLocations)}
        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className={`border-b text-xs font-bold uppercase tracking-wide ${
                isDark ? 'border-slate-700/60 bg-slate-800/40 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-700 font-bold'
              }`}>
                <th className="px-3 py-3">{deletion.pageCheckbox(roomPagination.items)}</th>
                <th className="w-12 px-3 py-3 text-center">#</th>
                <th className="whitespace-nowrap px-4 py-3">{isKh ? 'កូដទីតាំង (Rack-Level-Slot)' : 'Location Code (Rack-Level-Slot)'}</th>
                <th className="whitespace-nowrap px-4 py-3">{isKh ? 'ទីតាំងហាងភ្ជាប់' : 'Linked Store Location'}</th>
                <th className="whitespace-nowrap px-4 py-3">{isKh ? 'ឃ្លាំងភ្ជាប់' : 'Linked Warehouse'}</th>
                <th className="whitespace-nowrap px-4 py-3">{isKh ? 'ចំណាំ' : 'Remark'}</th>
                <th className="whitespace-nowrap px-4 py-3">{isKh ? 'ស្ថានភាព' : 'Status'}</th>
                <th className="w-24 px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {displayedStockRoomLocations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center">
                    <span className={`mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full ${
                      isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                    }`}>
                      📦
                    </span>
                    <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isKh ? 'មិនទាន់មានទីតាំងឃ្លាំងស្តុកទេ' : 'No stock room locations yet'}
                    </p>
                  </td>
                </tr>
              ) : (
                (() => {
                  let lastGroupRack = null
                  return roomPagination.items.map((item, idx) => {
                    const code = (item.code || item.fullCode || '').toUpperCase()
                    const p = parseLocationCode(code)
                    const codeParts = code.split('-')
                    const rack = (p?.aisle || item.aisle || item.round || (code.startsWith('R') ? codeParts[0] : '')).toUpperCase()
                    const level = (p?.bay || item.bay || item.block || (code.startsWith('R') && codeParts.length > 1 ? codeParts[1] : '')).toUpperCase()
                    const slot = (p?.shelf || item.shelf || item.cell || (code.startsWith('R') && codeParts.length > 2 ? codeParts[2] : '')).toUpperCase()

                    const isNewRackGroup = selectedRack === 'all' && rack && rack !== lastGroupRack
                    if (isNewRackGroup) {
                      lastGroupRack = rack
                    }
                    const groupCount = selectedRack === 'all' && rack
                      ? displayedStockRoomLocations.filter((it) => {
                          const ic = (it.code || it.fullCode || '').toUpperCase()
                          const ip = parseLocationCode(ic)
                          const ir = (ip?.aisle || it.aisle || it.round || (ic.startsWith('R') ? ic.split('-')[0] : '')).toUpperCase()
                          return ir === rack
                        }).length
                      : 0

                    return [
                      isNewRackGroup ? (
                        <tr key={`group-${rack}`} className={isDark ? 'bg-slate-800/90 border-y border-amber-500/30' : 'bg-amber-50/90 border-y border-amber-200'}>
                          <td colSpan={8} className="px-4 py-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-base">📦</span>
                                <span className="font-black text-amber-500 dark:text-amber-400 text-sm tracking-wide">
                                  {isKh ? `ក្រុមធ្នើរ ${rack}` : `Rack Group ${rack}`}
                                </span>
                                <span className={`text-xs px-2 py-0.5 rounded-full font-mono font-bold ${
                                  isDark ? 'bg-slate-700 text-slate-200' : 'bg-amber-100 text-amber-900'
                                }`}>
                                  {groupCount} {isKh ? 'ទីតាំង' : 'Locations'}
                                </span>
                              </div>
                              <span className="text-[11px] font-semibold opacity-75 hidden sm:inline">
                                {isKh ? `ទីតាំងទាំងអស់របស់ ${rack} ត្រូវបានប្រមូលផ្តុំជាមួយគ្នា` : `All ${rack} storage slots grouped together`}
                              </span>
                            </div>
                          </td>
                        </tr>
                      ) : null,
                      <tr
                        key={item.id || item.code}
                        className={`location-row border-b transition last:border-0 ${
                          isDark ? 'border-slate-800/60 hover:bg-slate-800/40' : 'border-slate-200 hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="px-3 py-3">{deletion.rowCheckbox(item)}</td>
                        <td className={`w-12 px-3 py-3 text-center font-mono text-xs font-bold ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}>
                          {roomPagination.offset + idx + 1}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className="font-mono font-bold px-2 py-1 rounded-md border"
                              style={{
                                color: 'var(--accent)',
                                backgroundColor: 'rgba(var(--accent-rgb),0.1)',
                                borderColor: 'rgba(var(--accent-rgb),0.25)',
                              }}
                            >
                              {code || '—'}
                            </span>
                            {rack && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                Rack {rack}
                              </span>
                            )}
                            {level && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-400 border border-purple-500/30">
                                Lvl {level}
                              </span>
                            )}
                            {slot && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 border border-blue-500/30">
                                Slot {slot}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {(() => {
                            const locs = parseLinkedLocations(item.linkedStoreLocations || item.linkedStoreLocation)
                            if (locs.length === 0) {
                              return <span className={isDark ? 'text-slate-500' : 'text-slate-400'}>—</span>
                            }
                            return (
                              <div className="flex flex-wrap items-center gap-1.5 max-w-md">
                                {locs.map((locCode) => (
                                  <span
                                    key={locCode}
                                    className={`font-mono text-xs px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                                      isDark
                                        ? 'bg-slate-800/80 border-slate-700/80 text-slate-200'
                                        : 'bg-slate-100 border-slate-200 text-slate-800'
                                    }`}
                                  >
                                    <span className="text-[10px]" style={{ color: 'var(--primary)' }}>🏪</span>
                                    {locCode}
                                  </span>
                                ))}
                                {locs.length > 1 && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/15 text-primary">
                                    {locs.length}
                                  </span>
                                )}
                              </div>
                            )
                          })()}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {toLocationArray(item.linkedWarehouseLocations ?? item.linkedWarehouse).map(code => <span key={code} className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-xs text-sky-500">🏭 {code}</span>)}
                            {!toLocationArray(item.linkedWarehouseLocations ?? item.linkedWarehouse).length && '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3 max-w-xs truncate">
                          <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                            {item.remark || '—'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Dot on={item.active !== false && item.status !== 'INACTIVE'} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleQuickRefill(item)}
                              className="px-2 py-1 rounded-lg border border-purple-500/40 bg-purple-500/15 text-purple-300 hover:bg-purple-500 hover:text-white transition font-bold text-xs flex items-center gap-1 shadow-sm"
                              title={isKh ? 'ទទួលស្តុកចូលឃ្លាំងនេះ' : 'Restock / Inbound to this Stock Room Rack'}
                            >
                              <span>📦</span>
                              <span>{isKh ? 'ទទួលស្តុក' : 'Restock'}</span>
                            </button>
                            
                            <GhostButton disabled={!canArea(item.area || 'STORE', 'edit')} onClick={() => openEdit(item)}>{t('edit', lang)}</GhostButton>
                            <button
                              type="button"
                              disabled={!canArea(item.area || 'STORE', 'delete')} onClick={() => removeItem(item)}
                              className={`transition hover:scale-110 p-1.5 rounded-lg ${
                                isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                              }`}
                              style={{ color: ORANGE }}
                              aria-label={t('delete', lang)}
                              title={t('delete', lang)}
                            >
                              <TrashIcon />
                            </button>
                          </span>
                        </td>
                      </tr>
                    ]
                  })
                })()
              )}
            </tbody>
          </table>
          <ListPagination pagination={roomPagination} isKh={isKh} />
        </div>
      </section>
      )}

      {/* Choose Column Modal */}
      {deletion.dialog}
      {showColModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowColModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('chooseColumn', lang)}
            className={`w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl ${
              isDark ? 'border-slate-700 bg-slate-900 shadow-black/40' : 'border-slate-200 bg-white shadow-xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center justify-between border-b px-5 py-4 ${
              isDark ? 'border-slate-700/60' : 'border-slate-200'
            }`}>
              <h3 className={`text-base font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>{t('chooseColumn', lang)}</h3>
              <button
                type="button"
                onClick={() => setShowColModal(false)}
                aria-label={t('cancel', lang)}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  isDark ? 'text-slate-500 hover:bg-slate-800 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                }`}
              >
                <XSmallIcon />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-1 p-5 sm:grid-cols-2">
              {COLUMN_DEFS.map((col) => {
                const checked = colDraft.has(col.key)
                return (
                  <label
                    key={col.key}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                      checked
                        ? isDark ? 'text-white' : 'text-slate-900 font-bold'
                        : isDark ? 'text-slate-400' : 'text-slate-600'
                    } ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColDraft(col.key)}
                      className="h-4 w-4 cursor-pointer rounded accent-primary"
                    />
                    {col.label[lang] || col.label.en}
                  </label>
                )
              })}
            </div>

            <div className={`flex items-center justify-between gap-3 border-t px-5 py-4 ${
              isDark ? 'border-slate-700/60' : 'border-slate-200'
            }`}>
              <button
                type="button"
                onClick={resetColumns}
                title={t('resetCols', lang)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                  isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
                style={{ color: ORANGE }}
              >
                <ResetIcon /> {t('resetCols', lang)}
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowColModal(false)}
                  className={`rounded-lg border px-5 py-2 text-sm font-bold transition ${
                    isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {t('cancel', lang)}
                </button>
                <button
                  type="button"
                  onClick={applyColumns}
                  className="rounded-lg px-5 py-2 text-sm font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
                  style={{
                    backgroundColor: 'var(--primary)',
                    boxShadow: '0 4px 14px 0 rgba(var(--primary-rgb), 0.35)',
                  }}
                >
                  {t('apply', lang)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Location Code Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={form.id == null ? t('newTitle', lang) : t('editTitle', lang)}
        wide
      >
        <form onSubmit={saveForm} className="space-y-4">
          {/* Top Live Code Preview Card */}
          <div
            className="rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border"
            style={{
              backgroundColor: 'rgba(var(--primary-rgb), 0.1)',
              borderColor: 'rgba(var(--primary-rgb), 0.3)',
            }}
          >
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider block" style={{ color: 'var(--primary)' }}>
                {isKh ? 'កូដទីតាំងធ្នើទំនិញ (Location Code Preview)' : 'Generated Location Code Preview'}
              </span>
              <span className={`font-mono text-base sm:text-lg font-black tracking-wide ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {form.code || buildStandardLocationCode(form)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Pill tone={form.isAutoCode ? 'green' : 'orange'}>
                {form.isAutoCode ? 'AUTO GENERATED' : 'CUSTOM CODE'}
              </Pill>
              <button
                type="button"
                onClick={() => {
                  const autoCode = buildStandardLocationCode(form)
                  setForm((f) => ({ ...f, code: autoCode, barcode: autoCode, isAutoCode: true }))
                }}
                className="text-xs underline font-semibold transition"
                style={{ color: 'var(--primary)' }}
              >
                {isKh ? 'បង្កើតកូដស្វ័យប្រវត្តិឡើងវិញ' : 'Regenerate code'}
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">{form.codeFormat === 'workbook' ? (isKh ? 'កូដថ្មីតាមទម្រង់ទីតាំងដែលមាន។ ពិនិត្យកូដមុនរក្សាទុក។' : 'Matches your existing fixture, face, bay and shelf format. Review the suggested unused code before saving.') : t('autoCodeHint', lang)}</p>

          {/* Area Selection - Show first to determine form layout */}
          <Field label={isKh ? 'តំបន់ហាង (Store Area)' : 'Store Area'} required>
            <SelectInput
              value={form.area}
              disabled={true}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
            >
              <option value="STORE">{isKh ? '🏬 ហាងសំខាន់' : '🏬 Main Store'}</option>
              <option value="STOCK_ROOM">{isKh ? '📦 ឃ្លាំងស្តុក' : '📦 Stock Room'}</option>
            </SelectInput>
          </Field>

          {form.area === 'STORE' && !form.id && <Field label={isKh ? 'ប្រើទីតាំងដែលមានជាគំរូ' : 'Use existing location as template'}>
            <SearchableFilterSelect label="Existing Main Store location" value="ALL" isKh={isKh}
              onChange={event => {
                const template = items.find(item => String(item.id || item.code) === event.target.value)
                if (template) setForm(mainStoreTemplateForm(template, items, EMPTY_FORM))
              }}>
              <option value="ALL">{isKh ? 'ជ្រើសរើសទីតាំងគំរូ…' : 'Choose a location to match its format and category…'}</option>
              {items.filter(item => locationArea(item) === 'STORE').map(item => <option key={item.id || item.code} value={String(item.id || item.code)}>{item.code || item.fullCode} — {item.categoryDesc || item.categoryEn || item.zoneName || ''}</option>)}
            </SearchableFilterSelect>
          </Field>}

          {/* Form Grid - Different layout based on area */}
          {form.area === 'STOCK_ROOM' ? (
            /* STOCK ROOM SIMPLIFIED FORM */
            <div className="space-y-3.5">
              <Field label={isKh ? 'កូដទីតាំងឃ្លាំងស្តុក (Stock Room Location ID)' : 'Stock Room Location ID'} required>
                <TextInput
                  value={form.code}
                  onChange={(e) => setForm(previous => ({ ...previous, code: e.target.value, barcode: !previous.barcode || previous.barcode === previous.code ? e.target.value : previous.barcode, isAutoCode: false }))}
                  placeholder="SR-GRC-A01 or WAREHOUSE-SHELF-A1"
                />
              </Field>

              <Field
                label={
                  <div className="flex items-center justify-between w-full">
                    <span>{isKh ? 'ទីតាំងហាងសំខាន់ៗដែលភ្ជាប់ (Linked Main Store Locations)' : 'Linked Main Store Locations'}</span>
                    <span
                      className="text-xs font-semibold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: 'rgba(var(--primary-rgb), 0.15)', color: 'var(--primary)' }}
                    >
                      {(form.linkedStoreLocations || []).length} {isKh ? 'ទីតាំងបានភ្ជាប់' : 'Linked'}
                    </span>
                  </div>
                }
              >
                {/* List of currently linked store locations (badges) */}
                {(form.linkedStoreLocations || []).length > 0 ? (
                  <div
                    className="flex flex-wrap gap-2 mb-2.5 p-2.5 rounded-xl border"
                    style={{
                      backgroundColor: isDark ? 'rgba(15, 23, 42, 0.6)' : 'rgba(241, 245, 249, 0.8)',
                      borderColor: isDark ? 'rgba(51, 65, 85, 0.6)' : 'rgba(226, 232, 240, 0.8)',
                    }}
                  >
                    {(form.linkedStoreLocations || []).map((code) => {
                      const storeItem = items.find((l) => l.code === code || l.fullCode === code)
                      return (
                        <span
                          key={code}
                          className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-mono font-bold shadow-sm transition border"
                          style={{
                            backgroundColor: isDark ? 'rgba(30, 41, 59, 0.9)' : '#ffffff',
                            borderColor: 'var(--primary)',
                            color: isDark ? '#ffffff' : '#0f172a',
                          }}
                        >
                          <span style={{ color: 'var(--primary)' }}>🏪</span>
                          <span>{code}</span>
                          {storeItem?.categoryDesc && (
                            <span className="text-[10px] font-sans font-normal opacity-70">
                              ({storeItem.categoryDesc})
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const updated = (form.linkedStoreLocations || []).filter((c) => c !== code)
                              setForm({
                                ...form,
                                linkedStoreLocations: updated,
                                linkedStoreLocation: updated.join(', '),
                              })
                            }}
                            className="ml-1 h-4 w-4 rounded-full flex items-center justify-center hover:bg-red-500/20 hover:text-red-400 text-slate-400 transition"
                            title="Remove link"
                          >
                            ×
                          </button>
                        </span>
                      )
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          linkedStoreLocations: [],
                          linkedStoreLocation: '',
                        })
                      }
                      className="text-[11px] underline font-medium text-slate-400 hover:text-rose-400 self-center ml-auto px-2"
                    >
                      {isKh ? 'លុបទាំងអស់' : 'Clear All'}
                    </button>
                  </div>
                ) : (
                  <div
                    className="p-3 mb-2.5 rounded-xl border border-dashed text-xs text-center"
                    style={{
                      borderColor: isDark ? '#334155' : '#cbd5e1',
                      color: isDark ? '#94a3b8' : '#64748b',
                    }}
                  >
                    {isKh
                      ? 'មិនទាន់មានទីតាំងហាងត្រូវបានភ្ជាប់ទេ។ សូមជ្រើសរើសទីតាំងខាងក្រោមដើម្បីបន្ថែម។'
                      : 'No main store locations linked yet. Choose from the dropdown below to add.'}
                  </div>
                )}

                {/* Searchable Store Location Dropdown with search textbox & Scan QR button */}
                <div className="flex gap-2 items-center">
                  <div className="relative flex-1">
                    <SearchableStoreLocationDropdown
                      items={items}
                      linkedCodes={form.linkedStoreLocations || []}
                      onAddCode={(code) => {
                        const curr = form.linkedStoreLocations || []
                        if (!curr.includes(code)) {
                          const next = [...curr, code]
                          setForm({
                            ...form,
                            linkedStoreLocations: next,
                            linkedStoreLocation: next.join(', '),
                          })
                        }
                      }}
                      onRemoveCode={(code) => {
                        const updated = (form.linkedStoreLocations || []).filter((c) => c !== code)
                        setForm({
                          ...form,
                          linkedStoreLocations: updated,
                          linkedStoreLocation: updated.join(', '),
                        })
                      }}
                      onAddAll={(codes) => {
                        const curr = form.linkedStoreLocations || []
                        const next = [...curr]
                        codes.forEach((c) => {
                          if (!next.includes(c)) next.push(c)
                        })
                        setForm({
                          ...form,
                          linkedStoreLocations: next,
                          linkedStoreLocation: next.join(', '),
                        })
                      }}
                      onOpenScanner={() => openScanner('STORE')}
                      isDark={isDark}
                      isKh={isKh}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => openScanner('STORE')}
                    className={`shrink-0 flex items-center gap-1.5 px-3 py-2.5 rounded-lg border font-bold text-xs shadow-sm transition hover:scale-[1.02] active:scale-95 ${
                      isDark
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                        : 'border-emerald-500/40 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                    title={isKh ? 'ស្កេន QR កូដទីតាំងហាង' : 'Scan Store Location QR'}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
                      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                      <rect x="7" y="7" width="10" height="10" rx="1.5" />
                      <line x1="7" y1="12" x2="17" y2="12" strokeDasharray="2 2" />
                    </svg>
                    <span>{isKh ? 'ស្កេន QR' : 'Scan QR'}</span>
                  </button>
                </div>

                <p className={`mt-1.5 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isKh
                    ? '💡 អ្នកអាចភ្ជាប់ទីតាំងហាងច្រើន (Multiple Store Locations) ទៅកាន់ឃ្លាំងស្តុកនេះ។ ជ្រើសរើសទីតាំងនីមួយៗពីបញ្ជីខាងលើដើម្បីបន្ថែម។'
                    : '💡 You can link multiple main store locations to this stock room. Choose locations from the list above to link.'}
                </p>
              </Field>

              <LocationLinkField items={items} targetArea="WAREHOUSE"
                value={form.linkedWarehouseLocations ?? form.linkedWarehouse}
                onChange={codes => setForm({ ...form, linkedWarehouseLocations: codes, linkedWarehouse: codes.join(', ') })} />

              <Field label={isKh ? 'ចំណាំ (Remark / Notes)' : 'Remark'}>
                <textarea
                  value={form.remark}
                  onChange={(e) => setForm({ ...form, remark: e.target.value })}
                  placeholder={isKh ? 'បញ្ចូលចំណាំអំពីទីតាំងឃ្លាំងស្តុកនេះ...' : 'Enter notes about this stock room location...'}
                  rows={3}
                  className={`w-full rounded-lg border px-3 py-2.5 text-sm outline-none transition resize-none ${
                    isDark
                      ? 'border-slate-700/70 bg-slate-950/60 text-white placeholder:text-slate-500 focus:bg-slate-950'
                      : 'border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:bg-white'
                  } focus:border-primary focus:ring-4 focus:ring-primary/15`}
                />
              </Field>

              <div className="pt-2">
                <ToggleSwitch
                  checked={form.active}
                  onChange={() => setForm({ ...form, active: !form.active })}
                  label={t('active', lang)}
                />
              </div>
            </div>
          ) : form.codeFormat === 'workbook' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="Fixture (R1, DAI1, FRZ1, CH1…)" required><TextInput value={form.fixture || ''} onChange={event => handlePartChange('fixture', event.target.value.toUpperCase())} /></Field>
              {!/^CH\d+$/i.test(form.fixture || '') && <>
                <Field label="Face" required><SelectInput value={form.face || 'A'} onChange={event => handlePartChange('face', event.target.value)}>{['A', 'B', ...(/^R\d+$/i.test(form.fixture || '') ? [] : ['C'])].map(face => <option key={face} value={face}>{face}</option>)}</SelectInput></Field>
                <Field label="Bay number" required><TextInput type="number" min="1" step="1" value={form.fixtureBay || ''} onChange={event => handlePartChange('fixtureBay', event.target.value)} /></Field>
              </>}
              <Field label="Shelf / Level" required><SelectInput value={form.level || 'A'} onChange={event => handlePartChange('level', event.target.value)}>{['A','B','C','D','E','F','G'].map(level => <option key={level} value={level}>{level}</option>)}</SelectInput></Field>
              <Field label="Zone / Category" required><TextInput value={form.zone} onChange={event => handlePartChange('zone', event.target.value.toUpperCase())} /></Field>
              <Field label="Zone name"><TextInput value={form.zoneName} onChange={event => handlePartChange('zoneName', event.target.value)} /></Field>
            </div>
          ) : (
            /* REGULAR STORE LOCATION FULL FORM */
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
            {/* Store */}
            <Field label={isKh ? 'សាខាហាង (Store)' : 'Store ID'} required>
              <TextInput
                value={form.store}
                onChange={(e) => handlePartChange('store', e.target.value)}
                placeholder="BG01"
              />
            </Field>

            {/* Zone / Dept */}
            <Field label={isKh ? 'តំបន់ / ផ្នែក (Zone / Dept)' : 'Zone / Category'} required>
              <SelectInput
                value={form.zone}
                onChange={(e) => handlePartChange('zone', e.target.value)}
              >
                {ZONE_PRESETS.map((z) => (
                  <option key={z.code} value={z.code}>
                    {z.icon} {z.code} - {isKh ? z.km : z.en}
                  </option>
                ))}
              </SelectInput>
            </Field>

            {/* Custom Zone if "OTHER" selected */}
            {form.zone === 'OTHER' && (
              <Field label={isKh ? 'កូដតំបន់ផ្ទាល់ខ្លួន (Custom Zone)' : 'Custom Zone Code'} required>
                <TextInput
                  value={form.customZone}
                  onChange={(e) => handlePartChange('customZone', e.target.value)}
                  placeholder="e.g. SNK"
                />
              </Field>
            )}

            {/* Aisle / Round */}
            <Field label={isKh ? 'ជួរដើរ / ជុំ (Aisle / Round)' : 'Aisle / Round (e.g. A01)'} required>
              <TextInput
                value={form.aisle}
                onChange={(e) => handlePartChange('aisle', e.target.value)}
                placeholder="A01"
              />
            </Field>

            {/* Side */}
            <Field label={isKh ? 'ចំហៀង (Side)' : 'Side'} required>
              <SelectInput
                value={form.side}
                onChange={(e) => handlePartChange('side', e.target.value)}
              >
                <option value="L">L - Left ({isKh ? 'ឆ្វេង' : 'Left Side'})</option>
                <option value="R">R - Right ({isKh ? 'ស្តាំ' : 'Right Side'})</option>
                <option value="BOTH">BOTH - Dual ({isKh ? 'សងខាង' : 'Both Sides'})</option>
                <option value="ENDCAP">ENDCAP - End Cap ({isKh ? 'ក្បាលធ្នើ' : 'End Cap'})</option>
              </SelectInput>
            </Field>

            {/* Bay / Block */}
            <Field label={isKh ? 'ប្លុក / Bay (Block)' : 'Bay / Block (e.g. B01)'} required>
              <TextInput
                value={form.bay}
                onChange={(e) => handlePartChange('bay', e.target.value)}
                placeholder="B01"
              />
            </Field>

            {/* Shelf / Level */}
            <Field label={isKh ? 'ថ្នាក់ធ្នើ (Shelf Level)' : 'Shelf / Level (e.g. S01)'} required>
              <TextInput
                value={form.shelf}
                onChange={(e) => handlePartChange('shelf', e.target.value)}
                placeholder="S01"
              />
            </Field>

            {/* Position */}
            <Field label={isKh ? 'ទីតាំងរាប់ (Slot Position)' : 'Position Slot (e.g. P01)'} required>
              <TextInput
                value={form.position}
                onChange={(e) => handlePartChange('position', e.target.value)}
                placeholder="P01"
              />
            </Field>
          </div>
          )}

          {/* Show additional fields only for STORE area */}
          {form.area !== 'STOCK_ROOM' && (
            <>
              {/* Exact Code Override */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-800">
                <Field label={isKh ? 'កូដទីតាំងពិត (Location Code String)' : 'Final Location Code'} required>
                  <TextInput
                    value={form.code}
                    onChange={(e) => setForm(previous => ({ ...previous, code: e.target.value, barcode: !previous.barcode || previous.barcode === previous.code ? e.target.value : previous.barcode, isAutoCode: false }))}
                    placeholder={form.codeFormat === 'workbook' ? 'R1-A1-A' : 'BG01-GRC-A01-L-B01-S01-P01'}
                  />
                </Field>

                <Field label={isKh ? 'បារកូដទីតាំង (Barcode)' : 'Location Barcode'}>
                  <TextInput
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    placeholder="BG01-GRC-A01-L-B01-S01-P01"
                  />
                </Field>
              </div>

              {/* Category description & Khmer */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label={isKh ? 'ប្រភេទ / ការពិពណ៌នា (Description)' : 'Category / Shelf Description'}>
                  <TextInput
                    value={form.categoryDesc}
                    onChange={(e) => setForm({ ...form, categoryDesc: e.target.value })}
                    placeholder="e.g. Snacks, Chips & Crackers"
                  />
                </Field>

                <Field label={isKh ? 'ឈ្មោះភាសាខ្មែរ (Second Language)' : 'Khmer Description'}>
                  <TextInput
                    value={form.categoryKm}
                    onChange={(e) => setForm({ ...form, categoryKm: e.target.value })}
                    placeholder="ឧ. នំកញ្ចប់ នំស្រួយ និងស្ករគ្រាប់"
                  />
                </Field>
              </div>

              {/* Linked Stock Room for Store Area */}
              <div>
                <Field label={
                  <span className="flex items-center gap-1.5">
                    <span>📦</span>
                    <span>{isKh ? 'ភ្ជាប់ទីតាំងឃ្លាំងស្តុក (Linked Stock Room)' : 'Linked Stock Room Location'}</span>
                    <span className="ml-auto text-xs font-normal opacity-60">{isKh ? 'ស្រេចចិត្ត' : 'Optional'}</span>
                  </span>
                }>
                  <div className="flex gap-2 items-center">
                    <div className="relative flex-1">
                      <SearchableStockRoomDropdown
                        items={items}
                        selectedCode={form.stockRoomLocation || form.linkedStockRoom || ''}
                        onSelectCode={(code) => {
                          setForm({
                            ...form,
                            stockRoomLocation: code,
                            linkedStockRoom: code,
                          })
                        }}
                        onClear={() => {
                          setForm({
                            ...form,
                            stockRoomLocation: '',
                            linkedStockRoom: '',
                          })
                        }}
                        onOpenScanner={() => openScanner('STOCK_ROOM')}
                        isDark={isDark}
                        isKh={isKh}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => openScanner('STOCK_ROOM')}
                      className={`shrink-0 flex items-center gap-1.5 px-3 py-2.5 rounded-lg border font-bold text-xs shadow-sm transition hover:scale-[1.02] active:scale-95 ${
                        isDark
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                          : 'border-amber-500/40 bg-amber-50 text-amber-700 hover:bg-amber-100'
                      }`}
                      title={isKh ? 'ស្កេន QR កូដឃ្លាំងស្តុក' : 'Scan Stock Room QR'}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 7V5a2 2 0 0 1 2-2h2" />
                        <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                        <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                        <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                        <rect x="7" y="7" width="10" height="10" rx="1.5" />
                        <line x1="7" y1="12" x2="17" y2="12" strokeDasharray="2 2" />
                      </svg>
                      <span>{isKh ? 'ស្កេន QR' : 'Scan QR'}</span>
                    </button>
                  </div>
                </Field>
              </div>

              {/* Remark & Active Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
                <Field label={isKh ? 'ចំណាំ (Remark / Notes)' : 'Remark'}>
                  <TextInput
                    value={form.remark}
                    onChange={(e) => setForm({ ...form, remark: e.target.value })}
                    placeholder="Optional slot note or shelf size…"
                  />
                </Field>

                <div className="pt-4">
                  <ToggleSwitch
                    checked={form.active}
                    onChange={() => setForm({ ...form, active: !form.active })}
                    label={t('active', lang)}
                  />
                </div>
              </div>
            </>
          )}

          {/* Modal Footer */}
          <div className="mt-5 flex justify-end gap-3 pt-3 border-t border-slate-800">
            <GhostButton onClick={() => setFormOpen(false)} disabled={isSavingLocation}>
              {t('cancel', lang)}
            </GhostButton>
            <PrimaryButton
              type="submit"
              disabled={isSavingLocation || !String(form.code || buildStandardLocationCode(form)).trim()}
              className="min-w-[110px] flex items-center justify-center gap-2"
            >
              {isSavingLocation ? (
                <>
                  <svg className="animate-spin -ml-1 mr-1.5 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>{isKh ? 'កំពុងរក្សាទុក...' : 'Saving...'}</span>
                </>
              ) : (
                form.id == null ? t('create', lang) : t('save', lang)
              )}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* SAVE SUCCESS POPUP MODAL */}
      {saveSuccessInfo && (
        <Modal
          open={Boolean(saveSuccessInfo)}
          onClose={() => setSaveSuccessInfo(null)}
          title={isKh ? '🎉 រក្សាទុកដោយជោគជ័យ!' : '🎉 Saved Successfully!'}
        >
          <div className="py-2 text-center space-y-4">
            <div
              className="mx-auto w-16 h-16 rounded-full flex items-center justify-center text-3xl shadow-lg border"
              style={{
                backgroundColor: 'rgba(var(--primary-rgb), 0.15)',
                borderColor: 'rgba(var(--primary-rgb), 0.4)',
                boxShadow: '0 0 24px rgba(var(--primary-rgb), 0.25)',
              }}
            >
              <span className="animate-bounce">✅</span>
            </div>

            <div>
              <h4 className={`text-lg font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {saveSuccessInfo.isEdit
                  ? (isKh ? 'កែប្រែកូដទីតាំងបានជោគជ័យ!' : 'Location Code Updated Successfully!')
                  : (isKh ? 'បង្កើតកូដទីតាំងបានជោគជ័យ!' : 'Location Code Created Successfully!')}
              </h4>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isKh
                  ? 'ទិន្នន័យទីតាំងនិងការតភ្ជាប់ទាំងអស់ត្រូវបានធ្វើបច្ចុប្បន្នភាពក្នុងប្រព័ន្ធរួចរាល់។'
                  : 'All location details and mappings have been updated successfully in the system.'}
              </p>
            </div>

            <div
              className="p-3.5 rounded-xl border text-left space-y-2.5"
              style={{
                backgroundColor: isDark ? 'rgba(15, 23, 42, 0.7)' : 'rgba(248, 250, 252, 0.9)',
                borderColor: isDark ? 'rgba(51, 65, 85, 0.6)' : 'rgba(226, 232, 240, 0.9)',
              }}
            >
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {saveSuccessInfo.area === 'STOCK_ROOM'
                    ? (isKh ? 'កូដឃ្លាំងស្តុក (Stock Room Code)' : 'Stock Room Location Code')
                    : (isKh ? 'កូដទីតាំងហាង (Main Store Code)' : 'Store Location Code')}
                </span>
                <span
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: saveSuccessInfo.area === 'STOCK_ROOM' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(var(--primary-rgb), 0.15)',
                    color: saveSuccessInfo.area === 'STOCK_ROOM' ? '#f59e0b' : 'var(--primary)',
                  }}
                >
                  {saveSuccessInfo.area === 'STOCK_ROOM' ? '📦 Stock Room' : '🏬 Main Store'}
                </span>
              </div>

              <div className="font-mono text-base font-black" style={{ color: 'var(--primary)' }}>
                {saveSuccessInfo.code}
              </div>

              {saveSuccessInfo.area === 'STOCK_ROOM' ? (
                <div className={`text-xs pt-2 border-t flex items-center justify-between ${
                  isDark ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-600'
                }`}>
                  <span className="font-semibold">{isKh ? 'ទីតាំងហាងបានភ្ជាប់៖' : 'Linked Store Locations:'}</span>
                  <span className="font-bold text-primary">
                    {saveSuccessInfo.linkedStoreCount} {isKh ? 'ទីតាំង' : 'locations'}
                  </span>
                </div>
              ) : (
                <div className={`text-xs pt-2 border-t flex items-center justify-between ${
                  isDark ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-600'
                }`}>
                  <span className="font-semibold">{isKh ? 'ឃ្លាំងស្តុកបានភ្ជាប់៖' : 'Linked Stock Room:'}</span>
                  <span className="font-mono font-bold" style={{ color: saveSuccessInfo.linkedStockRoom ? '#f59e0b' : undefined }}>
                    {saveSuccessInfo.linkedStockRoom || (isKh ? 'គ្មាន' : 'None')}
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2">
              <PrimaryButton
                onClick={() => setSaveSuccessInfo(null)}
                className="w-full justify-center !py-2.5 text-sm font-bold shadow-lg"
              >
                {isKh ? 'យល់ព្រម (OK)' : 'OK, Done'}
              </PrimaryButton>
            </div>
          </div>
        </Modal>
      )}

      {/* CAMERA BARCODE / QR SCANNER MODAL */}
      {scannerOpen && (
        <CameraBarcodeScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={handleScanLocationCode}
          title={scannerTitle}
        />
      )}

      {/* EXCEL PLANOGRAM / STOCK ROOM IMPORT MODAL */}
      <ImportPlanogramModal
        open={canImportAll && showImportModal}
        onClose={() => setShowImportModal(false)}
        defaultTarget={importTarget || (propAreaFilter === 'STOCK_ROOM' ? 'STOCK_ROOM' : 'ALL')}
        onSuccess={() => refresh()}
      />

      {/* RESET LOCATION CODES MODAL */}
      <Modal
        open={showResetModal}
        onClose={() => setShowResetModal(false)}
        title={isKh ? '🗑️ កំណត់កូដទីតាំងឡើងវិញ' : '🗑️ Reset Location Codes'}
        size="md"
      >
        <div className="space-y-4 py-2">
          <p className={`text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            {isKh
              ? 'ជ្រើសរើសប្រភេទកូដទីតាំងដែលអ្នកចង់កំណត់ឡើងវិញ ឬលុបចេញពីប្រព័ន្ធ៖'
              : 'Choose which location code dataset you want to clear or reset:'}
          </p>

          {/* Option 1: Main Store Locations */}
          <div className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
            isDark ? 'bg-slate-800/50 border-slate-700/60' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex items-start gap-3">
              <span className="text-2xl">🏬</span>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-sm">
                    {isKh ? 'កូដទីតាំងហាងសំខាន់ (Main Store)' : 'Main Store Locations'}
                  </h4>
                  <span className="text-xs font-mono font-bold text-primary">
                    {mainStoreLocations.length} {isKh ? 'កូដ' : 'codes'}
                  </span>
                </div>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isKh
                    ? 'លុបកូដទីតាំងធ្នើទំនិញលើហាង។ កូដទីតាំងឃ្លាំងស្តុកនឹងត្រូវរក្សាទុក។'
                    : 'Clears customer floor shelf codes. Stock room codes remain safe.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={mainStoreLocations.length === 0}
              onClick={() => {
                setShowResetModal(false)
                handleResetMainStore()
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/20 disabled:opacity-40"
            >
              {isKh ? 'កំណត់ហាងឡើងវិញ' : 'Reset Store'}
            </button>
          </div>

          {/* Option 2: Stock Room Locations */}
          <div className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
            isDark ? 'bg-slate-800/50 border-slate-700/60' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex items-start gap-3">
              <span className="text-2xl">📦</span>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-sm">
                    {isKh ? 'កូដទីតាំងឃ្លាំងស្តុក (Stock Room)' : 'Stock Room Locations'}
                  </h4>
                  <span className="text-xs font-mono font-bold text-accent">
                    {stockRoomLocations.length} {isKh ? 'កូដ' : 'codes'}
                  </span>
                </div>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isKh
                    ? 'លុបកូដទីតាំងធ្នើឃ្លាំងស្តុក (Racks)។ កូដទីតាំងហាងសំខាន់នឹងត្រូវរក្សាទុក។'
                    : 'Clears warehouse reserve rack codes. Store shelf codes remain safe.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={stockRoomLocations.length === 0}
              onClick={() => {
                setShowResetModal(false)
                handleResetStockRoom()
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 disabled:opacity-40"
            >
              {isKh ? 'កំណត់ឃ្លាំងឡើងវិញ' : 'Reset Stock Room'}
            </button>
          </div>

          {/* Option 3: Reset Everything */}
          <div className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
            isDark ? 'bg-red-950/20 border-red-500/30' : 'bg-red-50 border-red-200'
          }`}>
            <div className="flex items-start gap-3">
              <span className="text-2xl">⚠️</span>
              <div>
                <h4 className="font-bold text-sm text-red-400">
                  {isKh ? 'កំណត់ឡើងវិញទាំងអស់ (ទាំងហាង និងឃ្លាំង)' : 'Reset All Locations (Both)'}
                </h4>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isKh
                    ? 'លុបកូដទីតាំងទាំងអស់សរុបទាំងពីរផ្នែក។'
                    : 'Clears all location codes across both Store and Stock Room.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() => {
                setShowResetModal(false)
                handleResetAllLocations()
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-700 disabled:opacity-40"
            >
              {isKh ? 'លុបទាំងអស់' : 'Reset All'}
            </button>
          </div>

          <div className="flex justify-end pt-2">
            <GhostButton onClick={() => setShowResetModal(false)}>
              {t('cancel', lang)}
            </GhostButton>
          </div>
        </div>
      </Modal>
    </SectionShell>
  )
}

/* ---------- Icons ---------- */
const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.5" y2="16.5" />
  </svg>
)

const ColumnsIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <line x1="9" y1="3" x2="9" y2="21" />
    <line x1="15" y1="3" x2="15" y2="21" />
  </svg>
)

const QrScanIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 7V5a2 2 0 0 1 2-2h2" />
    <path d="M17 3h2a2 2 0 0 1 2 2v2" />
    <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
    <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
    <rect x="7" y="7" width="10" height="10" rx="1.5" />
    <line x1="7" y1="12" x2="17" y2="12" strokeDasharray="2 2" />
  </svg>
)

const ResetIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <path d="M3 12a9 9 0 1 0 2.6-6.3L3 8" />
    <polyline points="3 3 3 8 8 8" />
  </svg>
)

const XSmallIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
)

const TrashIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
)

/* ---------- Searchable Store Location Dropdown (for Stock Room Linking) ---------- */
const SearchableStoreLocationDropdown = ({
  items = [],
  linkedCodes = [],
  onAddCode,
  onRemoveCode,
  onAddAll,
  onOpenScanner,
  isDark,
  isKh,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const dropdownRef = useRef(null)
  const searchInputRef = useRef(null)

  // Filter to STORE locations only
  const storeLocations = useMemo(() => {
    return items.filter((loc) => (loc.area || '').toUpperCase() === 'STORE')
  }, [items])

  // Filtered by search query across code, zone, aisle, shelf, category, barcode
  const filteredLocations = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return storeLocations
    const terms = q.split(/\s+/).filter(Boolean)
    return storeLocations.filter((loc) => {
      const code = loc.code || loc.fullCode || ''
      const zone = loc.zone || loc.zoneName || ''
      const zoneKm = loc.zoneNameKm || ''
      const aisle = loc.aisle || loc.round || ''
      const side = loc.side || ''
      const bay = loc.bay || ''
      const shelf = loc.shelf || ''
      const pos = loc.position || ''
      const cat = loc.categoryDesc || loc.categoryEn || ''
      const catKm = loc.categoryKm || ''
      const barcode = loc.barcode || ''

      const text = `${code} ${zone} ${zoneKm} ${aisle} ${side} ${bay} ${shelf} ${pos} ${cat} ${catKm} ${barcode}`.toLowerCase()
      return terms.every((term) => text.includes(term))
    })
  }, [storeLocations, search])

  // Count unlinked matches in filtered list
  const unlinkedFilteredCount = useMemo(() => {
    return filteredLocations.filter((loc) => !linkedCodes.includes(loc.code || loc.fullCode)).length
  }, [filteredLocations, linkedCodes])

  // Click outside and escape handling
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  // Focus search input automatically when opened
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus()
      }, 50)
      return () => clearTimeout(timer)
    }
  }, [isOpen])

  return (
    <div className="relative w-full" ref={dropdownRef}>
      {/* Dropdown Toggle Button */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev)
          if (!isOpen) setSearch('')
        }}
        className={`w-full flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm font-medium outline-none transition text-left cursor-pointer ${
          isOpen
            ? 'border-primary ring-4 ring-primary/15'
            : isDark
            ? 'border-slate-700/70 bg-slate-950/60 text-white hover:border-slate-600'
            : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400'
        }`}
      >
        <div className="flex items-center gap-2 truncate min-w-0">
          <span className="text-primary font-bold shrink-0">➕</span>
          <span className={`truncate ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            {isKh ? '-- ជ្រើសរើស ឬស្វែងរកទីតាំងហាងដើម្បីបន្ថែម --' : '-- Choose or search store location to add --'}
          </span>
          <span
            className="ml-1 text-[11px] font-mono px-2 py-0.5 rounded-full font-semibold shrink-0"
            style={{
              backgroundColor: isDark ? 'rgba(51, 65, 85, 0.6)' : 'rgba(226, 232, 240, 0.9)',
              color: isDark ? '#94a3b8' : '#64748b',
            }}
          >
            {storeLocations.length} {isKh ? 'ទីតាំង' : 'stores'}
          </span>
        </div>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          className={`shrink-0 ml-1 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-primary' : isDark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* Popover Dropdown Panel */}
      {isOpen && (
        <div
          className={`absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border shadow-2xl overflow-hidden backdrop-blur-md transition-all ${
            isDark
              ? 'border-slate-700 bg-slate-900/98 text-white shadow-black/80'
              : 'border-slate-200 bg-white text-slate-900 shadow-slate-400/30'
          }`}
        >
          {/* Search Textbox Bar */}
          <div
            className={`p-2.5 border-b flex items-center gap-2 ${
              isDark ? 'border-slate-800 bg-slate-950/90' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="relative flex-1">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                
              </span>
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    const firstUnlinked = filteredLocations.find(
                      (l) => !linkedCodes.includes(l.code || l.fullCode)
                    )
                    if (firstUnlinked) {
                      onAddCode(firstUnlinked.code || firstUnlinked.fullCode)
                    }
                  }
                  if (e.key === 'Escape') setIsOpen(false)
                }}
                placeholder={
                  isKh
                    ? 'ស្វែងរកតាមកូដទីតាំង តំបន់ ផ្លូវដើរ ឬប្រភេទ...'
                    : 'Search by location code, zone, aisle, category...'
                }
                className={`w-full rounded-lg border pl-8 pr-7 py-1.5 text-xs font-medium outline-none transition ${
                  isDark
                    ? 'border-slate-700 bg-slate-900 text-white placeholder-slate-500 focus:border-primary'
                    : 'border-slate-300 bg-white text-slate-900 placeholder-slate-400 focus:border-primary'
                }`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    searchInputRef.current?.focus()
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-0.5 rounded-full"
                  title={isKh ? 'សម្អាត' : 'Clear'}
                >
                  <XSmallIcon />
                </button>
              )}
            </div>
            {onOpenScanner && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  onOpenScanner()
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 border shrink-0 ${
                  isDark
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                    : 'border-emerald-500/40 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
                title={isKh ? 'ស្កេន QR កូដទីតាំងហាង' : 'Scan Store Location QR'}
              >
                <span>📷</span>
                <span className="hidden sm:inline">{isKh ? 'ស្កេន' : 'Scan'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-700 hover:text-slate-900'
              }`}
            >
              {isKh ? 'រួចរាល់' : 'Done'}
            </button>
          </div>

          {/* Quick Header info: Matches count & Batch Link button */}
          <div
            className={`px-3 py-1.5 text-[11px] font-medium flex items-center justify-between border-b ${
              isDark
                ? 'border-slate-800 bg-slate-950/40 text-slate-400'
                : 'border-slate-100 bg-slate-100/60 text-slate-500'
            }`}
          >
            <span>
              {search.trim()
                ? isKh
                  ? `រកឃើញ ${filteredLocations.length} ទីតាំង`
                  : `Found ${filteredLocations.length} matching locations`
                : isKh
                ? `ទីតាំងហាងទាំងអស់ (${storeLocations.length})`
                : `All store locations (${storeLocations.length})`}
            </span>
            <div className="flex items-center gap-2">
              {search.trim() && unlinkedFilteredCount > 0 && onAddAll && (
                <button
                  type="button"
                  onClick={() => {
                    const toAdd = filteredLocations
                      .map((l) => l.code || l.fullCode)
                      .filter((c) => c && !linkedCodes.includes(c))
                    onAddAll(toAdd)
                  }}
                  className="text-[10px] font-bold underline px-1 text-primary hover:opacity-80"
                >
                  {isKh ? `+ ភ្ជាប់ទាំងអស់ (${unlinkedFilteredCount})` : `+ Link All (${unlinkedFilteredCount})`}
                </button>
              )}
              {linkedCodes.length > 0 && (
                <span className="font-semibold text-primary">
                  {linkedCodes.length} {isKh ? 'បានភ្ជាប់' : 'linked'}
                </span>
              )}
            </div>
          </div>

          {/* List of Store Locations */}
          <div className="max-h-60 overflow-y-auto p-1.5 space-y-1 scrollbar-thin">
            {filteredLocations.length === 0 ? (
              <div className="py-7 text-center px-4">
                <span className="text-xl block mb-1"></span>
                <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isKh
                    ? `រកមិនឃើញទីតាំងហាងសម្រាប់ "${search}" ទេ`
                    : `No store locations found matching "${search}"`}
                </p>
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      searchInputRef.current?.focus()
                    }}
                    className="mt-2 text-xs font-semibold underline text-primary hover:opacity-80"
                  >
                    {isKh ? 'សម្អាតការស្វែងរក' : 'Clear search'}
                  </button>
                )}
              </div>
            ) : (
              filteredLocations.map((loc) => {
                const code = loc.code || loc.fullCode
                const isAlreadyLinked = linkedCodes.includes(code)
                return (
                  <button
                    key={loc.id || code}
                    type="button"
                    onClick={() => {
                      if (isAlreadyLinked) {
                        onRemoveCode(code)
                      } else {
                        onAddCode(code)
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-xs transition cursor-pointer ${
                      isAlreadyLinked
                        ? isDark
                          ? 'bg-primary/15 border border-primary/30 text-white'
                          : 'bg-primary/10 border border-primary/40 text-slate-900'
                        : isDark
                        ? 'hover:bg-slate-800 text-slate-200 border border-transparent'
                        : 'hover:bg-slate-100 text-slate-800 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-base shrink-0">🏪</span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="font-mono font-bold tracking-tight text-xs"
                            style={{ color: isAlreadyLinked ? 'var(--primary)' : undefined }}
                          >
                            {code}
                          </span>
                          {(loc.zoneName || loc.zone) && (
                            <span
                              className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                                isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {loc.zoneName || loc.zone}
                              {loc.aisle ? ` • ${loc.aisle}` : ''}
                            </span>
                          )}
                        </div>
                        {loc.categoryDesc && (
                          <p className={`text-[11px] truncate mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {loc.categoryDesc}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {isAlreadyLinked ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-sm"
                          style={{ backgroundColor: 'var(--primary)' }}
                          title={isKh ? 'ចុចដើម្បីដកចេញ' : 'Click to unlink'}
                        >
                          ✓ {isKh ? 'បានភ្ជាប់' : 'Linked'}
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-semibold border transition ${
                            isDark
                              ? 'border-slate-700 text-slate-400 hover:border-primary hover:text-primary'
                              : 'border-slate-300 text-slate-600 hover:border-primary hover:text-primary'
                          }`}
                        >
                          + {isKh ? 'បន្ថែម' : 'Add'}
                        </span>
                      )}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------- Searchable Stock Room Dropdown (for Main Store Linking) ---------- */
const SearchableStockRoomDropdown = ({
  items = [],
  selectedCode = '',
  onSelectCode,
  onClear,
  onOpenScanner,
  isDark,
  isKh,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const dropdownRef = useRef(null)
  const searchInputRef = useRef(null)

  // Filter to STOCK_ROOM / WAREHOUSE locations only
  const stockRoomLocations = useMemo(() => {
    return items.filter(
      (loc) => (loc.area || '').toUpperCase() === 'STOCK_ROOM'
    )
  }, [items])

  const selectedItem = useMemo(() => {
    if (!selectedCode) return null
    return stockRoomLocations.find(
      (loc) => (loc.code || loc.fullCode || '').toUpperCase() === selectedCode.toUpperCase()
    )
  }, [stockRoomLocations, selectedCode])

  // Filtered by search query across code, aisle, bay, shelf, remark, category
  const filteredLocations = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return stockRoomLocations
    const terms = q.split(/\s+/).filter(Boolean)
    return stockRoomLocations.filter((loc) => {
      const code = loc.code || loc.fullCode || ''
      const rack = loc.aisle || loc.round || ''
      const level = loc.bay || loc.block || ''
      const slot = loc.shelf || loc.cell || ''
      const remark = loc.remark || ''
      const cat = loc.categoryDesc || loc.categoryEn || ''
      const catKm = loc.categoryKm || ''
      const text = `${code} ${rack} ${level} ${slot} ${remark} ${cat} ${catKm}`.toLowerCase()
      return terms.every((term) => text.includes(term))
    })
  }, [stockRoomLocations, search])

  // Click outside and escape handling
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  // Focus search input automatically when opened
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus()
      }, 50)
      return () => clearTimeout(timer)
    }
  }, [isOpen])

  return (
    <div className="relative w-full" ref={dropdownRef}>
      {/* Dropdown Toggle Button */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev)
          if (!isOpen) setSearch('')
        }}
        className={`w-full flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm font-medium outline-none transition text-left cursor-pointer ${
          isOpen
            ? 'border-primary ring-4 ring-primary/15'
            : isDark
            ? 'border-slate-700/70 bg-slate-950/60 text-white hover:border-slate-600'
            : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400'
        }`}
      >
        <div className="flex items-center gap-2 truncate min-w-0">
          <span className="shrink-0 text-base">📦</span>
          {selectedCode ? (
            <div className="flex items-center gap-2 truncate min-w-0">
              <span className="font-mono font-bold text-xs" style={{ color: 'var(--primary)' }}>
                {selectedCode}
              </span>
              {(selectedItem?.remark || selectedItem?.categoryDesc) && (
                <span className={`text-[11px] truncate opacity-70 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  • {selectedItem?.remark || selectedItem?.categoryDesc}
                </span>
              )}
            </div>
          ) : (
            <span className={`truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {isKh ? '-- ជ្រើសរើស ឬស្វែងរកទីតាំងឃ្លាំងស្តុក --' : '-- Choose or search stock room location --'}
            </span>
          )}
          <span
            className="ml-auto text-[11px] font-mono px-2 py-0.5 rounded-full font-semibold shrink-0"
            style={{
              backgroundColor: isDark ? 'rgba(51, 65, 85, 0.6)' : 'rgba(226, 232, 240, 0.9)',
              color: isDark ? '#94a3b8' : '#64748b',
            }}
          >
            {stockRoomLocations.length} {isKh ? 'ឃ្លាំង' : 'rooms'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-1">
          {selectedCode && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                if (onClear) onClear()
                else onSelectCode('')
              }}
              className="h-5 w-5 rounded-full flex items-center justify-center hover:bg-red-500/20 hover:text-red-400 text-slate-400 transition"
              title={isKh ? 'ផ្តាច់ការភ្ជាប់' : 'Unlink stock room'}
            >
              ×
            </button>
          )}
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            className={`transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-primary' : isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </button>

      {/* Popover Dropdown Panel */}
      {isOpen && (
        <div
          className={`absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border shadow-2xl overflow-hidden backdrop-blur-md transition-all ${
            isDark
              ? 'border-slate-700 bg-slate-900/98 text-white shadow-black/80'
              : 'border-slate-200 bg-white text-slate-900 shadow-slate-400/30'
          }`}
        >
          {/* Search Textbox Bar */}
          <div
            className={`p-2.5 border-b flex items-center gap-2 ${
              isDark ? 'border-slate-800 bg-slate-950/90' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="relative flex-1">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                
              </span>
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    if (filteredLocations.length > 0) {
                      const first = filteredLocations[0]
                      onSelectCode(first.code || first.fullCode)
                      setIsOpen(false)
                    }
                  }
                  if (e.key === 'Escape') setIsOpen(false)
                }}
                placeholder={
                  isKh
                    ? 'ស្វែងរកតាមកូដឃ្លាំង ធ្នើរ ឬចំណាំ...'
                    : 'Search by stock room code, rack, slot, remark...'
                }
                className={`w-full rounded-lg border pl-8 pr-7 py-1.5 text-xs font-medium outline-none transition ${
                  isDark
                    ? 'border-slate-700 bg-slate-900 text-white placeholder-slate-500 focus:border-primary'
                    : 'border-slate-300 bg-white text-slate-900 placeholder-slate-400 focus:border-primary'
                }`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    searchInputRef.current?.focus()
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-0.5 rounded-full"
                  title={isKh ? 'សម្អាត' : 'Clear'}
                >
                  <XSmallIcon />
                </button>
              )}
            </div>

            {onOpenScanner && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  onOpenScanner()
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 border shrink-0 ${
                  isDark
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                    : 'border-amber-500/40 bg-amber-50 text-amber-700 hover:bg-amber-100'
                }`}
                title={isKh ? 'ស្កេន QR កូដឃ្លាំងស្តុក' : 'Scan Stock Room QR'}
              >
                <span>📷</span>
                <span className="hidden sm:inline">{isKh ? 'ស្កេន' : 'Scan'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition shrink-0 ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-700 hover:text-slate-900'
              }`}
            >
              {isKh ? 'រួចរាល់' : 'Done'}
            </button>
          </div>

          {/* Quick Header info: Matches count & Unlink button */}
          <div
            className={`px-3 py-1.5 text-[11px] font-medium flex items-center justify-between border-b ${
              isDark
                ? 'border-slate-800 bg-slate-950/40 text-slate-400'
                : 'border-slate-100 bg-slate-100/60 text-slate-500'
            }`}
          >
            <span>
              {search.trim()
                ? isKh
                  ? `រកឃើញ ${filteredLocations.length} ទីតាំង`
                  : `Found ${filteredLocations.length} matching stock rooms`
                : isKh
                ? `ទីតាំងឃ្លាំងស្តុកទាំងអស់ (${stockRoomLocations.length})`
                : `All stock rooms (${stockRoomLocations.length})`}
            </span>
            <button
              type="button"
              onClick={() => {
                if (onClear) onClear()
                else onSelectCode('')
                setIsOpen(false)
              }}
              className="text-[10px] font-bold underline px-1 text-rose-400 hover:opacity-80"
            >
              {isKh ? '-- គ្មានភ្ជាប់ (Clear) --' : '-- No Link (Clear) --'}
            </button>
          </div>

          {/* List of Stock Room Locations */}
          <div className="max-h-60 overflow-y-auto p-1.5 space-y-1 scrollbar-thin">
            {filteredLocations.length === 0 ? (
              <div className="py-7 text-center px-4">
                <span className="text-xl block mb-1"></span>
                <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isKh
                    ? `រកមិនឃើញទីតាំងឃ្លាំងស្តុកសម្រាប់ "${search}" ទេ`
                    : `No stock room locations found matching "${search}"`}
                </p>
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      searchInputRef.current?.focus()
                    }}
                    className="mt-2 text-xs font-semibold underline text-primary hover:opacity-80"
                  >
                    {isKh ? 'សម្អាតការស្វែងរក' : 'Clear search'}
                  </button>
                )}
              </div>
            ) : (
              filteredLocations.map((loc) => {
                const code = loc.code || loc.fullCode
                const isSelected = selectedCode && selectedCode.toUpperCase() === code.toUpperCase()
                return (
                  <button
                    key={loc.id || code}
                    type="button"
                    onClick={() => {
                      onSelectCode(code)
                      setIsOpen(false)
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-xs transition cursor-pointer ${
                      isSelected
                        ? isDark
                          ? 'bg-primary/15 border border-primary/40 text-white'
                          : 'bg-primary/10 border border-primary/40 text-slate-900'
                        : isDark
                        ? 'hover:bg-slate-800 text-slate-200 border border-transparent'
                        : 'hover:bg-slate-100 text-slate-800 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-base shrink-0">📦</span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="font-mono font-bold tracking-tight text-xs"
                            style={{ color: isSelected ? 'var(--primary)' : undefined }}
                          >
                            {code}
                          </span>
                          {(loc.aisle || loc.round) && (
                            <span
                              className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                                isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              Rack {loc.aisle || loc.round}
                              {loc.bay || loc.block ? ` • Level ${loc.bay || loc.block}` : ''}
                              {loc.shelf || loc.cell ? ` • Slot ${loc.shelf || loc.cell}` : ''}
                            </span>
                          )}
                        </div>
                        {(loc.remark || loc.categoryDesc) && (
                          <p className={`text-[11px] truncate mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {loc.remark || loc.categoryDesc}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {isSelected ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-sm"
                          style={{ backgroundColor: 'var(--primary)' }}
                        >
                          ✓ {isKh ? 'បានជ្រើសរើស' : 'Selected'}
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-semibold border transition ${
                            isDark
                              ? 'border-slate-700 text-slate-400 hover:border-primary hover:text-primary'
                              : 'border-slate-300 text-slate-600 hover:border-primary hover:text-primary'
                          }`}
                        >
                          {isKh ? 'ជ្រើសរើស' : 'Select'}
                        </span>
                      )}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default LocationCodes
