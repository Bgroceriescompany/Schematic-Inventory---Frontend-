import { useStockAccess } from '../../mapping/useStockAccess'
import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../../context/LanguageContext'
import { useTheme } from '../../../context/ThemeContext'
import { adminProductAPI, adminLocationCodeAPI } from '../../../api/api'
import bagIcon from '../../../assets/icon/3dicons-bag-dynamic-color.png'
import folderIcon from '../../../assets/icon/3dicons-folder-dynamic-color.png'
import bookmarkIcon from '../../../assets/icon/3dicons-bookmark-fav-dynamic-color.png'
import crownIcon from '../../../assets/icon/3dicons-crown-dynamic-color.png'
import cubeIcon from '../../../assets/icon/3dicons-cube-dynamic-color.png'
import locationIcon from '../../../assets/icon/3dicons-location-dynamic-color.png'
import fileNewIcon from '../../../assets/icon/3dicons-file-new-dynamic-color.png'
import callOutIcon from '../../../assets/icon/3dicons-call-out-dynamic-color.png'
import chartIcon from '../../../assets/icon/3dicons-chart-dynamic-color.png'
import copyIcon from '../../../assets/icon/3dicons-copy-dynamic-color.png'
import calculatorIcon from '../../../assets/icon/3dicons-calculator-dynamic-color.png'
import hashIcon from '../../../assets/icon/3dicons-hash-dynamic-color.png'
import linkIcon from '../../../assets/icon/3dicons-link-dynamic-color.png'
import ImportPlanogramModal from './ImportPlanogramModal'
import './ProductsHub.css'

// The catalog sub-sections (Master Data)
export const PRODUCT_SECTIONS = [
  {
    key: 'manage',
    icon: bagIcon,
    en: 'Products',
    kh: 'ផលិតផល',
    descEn: 'Create, edit and delete products in the shop catalog.',
    descKh: 'បង្កើត កែប្រែ និងលុបផលិតផលក្នុងកាតាឡុកហាង។',
    color: '#77BC1F',
    bg: 'rgba(119, 188, 31, 0.12)',
    category: 'master',
    tag: 'Core',
  },
  {
    key: 'groups',
    icon: folderIcon,
    en: 'Product Groups',
    kh: 'ក្រុមផលិតផល',
    descEn: 'Group related products together for pricing and filtering.',
    descKh: 'បង្កុំប្រជុំផលិតផលដែលទាក់ទងគ្នា សម្រាប់តម្លៃ និងការច្រោក។',
    color: '#14b8a6',
    bg: 'rgba(20, 184, 166, 0.12)',
    category: 'master',
  },
  {
    key: 'categories',
    icon: bookmarkIcon,
    en: 'Category',
    kh: 'ប្រភេទ',
    descEn: 'Manage the product categories shown across the shop.',
    descKh: 'គ្រប់គ្រងប្រភេទផលិតផលដែលបង្ហាញក្នុងហាងទាំងមូល។',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.12)',
    category: 'master',
  },
  {
    key: 'location-codes',
    icon: locationIcon,
    en: 'Location Codes',
    kh: 'កូដទីតាំង',
    descEn: 'Create, edit and manage store physical shelf slots & location codes.',
    descKh: 'បង្កើត កែសម្រួល និងគ្រប់គ្រងកូដទីតាំងធ្នើទំនិញក្នុងហាង។',
    color: '#77BC1F',
    bg: 'rgba(119, 188, 31, 0.12)',
    category: 'master',
    tag: 'Slots',
  },
  {
    key: 'brands',
    icon: crownIcon,
    en: 'Brands',
    kh: 'ម៉ាក',
    descEn: 'Register the brands carried by B\'Groceries.',
    descKh: 'ចុះឈ្មោះម៉ាកទំនិញដែល B\'Groceries លក់។',
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.12)',
    category: 'master',
  },
  {
    key: 'units',
    icon: cubeIcon,
    en: 'Unit of Measure',
    kh: 'ឯកតាវាស់',
    descEn: 'Define units such as kg, g, L, ml and piece.',
    descKh: 'កំណត់ឯកតាដូចជា គីឡូ ក្រាម លីត្រ មីលីលីត្រ និងដុំ។',
    color: '#06b6d4',
    bg: 'rgba(6, 182, 212, 0.12)',
    category: 'master',
  },
]

