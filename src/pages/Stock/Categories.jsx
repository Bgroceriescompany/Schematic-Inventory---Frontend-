import { useCallback, useEffect, useState, useMemo } from 'react'
import { useLanguage } from '../../../context/LanguageContext'
import { useTheme } from '../../../context/ThemeContext'
import { adminCategoryAPI, adminProductAPI } from '../../../api/api'
import { SectionShell, Field, TextInput, PrimaryButton, GhostButton, Modal, Pill } from './stockUI'
import './Categories.css'

const ORANGE = '#FF9900'
const GREEN = '#77BC1F'
const PURPLE = '#8B5CF6'

// Columns offered in the "Choose Column" modal
const COLUMN_DEFS = [
  { key: 'categoryType', label: { en: 'Category Type', kh: 'ប្រភេទចំណាត់ថ្នាក់' } },
  { key: 'description', label: { en: 'Description', kh: 'ការពិពណ៌នា' } },
  { key: 'nameKh', label: { en: 'Second Language', kh: 'ភាសាទី២' } },
  { key: 'active', label: { en: 'Active', kh: 'ដំណើរការ' } },
]
const DEFAULT_COLS = ['categoryType', 'description', 'nameKh', 'active']

const T = {
  subtitle: {
    en: 'Manage separate category catalogs for retail inventory products and physical location code schematics.',
    kh: 'គ្រប់គ្រងប្រភេទចំណាត់ថ្នាក់ដាច់ដោយឡែករវាងទំនិញក្នុងស្តុក និងប្លង់ផែនទីធ្នើទីតាំង។',
  },
  newBtn: { en: '+ New Category', kh: '+ បង្កើតប្រភេទថ្មី' },
  // Tabs
  tabProduct: { en: 'Product Categories', kh: 'ប្រភេទសម្រាប់ទំនិញ' },
  tabProductSub: { en: 'Catalog classification for retail items', kh: 'ចំណាត់ថ្នាក់ទំនិញលក់រាយ' },
  tabLocation: { en: 'Location Schematics', kh: 'ប្រភេទប្លង់ & ទីតាំងធ្នើ' },
  tabLocationSub: { en: 'Planogram shelves & zones', kh: 'ប្លង់ធ្នើ និងទីតាំងជាក់ស្ដែង' },
  tabAll: { en: 'All Categories', kh: 'ប្រភេទទាំងអស់' },
  // Filter bar
  searchByLabel: { en: 'Search By', kh: 'ស្វែងរកដោយ' },
  byCode: { en: 'Code', kh: 'កូដ' },
  byDescription: { en: 'Description', kh: 'ការពិពណ៌នា' },
  bySecondLang: { en: 'Second Language', kh: 'ភាសាទី២' },
  byType: { en: 'Category Scope', kh: 'ប្រភេទចំណាត់ថ្នាក់' },
  searchPlaceholder: {
    en: 'Type to search categories…',
    kh: 'បញ្ចូលដើម្បីស្វែងរកប្រភេទ…',
  },
  statusLabel: { en: 'Status', kh: 'ស្ថានភាព' },
  allCategories: { en: 'All Statuses', kh: 'ស្ថានភាពទាំងអស់' },
  activeOnly: { en: 'Active', kh: 'ដំណើរការ' },
  inactiveOnly: { en: 'Inactive', kh: 'អសកម្ម' },
  chooseColumn: { en: 'Choose Column', kh: 'ជ្រើសរើសជួរឈរ' },
  resetCols: { en: 'Reset to Normal', kh: 'កំណត់ឡើងវិញតាមដើម' },
  cancel: { en: 'Cancel', kh: 'បោះបង់' },
  apply: { en: 'Apply', kh: 'អនុវត្ត' },
  noResults: { en: 'No categories match your filters.', kh: 'រកមិនឃើញប្រភេទផលិតផលតាមតម្រូវការ។' },
  // Columns
  code: { en: 'Code', kh: 'កូដ' },
  categoryType: { en: 'Category Type', kh: 'ប្រភេទចំណាត់ថ្នាក់' },
  description: { en: 'Description', kh: 'ការពិពណ៌នា' },
  secondLang: { en: 'Second Language', kh: 'ភាសាទី២' },
  active: { en: 'Active', kh: 'ដំណើរការ' },
  // Form
  newTitle: { en: 'Create Category', kh: 'បង្កើតប្រភេទថ្មី' },
  editTitle: { en: 'Edit Category', kh: 'កែសម្រួលប្រភេទ' },
  categoryScopeLabel: { en: 'Category Purpose / Classification', kh: 'គោលបំណង និងការប្រើប្រាស់នៃប្រភេទ' },
  productScopeName: { en: '📦 Product Inventory Category', kh: '📦 ប្រភេទសម្រាប់ទំនិញក្នុងស្តុក' },
  productScopeDesc: {
    en: 'Used for retail inventory catalog, goods, drinks, food, and merchandise.',
    kh: 'សម្រាប់ប្រើប្រាស់លើទំនិញក្នុងស្តុក ភេសជ្ជៈ នំចំណី និងផលិតផលលក់រាយ។',
  },
  locationScopeName: { en: '📍 Location Code Schematic', kh: '📍 ប្រភេទសម្រាប់ប្លង់ និងទីតាំងធ្នើ' },
  locationScopeDesc: {
    en: 'Used for physical shelf planograms, bay zones, and location code mapping.',
    kh: 'សម្រាប់ប្រើប្រាស់លើកូដទីតាំង ប្លង់ធ្នើ និងផែនទីតាំងទំនិញជាក់ស្ដែង។',
  },
  autoGenTitle: {
    en: 'Leave blank to auto-generate the next CT-#### code',
    kh: 'ទុកចំហដើម្បីបង្កើតកូដ CT-#### បន្ទាប់ដោយស្វ័យប្រវត្តិ',
  },
  descPlaceholder: { en: 'e.g. Fresh Drinks & Beverage', kh: 'ឧ. ភេសជ្ជៈ និងទឹកផ្លែឈើ' },
  secondLangPlaceholder: { en: 'ឧ. ភេសជ្ជៈ និងទឹកផ្លែឈើ', kh: 'ឧ. ភេសជ្ជៈ និងទឹកផ្លែឈើ' },
  edit: { en: 'Edit', kh: 'កែ' },
  delete: { en: 'Delete', kh: 'លុប' },
  create: { en: 'Create Category', kh: 'បង្កើតប្រភេទ' },
  save: { en: 'Save Changes', kh: 'រក្សាទុកការកែប្រែ' },
  deleteConfirm: { en: 'Delete this category?', kh: 'តើអ្នកពិតជាចង់លុបប្រភេទនេះមែនទេ?' },
  empty: { en: 'Nothing here yet — create your first category.', kh: 'មិនទាន់មានទិន្នន័យទេ — បង្កើតជួរដេកដំបូងរបស់អ្នក។' },
  loadFailed: { en: 'Could not load categories from the server.', kh: 'មិនអាចផ្ទុកប្រភេទពីម៉ាស៊ីនមេបានទេ។' },
  syncPlanogramBtn: { en: 'Sync Planogram Categories', kh: 'សមកាលកម្មពីប្លង់ធ្នើ' },
  syncPlanogramDesc: {
    en: 'Extract physical shelf categories from Store Planogram and save as Location Schematics',
    kh: 'ស្រង់ប្រភេទប្លង់ធ្នើពីផែនទីហាង រួចរក្សាទុកក្នុងប្រភេទប្លង់ និងទីតាំង',
  },
  switchPrompt: {
    en: 'Switch category classification to',
    kh: 'ប្ដូរប្រភេទចំណាត់ថ្នាក់ទៅជា',
  },
}

