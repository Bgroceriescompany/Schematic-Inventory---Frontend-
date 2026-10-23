import React, { useState, useEffect, useMemo, useRef } from 'react'
import {
  Search,
  X,
  Filter,
  ArrowUpDown,
  Download,
  Grid,
  List,
  FileSpreadsheet,
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Tag,
  DollarSign,
  Layers,
  Globe,
  Building2,
  Sparkles,
  Plus,
  Boxes,
  CheckCircle2,
  Package,
  Copy,
  ScanLine,
} from 'lucide-react'
import * as XLSX from 'xlsx'
import { adminProductAPI } from '../../api/api'
import { useTheme } from '../../context/ThemeContext'
import { CameraBarcodeScannerModal } from '../../components/CameraBarcodeScannerModal'
import { getProductImage } from '../../utils/productMeta'

// Fallback seed products matching Supermarket ERP schema
const INITIAL_SEED_PRODUCTS = [
  {
    id: 1,
    code: 'PRD-001',
    sku: 'PRD-001',
    barCode: '8850123456789',
    barcode: '8850123456789',
    name: 'Angkor Pure Drinking Water 500ml',
    nameEn: 'Angkor Pure Drinking Water 500ml',
    nameKh: 'ទឹកបរិសុទ្ធអង្គរ ៥០០ម.ល',
    description: 'Angkor Pure Drinking Water 500ml',
    secondLanguage: 'ទឹកបរិសុទ្ធអង្គរ ៥០០ម.ល',
    onHand: 154,
    stockQty: 154,
    uom: 'Bottle',
    basePrice: 0.35,
    price: 0.35,
    createDate: '2026-08-10',
    category: 'BEVERAGES',
    country: 'Cambodia',
    supplier: 'Angkor Beverage Co., Ltd.',
    tags: 'Best Seller, Fast Moving',
    imageUrl: 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=200&h=200&fit=crop',
  },
  {
    id: 2,
    code: 'PRD-002',
    sku: 'PRD-002',
    barCode: '8850987654321',
    barcode: '8850987654321',
    name: 'Meiji Fresh Milk Full Cream 946ml',
    nameEn: 'Meiji Fresh Milk Full Cream 946ml',
    nameKh: 'ទឹកដោះគោស្រស់មេជី ៩៤៦ម.ល',
    description: 'Meiji Fresh Milk Full Cream 946ml',
    secondLanguage: 'ទឹកដោះគោស្រស់មេជី ៩៤៦ម.ល',
    onHand: 42,
    stockQty: 42,
    uom: 'Carton',
    basePrice: 2.80,
    price: 2.80,
    createDate: '2026-08-12',
    category: 'DAIRY & CHILLED',
    country: 'Thailand',
    supplier: 'CP Meiji Distributor',
    tags: 'Perishable, Cold Chain',
    imageUrl: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=200&h=200&fit=crop',
  },
  {
    id: 3,
    code: 'PRD-003',
    sku: 'PRD-003',
    barCode: '8881234567890',
    barcode: '8881234567890',
    name: 'Oreo Original Sandwich Cookies 133g',
    nameEn: 'Oreo Original Sandwich Cookies 133g',
    nameKh: 'នំអូរីអូ ១៣៣ក្រាម',
    description: 'Oreo Original Sandwich Cookies 133g',
    secondLanguage: 'នំអូរីអូ ១៣៣ក្រាម',
    onHand: 0,
    stockQty: 0,
    uom: 'Pack',
    basePrice: 1.15,
    price: 1.15,
    createDate: '2026-08-15',
    category: 'BISCUITS, COOKIES, CAKES',
    country: 'Indonesia',
    supplier: 'Mondelez Cambodia',
    tags: 'Snacks, Promotion',
    imageUrl: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=200&h=200&fit=crop',
  },
  {
    id: 4,
    code: 'PRD-004',
    sku: 'PRD-004',
    barCode: '8841122334455',
    barcode: '8841122334455',
    name: 'Huggies Platinum Diaper Size M 64s',
    nameEn: 'Huggies Platinum Diaper Size M 64s',
    nameKh: 'កន្ទបទារក ហាហ្គីស ទំហំ M',
    description: 'Huggies Platinum Diaper Size M 64s',
    secondLanguage: 'កន្ទបទារក ហាហ្គីស ទំហំ M',
    onHand: 18,
    stockQty: 18,
    uom: 'Bag',
    basePrice: 18.50,
    price: 18.50,
    createDate: '2026-08-20',
    category: 'BABY PRODUCTS',
    country: 'Vietnam',
    supplier: 'Kimberly-Clark Import',
    tags: 'Baby Care',
    imageUrl: 'https://images.unsplash.com/photo-1586190848861-99aa4a171e90?w=200&h=200&fit=crop',
  },
  {
    id: 5,
    code: 'PRD-005',
    sku: 'PRD-005',
    barCode: '8852233445566',
    barcode: '8852233445566',
    name: 'Ayam Brand Tuna In Sunflower Oil 185g',
    nameEn: 'Ayam Brand Tuna In Sunflower Oil 185g',
    nameKh: 'ត្រីធូណាកំប៉ុង អាយ៉ាំ ១៨៥ក្រាម',
    description: 'Ayam Brand Tuna In Sunflower Oil 185g',
    secondLanguage: 'ត្រីធូណាកំប៉ុង អាយ៉ាំ ១៨៥ក្រាម',
    onHand: 65,
    stockQty: 65,
    uom: 'Can',
    basePrice: 2.45,
    price: 2.45,
    createDate: '2026-08-22',
    category: 'CANNED GOODS',
    country: 'Malaysia',
    supplier: 'Denis Asia Pacific',
    tags: 'Pantry',
    imageUrl: 'https://images.unsplash.com/photo-1587132137056-bfbf0166836e?w=200&h=200&fit=crop',
  },
  {
    id: 6,
    code: 'PRD-006',
    sku: 'PRD-006',
    barCode: '8853344556677',
    barcode: '8853344556677',
    name: "Lay's Classic Potato Chips 50g",
    nameEn: "Lay's Classic Potato Chips 50g",
    nameKh: 'ដំឡូងបារាំងបំពង ឡេយស៍ ៥០ក្រាម',
    description: "Lay's Classic Potato Chips 50g",
    secondLanguage: 'ដំឡូងបារាំងបំពង ឡេយស៍ ៥០ក្រាម',
    onHand: -2,
    stockQty: -2,
    uom: 'Pack',
    basePrice: 0.90,
    price: 0.90,
    createDate: '2026-08-25',
    category: 'SNACKS & CONFECTIONERY',
    country: 'Thailand',
    supplier: 'PepsiCo Foods International',
    tags: 'Snacks, Fast Moving',
    imageUrl: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=200&h=200&fit=crop',
  },
  {
    id: 7,
    code: 'PRD-007',
    sku: 'PRD-007',
    barCode: '8854455667788',
    barcode: '8854455667788',
    name: 'Royal Jasmine Fragrant Rice 5kg',
    nameEn: 'Royal Jasmine Fragrant Rice 5kg',
    nameKh: 'អង្ករផ្កាម្លិះរាជិនី ៥គ.ក្រ',
    description: 'Royal Jasmine Fragrant Rice 5kg',
    secondLanguage: 'អង្ករផ្កាម្លិះរាជិនី ៥គ.ក្រ',
    onHand: 120,
    stockQty: 120,
    uom: 'Bag',
    basePrice: 6.20,
    price: 6.20,
    createDate: '2026-08-28',
    category: 'STAPLE FOODS',
    country: 'Cambodia',
    supplier: 'Battambang Rice Mill',
    tags: 'Staple, Heavy',
    imageUrl: 'https://images.unsplash.com/photo-1587132137056-bfbf0166836e?w=200&h=200&fit=crop',
  },
]

const ALL_CATEGORIES = [
  'BABY PRODUCTS',
  'BEVERAGES',
  'BISCUITS, COOKIES, CAKES',
  'CANNED GOODS',
  'DAIRY & CHILLED',
  'FRESH PRODUCE',
  'SNACKS & CONFECTIONERY',
  'STAPLE FOODS',
  'GROCERY',
  'NONFOOD',
]

const CATEGORY_ICONS = {
  'BEVERAGES': '🥤',
  'DAIRY & CHILLED': '🥛',
  'FRESH PRODUCE': '🥬',
  'SNACKS & CONFECTIONERY': '🍪',
  'BISCUITS, COOKIES, CAKES': '🧁',
  'CANNED GOODS': '🥫',
  'BABY PRODUCTS': '👶',
  'STAPLE FOODS': '🌾',
  'GROCERY': '🛒',
  'NONFOOD': '🧴',
}