// Stock Operations & Tools
export const STOCK_OPERATIONS = [
  {
    key: 'receive-products',
    icon: fileNewIcon,
    en: 'Receive Products',
    kh: 'ទទួលផលិតផល (GRN)',
    descEn: 'View for receive of product',
    descKh: 'មើលសម្រាប់ការទទួលផលិតផល និងកត់ត្រាការដឹកជញ្ជូនទំនិញចូលពីអ្នកផ្គត់ផ្គង់។',
    color: '#22c55e',
    bg: 'rgba(34, 197, 94, 0.12)',
    category: 'ops',
    tag: 'View',
    actionEn: 'View',
    actionKh: 'មើល',
  },
  {
    key: 'issue-products',
    icon: callOutIcon,
    en: 'Issue Products',
    kh: 'បញ្ចេញផលិតផល',
    descEn: 'View for issue of product',
    descKh: 'មើលសម្រាប់ការបញ្ចេញផលិតផលចេញពីឃ្លាំងសម្រាប់ការបញ្ជាទិញ ឬការប្រើប្រាស់។',
    color: '#f97316',
    bg: 'rgba(249, 115, 22, 0.12)',
    category: 'ops',
    tag: 'View',
    actionEn: 'View',
    actionKh: 'មើល',
  },
  {
    key: 'products-quantities',
    icon: chartIcon,
    en: 'Products Quantities',
    kh: 'បរិមាណផលិតផល',
    descEn: 'See and set on-hand quantities per location.',
    descKh: 'មើល និងកំណត់ចំនួនស្តុកតាមទីតាំងនីមួយៗ។',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.12)',
    category: 'ops',
  },
  {
    key: 'add-product-refill-location',
    icon: linkIcon,
    en: 'Add Product & Refill With Location Code',
    kh: 'បន្ថែមផលិតផល & បំពេញស្តុកតាមកូដទីតាំង',
    descEn: 'Assign products to physical shelf slots and execute warehouse refills with location codes.',
    descKh: 'កំណត់ផលិតផលទៅកាន់កូដទីតាំងធ្នើ និងបំពេញស្តុកពីឃ្លាំងដោយប្រើកូដទីតាំង។',
    color: '#77BC1F',
    bg: 'rgba(119, 188, 31, 0.12)',
    category: 'ops',
    tag: 'New',
  },
  {
    key: 'stock-transfer',
    icon: linkIcon,
    en: 'Stock Transfer by Location Code',
    kh: 'ផ្ទេរស្តុកតាមកូដទីតាំង (Warehouse ⇄ Stock Room ⇄ Store)',
    descEn: 'Transfer inventory from Warehouse to Stock Room and Stock Room to Main Store shelves by location code.',
    descKh: 'ផ្ទេរទំនិញពីឃ្លាំងធំទៅឃ្លាំងស្តុក និងពីឃ្លាំងស្តុកទៅធ្នើហាងលក់ដោយប្រើកូដទីតាំង។',
    color: '#0284c7',
    bg: 'rgba(2, 132, 199, 0.12)',
    category: 'ops',
    tag: 'Transfer',
  },
  {
    key: 'refill-audit-report',
    icon: copyIcon,
    en: 'Refill Activity & Verification Audit Log',
    kh: 'របាយការណ៍សវនកម្មការបំពេញស្តុក និងផ្ទៀងផ្ទាត់',
    descEn: 'Audit trail of physical shelf replenishments, stock room restocks, photo verification & analytics.',
    descKh: 'កំណត់ត្រាសវនកម្មជាក់ស្តែងនៃការបំពេញធ្នើ រូបភាពបញ្ជាក់ និងរបាយការណ៍វិភាគស្តុក។',
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.12)',
    category: 'ops',
    tag: 'Report',
  },
]


export const ALL_CATALOG_SECTIONS = [...PRODUCT_SECTIONS, ...STOCK_OPERATIONS]