const t = (key, lang) => T[key]?.[lang] || key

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
        style={checked ? { backgroundColor: GREEN } : {}}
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
      style={{ backgroundColor: on ? GREEN : isDark ? '#475569' : '#cbd5e1' }}
      title={on ? 'Active' : 'Inactive'}
    />
  )
}

const EMPTY_FORM = {
  id: null,
  code: '',
  description: '',
  nameKh: '',
  categoryType: 'PRODUCT',
  active: true,
}

export const Categories = () => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const [items, setItems] = useState([])
  const [loadError, setLoadError] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)

  // Scope filter: 'PRODUCT' | 'LOCATION' | 'ALL'
  const [activeScope, setActiveScope] = useState('PRODUCT')

  // Filter bar state
  const [query, setQuery] = useState('')
  const [searchBy, setSearchBy] = useState('description') // code | description | nameKh | categoryType | any
  const [status, setStatus] = useState('all') // all | active | inactive

  // Column management
  const [visibleCols, setVisibleCols] = useState(new Set(DEFAULT_COLS))
  const [showColModal, setShowColModal] = useState(false)
  const [colDraft, setColDraft] = useState(new Set(DEFAULT_COLS))

  // Fetch categories and sync missing product categories
  const refresh = useCallback(async () => {
    try {
      const [catRes, prdRes] = await Promise.allSettled([
        adminCategoryAPI.getAll(),
        adminProductAPI.getAll(),
      ])

      let catList = []
      if (catRes.status === 'fulfilled' && Array.isArray(catRes.value?.data)) {
        catList = [...catRes.value.data]
      }

      // Check if products have categories not yet in catList, tag them as 'PRODUCT'
      if (prdRes.status === 'fulfilled' && Array.isArray(prdRes.value?.data)) {
        const prdCategories = [...new Set(prdRes.value.data.map((p) => p.category).filter((c) => c && String(c).trim() !== '' && c !== 'other'))]
        const existingNames = new Set(catList.map((c) => (c.description || '').trim().toLowerCase()))

        for (const cName of prdCategories) {
          const clean = String(cName).trim()
          if (!existingNames.has(clean.toLowerCase())) {
            const created = await adminCategoryAPI.create({
              description: clean,
              nameKh: clean,
              categoryType: 'PRODUCT',
              active: true,
            })
            if (created?.data) {
              catList = [created.data, ...catList]
              existingNames.add(clean.toLowerCase())
            }
          }
        }
      }

      setItems(catList)
      setLoadError(null)
    } catch (err) {
      setLoadError(err.message || t('loadFailed', lang))
    }
  }, [lang])

  useEffect(() => {
    refresh()
    const handleSync = () => refresh()
    window.addEventListener('stock_categories_updated', handleSync)
    window.addEventListener('products_updated', handleSync)
    window.addEventListener('storage', handleSync)
    return () => {
      window.removeEventListener('stock_categories_updated', handleSync)
      window.removeEventListener('products_updated', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [refresh])

  // Count summaries
  const stats = useMemo(() => {
    let productCount = 0
    let locationCount = 0
    let activeCount = 0

    for (const it of items) {
      const type = (it.categoryType || it.type || 'PRODUCT').toUpperCase()
      if (type === 'LOCATION') locationCount++
      else productCount++

      if (it.active !== false) activeCount++
    }

    return {
      total: items.length,
      productCount,
      locationCount,
      activeCount,
    }
  }, [items])

  // Filtered items based on scope, search, and status
  const filtered = useMemo(() => {
    return items.filter((it) => {
      const itType = (it.categoryType || it.type || 'PRODUCT').toUpperCase()

      // Scope Tab Filter
      if (activeScope !== 'ALL') {
        if (activeScope === 'PRODUCT' && itType !== 'PRODUCT') return false
        if (activeScope === 'LOCATION' && itType !== 'LOCATION') return false
      }

      // Status Filter
      if (status === 'active' && it.active === false) return false
      if (status === 'inactive' && it.active !== false) return false

      // Text search
      if (query.trim()) {
        const needle = query.trim().toLowerCase()
        if (searchBy === 'any') {
          const c = String(it.code ?? '').toLowerCase()
          const d = String(it.description ?? '').toLowerCase()
          const k = String(it.nameKh ?? '').toLowerCase()
          const ty = itType.toLowerCase()
          if (!c.includes(needle) && !d.includes(needle) && !k.includes(needle) && !ty.includes(needle)) {
            return false
          }
        } else if (searchBy === 'categoryType') {
          if (!itType.toLowerCase().includes(needle)) return false
        } else {
          const hay = String(it[searchBy] ?? '').toLowerCase()
          if (!hay.includes(needle)) return false
        }
      }

      return true
    })
  }, [items, activeScope, status, query, searchBy])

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

  const openAdd = () => {
    setForm({
      ...EMPTY_FORM,
      categoryType: activeScope === 'LOCATION' ? 'LOCATION' : 'PRODUCT',
    })
    setFormOpen(true)
  }

  const openEdit = (item) => {
    setForm({
      id: item.id,
      code: item.code || '',
      description: item.description || '',
      nameKh: item.nameKh || '',
      categoryType: (item.categoryType || item.type || 'PRODUCT').toUpperCase(),
      active: item.active !== false,
    })
    setFormOpen(true)
  }

  // Quick switch of category type from row
  const toggleCategoryType = async (item) => {
    const currentType = (item.categoryType || item.type || 'PRODUCT').toUpperCase()
    const newType = currentType === 'LOCATION' ? 'PRODUCT' : 'LOCATION'
    const newTypeName = newType === 'LOCATION' ? t('tabLocation', lang) : t('tabProduct', lang)

    if (!window.confirm(`${t('switchPrompt', lang)} "${newTypeName}"?`)) return

    try {
      await adminCategoryAPI.update(item.id, {
        ...item,
        categoryType: newType,
        type: newType,
      })
      refresh()
    } catch (err) {
      window.alert(err.message)
    }
  }

  const saveForm = async (e) => {
    e.preventDefault()
    const payload = {
      code: form.code.trim() || undefined,
      description: form.description.trim(),
      nameKh: form.nameKh.trim() || undefined,
      categoryType: form.categoryType || 'PRODUCT',
      type: form.categoryType || 'PRODUCT',
      active: form.active,
    }

    try {
      if (form.id != null) await adminCategoryAPI.update(form.id, payload)
      else await adminCategoryAPI.create(payload)
      setFormOpen(false)
      refresh()
    } catch (err) {
      window.alert(err.message)
    }
  }

  const removeItem = async (item) => {
    if (!window.confirm(t('deleteConfirm', lang))) return
    try {
      await adminCategoryAPI.delete(item.id)
      refresh()
    } catch (err) {
      window.alert(err.message)
    }
  }

  const handleSyncPlanogram = () => {
    try {
      const dbRaw = localStorage.getItem('store-mapping-db-v2') || localStorage.getItem('store_mapping_db')
      if (dbRaw) {
        const db = JSON.parse(dbRaw)
        const itemsToSync = db?.products || db?.slots || []
        if (itemsToSync.length > 0) {
          adminCategoryAPI.syncFromPlanogram(itemsToSync)
          setActiveScope('LOCATION')
          refresh()
          window.alert(
            lang === 'kh'
              ? `បានស្រង់ និងធ្វើសមកាលកម្ម ${itemsToSync.length} ប្រភេទប្លង់ធ្នើទៅក្នុងប្រភេទទីតាំង (Location Schematics) ជោគជ័យ!`
              : `Successfully synced ${itemsToSync.length} shelf planogram categories into Location Schematics!`
          )
          return
        }
      }
    } catch (e) {
      console.error(e)
    }
    refresh()
    window.alert(
      lang === 'kh'
        ? 'មិនទាន់មានទិន្នន័យប្លង់ធ្នើទេ សូមនាំចូលឯកសារ Planogram Excel ជាមុនសិន។'
        : 'No planogram data found in local storage. Please import your Planogram Excel file first.'
    )
  }

  // Cell renderer per visible column key
  const renderCell = (item, key) => {
    const isLocation = (item.categoryType || item.type || 'PRODUCT').toUpperCase() === 'LOCATION'

    switch (key) {
      case 'code':
        return <span className="font-mono font-semibold" style={{ color: GREEN }}>{item.code || '—'}</span>

      case 'categoryType':
        return (
          <button
            type="button"
            onClick={() => toggleCategoryType(item)}
            title={
              lang === 'kh'
                ? isLocation ? 'ចុចដើម្បីប្ដូរទៅប្រភេទទំនិញក្នុងស្តុក' : 'ចុចដើម្បីប្ដូរទៅប្រភេទប្លង់ និងទីតាំងធ្នើ'
                : isLocation ? 'Click to change to Product Inventory' : 'Click to change to Location Schematic'
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold transition hover:scale-105 active:scale-95 border ${
              isLocation
                ? 'border-purple-500/30 bg-purple-500/10 text-purple-400 hover:bg-purple-500/20'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
            }`}
          >
            <span>{isLocation ? '📍' : '📦'}</span>
            <span>{isLocation ? t('forLocation', lang) : t('forProduct', lang)}</span>
          </button>
        )

      case 'description':
        return <span className={`font-medium ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{item.description || '—'}</span>

      case 'nameKh':
        return <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{item.nameKh || '—'}</span>

      case 'active':
        return <Dot on={item.active !== false} />

      default:
        return null
    }
  }

  const selectCls = `w-full rounded-lg border px-3 pr-10 py-2.5 text-sm font-medium outline-none transition cursor-pointer ${
    isDark
      ? 'border-slate-700/70 bg-slate-950/60 text-white hover:border-slate-600 focus:bg-slate-950'
      : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 focus:bg-white'
  } focus:border-[#77BC1F] focus:ring-4 focus:ring-[#77BC1F]/15`

  const ghostBtnCls = `inline-flex items-center justify-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
    isDark
      ? 'border-slate-700 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
      : 'border-slate-300 text-slate-700 bg-white hover:border-slate-400 hover:bg-slate-100'
  }`

  return (
    <SectionShell
      icon="🏷️"
      color={GREEN}
      title={{ en: 'Category Management', kh: 'ការគ្រប់គ្រងប្រភេទ' }}
      subtitle={T.subtitle}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <GhostButton
            onClick={handleSyncPlanogram}
            title={t('syncPlanogramDesc', lang)}
          >
            🔄 {t('syncPlanogramBtn', lang)}
          </GhostButton>
          <PrimaryButton onClick={openAdd}>
            {t('newBtn', lang)}
          </PrimaryButton>
        </div>
      }
    >
      {loadError && (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300">
          {loadError}
        </p>
      )}

      {/* Top Scope Tabs & Metric Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {/* Product Categories Tab Card */}
        <button
          type="button"
          onClick={() => setActiveScope('PRODUCT')}
          className={`flex flex-col justify-between rounded-xl p-4 text-left border transition-all ${
            activeScope === 'PRODUCT'
              ? 'border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/20 shadow-md'
              : isDark
              ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-900'
              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-500">
              <span className="text-base">📦</span> {t('tabProduct', lang)}
            </span>
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-black text-emerald-400">
              {stats.productCount}
            </span>
          </div>
          <p className={`mt-2 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {t('tabProductSub', lang)}
          </p>
          <div className="mt-3 flex items-center justify-between pt-2 border-t border-emerald-500/20 text-[11px] font-semibold text-emerald-400">
            <span>{activeScope === 'PRODUCT' ? '● Active View' : 'Click to view'}</span>
            <span>{stats.productCount} Items</span>
          </div>
        </button>

        {/* Location & Schematic Categories Tab Card */}
        <button
          type="button"
          onClick={() => setActiveScope('LOCATION')}
          className={`flex flex-col justify-between rounded-xl p-4 text-left border transition-all ${
            activeScope === 'LOCATION'
              ? 'border-purple-500 bg-purple-500/10 ring-2 ring-purple-500/20 shadow-md'
              : isDark
              ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-900'
              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-purple-400">
              <span className="text-base">📍</span> {t('tabLocation', lang)}
            </span>
            <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-xs font-black text-purple-300">
              {stats.locationCount}
            </span>
          </div>
          <p className={`mt-2 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {t('tabLocationSub', lang)}
          </p>
          <div className="mt-3 flex items-center justify-between pt-2 border-t border-purple-500/20 text-[11px] font-semibold text-purple-300">
            <span>{activeScope === 'LOCATION' ? '● Active View' : 'Click to view'}</span>
            <span>{stats.locationCount} Schematics</span>
          </div>
        </button>

        {/* All Categories Tab Card */}
        <button
          type="button"
          onClick={() => setActiveScope('ALL')}
          className={`flex flex-col justify-between rounded-xl p-4 text-left border transition-all ${
            activeScope === 'ALL'
              ? 'border-[#FF9900] bg-[#FF9900]/10 ring-2 ring-[#FF9900]/20 shadow-md'
              : isDark
              ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-900'
              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider" style={{ color: ORANGE }}>
              <span className="text-base">🌐</span> {t('tabAll', lang)}
            </span>
            <span className="rounded-full px-2.5 py-0.5 text-xs font-black text-white" style={{ backgroundColor: ORANGE }}>
              {stats.total}
            </span>
          </div>
          <p className={`mt-2 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {lang === 'kh' ? 'រួមបញ្ចូលទាំងប្រភេទទំនិញ និងប្លង់ធ្នើ' : 'Combined view of all categories'}
          </p>
          <div className="mt-3 flex items-center justify-between pt-2 border-t border-amber-500/20 text-[11px] font-semibold" style={{ color: ORANGE }}>
            <span>{activeScope === 'ALL' ? '● Active View' : 'Click to view'}</span>
            <span>{stats.activeCount} Active</span>
          </div>
        </button>
      </div>

      {/* Data table card */}
      <section className={`overflow-hidden rounded-2xl border shadow-xl ${
        isDark ? 'border-slate-700/60 bg-slate-900/80 shadow-black/20' : 'border-slate-200 bg-white shadow-slate-200/50'
      }`}>
        {/* Filter bar */}
        <div className={`flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center ${
          isDark ? 'border-slate-700/60' : 'border-slate-200'
        }`}>
          {/* Search By dropdown */}
          <select
            value={searchBy}
            onChange={(e) => setSearchBy(e.target.value)}
            aria-label={t('searchByLabel', lang)}
            className={`${selectCls} w-full sm:w-auto sm:min-w-[170px]`}
          >
            <option value="description">{t('searchByLabel', lang)}: {t('byDescription', lang)}</option>
            <option value="code">{t('searchByLabel', lang)}: {t('byCode', lang)}</option>
            <option value="nameKh">{t('searchByLabel', lang)}: {t('bySecondLang', lang)}</option>
            <option value="categoryType">{t('searchByLabel', lang)}: {t('byType', lang)}</option>
            <option value="any">{lang === 'kh' ? 'គ្រប់ជួរ (ទាំងអស់)' : 'Any Field (All)'}</option>
          </select>

          {/* Search input */}
          <div className="relative min-w-0 flex-1">
            <span className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${
              isDark ? 'text-slate-500' : 'text-slate-400'
            }`}></span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchPlaceholder', lang)}
              className={`w-full rounded-lg border py-2.5 pl-10 pr-4 text-sm outline-none transition ${
                isDark
                  ? 'border-slate-700/70 bg-slate-950/60 text-white placeholder:text-slate-500 focus:bg-slate-950'
                  : 'border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:bg-white'
              } focus:border-[#77BC1F] focus:ring-4 focus:ring-[#77BC1F]/15`}
            />
          </div>

          {/* Status dropdown */}
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label={t('statusLabel', lang)}
            className={`${selectCls} w-full sm:w-auto sm:min-w-[150px]`}
          >
            <option value="all">{t('allCategories', lang)}</option>
            <option value="active">{t('activeOnly', lang)}</option>
            <option value="inactive">{t('inactiveOnly', lang)}</option>
          </select>

          {/* Count badge */}
          <div className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap px-1">
            <span
              className={`rounded-lg px-3 py-2 border font-mono ${
                isDark
                  ? 'bg-slate-950/60 border-slate-700/60'
                  : 'bg-slate-50 border-slate-200'
              }`}
              style={{ color: GREEN }}
            >
              {filtered.length} {filtered.length === items.length ? '' : `/ ${items.length}`} {lang === 'kh' ? 'ប្រភេទ' : 'Categories'}
            </span>
          </div>

          {/* Choose Column trigger */}
          <button type="button" onClick={openColModal} title={t('chooseColumn', lang)} className={ghostBtnCls}>
            <ColumnsIcon /> <span className="hidden xl:inline">{t('chooseColumn', lang)}</span>
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className={`border-b text-xs font-bold uppercase tracking-wide ${
                isDark ? 'border-slate-700/60 bg-slate-800/40 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}>
                <th className="whitespace-nowrap px-4 py-3">{t('code', lang)}</th>
                {COLUMN_DEFS.filter((col) => visibleCols.has(col.key)).map((col) => (
                  <th key={col.key} className="whitespace-nowrap px-4 py-3">{col.label[lang]}</th>
                ))}
                <th className="w-28 px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={2 + visibleCols.size} className="px-4 py-14 text-center">
                    <span className={`mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full ${
                      isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                    }`}></span>
                    <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {items.length === 0 ? t('empty', lang) : t('noResults', lang)}
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className={`border-b transition last:border-0 ${
                    isDark ? 'border-slate-800/60 hover:bg-slate-800/40' : 'border-slate-200 hover:bg-slate-50/80'
                  }`}>
                    <td className="whitespace-nowrap px-4 py-3">{renderCell(item, 'code')}</td>
                    {COLUMN_DEFS.filter((col) => visibleCols.has(col.key)).map((col) => (
                      <td key={col.key} className="whitespace-nowrap px-4 py-3">{renderCell(item, col.key)}</td>
                    ))}
                    <td className="px-4 py-3 text-right">
                      <span className="flex items-center justify-end gap-2">
                        <GhostButton onClick={() => openEdit(item)}>{t('edit', lang)}</GhostButton>
                        <button
                          type="button"
                          onClick={() => removeItem(item)}
                          className="p-1 text-slate-400 hover:text-red-500 transition hover:scale-110"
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
        </div>
      </section>

      {/* Choose Column modal */}
      {showColModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowColModal(false)}
        >
          <div
            className={`w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl transition ${
              isDark ? 'border-slate-700 bg-slate-900 text-slate-100' : 'border-slate-200 bg-white text-slate-800'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center justify-between border-b px-5 py-4 ${
              isDark ? 'border-slate-700/60' : 'border-slate-200'
            }`}>
              <h3 className="text-base font-bold">{t('chooseColumn', lang)}</h3>
              <button
                type="button"
                onClick={() => setShowColModal(false)}
                className={`rounded-lg p-1.5 transition ${isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'}`}
              >
                <XSmallIcon />
              </button>
            </div>

            <div className="space-y-1 p-5">
              {COLUMN_DEFS.map((col) => {
                const checked = colDraft.has(col.key)
                return (
                  <label
                    key={col.key}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                      checked
                        ? isDark ? 'text-white' : 'text-slate-900 font-bold'
                        : isDark ? 'text-slate-400' : 'text-slate-600'
                    } ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColDraft(col.key)}
                      className="h-4 w-4 cursor-pointer rounded accent-[#77BC1F]"
                    />
                    {col.label[lang]}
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
                    backgroundColor: GREEN,
                    boxShadow: '0 4px 14px 0 rgba(119, 188, 31, 0.35)',
                  }}
                >
                  {t('apply', lang)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Category Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={form.id == null ? t('newTitle', lang) : t('editTitle', lang)}
      >
        <form onSubmit={saveForm} className="space-y-4">
          {/* Classification Selection */}
          <div>
            <label className={`block text-xs font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {t('categoryScopeLabel', lang)}
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {/* Product Category Radio */}
              <div
                onClick={() => setForm({ ...form, categoryType: 'PRODUCT' })}
                className={`cursor-pointer rounded-xl p-3 border text-left transition-all ${
                  form.categoryType === 'PRODUCT'
                    ? 'border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/20'
                    : isDark
                    ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs sm:text-sm text-emerald-400">
                    {t('productScopeName', lang)}
                  </span>
                  <span className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                    form.categoryType === 'PRODUCT' ? 'border-emerald-500 bg-emerald-500' : 'border-slate-500'
                  }`}>
                    {form.categoryType === 'PRODUCT' && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                </div>
                <p className={`mt-1 text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {t('productScopeDesc', lang)}
                </p>
              </div>

              {/* Location Code Schematic Radio */}
              <div
                onClick={() => setForm({ ...form, categoryType: 'LOCATION' })}
                className={`cursor-pointer rounded-xl p-3 border text-left transition-all ${
                  form.categoryType === 'LOCATION'
                    ? 'border-purple-500 bg-purple-500/10 ring-2 ring-purple-500/20'
                    : isDark
                    ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs sm:text-sm text-purple-400">
                    {t('locationScopeName', lang)}
                  </span>
                  <span className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                    form.categoryType === 'LOCATION' ? 'border-purple-500 bg-purple-500' : 'border-slate-500'
                  }`}>
                    {form.categoryType === 'LOCATION' && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                </div>
                <p className={`mt-1 text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {t('locationScopeDesc', lang)}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Code */}
            <Field label={t('code', lang)}>
              <div className="flex items-center gap-2">
                <TextInput value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="CT-0001" />
                {!form.id && !form.code && (
                  <Pill tone="green">AUTO</Pill>
                )}
              </div>
              <span className="mt-1 block text-xs text-slate-500">{t('autoGenTitle', lang)}</span>
            </Field>

            {/* Description (English) */}
            <Field label={t('description', lang)} required>
              <TextInput
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder={t('descPlaceholder', lang)}
              />
            </Field>

            {/* Second Language (Khmer) */}
            <Field label={t('secondLang', lang)}>
              <TextInput
                value={form.nameKh}
                onChange={(e) => setForm({ ...form, nameKh: e.target.value })}
                placeholder={t('secondLangPlaceholder', lang)}
              />
            </Field>
          </div>

          <div className="pt-2">
            <ToggleSwitch
              checked={form.active}
              onChange={() => setForm({ ...form, active: !form.active })}
              label={t('active', lang)}
            />
          </div>

          <div className="mt-5 flex justify-end gap-3 pt-3 border-t border-slate-700/40">
            <GhostButton onClick={() => setFormOpen(false)}>{t('cancel', lang)}</GhostButton>
            <PrimaryButton type="submit" disabled={!String(form.description).trim()}>
              {form.id == null ? t('create', lang) : t('save', lang)}
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </SectionShell>
  )
}

/* ---------- icons ---------- */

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

export default Categories