const ALL_COUNTRIES = [
  'Cambodia',
  'Thailand',
  'Vietnam',
  'Malaysia',
  'Singapore',
  'Indonesia',
  'Japan',
  'South Korea',
  'France',
  'Australia',
  'United States',
  'China',
]

const ALL_SUPPLIERS = [
  'Angkor Beverage Co., Ltd.',
  'CP Meiji Distributor',
  'Mondelez Cambodia',
  'Kimberly-Clark Import',
  'Denis Asia Pacific',
  'PepsiCo Foods International',
  'Battambang Rice Mill',
  'General Distributor',
]

const ALL_TAGS = [
  'Best Seller',
  'Fast Moving',
  'Cold Chain',
  'Perishable',
  'Snacks',
  'Promotion',
  'Baby Care',
  'Pantry',
  'Staple',
]

// Normalizer utility ensuring all naming conventions (backend DTO, planogram, stock) are satisfied
const normalizeProduct = (p, idx = 0) => {
  const code = p.code || p.sku || `PRD-${p.id || idx + 1}`
  const name = p.name || p.nameEn || p.description || `Product ${code}`
  const nameKh = p.nameKh || p.secondLanguage || ''
  const onHand = p.onHand != null ? Number(p.onHand) : (p.stockQty != null ? Number(p.stockQty) : 0)
  const basePrice = p.basePrice != null ? Number(p.basePrice) : (p.price != null ? Number(p.price) : 0)
  const resolvedImg = getProductImage(p) || p.imageUrl || p.image || ''

  return {
    id: p.id || code,
    code,
    sku: code,
    barCode: p.barCode || p.barcode || code,
    barcode: p.barCode || p.barcode || code,
    name,
    nameEn: name,
    description: name,
    nameKh,
    secondLanguage: nameKh,
    onHand,
    stockQty: onHand,
    uom: p.uom || 'pcs',
    basePrice,
    price: basePrice,
    createDate: p.createDate || (p.createdAt ? p.createdAt.split('T')[0] : '2026-08-01'),
    category: (p.category || 'GROCERY').toUpperCase(),
    country: p.country || 'Cambodia',
    supplier: p.supplier || 'General Distributor',
    tags: p.tags || '',
    imageUrl: resolvedImg,
  }
}