export const ProductsHub = () => {
  const { canOpen, canImportAll } = useStockAccess()
  const { isDark } = useTheme()
  const { lang } = useLanguage()
  const isKh = lang === 'kh' || lang === 'km'
  const [stats, setStats] = useState({ totalProducts: 0, totalLocations: 0, loading: true })
  const [showImportModal, setShowImportModal] = useState(false)

  // Load live counts for dynamic KPI
  useEffect(() => {
    Promise.all([
      adminProductAPI.getAll().catch(() => ({ data: [] })),
      adminLocationCodeAPI.getAll().catch(() => ({ data: [] })),
    ]).then(([pRes, lRes]) => {
      const pCount = Array.isArray(pRes?.data) ? pRes.data.length : 0
      const lCount = Array.isArray(lRes?.data) ? lRes.data.length : 0
      setStats({ totalProducts: pCount, totalLocations: lCount, loading: false })
    })
  }, [])

  return (
    <div className={`space-y-6 ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
      {/* 1. HERO BANNER WITH DYNAMIC GLOW & LIVE KPIS */}
      <section className={`relative overflow-hidden rounded-3xl border p-5 sm:p-7 shadow-2xl ${
        isDark
          ? 'border-green-500/20 bg-gradient-to-br from-[#1e293b] via-[#0f172a] to-[#0b0f17] shadow-green-500/10'
          : 'border-green-500/20 bg-gradient-to-br from-green-50/70 via-white to-slate-50 shadow-slate-200/50'
      }`}>
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#77BC1F]/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/4 h-px w-2/3 bg-gradient-to-r from-transparent via-[#77BC1F]/40 to-transparent" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-4">
            <Link
              to="/admin"
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.18em] transition active:scale-95 ${
                isDark
                  ? 'border-slate-700/80 bg-slate-950/60 text-green-300 hover:border-[#77BC1F] hover:text-white'
                  : 'border-slate-200 bg-white text-green-700 hover:border-[#77BC1F] hover:text-slate-950 shadow-xs'
              }`}
            >
              <ChevronLeftIcon />
            </Link>

            <div className="flex items-center gap-3.5">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#77BC1F]/15 p-2 ring-1 ring-[#77BC1F]/30 shadow-lg shadow-[#77BC1F]/20">
                <img src={bagIcon} alt="" className="h-9 w-9 object-contain drop-shadow-md" />
              </span>
              <div>
                <p className="text-[11px] font-black uppercase tracking-[0.25em] text-[#77BC1F]">
                  {lang === 'en' ? "B'Groceries Stocks Hub" : 'មជ្ឈមណ្ឌលគ្រប់គ្រងស្តុក'}
                </p>
                <h1 className={`text-2xl sm:text-3xl font-black tracking-tight font-['Montserrat'] ${isDark ? 'text-white' : 'text-slate-950'}`}>
                  {lang === 'en' ? 'Stocks & Inventory Hub' : 'មជ្ឈមណ្ឌលស្តុក និងទំនិញ'}
                </h1>
              </div>
            </div>

            <p className={`max-w-2xl text-xs sm:text-sm leading-relaxed font-['Montserrat'] ${isDark ? 'text-slate-300' : 'text-slate-800 font-medium'}`}>
              {lang === 'en'
                ? 'Central command for your supermarket inventory — master catalog, barcode scales, location refills, and stock adjustments.'
                : 'មជ្ឈមណ្ឌលបញ្ជាកណ្តាលសម្រាប់ស្តុកទំនិញផ្សារទំនើប — កាតាឡុកមេ ជញ្ជីងបារកូដ ការបំពេញតាមទីតាំង និងការកែប្រែស្តុក។'}
            </p>
          </div>

          {/* Quick Stats & Import Action Widget */}
          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0 min-w-[200px]">
            <div className={`w-full rounded-2xl border p-4 shadow-md ${isDark ? 'border-slate-800 bg-slate-950/80' : 'border-slate-200 bg-white shadow-xs'}`}>
              <div className={`flex items-center justify-between text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600 font-semibold'}`}>
                <span>{lang === 'en' ? 'Live SKUs & Locations' : 'មុខទំនិញ & កូដទីតាំង'}</span>
                <span className="text-emerald-500 font-bold">● Active</span>
              </div>
              <div className="flex items-center justify-between mt-1.5">
                <div>
                  <p className={`font-mono text-xl font-black ${isDark ? 'text-white' : 'text-slate-950'}`}>
                    {stats.loading ? '…' : stats.totalProducts}
                  </p>
                  <span className="text-[10px] opacity-60">Products</span>
                </div>
                <div className="h-7 w-px bg-slate-700/40" />
                <div>
                  <p className={`font-mono text-xl font-black ${isDark ? 'text-[#77BC1F]' : 'text-emerald-700'}`}>
                    {stats.loading ? '…' : stats.totalLocations}
                  </p>
                  <span className="text-[10px] opacity-60">Locations</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => { if (canImportAll) setShowImportModal(true) }}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black text-white shadow-md transition-all duration-300 hover:brightness-110 active:scale-95"
              style={{
                backgroundColor: '#77BC1F',
                boxShadow: '0 4px 14px 0 rgba(119, 188, 31, 0.35)',
              }}
            >
              <span>📥</span>
              <span>{isKh ? 'នាំចូល Planogram Excel' : 'Import Planogram Excel'}</span>
            </button>
          </div>
        </div>
      </section>

      {canImportAll && <>
      {/* PLANOGRAM & SCHEMATICS EXCEL IMPORT FEATURE CARD */}
      <div
        onClick={() => { if (canImportAll) setShowImportModal(true) }}
        className={`group relative overflow-hidden flex flex-col gap-4 rounded-3xl border p-5 sm:p-6 transition-all duration-300 cursor-pointer hover:-translate-y-1 hover:shadow-2xl sm:flex-row sm:items-center sm:justify-between ${
          isDark
            ? 'border-purple-500/30 bg-gradient-to-r from-purple-950/20 via-slate-900/90 to-[#0f172a]/90 hover:border-purple-500/60 shadow-lg shadow-black/40'
            : 'border-purple-500/30 bg-gradient-to-r from-purple-50/80 via-white to-purple-50/30 hover:border-purple-500 shadow-md shadow-purple-500/5 hover:shadow-xl'
        }`}
      >
        <div className="flex items-center gap-4">
          <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl ring-1 shadow-md transition-transform duration-300 group-hover:scale-110 ${
            isDark ? 'bg-purple-500/20 ring-purple-500/40 text-purple-400 shadow-purple-500/20' : 'bg-white ring-purple-500/30 text-purple-600 shadow-sm'
          }`}>
            🗺️
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className={`text-base sm:text-lg font-black tracking-tight font-['Montserrat'] ${isDark ? 'text-white' : 'text-slate-950'}`}>
                {isKh ? 'នាំចូល Planogram & Schematics ពី Excel' : 'Import Planogram & Schematics from Excel'}
              </h3>
              <span className="rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-xs bg-purple-600">
                All-in-One
              </span>
            </div>
            <p className={`mt-1 max-w-2xl text-xs sm:text-sm font-medium leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {isKh
                ? 'ផ្ទុកឡើងឯកសារ Excel (.xlsx) ដើម្បីនាំចូលប្លង់ផែនទីធ្នើ Planogram, កូដទីតាំងហាងសំខាន់, ធ្នើឃ្លាំងស្តុក និងប្រភេទ (Categories) ដោយស្វ័យប្រវត្តិ។'
                : 'Upload Excel (.xlsx) to import store schematics, Main Store shelf codes, Stock Room warehouse racks, and Categories in one step.'}
            </p>
          </div>
        </div>

        <div
          className="inline-flex items-center gap-2 self-start sm:self-center rounded-xl px-4 py-2.5 text-xs font-black text-white shadow-md transition-all duration-300 shrink-0 hover:brightness-110 active:scale-95 bg-purple-600"
          style={{ boxShadow: '0 4px 14px 0 rgba(147, 51, 234, 0.35)' }}
        >
          <span>{isKh ? 'នាំចូលឥឡូវនេះ' : 'Import Excel Now'}</span>
          <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
        </div>
      </div>

      </>}
      {/* 2. FEATURED OVERVIEW: ALL PRODUCTS HERO CARD */}
      <Link
        to="/admin/products/all"
        className={`hub-hero-card group relative overflow-hidden flex flex-col gap-4 rounded-3xl border p-5 sm:p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl sm:flex-row sm:items-center sm:justify-between ${
          isDark
            ? 'border-[#77BC1F]/30 bg-gradient-to-r from-[#77BC1F]/15 via-slate-900/90 to-[#0f172a]/90 hover:border-[#77BC1F]/60 shadow-lg shadow-black/40 hover:shadow-[#77BC1F]/10'
            : 'border-[#77BC1F]/40 bg-gradient-to-r from-emerald-50/90 via-green-50/50 to-white hover:border-[#77BC1F] shadow-md shadow-emerald-500/5 hover:shadow-xl hover:shadow-emerald-500/15'
        }`}
      >
        <div className="flex items-center gap-4">
          <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl ring-1 shadow-md transition-transform duration-300 group-hover:scale-110 ${
            isDark ? 'bg-[#77BC1F]/20 ring-[#77BC1F]/40 text-[#77BC1F] shadow-[#77BC1F]/20' : 'bg-white ring-[#77BC1F]/30 text-[#77BC1F] shadow-sm'
          }`}>
            📋
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className={`text-base sm:text-lg font-black tracking-tight font-['Montserrat'] ${isDark ? 'text-white' : 'text-slate-950'}`}>
                {lang === 'en' ? 'All Products Master List' : 'បញ្ជីផលិតផលទាំងអស់'}
              </h3>
              <span
                className="hero-tag rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-xs"
                style={{ backgroundColor: '#77BC1F' }}
              >
                Full Catalog
              </span>
            </div>
            <p className={`mt-1 max-w-2xl text-xs sm:text-sm font-medium leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {lang === 'en'
                ? 'Complete table of every SKU with category filters, bulk pricing, Excel import/export, and instant search.'
                : 'តារាងពេញលេញនៃគ្រប់មុខទំនិញ ជាមួយការត្រងប្រភេទ តម្លៃដុំ ការនាំចេញ/នាំចូល Excel និងការស្វែងរកភ្លាមៗ។'}
            </p>
          </div>
        </div>

        <div
          className="inline-flex items-center gap-2 self-start sm:self-center rounded-xl px-4 py-2.5 text-xs font-black text-white shadow-md transition-all duration-300 shrink-0 hover:brightness-110 active:scale-95"
          style={{
            backgroundColor: '#77BC1F',
            boxShadow: '0 4px 14px 0 rgba(119, 188, 31, 0.35)',
          }}
        >
          <span>{lang === 'en' ? 'Open Catalog' : 'បើកកាតាឡុក'}</span>
          <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
        </div>
      </Link>

      {/* 3. MASTER DATA SECTION */}
      <section className={`rounded-3xl border p-5 sm:p-6 shadow-xl space-y-4 ${
        isDark ? 'border-slate-800 bg-slate-900/80 shadow-black/20' : 'border-slate-200 bg-white shadow-slate-200/50'
      }`}>
        <div className={`flex items-center justify-between pb-2 border-b ${isDark ? 'border-slate-800/80' : 'border-slate-200'}`}>
          <div className="flex items-center gap-3">
            <div className="h-5 w-1.5 rounded-full bg-[#77BC1F]" />
            <div>
              <h2 className={`text-base font-bold font-['Montserrat'] ${isDark ? 'text-white' : 'text-slate-950'}`}>
                {lang === 'en' ? 'Catalog Master Data' : 'ទិន្នន័យគោលកាតាឡុក'}
              </h2>
              <p className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-700'}`}>
                {lang === 'en' ? 'Manage products, groups, categories, brands & units' : 'គ្រប់គ្រងផលិតផល ក្រុម ប្រភេទ ម៉ាក និងខ្នាត'}
              </p>
            </div>
          </div>
          <span className={`text-xs font-mono font-semibold ${isDark ? 'text-slate-400' : 'text-slate-700'}`}>{PRODUCT_SECTIONS.length} items</span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {PRODUCT_SECTIONS.filter(section => canOpen('/admin/products/' + section.key)).map((section) => (
            <ModuleCard key={section.key} section={section} lang={lang} />
          ))}
        </div>
      </section>

      {/* 4. STOCK OPERATIONS SECTION */}
      <section className={`rounded-3xl border p-5 sm:p-6 shadow-xl space-y-4 ${
        isDark ? 'border-slate-800 bg-slate-900/80 shadow-black/20' : 'border-slate-200 bg-white shadow-slate-200/50'
      }`}>
        <div className={`flex items-center justify-between pb-2 border-b ${isDark ? 'border-slate-800/80' : 'border-slate-200'}`}>
          <div className="flex items-center gap-3">
            <div className="h-5 w-1.5 rounded-full bg-[#E69D32]" />
            <div>
              <h2 className={`text-base font-bold font-['Montserrat'] ${isDark ? 'text-white' : 'text-slate-950'}`}>
                {lang === 'en' ? 'Stock Operations & Tools' : 'ប្រតិបត្តិការស្តុក និងឧបករណ៍'}
              </h2>
              <p className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-700'}`}>
                {lang === 'en'
                  ? 'Day-to-day warehouse movements, location refills, adjustments, and inventory tools'
                  : 'ចលនាស្តុកប្រចាំថ្ងៃ ការបំពេញតាមទីតាំង ការកែសម្រួល និងឧបករណ៍ស្តុក'}
              </p>
            </div>
          </div>
          <span className={`text-xs font-mono font-semibold ${isDark ? 'text-slate-400' : 'text-slate-700'}`}>{STOCK_OPERATIONS.length} items</span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {STOCK_OPERATIONS.filter(section => canOpen('/admin/products/' + section.key)).map((section) => (
            <ModuleCard key={section.key} section={section} lang={lang} />
          ))}
        </div>
      </section>

      {/* Planogram & Schematics Excel Import Modal */}
      <ImportPlanogramModal
        open={canImportAll && showImportModal}
        onClose={() => setShowImportModal(false)}
        defaultTarget="ALL"
      />
    </div>
  )
}