export default function ProductSearchModal({
  isOpen,
  onClose,
  onSelectProduct,
  onSelectProducts,
  products: propProducts = null,
  outletName = 'MAIN OUTLET',
  multiple = true,
  selectedProductId = null,
  selectedProductIds = null,
  initialCategory = 'all',
}) {
  const { isDark } = useTheme()

  // Live products catalogue
  const [products, setProducts] = useState(() => {
    if (Array.isArray(propProducts) && propProducts.length > 0) {
      return propProducts.map((p, i) => normalizeProduct(p, i))
    }
    return INITIAL_SEED_PRODUCTS
  })
  const [loading, setLoading] = useState(false)

  // Search query & scope
  const [searchText, setSearchText] = useState('')
  const [scannerOpen, setScannerOpen] = useState(false)
  const [searchBy, setSearchBy] = useState('Any')
  const [onhandFilter, setOnhandFilter] = useState('All Onhand')
  const [viewLayout, setViewLayout] = useState('table') // 'table' | 'grid'

  // Advance Filter Collapsible Panel State
  const [showAdvanceFilter, setShowAdvanceFilter] = useState(false)
  const [filterActiveTab, setFilterActiveTab] = useState('category') // 'category' | 'price' | 'stock' | 'supplier' | 'more'
  
  // In-panel search filters
  const [categorySearchQuery, setCategorySearchQuery] = useState('')
  const [supplierSearchQuery, setSupplierSearchQuery] = useState('')

  // Draft filters (while panel is being adjusted)
  const [draftCategories, setDraftCategories] = useState([])
  const [draftCountry, setDraftCountry] = useState('')
  const [draftSuppliers, setDraftSuppliers] = useState([])
  const [draftTags, setDraftTags] = useState([])
  const [draftPriceMin, setDraftPriceMin] = useState('')
  const [draftPriceMax, setDraftPriceMax] = useState('')
  const [draftStockStatus, setDraftStockStatus] = useState('ALL')
  const [draftUoms, setDraftUoms] = useState([])

  // Applied advance filters (actively applied to filter table)
  const [appliedFilters, setAppliedFilters] = useState(() => ({
    categories: initialCategory && initialCategory !== 'all' ? [initialCategory.toUpperCase()] : [],
    country: '',
    suppliers: [],
    tags: [],
    priceMin: '',
    priceMax: '',
    stockStatus: 'ALL',
    uoms: [],
  }))

  // Selected row IDs / SKUs (Supports multiple selections)
  const [selectedIds, setSelectedIds] = useState(() => {
    if (Array.isArray(selectedProductIds) && selectedProductIds.length > 0) {
      return selectedProductIds
    }
    if (selectedProductId) return [selectedProductId]
    return []
  })

  // Helper function to check if a product is selected
  const isProductSelected = (p) => {
    if (!p) return false
    const pid = p.id != null ? String(p.id) : null
    const pcode = p.code != null ? String(p.code) : null
    const psku = p.sku != null ? String(p.sku) : null
    return selectedIds.some((id) => {
      const sId = String(id)
      return sId === pid || sId === pcode || sId === psku
    })
  }

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  // Validation alert
  const [alertOpen, setAlertOpen] = useState(false)

  // Sort state
  const [sortField, setSortField] = useState('code')
  const [sortAsc, setSortAsc] = useState(true)

  // Copy toast state
  const [copiedSku, setCopiedSku] = useState(null)

  // Sync propProducts if provided
  useEffect(() => {
    if (Array.isArray(propProducts) && propProducts.length > 0) {
      setProducts(propProducts.map((p, i) => normalizeProduct(p, i)))
    }
  }, [propProducts])

  // Sync selectedProductIds or selectedProductId
  useEffect(() => {
    if (Array.isArray(selectedProductIds) && selectedProductIds.length > 0) {
      setSelectedIds(selectedProductIds)
    } else if (selectedProductId) {
      setSelectedIds([selectedProductId])
    }
  }, [selectedProductIds, selectedProductId])

  // Load live products from backend API
  useEffect(() => {
    if (!isOpen) return
    let isMounted = true

    const fetchLiveProducts = async () => {
      setLoading(true)
      try {
        const res = await adminProductAPI.getAll()
        const data = res?.data != null ? res.data : (Array.isArray(res) ? res : null)
        if (isMounted && Array.isArray(data) && data.length > 0) {
          const normalized = data.map((p, i) => normalizeProduct(p, i))
          setProducts(normalized)
        }
      } catch {
        // Keep existing / seed products on error
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    fetchLiveProducts()
    return () => {
      isMounted = false
    }
  }, [isOpen])

  // Reset pagination whenever search or filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchText, searchBy, onhandFilter, appliedFilters, pageSize])

  // Dynamic unique lists
  const dynamicCategories = useMemo(() => {
    const set = new Set(ALL_CATEGORIES)
    products.forEach((p) => {
      if (p.category) set.add(p.category.toUpperCase())
    })
    return Array.from(set).sort()
  }, [products])

  const dynamicSuppliers = useMemo(() => {
    const set = new Set(ALL_SUPPLIERS)
    products.forEach((p) => {
      if (p.supplier) set.add(p.supplier)
    })
    return Array.from(set).sort()
  }, [products])

  const dynamicCountries = useMemo(() => {
    const set = new Set(ALL_COUNTRIES)
    products.forEach((p) => {
      if (p.country) set.add(p.country)
    })
    return Array.from(set).sort()
  }, [products])

  const dynamicTags = useMemo(() => {
    const set = new Set(ALL_TAGS)
    products.forEach((p) => {
      if (p.tags) {
        p.tags.split(',').forEach((t) => {
          const trimmed = t.trim()
          if (trimmed) set.add(trimmed)
        })
      }
    })
    return Array.from(set).sort()
  }, [products])

  const dynamicUoms = useMemo(() => {
    const set = new Set(['pcs', 'can', 'bottle', 'carton', 'pack', 'bag', 'box', 'kg', 'set'])
    products.forEach((p) => {
      if (p.uom) set.add(p.uom.toLowerCase())
    })
    return Array.from(set).sort()
  }, [products])

  // Category counts
  const categoryCounts = useMemo(() => {
    const map = {}
    products.forEach((p) => {
      const cat = (p.category || 'OTHER').toUpperCase()
      map[cat] = (map[cat] || 0) + 1
    })
    return map
  }, [products])

  // Supplier counts
  const supplierCounts = useMemo(() => {
    const map = {}
    products.forEach((p) => {
      const sup = p.supplier || 'Other'
      map[sup] = (map[sup] || 0) + 1
    })
    return map
  }, [products])

  // Active advance filter count
  const activeAdvanceFilterCount = useMemo(() => {
    let count = 0
    if (appliedFilters.categories.length > 0) count += appliedFilters.categories.length
    if (appliedFilters.country) count += 1
    if (appliedFilters.suppliers.length > 0) count += appliedFilters.suppliers.length
    if (appliedFilters.tags.length > 0) count += appliedFilters.tags.length
    if (appliedFilters.priceMin !== '' || appliedFilters.priceMax !== '') count += 1
    if (appliedFilters.stockStatus && appliedFilters.stockStatus !== 'ALL') count += 1
    if (appliedFilters.uoms.length > 0) count += appliedFilters.uoms.length
    return count
  }, [appliedFilters])

  // Total active filters count (including search & onhand)
  const totalActiveFilterCount =
    activeAdvanceFilterCount +
    (searchText.trim() ? 1 : 0) +
    (onhandFilter !== 'All Onhand' ? 1 : 0)

  // Filtered & sorted products computation
  const filteredProducts = useMemo(() => {
    let result = products

    // 1. Text Search & Search By
    const q = searchText.trim().toLowerCase()
    if (q) {
      result = result.filter((p) => {
        const code = (p.code || '').toLowerCase()
        const barcode = (p.barCode || p.barcode || '').toLowerCase()
        const desc = (p.description || p.name || '').toLowerCase()
        const sec = (p.secondLanguage || p.nameKh || '').toLowerCase()
        const cat = (p.category || '').toLowerCase()
        const sup = (p.supplier || '').toLowerCase()

        switch (searchBy) {
          case 'Code':
            return code.includes(q)
          case 'Barcode':
          case 'UPC Code':
          case 'HS Code':
            return barcode.includes(q)
          case 'Description':
            return desc.includes(q)
          case 'Second Language':
            return sec.includes(q)
          case 'Category':
            return cat.includes(q)
          case 'Supplier':
            return sup.includes(q)
          case 'Any':
          default:
            return (
              code.includes(q) ||
              barcode.includes(q) ||
              desc.includes(q) ||
              sec.includes(q) ||
              cat.includes(q) ||
              sup.includes(q)
            )
        }
      })
    }

    // 2. Onhand Quick Filter
    if (onhandFilter === 'Onhand > 0') {
      result = result.filter((p) => p.onHand > 0)
    } else if (onhandFilter === 'Onhand = 0') {
      result = result.filter((p) => p.onHand === 0)
    } else if (onhandFilter === 'Onhand < 0') {
      result = result.filter((p) => p.onHand < 0)
    } else if (onhandFilter === 'Onhand >= 0') {
      result = result.filter((p) => p.onHand >= 0)
    } else if (onhandFilter === 'Onhand <= 0') {
      result = result.filter((p) => p.onHand <= 0)
    }

    // 3. Applied Advance Filters
    // Categories
    if (appliedFilters.categories.length > 0) {
      result = result.filter((p) =>
        appliedFilters.categories.some(
          (c) => (p.category || '').toUpperCase() === c.toUpperCase()
        )
      )
    }
    // Country
    if (appliedFilters.country) {
      result = result.filter(
        (p) => (p.country || '').toLowerCase() === appliedFilters.country.toLowerCase()
      )
    }
    // Suppliers
    if (appliedFilters.suppliers.length > 0) {
      result = result.filter((p) =>
        appliedFilters.suppliers.some(
          (s) => (p.supplier || '').toLowerCase() === s.toLowerCase()
        )
      )
    }
    // Tags
    if (appliedFilters.tags.length > 0) {
      result = result.filter((p) =>
        appliedFilters.tags.some((t) =>
          (p.tags || '').toLowerCase().includes(t.toLowerCase())
        )
      )
    }
    // Price Min & Max
    if (appliedFilters.priceMin !== '') {
      const min = parseFloat(appliedFilters.priceMin)
      if (!isNaN(min)) {
        result = result.filter((p) => Number(p.basePrice) >= min)
      }
    }
    if (appliedFilters.priceMax !== '') {
      const max = parseFloat(appliedFilters.priceMax)
      if (!isNaN(max)) {
        result = result.filter((p) => Number(p.basePrice) <= max)
      }
    }
    // Stock Status
    if (appliedFilters.stockStatus === 'IN_STOCK') {
      result = result.filter((p) => p.onHand > 0)
    } else if (appliedFilters.stockStatus === 'LOW_STOCK') {
      result = result.filter((p) => p.onHand > 0 && p.onHand <= 10)
    } else if (appliedFilters.stockStatus === 'OUT_OF_STOCK') {
      result = result.filter((p) => p.onHand === 0)
    } else if (appliedFilters.stockStatus === 'OVERSTOCK') {
      result = result.filter((p) => p.onHand > 50)
    } else if (appliedFilters.stockStatus === 'NEGATIVE') {
      result = result.filter((p) => p.onHand < 0)
    }
    // UOMs
    if (appliedFilters.uoms.length > 0) {
      result = result.filter((p) =>
        appliedFilters.uoms.some(
          (u) => (p.uom || '').toLowerCase() === u.toLowerCase()
        )
      )
    }

    // 4. Sorting
    return [...result].sort((a, b) => {
      let valA = a[sortField] ?? ''
      let valB = b[sortField] ?? ''
      if (typeof valA === 'string') {
        const cmp = valA.localeCompare(String(valB))
        return sortAsc ? cmp : -cmp
      }
      return sortAsc ? valA - valB : valB - valA
    })
  }, [
    products,
    searchText,
    searchBy,
    onhandFilter,
    appliedFilters,
    sortField,
    sortAsc,
  ])

  // Paginated product items
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredProducts.slice(start, start + pageSize)
  }, [filteredProducts, currentPage, pageSize])

  const totalPages = Math.ceil(filteredProducts.length / pageSize) || 1

  // Count draft match preview before applying
  const draftMatchCount = useMemo(() => {
    let result = products
    if (draftCategories.length > 0) {
      result = result.filter((p) =>
        draftCategories.some((c) => (p.category || '').toUpperCase() === c.toUpperCase())
      )
    }
    if (draftCountry) {
      result = result.filter((p) => (p.country || '').toLowerCase() === draftCountry.toLowerCase())
    }
    if (draftSuppliers.length > 0) {
      result = result.filter((p) =>
        draftSuppliers.some((s) => (p.supplier || '').toLowerCase() === s.toLowerCase())
      )
    }
    if (draftTags.length > 0) {
      result = result.filter((p) =>
        draftTags.some((t) => (p.tags || '').toLowerCase().includes(t.toLowerCase()))
      )
    }
    if (draftPriceMin !== '') {
      const min = parseFloat(draftPriceMin)
      if (!isNaN(min)) result = result.filter((p) => Number(p.basePrice) >= min)
    }
    if (draftPriceMax !== '') {
      const max = parseFloat(draftPriceMax)
      if (!isNaN(max)) result = result.filter((p) => Number(p.basePrice) <= max)
    }
    if (draftStockStatus === 'IN_STOCK') {
      result = result.filter((p) => p.onHand > 0)
    } else if (draftStockStatus === 'LOW_STOCK') {
      result = result.filter((p) => p.onHand > 0 && p.onHand <= 10)
    } else if (draftStockStatus === 'OUT_OF_STOCK') {
      result = result.filter((p) => p.onHand === 0)
    } else if (draftStockStatus === 'OVERSTOCK') {
      result = result.filter((p) => p.onHand > 50)
    } else if (draftStockStatus === 'NEGATIVE') {
      result = result.filter((p) => p.onHand < 0)
    }
    if (draftUoms.length > 0) {
      result = result.filter((p) =>
        draftUoms.some((u) => (p.uom || '').toLowerCase() === u.toLowerCase())
      )
    }
    return result.length
  }, [
    products,
    draftCategories,
    draftCountry,
    draftSuppliers,
    draftTags,
    draftPriceMin,
    draftPriceMax,
    draftStockStatus,
    draftUoms,
  ])

  if (!isOpen) return null

  // Selection handlers
  const handleToggleRow = (itemOrId) => {
    if (!itemOrId) return
    const item =
      typeof itemOrId === 'object'
        ? itemOrId
        : products.find(
            (p) =>
              p.id === itemOrId ||
              p.code === itemOrId ||
              p.sku === itemOrId ||
              String(p.id) === String(itemOrId)
          ) || { id: itemOrId }

    const key = item.id != null ? item.id : item.code || item.sku
    if (!multiple) {
      setSelectedIds([key])
      return
    }
    const pid = item.id != null ? String(item.id) : null
    const pcode = item.code != null ? String(item.code) : null
    const psku = item.sku != null ? String(item.sku) : null

    setSelectedIds((prev) => {
      const exists = prev.some((id) => {
        const sId = String(id)
        return sId === pid || sId === pcode || sId === psku
      })
      if (exists) {
        return prev.filter((id) => {
          const sId = String(id)
          return sId !== pid && sId !== pcode && sId !== psku
        })
      }
      return [...prev, key]
    })
  }

  const handleSelectAll = () => {
    const allFilteredSelected =
      filteredProducts.length > 0 &&
      filteredProducts.every((p) => isProductSelected(p))

    if (allFilteredSelected) {
      // Unselect all currently filtered products
      const filteredKeys = new Set(
        filteredProducts.flatMap((p) => [String(p.id), String(p.code), String(p.sku)].filter(Boolean))
      )
      setSelectedIds((prev) => prev.filter((id) => !filteredKeys.has(String(id))))
    } else {
      // Select all filtered products
      setSelectedIds((prev) => {
        const next = [...prev]
        filteredProducts.forEach((p) => {
          if (!isProductSelected(p)) {
            next.push(p.id != null ? p.id : (p.code || p.sku))
          }
        })
        return next
      })
    }
  }

  // Handle Sort Click
  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(true)
    }
  }

  // Open Advance Filter drawer & sync draft with currently applied
  const handleOpenAdvancePanel = () => {
    setDraftCategories([...appliedFilters.categories])
    setDraftCountry(appliedFilters.country)
    setDraftSuppliers([...appliedFilters.suppliers])
    setDraftTags([...appliedFilters.tags])
    setDraftPriceMin(appliedFilters.priceMin)
    setDraftPriceMax(appliedFilters.priceMax)
    setDraftStockStatus(appliedFilters.stockStatus || 'ALL')
    setDraftUoms([...(appliedFilters.uoms || [])])
    setShowAdvanceFilter(true)
  }

  // Apply Advance Filters
  const handleApplyAdvance = () => {
    setAppliedFilters({
      categories: draftCategories,
      country: draftCountry,
      suppliers: draftSuppliers,
      tags: draftTags,
      priceMin: draftPriceMin,
      priceMax: draftPriceMax,
      stockStatus: draftStockStatus,
      uoms: draftUoms,
    })
    setShowAdvanceFilter(false)
  }

  // Reset all filters in drawer
  const handleResetAllDraft = () => {
    setDraftCategories([])
    setDraftCountry('')
    setDraftSuppliers([])
    setDraftTags([])
    setDraftPriceMin('')
    setDraftPriceMax('')
    setDraftStockStatus('ALL')
    setDraftUoms([])
  }

  // Clear all applied filters
  const handleClearAllAppliedFilters = () => {
    setAppliedFilters({
      categories: [],
      country: '',
      suppliers: [],
      tags: [],
      priceMin: '',
      priceMax: '',
      stockStatus: 'ALL',
      uoms: [],
    })
    setOnhandFilter('All Onhand')
    setSearchText('')
  }

  // Quick category chip click (1-click filter)
  const handleCategoryChipClick = (cat) => {
    if (cat === 'ALL') {
      setAppliedFilters((prev) => ({ ...prev, categories: [] }))
      return
    }
    const current = appliedFilters.categories
    if (current.includes(cat)) {
      setAppliedFilters((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c !== cat),
      }))
    } else {
      setAppliedFilters((prev) => ({
        ...prev,
        categories: [cat],
      }))
    }
  }

  // Remove single applied filter chip
  const handleRemoveCategoryChip = (cat) => {
    setAppliedFilters((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c !== cat),
    }))
  }

  const handleRemoveSupplierChip = (sup) => {
    setAppliedFilters((prev) => ({
      ...prev,
      suppliers: prev.suppliers.filter((s) => s !== sup),
    }))
  }

  // Direct selection of a product (e.g. from row button or double click)
  const handleDirectSelectProduct = (product) => {
    if (!product) return
    if (multiple) {
      handleToggleRow(product)
    } else {
      if (typeof onSelectProduct === 'function') {
        onSelectProduct(product)
      }
      if (typeof onSelectProducts === 'function') {
        onSelectProducts([product])
      }
      onClose()
    }
  }

  // Submit / Confirm Selected Products
  const handleConfirm = () => {
    const chosen = products.filter((p) => isProductSelected(p))
    if (chosen.length === 0) {
      setAlertOpen(true)
      return
    }

    if (typeof onSelectProduct === 'function') {
      onSelectProduct(chosen[0])
    }
    if (typeof onSelectProducts === 'function') {
      onSelectProducts(chosen)
    }
    onClose()
  }

  // Copy SKU helper
  const handleCopySku = (e, sku) => {
    e.stopPropagation()
    navigator.clipboard?.writeText(sku)
    setCopiedSku(sku)
    setTimeout(() => setCopiedSku(null), 2000)
  }

  // Export to Excel / CSV
  const handleExportTable = () => {
    if (filteredProducts.length === 0) return
    const rows = filteredProducts.map((p, idx) => ({
      'No.': idx + 1,
      'SKU / Code': p.code || p.sku,
      'Barcode': p.barCode || p.barcode,
      'Description (EN)': p.name || p.description,
      'Description (KH)': p.nameKh || p.secondLanguage || '',
      'Category': p.category,
      'On Hand': p.onHand,
      'UOM': p.uom,
      'Base Price ($)': Number(p.basePrice || p.price || 0).toFixed(2),
      'Supplier': p.supplier || '',
      'Country': p.country || '',
      'Tags': p.tags || '',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Products')
    XLSX.writeFile(wb, `Product_Catalog_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  // Selected items computation for preview
  const selectedProductsList = useMemo(() => {
    return products.filter((p) => isProductSelected(p))
  }, [products, selectedIds])

  const singleSelectedProduct = selectedProductsList[0] || null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-md overflow-hidden animate-fadeIn">
      <div
        className={`relative flex flex-col w-full max-w-6xl h-[94vh] max-h-[920px] rounded-3xl border shadow-2xl overflow-hidden font-['Montserrat'] transition-all ${
          isDark
            ? 'border-slate-800 bg-slate-900 text-slate-100 shadow-slate-950/80'
            : 'border-slate-200/90 bg-white text-slate-800 shadow-2xl'
        }`}
      >
        {/* =========================================================================
            1. MODAL HEADER BAR
            ========================================================================= */}
        <div
          className={`flex items-center justify-between px-4 sm:px-6 py-3 border-b shrink-0 transition-colors ${
            isDark
              ? 'border-slate-800/90 bg-slate-950/80'
              : 'border-slate-200 bg-slate-50/90'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#77BC1F]/30 to-emerald-500/20 border border-[#77BC1F]/40 text-xl shadow-xs shrink-0">
              🗂️
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  className={`text-sm sm:text-base font-black tracking-tight ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  Browse Product Catalog
                </h2>
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#77BC1F]/15 text-[#77BC1F] border border-[#77BC1F]/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#77BC1F] animate-pulse" />
                  <span>{filteredProducts.length} Products</span>
                </span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                  isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-200/80 text-slate-600'
                }`}>
                  📍 {outletName}
                </span>
              </div>
              <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Search SKU, name, or barcode • Click row to select • Double-click to assign immediately
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportTable}
              title="Export filtered items to Excel"
              className={`p-2 rounded-xl border text-xs font-semibold transition active:scale-95 flex items-center gap-1.5 ${
                isDark
                  ? 'border-slate-800 bg-slate-900/80 text-slate-300 hover:text-white hover:bg-slate-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 shadow-xs'
              }`}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
              <span className="hidden md:inline text-[11px] font-bold">Export Excel</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className={`h-9 w-9 rounded-xl border flex items-center justify-center transition active:scale-95 ${
                isDark
                  ? 'border-slate-800 bg-slate-900/80 text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'border-slate-300 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-100 shadow-xs'
              }`}
              title="Close catalog modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* =========================================================================
            2. SEARCH & ADVANCED FILTER CONTROLS BAR
            ========================================================================= */}
        <div
          className={`p-3 sm:p-4 border-b space-y-2.5 shrink-0 transition-colors ${
            isDark ? 'border-slate-800/80 bg-slate-950/60' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center gap-2 flex-wrap">
            {/* Search Input Box */}
            <div className="relative flex-1 min-w-[240px]">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                
              </span>
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search SKU, name, barcode, category, supplier..."
                className={`w-full rounded-xl border py-2.5 pl-10 pr-24 text-xs sm:text-sm font-medium outline-none transition focus:border-[#77BC1F] focus:ring-2 focus:ring-[#77BC1F]/20 ${
                  isDark
                    ? 'border-slate-700/80 bg-slate-900/90 text-white placeholder-slate-500'
                    : 'border-slate-300 bg-white text-slate-900 placeholder-slate-400 shadow-xs'
                }`}
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    className={`text-xs p-1 rounded-md transition ${
                      isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                    }`}
                    title="Clear search input"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold bg-[#77BC1F]/15 text-[#77BC1F] hover:bg-[#77BC1F] hover:text-white transition active:scale-95 cursor-pointer shadow-xs"
                  title="Open camera to scan barcode"
                >
                  <ScanLine className="h-3 w-3" />
                  <span className="hidden sm:inline">Scan</span>
                </button>
              </div>
            </div>

            {/* Search Scope Filter */}
            <select
              value={searchBy}
              onChange={(e) => setSearchBy(e.target.value)}
              className={`rounded-xl border py-2 px-3 text-xs font-semibold outline-none transition cursor-pointer shrink-0 ${
                isDark
                  ? 'border-slate-700 bg-slate-900/90 text-white hover:border-slate-600'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 shadow-xs'
              }`}
              title="Filter search field"
            >
              <option value="Any">🔎 All Fields</option>
              <option value="Code">SKU / Code</option>
              <option value="Description">Name (EN)</option>
              <option value="Second Language">Name (KH ភាសាខ្មែរ)</option>
              <option value="Barcode">Barcode / EAN</option>
              <option value="Category">Category</option>
              <option value="Supplier">Supplier</option>
            </select>

            {/* On-hand Stock Status Filter */}
            <select
              value={onhandFilter}
              onChange={(e) => setOnhandFilter(e.target.value)}
              className={`rounded-xl border py-2 px-3 text-xs font-semibold outline-none transition cursor-pointer shrink-0 ${
                isDark
                  ? 'border-slate-700 bg-slate-900/90 text-white hover:border-slate-600'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 shadow-xs'
              }`}
              title="Filter by stock on hand"
            >
              <option value="All Onhand">📦 All Stock</option>
              <option value="Onhand > 0">🟢 In Stock (&gt; 0)</option>
              <option value="Onhand = 0">⚪ Out of Stock (= 0)</option>
              <option value="Onhand < 0">🔴 Negative (&lt; 0)</option>
              <option value="Onhand >= 0">Onhand &gt;= 0</option>
              <option value="Onhand <= 0">Onhand &lt;= 0</option>
            </select>

            {/* Advance Filter Toggle Button */}
            <button
              type="button"
              onClick={() => {
                if (showAdvanceFilter) {
                  setShowAdvanceFilter(false)
                } else {
                  handleOpenAdvancePanel()
                }
              }}
              className={`relative px-3.5 py-2 rounded-xl border text-xs font-bold transition active:scale-95 flex items-center gap-1.5 shrink-0 cursor-pointer ${
                showAdvanceFilter || activeAdvanceFilterCount > 0
                  ? 'border-[#77BC1F] bg-[#77BC1F] text-white shadow-md shadow-[#77BC1F]/25'
                  : isDark
                  ? 'border-slate-700 bg-slate-900/80 text-slate-300 hover:text-white hover:border-slate-600'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 shadow-xs'
              }`}
              title="Toggle Advanced Filter Panel"
            >
              <Filter className="h-3.5 w-3.5" />
              <span>Filter Advance</span>
              {activeAdvanceFilterCount > 0 && (
                <span className="flex h-4 min-w-4 px-1.5 items-center justify-center rounded-full bg-white text-emerald-800 font-black text-[10px] shadow-xs">
                  {activeAdvanceFilterCount}
                </span>
              )}
              <span className="text-[10px] ml-0.5">{showAdvanceFilter ? '▲' : '▼'}</span>
            </button>

            {/* Layout Toggle: Table vs Cards */}
            <div className={`flex items-center rounded-xl border p-0.5 shrink-0 ${
              isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-300 bg-slate-100'
            }`}>
              <button
                type="button"
                onClick={() => setViewLayout('table')}
                className={`p-1.5 rounded-lg text-xs font-bold transition ${
                  viewLayout === 'table'
                    ? 'bg-[#77BC1F] text-white shadow-xs'
                    : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Table List View"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('grid')}
                className={`p-1.5 rounded-lg text-xs font-bold transition ${
                  viewLayout === 'grid'
                    ? 'bg-[#77BC1F] text-white shadow-xs'
                    : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Product Grid Cards View"
              >
                <Grid className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Quick Category Scrollable Chips Bar (1-Click Filter) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 apr-scrollbar">
            <span className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              🏷️ Category:
            </span>

            {/* All Categories Chip */}
            <button
              type="button"
              onClick={() => handleCategoryChipClick('ALL')}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition shrink-0 flex items-center gap-1.5 cursor-pointer ${
                appliedFilters.categories.length === 0
                  ? 'bg-[#77BC1F] text-white shadow-xs'
                  : isDark
                  ? 'bg-slate-900/80 border border-slate-800 text-slate-300 hover:bg-slate-800'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 shadow-xs'
              }`}
            >
              <span>🌐</span>
              <span>All Products</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                appliedFilters.categories.length === 0
                  ? 'bg-black/20 text-white'
                  : isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
              }`}>
                {products.length}
              </span>
            </button>

            {/* Dynamic Category Chips */}
            {dynamicCategories.map((cat) => {
              const isSelected = appliedFilters.categories.includes(cat)
              const count = categoryCounts[cat] || 0
              const icon = CATEGORY_ICONS[cat] || '📦'
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryChipClick(cat)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? 'bg-sky-500 text-white font-bold shadow-xs'
                      : isDark
                      ? 'bg-slate-900/80 border border-slate-800 text-slate-300 hover:bg-slate-800'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 shadow-xs'
                  }`}
                  title={`${cat} (${count} items)`}
                >
                  <span>{icon}</span>
                  <span>{cat}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isSelected
                      ? 'bg-black/20 text-white'
                      : isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          {/* =========================================================================
              ACTIVE APPLIED FILTERS STRIP (Dismissible Pills)
              ========================================================================= */}
          {totalActiveFilterCount > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-dashed border-slate-700/40">
              <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Active Filters:
              </span>

              {/* Search text badge */}
              {searchText.trim() && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                  <span>Search: "{searchText}"</span>
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    className="hover:text-rose-400 ml-0.5 font-black text-xs"
                    title="Remove search filter"
                  >
                    ✕
                  </button>
                </span>
              )}

              {/* Onhand filter badge */}
              {onhandFilter !== 'All Onhand' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <span>Stock: {onhandFilter}</span>
                  <button
                    type="button"
                    onClick={() => setOnhandFilter('All Onhand')}
                    className="hover:text-rose-400 ml-0.5 font-black text-xs"
                    title="Reset stock filter"
                  >
                    ✕
                  </button>
                </span>
              )}

              {/* Category badges */}
              {appliedFilters.categories.map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30"
                >
                  <span>🏷️ {cat}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCategoryChip(cat)}
                    className="hover:text-rose-400 ml-0.5 font-black text-xs"
                    title={`Remove ${cat}`}
                  >
                    ✕
                  </button>
                </span>
              ))}

              {/* Supplier badges */}
              {appliedFilters.suppliers.map((sup) => (
                <span
                  key={sup}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30"
                >
                  <span>🏭 {sup}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSupplierChip(sup)}
                    className="hover:text-rose-400 ml-0.5 font-black text-xs"
                  >
                    ✕
                  </button>
                </span>
              ))}

              {/* Price range badge */}
              {(appliedFilters.priceMin !== '' || appliedFilters.priceMax !== '') && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <span>
                    💰 Price: ${appliedFilters.priceMin || '0'} – ${appliedFilters.priceMax || '∞'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAppliedFilters((p) => ({ ...p, priceMin: '', priceMax: '' }))}
                    className="hover:text-rose-400 ml-0.5 font-black text-xs"
                  >
                    ✕
                  </button>
                </span>
              )}

              {/* Stock status badge */}
              {appliedFilters.stockStatus && appliedFilters.stockStatus !== 'ALL' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <span>📦 {appliedFilters.stockStatus.replace('_', ' ')}</span>
                  <button
                    type="button"
                    onClick={() => setAppliedFilters((p) => ({ ...p, stockStatus: 'ALL' }))}
                    className="hover:text-rose-400 ml-0.5 font-black text-xs"
                  >
                    ✕
                  </button>
                </span>
              )}

              {/* Country badge */}
              {appliedFilters.country && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                  <span>🌐 {appliedFilters.country}</span>
                  <button
                    type="button"
                    onClick={() => setAppliedFilters((p) => ({ ...p, country: '' }))}
                    className="hover:text-rose-400 ml-0.5 font-black text-xs"
                  >
                    ✕
                  </button>
                </span>
              )}

              {/* Reset all link */}
              <button
                type="button"
                onClick={handleClearAllAppliedFilters}
                className="text-xs font-bold text-rose-400 hover:text-rose-300 hover:underline px-2 py-0.5 cursor-pointer ml-auto"
              >
                Clear All Filters
              </button>
            </div>
          )}
        </div>

        {/* =========================================================================
            3. MODERN EXPANDABLE ADVANCE FILTER PANEL (NON-INTRUSIVE ACCORDION)
            ========================================================================= */}
        {showAdvanceFilter && (
          <div
            className={`border-b p-4 transition-all shrink-0 animate-fadeIn ${
              isDark ? 'border-slate-800 bg-slate-950/95 text-white' : 'border-slate-200 bg-slate-100/90 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-700/40">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#77BC1F]/20 text-[#77BC1F] text-base">
                  ⚡
                </span>
                <div>
                  <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider">
                    Advanced Planogram & Catalog Filters
                  </h3>
                  <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Configure multi-dimensional filters: Categories, Price Range, Stock Levels, and Suppliers
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetAllDraft}
                  className="px-3 py-1 rounded-lg text-xs font-bold text-rose-400 hover:bg-rose-500/10 transition"
                  title="Reset all filter fields"
                >
                  🔄 Reset Draft
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdvanceFilter(false)}
                  className={`h-7 w-7 rounded-full flex items-center justify-center text-xs transition ${
                    isDark ? 'bg-slate-800 text-slate-400 hover:text-white' : 'bg-white text-slate-600 hover:text-slate-900 shadow-xs'
                  }`}
                  title="Close panel"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* 4-Card Responsive Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Card 1: Categories & Departments */}
              <div className={`p-3 rounded-2xl border ${isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-200 bg-white shadow-xs'}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 text-sky-400">
                    <span>🏷️</span>
                    <span>Departments</span>
                  </span>
                  <div className="flex items-center gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setDraftCategories([...dynamicCategories])}
                      className="text-sky-500 hover:underline font-bold"
                    >
                      All
                    </button>
                    <span>•</span>
                    <button
                      type="button"
                      onClick={() => setDraftCategories([])}
                      className="text-rose-400 hover:underline font-bold"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={categorySearchQuery}
                  onChange={(e) => setCategorySearchQuery(e.target.value)}
                  placeholder="Filter category..."
                  className={`w-full rounded-lg border py-1 px-2.5 text-xs outline-none mb-2 ${
                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />

                <div className="max-h-36 overflow-y-auto space-y-1 apr-scrollbar pr-1">
                  {dynamicCategories
                    .filter((c) => c.toLowerCase().includes(categorySearchQuery.toLowerCase()))
                    .map((cat) => {
                      const isChecked = draftCategories.includes(cat)
                      const count = categoryCounts[cat] || 0
                      return (
                        <label
                          key={cat}
                          className={`flex items-center justify-between gap-1.5 text-xs cursor-pointer select-none py-1 px-1.5 rounded-lg transition ${
                            isChecked
                              ? 'bg-sky-500/20 text-sky-300 font-bold'
                              : isDark
                              ? 'text-slate-300 hover:bg-slate-800'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setDraftCategories([...draftCategories, cat])
                                } else {
                                  setDraftCategories(draftCategories.filter((c) => c !== cat))
                                }
                              }}
                              className="h-3.5 w-3.5 rounded border-slate-700 text-[#77BC1F] accent-[#77BC1F] cursor-pointer"
                            />
                            <span className="truncate text-[11px]">{cat}</span>
                          </div>
                          <span className={`text-[10px] font-mono px-1.5 rounded ${
                            isChecked
                              ? 'bg-sky-500 text-white font-bold'
                              : isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {count}
                          </span>
                        </label>
                      )
                    })}
                </div>
              </div>

              {/* Card 2: Price Range */}
              <div className={`p-3 rounded-2xl border ${isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-200 bg-white shadow-xs'}`}>
                <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 text-amber-400 mb-2">
                  <span>💰</span>
                  <span>Unit Price ($)</span>
                </span>

                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div>
                    <span className={`text-[10px] block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Min ($)
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={draftPriceMin}
                      onChange={(e) => setDraftPriceMin(e.target.value)}
                      placeholder="0.00"
                      className={`w-full rounded-lg border p-1.5 text-xs font-mono font-bold ${
                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>
                  <div>
                    <span className={`text-[10px] block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Max ($)
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={draftPriceMax}
                      onChange={(e) => setDraftPriceMax(e.target.value)}
                      placeholder="999.00"
                      className={`w-full rounded-lg border p-1.5 text-xs font-mono font-bold ${
                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-wrap pt-1">
                  {[
                    { label: '<$1', min: '0', max: '1' },
                    { label: '$1-$5', min: '1', max: '5' },
                    { label: '$5-$20', min: '5', max: '20' },
                    { label: '$20+', min: '20', max: '' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setDraftPriceMin(preset.min)
                        setDraftPriceMax(preset.max)
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition ${
                        draftPriceMin === preset.min && draftPriceMax === preset.max
                          ? 'bg-amber-500 text-white border-amber-500'
                          : isDark
                          ? 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Card 3: Stock Status Health */}
              <div className={`p-3 rounded-2xl border ${isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-200 bg-white shadow-xs'}`}>
                <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 text-emerald-400 mb-2">
                  <span>📦</span>
                  <span>Stock Availability</span>
                </span>

                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'ALL', label: 'All Inventory', icon: '📦' },
                    { id: 'IN_STOCK', label: 'In Stock (>0)', icon: '🟢' },
                    { id: 'LOW_STOCK', label: 'Low (1-10)', icon: '🟡' },
                    { id: 'OUT_OF_STOCK', label: 'Out (=0)', icon: '⚪' },
                    { id: 'OVERSTOCK', label: 'Overstock (>50)', icon: '📈' },
                    { id: 'NEGATIVE', label: 'Negative (<0)', icon: '🔴' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setDraftStockStatus(s.id)}
                      className={`p-1.5 rounded-lg border text-xs font-bold text-left transition flex items-center gap-1.5 cursor-pointer ${
                        draftStockStatus === s.id
                          ? 'bg-[#77BC1F] text-white border-[#77BC1F] shadow-xs'
                          : isDark
                          ? 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span>{s.icon}</span>
                      <span className="truncate text-[10px]">{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Card 4: Supplier & Country */}
              <div className={`p-3 rounded-2xl border ${isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-200 bg-white shadow-xs'}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 text-purple-400">
                    <span>🏭</span>
                    <span>Supplier / Origin</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setDraftSuppliers([])}
                    className="text-[10px] text-rose-400 hover:underline font-bold"
                  >
                    Clear
                  </button>
                </div>

                <div className="space-y-1.5">
                  <select
                    value={draftCountry}
                    onChange={(e) => setDraftCountry(e.target.value)}
                    className={`w-full rounded-lg border py-1 px-2 text-xs outline-none cursor-pointer ${
                      isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  >
                    <option value="">🌐 All Countries</option>
                    {dynamicCountries.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>

                  <div className="max-h-24 overflow-y-auto space-y-1 apr-scrollbar pr-1">
                    {dynamicSuppliers.slice(0, 6).map((sup) => {
                      const isChecked = draftSuppliers.includes(sup)
                      return (
                        <label
                          key={sup}
                          className={`flex items-center gap-1.5 text-xs cursor-pointer select-none py-0.5 px-1 rounded transition ${
                            isChecked
                              ? 'bg-purple-500/20 text-purple-300 font-bold'
                              : isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setDraftSuppliers([...draftSuppliers, sup])
                              } else {
                                setDraftSuppliers(draftSuppliers.filter((s) => s !== sup))
                              }
                            }}
                            className="h-3 w-3 rounded text-[#77BC1F] accent-[#77BC1F]"
                          />
                          <span className="truncate text-[10px]">{sup}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Actions Bar of Panel */}
            <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-700/40 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#77BC1F] font-bold flex items-center gap-1">
                  <span>⚡ Preview:</span>
                  <span className="font-mono">{draftMatchCount} products match filters</span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdvanceFilter(false)}
                  className={`px-4 py-1.5 rounded-xl border text-xs font-bold transition ${
                    isDark ? 'border-slate-700 text-slate-300 hover:text-white bg-slate-900' : 'border-slate-300 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyAdvance}
                  className="px-5 py-1.5 rounded-xl bg-[#77BC1F] hover:bg-[#68a61b] text-xs font-bold text-white shadow-md shadow-[#77BC1F]/30 transition active:scale-95 flex items-center gap-1.5"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Apply Filters ({draftMatchCount})</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            4. MAIN PRODUCT CATALOG BODY (TABLE OR GRID)
            ========================================================================= */}
        <div className="flex-1 overflow-hidden flex flex-col p-3 sm:p-4">
          {/* List Subtitle & View Summary Bar */}
          <div
            className={`flex items-center justify-between pb-2 mb-2 border-b shrink-0 ${
              isDark ? 'border-slate-800' : 'border-slate-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Products List
              </span>
              <span className={`text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                (Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredProducts.length)} of {filteredProducts.length})
              </span>
            </div>

            {/* Page Size Selector */}
            <div className="flex items-center gap-1 text-xs">
              <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Per page:</span>
              {[15, 25, 50, 100].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPageSize(sz)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${
                    pageSize === sz
                      ? 'bg-[#77BC1F] text-white'
                      : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* TABLE VIEW */}
          {viewLayout === 'table' ? (
            <div
              className={`flex-1 overflow-y-auto overflow-x-auto rounded-2xl border apr-scrollbar transition-colors ${
                isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-white shadow-xs'
              }`}
            >
              <table className={`w-full text-left text-xs border-collapse ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                <thead
                  className={`sticky top-0 z-10 text-[11px] uppercase tracking-wider font-bold border-b shadow-xs ${
                    isDark ? 'bg-slate-950 text-slate-400 border-slate-800' : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <tr>
                    <th className="py-2.5 px-3 text-center w-10">
                      {multiple ? (
                        <input
                          type="checkbox"
                          checked={
                            filteredProducts.length > 0 &&
                            filteredProducts.every((p) => isProductSelected(p))
                          }
                          onChange={handleSelectAll}
                          className="h-4 w-4 rounded border-slate-700 text-[#77BC1F] accent-[#77BC1F] cursor-pointer"
                          title="Select / Deselect all filtered products"
                        />
                      ) : (
                        <span>#</span>
                      )}
                    </th>
                    <th className="py-2.5 px-2 text-center w-12">Photo</th>
                    <th
                      onClick={() => handleSort('code')}
                      className="py-2.5 px-3 cursor-pointer hover:text-[#77BC1F] whitespace-nowrap"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>SKU / Code</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-500" />
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('barCode')}
                      className="py-2.5 px-3 cursor-pointer hover:text-[#77BC1F] whitespace-nowrap"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Barcode</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-500" />
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('description')}
                      className="py-2.5 px-3 cursor-pointer hover:text-[#77BC1F] min-w-[220px]"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Product Title & Khmer Name</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-500" />
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('category')}
                      className="py-2.5 px-3 cursor-pointer hover:text-[#77BC1F] whitespace-nowrap"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Department</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-500" />
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('onHand')}
                      className="py-2.5 px-3 text-right cursor-pointer hover:text-[#77BC1F] whitespace-nowrap"
                    >
                      <div className="flex items-center justify-end gap-1.5">
                        <span>Stock (On Hand)</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-500" />
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('uom')}
                      className="py-2.5 px-3 text-center cursor-pointer hover:text-[#77BC1F] whitespace-nowrap"
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <span>UOM</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-500" />
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('basePrice')}
                      className="py-2.5 px-3 text-right cursor-pointer hover:text-[#77BC1F] whitespace-nowrap"
                    >
                      <div className="flex items-center justify-end gap-1.5">
                        <span>Price ($)</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-500" />
                      </div>
                    </th>
                    <th className="py-2.5 px-3 text-center w-28">Action</th>
                  </tr>
                </thead>
                <tbody
                  className={`divide-y ${
                    isDark ? 'divide-slate-800/80 bg-slate-900/30' : 'divide-slate-200 bg-white'
                  }`}
                >
                  {loading && products.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-14 text-center text-slate-400 font-mono">
                        <span className="inline-block animate-spin mr-2 text-xl">🌀</span>
                        Loading product catalogue...
                      </td>
                    </tr>
                  ) : filteredProducts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className={`py-14 text-center space-y-2 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}
                      >
                        <div className="text-3xl"></div>
                        <p className={`font-bold uppercase tracking-widest text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          NO PRODUCTS MATCHED
                        </p>
                        <p className="text-xs text-slate-500 max-w-sm mx-auto">
                          Try adjusting search keywords, clearing the category filter, or resetting price range.
                        </p>
                        <button
                          type="button"
                          onClick={handleClearAllAppliedFilters}
                          className="px-4 py-1.5 rounded-xl bg-[#77BC1F]/20 text-[#77BC1F] hover:bg-[#77BC1F] hover:text-white text-xs font-bold transition mt-2 cursor-pointer shadow-xs"
                        >
                          🔄 Clear All Filters
                        </button>
                      </td>
                    </tr>
                  ) : (
                    paginatedProducts.map((item, idx) => {
                      const isSelected = isProductSelected(item)
                      const itemPhoto = item.imageUrl || INITIAL_SEED_PRODUCTS[0].imageUrl
                      const rowNum = (currentPage - 1) * pageSize + idx + 1
                      const isCopied = copiedSku === (item.code || item.sku)

                      return (
                        <tr
                          key={item.id || item.code || idx}
                          onClick={() => handleToggleRow(item)}
                          onDoubleClick={() => handleDirectSelectProduct(item)}
                          className={`cursor-pointer transition select-none group ${
                            isSelected
                              ? 'bg-[#77BC1F]/15 font-semibold text-emerald-950 dark:text-emerald-100 border-l-4 border-l-[#77BC1F]'
                              : isDark
                              ? 'hover:bg-slate-800/60'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          {/* Selector column */}
                          <td className="py-2 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                            {multiple ? (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleRow(item)}
                                className="h-4 w-4 rounded border-slate-700 text-[#77BC1F] accent-[#77BC1F] cursor-pointer"
                              />
                            ) : (
                              <input
                                type="radio"
                                checked={isSelected}
                                onChange={() => handleToggleRow(item)}
                                className="h-4 w-4 text-[#77BC1F] accent-[#77BC1F] cursor-pointer"
                              />
                            )}
                          </td>

                          {/* Photo Thumbnail */}
                          <td className="py-1.5 px-2 text-center">
                            <img
                              src={itemPhoto}
                              alt=""
                              className="w-9 h-9 rounded-xl object-cover mx-auto border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shadow-xs transition group-hover:scale-105"
                              onError={(e) => {
                                e.target.onerror = null
                                e.target.src = INITIAL_SEED_PRODUCTS[0].imageUrl
                              }}
                            />
                          </td>

                          {/* Code / SKU with Copy */}
                          <td className="py-2.5 px-3 font-mono font-bold text-sky-500 dark:text-sky-400 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span>{item.code}</span>
                              <button
                                type="button"
                                onClick={(e) => handleCopySku(e, item.code)}
                                className="opacity-0 group-hover:opacity-100 transition p-1 hover:text-white hover:bg-sky-500/30 rounded"
                                title="Copy SKU"
                              >
                                {isCopied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                              </button>
                            </div>
                          </td>

                          {/* Barcode */}
                          <td className={`py-2.5 px-3 font-mono text-[11px] whitespace-nowrap ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {item.barCode}
                          </td>

                          {/* Name / Description bilingual */}
                          <td className={`py-2 px-3 font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            <div className="truncate max-w-sm">{item.name || item.description}</div>
                            {item.nameKh && (
                              <div className={`text-[10px] font-normal truncate max-w-sm font-['Kantumruy_Pro'] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                {item.nameKh}
                              </div>
                            )}
                          </td>

                          {/* Category Badge */}
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase inline-flex items-center gap-1 ${
                                isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-100 text-sky-800 border border-sky-200'
                              }`}
                            >
                              <span>{CATEGORY_ICONS[item.category] || '📦'}</span>
                              <span>{item.category || 'GROCERY'}</span>
                            </span>
                          </td>

                          {/* On Hand Stock */}
                          <td className="py-2.5 px-3 text-right font-mono font-bold whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${
                                item.onHand > 10
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : item.onHand > 0
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : item.onHand === 0
                                  ? 'bg-slate-500/15 text-slate-500'
                                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${
                                item.onHand > 10 ? 'bg-emerald-500' : item.onHand > 0 ? 'bg-amber-500' : item.onHand === 0 ? 'bg-slate-400' : 'bg-rose-500'
                              }`} />
                              <span>{item.onHand}</span>
                            </span>
                          </td>

                          {/* UOM */}
                          <td className={`py-2.5 px-3 text-center text-xs whitespace-nowrap ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {item.uom}
                          </td>

                          {/* Price */}
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#77BC1F] whitespace-nowrap">
                            ${Number(item.basePrice).toFixed(2)}
                          </td>

                          {/* Action Button */}
                          <td className="py-2 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleToggleRow(item)}
                              className={`px-3 py-1 rounded-xl font-bold text-[11px] shadow-xs transition active:scale-95 flex items-center justify-center gap-1 mx-auto cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-600 hover:bg-rose-600 text-white group/btn'
                                  : 'bg-[#77BC1F] hover:bg-[#68a61b] text-white'
                              }`}
                              title={isSelected ? 'Click to unselect' : 'Click to select this product'}
                            >
                              {isSelected ? (
                                <>
                                  <span className="group-hover/btn:hidden">✓ Selected</span>
                                  <span className="hidden group-hover/btn:inline">✕ Remove</span>
                                </>
                              ) : (
                                <>
                                  <span>+</span>
                                  <span>Select</span>
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            /* GRID VIEW CARDS */
            <div className="flex-1 overflow-y-auto apr-scrollbar p-1">
              {filteredProducts.length === 0 ? (
                <div className="py-14 text-center text-slate-400 font-mono">
                  No products matched your filters.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {paginatedProducts.map((item, idx) => {
                    const isSelected = isProductSelected(item)
                    const itemPhoto = item.imageUrl || INITIAL_SEED_PRODUCTS[0].imageUrl
                    return (
                      <div
                        key={item.id || item.code || idx}
                        onClick={() => handleToggleRow(item)}
                        onDoubleClick={() => handleDirectSelectProduct(item)}
                        className={`rounded-2xl border p-3 flex flex-col justify-between transition cursor-pointer relative group ${
                          isSelected
                            ? 'border-[#77BC1F] bg-[#77BC1F]/10 shadow-md ring-2 ring-[#77BC1F]'
                            : isDark
                            ? 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                            : 'border-slate-200 bg-white hover:shadow-md'
                        }`}
                      >
                        <div>
                          <div className="relative aspect-square w-full rounded-xl overflow-hidden mb-2 bg-slate-100 dark:bg-slate-800">
                            <img
                              src={itemPhoto}
                              alt=""
                              className="w-full h-full object-cover group-hover:scale-105 transition"
                              onError={(e) => {
                                e.target.onerror = null
                                e.target.src = INITIAL_SEED_PRODUCTS[0].imageUrl
                              }}
                            />
                            <span className="absolute top-1.5 left-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-black/60 text-white backdrop-blur-xs">
                              {item.category}
                            </span>
                            <span className={`absolute top-1.5 right-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full font-mono ${
                              item.onHand > 0 ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                            }`}>
                              {item.onHand} {item.uom}
                            </span>
                          </div>

                          <div className="font-mono text-xs font-bold text-sky-500 mb-0.5">{item.code}</div>
                          <div className="text-xs font-bold truncate" title={item.name}>{item.name}</div>
                          {item.nameKh && (
                            <div className="text-[10px] text-slate-400 truncate font-['Kantumruy_Pro']">{item.nameKh}</div>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-700/20">
                          <span className="font-mono font-bold text-[#77BC1F] text-xs">
                            ${Number(item.basePrice).toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleToggleRow(item)
                            }}
                            className={`px-2.5 py-1 rounded-lg font-bold text-[10px] shadow-xs transition cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-600 hover:bg-rose-600 text-white'
                                : 'bg-[#77BC1F] hover:bg-[#68a61b] text-white'
                            }`}
                          >
                            {isSelected ? '✓ Selected' : '+ Select'}
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              PAGINATION FOOTER BAR
              ========================================================================= */}
          {filteredProducts.length > pageSize && (
            <div className={`flex items-center justify-between pt-2.5 mt-2 border-t text-xs shrink-0 ${
              isDark ? 'border-slate-800' : 'border-slate-200'
            }`}>
              <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className={`px-3 py-1 rounded-xl border text-xs font-bold transition disabled:opacity-40 disabled:cursor-not-allowed ${
                    isDark ? 'border-slate-800 bg-slate-900 text-slate-300' : 'border-slate-200 bg-white text-slate-700 shadow-xs'
                  }`}
                >
                  ← Previous
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum = i + 1
                    if (totalPages > 5 && currentPage > 3) {
                      pageNum = currentPage - 2 + i
                      if (pageNum > totalPages) pageNum = totalPages - 4 + i
                    }
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setCurrentPage(pageNum)}
                        className={`h-7 w-7 rounded-lg text-xs font-bold transition ${
                          currentPage === pageNum
                            ? 'bg-[#77BC1F] text-white shadow-xs'
                            : isDark ? 'bg-slate-900 text-slate-400 hover:text-white' : 'bg-white text-slate-700 hover:bg-slate-100 shadow-xs'
                        }`}
                      >
                        {pageNum}
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                  className={`px-3 py-1 rounded-xl border text-xs font-bold transition disabled:opacity-40 disabled:cursor-not-allowed ${
                    isDark ? 'border-slate-800 bg-slate-900 text-slate-300' : 'border-slate-200 bg-white text-slate-700 shadow-xs'
                  }`}
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* =========================================================================
            5. BOTTOM MODAL FOOTER BAR (CONFIRM / CANCEL)
            ========================================================================= */}
        <div
          className={`flex items-center justify-between px-4 sm:px-6 py-3 border-t shrink-0 transition-colors ${
            isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50/90'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {selectedProductsList.length > 1 ? (
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex -space-x-2 overflow-hidden shrink-0">
                  {selectedProductsList.slice(0, 3).map((p, i) => (
                    <img
                      key={p.id || p.code || i}
                      src={p.imageUrl || INITIAL_SEED_PRODUCTS[0].imageUrl}
                      alt=""
                      className="inline-block h-8 w-8 rounded-lg object-cover ring-2 ring-emerald-500 bg-slate-800"
                    />
                  ))}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#77BC1F] flex items-center gap-1.5 truncate">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Ready: {selectedProductsList.length} Products Selected</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {selectedProductsList.map((p) => p.name || p.code).slice(0, 3).join(', ')}
                    {selectedProductsList.length > 3 ? ` +${selectedProductsList.length - 3} more` : ''}
                  </div>
                </div>
              </div>
            ) : singleSelectedProduct ? (
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={singleSelectedProduct.imageUrl || INITIAL_SEED_PRODUCTS[0].imageUrl}
                  alt=""
                  className="w-8 h-8 rounded-lg object-cover border border-emerald-500/40 bg-slate-800 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#77BC1F] flex items-center gap-1.5 truncate">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Ready: {singleSelectedProduct.name}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono truncate">
                    SKU: {singleSelectedProduct.code} • ${Number(singleSelectedProduct.basePrice).toFixed(2)}
                  </div>
                </div>
              </div>
            ) : (
              <span className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {multiple ? 'Select one or more products to assign' : 'Click any product row to choose it'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl border text-xs font-bold transition active:scale-95 shadow-xs ${
                isDark
                  ? 'border-slate-700 bg-slate-800/90 text-slate-300 hover:text-white hover:bg-slate-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-6 py-2 rounded-xl bg-[#77BC1F] hover:bg-[#68a61b] text-xs font-bold text-white shadow-md shadow-[#77BC1F]/25 transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="h-4 w-4" />
              <span>
                Confirm & Assign
                {selectedProductsList.length > 0 ? ` (${selectedProductsList.length})` : ''}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* VALIDATION ALERT MODAL IF 0 ROWS SELECTED */}
      {alertOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm animate-fadeIn">
          <div
            className={`w-full max-w-sm rounded-3xl border p-6 shadow-2xl text-center space-y-4 font-['Montserrat'] ${
              isDark ? 'border-slate-800 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
            }`}
          >
            <div className="h-12 w-12 rounded-2xl bg-[#FF9900]/15 border border-[#FF9900]/30 text-[#FF9900] flex items-center justify-center mx-auto text-2xl">
              <AlertCircle className="h-6 w-6" />
            </div>

            <div>
              <h3 className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                No Product Selected!
              </h3>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                Please select a product from the list, or double-click any product row to choose it immediately.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setAlertOpen(false)}
              className="w-full py-2.5 rounded-xl bg-[#77BC1F] hover:bg-[#68a61b] text-xs font-bold text-white shadow-lg shadow-[#77BC1F]/30 transition active:scale-95 cursor-pointer"
            >
              Ok, Got It
            </button>
          </div>
        </div>
      )}

      {/* CAMERA BARCODE SCANNER INTEGRATION */}
      {scannerOpen && (
        <CameraBarcodeScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={(scanned) => {
            setSearchText(scanned)
            setSearchBy('Barcode')
            setScannerOpen(false)
          }}
          title="Scan Product Barcode or QR"
        />
      )}
    </div>
  )
}