// Interactive Module Card Component
const ModuleCard = ({ section, lang }) => {
  const { isDark } = useTheme()
  const isImg = typeof section.icon === 'string' && (section.icon.includes('/') || section.icon.endsWith('.png'))

  return (
    <Link
      to={`/admin/products/${section.key}`}
      className={`group relative flex flex-col justify-between rounded-2xl border p-4 sm:p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg active:scale-[0.98] ${
        isDark
          ? 'border-slate-700/60 bg-slate-950/60 hover:border-slate-500 hover:bg-slate-950 hover:shadow-black/40'
          : 'border-slate-200/90 bg-white hover:border-[#77BC1F]/50 hover:shadow-slate-200/80 shadow-xs'
      }`}
    >
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <span
            className={`flex h-12 w-12 items-center justify-center rounded-xl p-2 ring-1 shadow-md transition-transform duration-300 group-hover:scale-110 ${
              isDark ? 'ring-white/10 shadow-black/30' : 'ring-black/5 shadow-slate-100'
            }`}
            style={{ background: section.bg }}
          >
            {isImg ? (
              <img src={section.icon} alt="" className="h-8 w-8 object-contain drop-shadow-md" />
            ) : (
              <span className="text-xl">{section.icon}</span>
            )}
          </span>

          {section.tag && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider shadow-xs border ${
                isDark ? 'border-transparent' : 'border-slate-200/60'
              }`}
              style={{ background: `${section.color}20`, color: section.color }}
            >
              {section.tag}
            </span>
          )}
        </div>

        <h3 className={`text-sm sm:text-base font-bold font-['Montserrat'] transition-colors ${
          isDark ? 'text-white group-hover:text-green-300' : 'text-slate-900 group-hover:text-emerald-700'
        }`}>
          {lang === 'kh' ? section.kh : section.en}
        </h3>

        <p className={`mt-1 text-xs leading-relaxed line-clamp-2 ${isDark ? 'text-slate-400' : 'text-slate-600 font-normal'}`}>
          {lang === 'kh' ? section.descKh : section.descEn}
        </p>
      </div>

      <div className={`mt-4 pt-2.5 border-t flex items-center justify-between ${isDark ? 'border-slate-800/80' : 'border-slate-100'}`}>
        <span
          className="inline-flex items-center gap-1.5 text-xs font-bold transition-transform group-hover:translate-x-1"
          style={{ color: section.color }}
        >
          <span>{lang === 'en' ? (section.actionEn || 'Open') : (section.actionKh || 'បើក')}</span>
          <ChevronIcon />
        </span>
        <span className={`text-[10px] font-mono ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>→</span>
      </div>
    </Link>
  )
}

const ChevronLeftIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <polyline points="15 18 9 12 15 6" />
  </svg>
)

const ChevronIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <polyline points="9 18 15 12 9 6" />
  </svg>
)

export default ProductsHub
