import React, { useState, useEffect } from 'react'
import {
  PieChart,
  Percent,
  Inbox,
  AlertTriangle,
  Clock,
  ListTodo,
  Download,
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
  TrendingUp,
  MapPin,
  Calendar,
  Layers,
  ArrowRight
} from 'lucide-react'
import * as XLSX from 'xlsx'
import { useLanguage } from '../../context/LanguageContext'
import { dashboardAPI, expiryAPI, planogramAPI, locationAPI } from '../../api/stockApi'

export default function StockDashboardCards({ onNavigateTab }) {
  const { lang } = useLanguage()
  const isKh = lang === 'kh' || lang === 'km'

  const [metrics, setMetrics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState(null)

  const fetchMetrics = async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await dashboardAPI.getMetrics()
      if (res?.success) {
        setMetrics(res.data)
      } else {
        setMetrics(res)
      }
    } catch (err) {
      console.error('Failed to load dashboard metrics:', err)
      setError(err?.message || (isKh ? 'មិនអាចទាញទិន្នន័យរង្វាស់ផ្ទាំងគ្រប់គ្រងបានទេ' : 'Failed to fetch dashboard metrics'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchMetrics()
  }, [])

  // Excel Exporters
  const exportOccupancyReport = async () => {
    try {
      setExporting(true)
      const locRes = await locationAPI.getAll()
      const locs = locRes?.data || locRes || []
      const rows = locs.map((l) => ({
        'Location ID': l.id,
        'Short Code': l.code,
        'Canonical Code': l.canonicalCode || 'N/A',
        'Staff Guide Name': l.staffGuideName || 'N/A',
        Area: l.area || 'STORE',
        Zone: l.zone || 'N/A',
        Aisle: l.aisle || 'N/A',
        Bay: l.bay || 'N/A',
        Shelf: l.shelf || 'N/A',
        'Temp Class': l.temperatureClass || 'AMBIENT',
        Status: l.status || 'ACTIVE',
        'Walking Sequence': l.walkingSequence || 0,
      }))

      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Locations Occupancy')
      XLSX.writeFile(wb, `BGroceries_Locations_Report_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } catch (err) {
      alert((isKh ? 'បរាជ័យក្នុងការទាញយករបាយការណ៍ទីតាំង: ' : 'Failed to export locations report: ') + err.message)
    } finally {
      setExporting(false)
    }
  }

  const exportExpiryReport = async () => {
    try {
      setExporting(true)
      const res = await expiryAPI.getExpiryReport(30)
      const items = res?.data || []
      const rows = items.map((i) => ({
        'Product SKU': i.sku,
        'Product Name': i.productName,
        'Location Code': i.locationCode,
        'Canonical Code': i.canonicalCode || 'N/A',
        'Staff Guide': i.staffGuideName || 'N/A',
        Area: i.area || 'STORE',
        'Temp Class': i.temperatureClass || 'AMBIENT',
        'Batch / Lot': i.batchNo || 'N/A',
        'Expiry Date': i.expiryDate,
        'Days Remaining': i.daysRemaining,
        Status: i.status,
        'On-Hand Qty': i.qty,
      }))

      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Expiring Inventory')
      XLSX.writeFile(wb, `BGroceries_Expiry_Report_30Days_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } catch (err) {
      alert((isKh ? 'បរាជ័យក្នុងការទាញយករបាយការណ៍ផុតកំណត់: ' : 'Failed to export expiry report: ') + err.message)
    } finally {
      setExporting(false)
    }
  }

  const exportBelowMinReport = async () => {
    try {
      setExporting(true)
      const res = await planogramAPI.getSuggestions()
      const items = res?.data || []
      const rows = items.map((s) => ({
        'Shelf Code': s.shelfLocationCode,
        'Canonical Code': s.shelfLocationCanonicalCode || 'N/A',
        'Staff Guide': s.shelfLocationStaffGuide || 'N/A',
        'Product SKU': s.productSku,
        'Product Name': s.productName,
        'Current Shelf Qty': s.currentShelfQty,
        'Min Facing Threshold': s.minQty,
        'Max Capacity': s.maxQty,
        'Deficit / Suggested Refill': s.suggestedQty,
        'Stock Room Source': s.sourceLocationCode,
        'Source Available Qty': s.stockRoomAvailableQty,
        'Oldest Expiry Date': s.expiryDate || 'N/A',
      }))

      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Below Min Facings')
      XLSX.writeFile(wb, `BGroceries_Below_Min_Report_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } catch (err) {
      alert((isKh ? 'បរាជ័យក្នុងការទាញយករបាយការណ៍កង្វះខាត: ' : 'Failed to export below-min report: ') + err.message)
    } finally {
      setExporting(false)
    }
  }

  const exportUnmappedProductsReport = async () => {
    try {
      setExporting(true)
      const res = await planogramAPI.getProductsWithoutLocation()
      const items = res?.data || []
      const rows = items.map((p) => ({
        'Product ID': p.id,
        SKU: p.sku,
        'Name (EN)': p.nameEn,
        'Name (KM)': p.nameKm,
        Category: p.categoryDesc || p.category || 'N/A',
        'Temp Class': p.temperatureClass || 'AMBIENT',
        'Total On-Hand': p.totalStockQty || 0,
      }))

      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Unmapped Products')
      XLSX.writeFile(wb, `BGroceries_Unmapped_Products_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } catch (err) {
      alert((isKh ? 'បរាជ័យក្នុងការទាញយករបាយការណ៍ទំនិញគ្មានទីតាំង: ' : 'Failed to export unmapped products report: ') + err.message)
    } finally {
      setExporting(false)
    }
  }

  const m = metrics || {
    totalLocations: 0,
    occupiedLocations: 0,
    locationsOccupiedPct: 0,
    emptySlotsCount: 0,
    productsWithoutLocationCount: 0,
    belowMinSlotsCount: 0,
    expiringSoonCount: 0,
    expiring7Days: 0,
    expiring14Days: 0,
    expiring30Days: 0,
    openReplenishTasksCount: 0,
    openCycleCountSessionsCount: 0,
  }

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-2xl shadow-xl border border-indigo-800/40">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
              {isKh ? 'ដំណាក់កាលទី ៤ • ការវិភាគទិន្នន័យជាក់ស្តែង' : 'Phase 4 Real-Time Analytics'}
            </span>
            <span className="text-xs text-slate-400">
              {isKh ? 'រង្វាស់ទិន្នន័យ PostgreSQL ផ្ទាល់' : 'Live PostgreSQL Metrics'}
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            {isKh ? 'ផ្ទាំងគ្រប់គ្រងស្តុកទំនិញ និងប្រតិបត្តិការហាង' : 'Store Inventory & Operations Dashboard'}
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            {isKh
              ? 'ការតាមដានអត្រាកាន់កាប់ទីតាំងជាក់ស្តែង ហានិភ័យផុតកំណត់ FEFO កង្វះខាតការបំពេញបន្ថែម និងការទាញយកទិន្នន័យ Excel ដោយចុចមួយដង។'
              : 'Real-time occupancy tracking, FEFO perishable risks, replenishment deficits, and one-click Excel exports.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchMetrics}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600/80 hover:bg-indigo-600 text-white rounded-xl text-sm font-medium transition-all shadow-md active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {isKh ? 'ផ្ទុកឡើងវិញ' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchMetrics} className="underline text-sm font-medium">
            {isKh ? 'ព្យាយាមម្តងទៀត' : 'Retry'}
          </button>
        </div>
      )}

      {/* Primary KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* Card 1: Occupancy % */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isKh ? 'អត្រាកាន់កាប់' : 'Occupancy'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Percent className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-800 tracking-tight">
            {m.locationsOccupiedPct}%
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>
              {isKh
                ? `${m.occupiedLocations} នៃ ${m.totalLocations} ទីតាំង`
                : `${m.occupiedLocations} of ${m.totalLocations} slots`}
            </span>
            <span className="text-emerald-600 font-semibold">{isKh ? 'សកម្ម' : 'Active'}</span>
          </div>
          {/* Progress bar */}
          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-3 overflow-hidden">
            <div
              className="bg-emerald-500 h-1.5 rounded-full transition-all duration-700"
              style={{ width: `${Math.min(100, Math.max(2, m.locationsOccupiedPct))}%` }}
            />
          </div>
        </div>

        {/* Card 2: Empty Slots */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-cyan-400" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isKh ? 'ទីតាំងទំនេរ' : 'Empty Slots'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Inbox className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-800 tracking-tight">
            {m.emptySlotsCount}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>{isKh ? 'ទំនេរសម្រាប់រៀបចំ' : 'Available for put-away'}</span>
            <button
              onClick={() => onNavigateTab && onNavigateTab('receiving')}
              className="text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5"
            >
              {isKh ? 'បំពេញ' : 'Fill'} <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Card 3: Products Without Location */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 to-orange-400" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isKh ? 'ទំនិញគ្មានទីតាំង' : 'Unmapped Items'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <MapPin className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-800 tracking-tight">
            {m.productsWithoutLocationCount}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>{isKh ? 'ត្រូវការភ្ជាប់ប្លង់តាំង' : 'Require planogram link'}</span>
            <button
              onClick={() => onNavigateTab && onNavigateTab('planogram-editor')}
              className="text-amber-600 hover:text-amber-800 font-semibold flex items-center gap-0.5"
            >
              {isKh ? 'ចាត់តាំង' : 'Assign'} <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Card 4: Below Min Slots */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 to-pink-400" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isKh ? 'ក្រោមចំនួនអប្បបរមា' : 'Below Min Slots'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-800 tracking-tight">
            {m.belowMinSlotsCount}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>{isKh ? 'ស្តុកធ្នើទាបជាងអប្បបរមា' : 'Shelf qty < min facing'}</span>
            <button
              onClick={() => onNavigateTab && onNavigateTab('replenishment-board')}
              className="text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-0.5"
            >
              {isKh ? 'បំពេញបន្ថែម' : 'Refill'} <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Card 5: Expiring Soon (30d) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-violet-500 to-purple-400" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isKh ? 'ជិតផុតកំណត់ (៣០ថ្ងៃ)' : 'Expiring (30d)'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-800 tracking-tight">
            {m.expiringSoonCount}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px]">
            <span className="px-1.5 py-0.5 bg-rose-100 text-rose-700 rounded font-bold">
              {isKh ? `៧ថ្ងៃ: ${m.expiring7Days}` : `7d: ${m.expiring7Days}`}
            </span>
            <span className="px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded font-bold">
              {isKh ? `១៤ថ្ងៃ: ${m.expiring14Days}` : `14d: ${m.expiring14Days}`}
            </span>
          </div>
        </div>

        {/* Card 6: Open Tasks */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 to-sky-400" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isKh ? 'កិច្ចការបើកចំហ' : 'Open Tasks'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <ListTodo className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-800 tracking-tight">
            {m.openReplenishTasksCount + m.openCycleCountSessionsCount}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>
              {isKh
                ? `${m.openReplenishTasksCount} បំពេញ • ${m.openCycleCountSessionsCount} រាប់ស្តុក`
                : `${m.openReplenishTasksCount} Refill • ${m.openCycleCountSessionsCount} Counts`}
            </span>
            <button
              onClick={() => onNavigateTab && onNavigateTab('cycle-count')}
              className="text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-0.5"
            >
              {isKh ? 'សវនកម្ម' : 'Audit'} <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Reports & Excel Export Center */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
              {isKh
                ? 'របាយការណ៍ប្រតិបត្តិការស្វ័យប្រវត្តិ និងការទាញយក Excel'
                : 'Automated Operations Reports & Excel Exports'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isKh
                ? 'ទាញយកទិន្នន័យស្តុកផ្ទាល់ ទីតាំងទំនេរ ហានិភ័យផុតកំណត់ និងកង្វះខាតប្លង់តាំងភ្លាមៗ។'
                : 'Instant snapshot downloads of live store inventories, vacancies, perishable risks, and planogram deficits.'}
            </p>
          </div>
          {exporting && (
            <span className="flex items-center gap-2 text-xs font-medium text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 animate-pulse">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              {isKh ? 'កំពុងបង្កើតឯកសារ Excel...' : 'Generating Excel Sheet...'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          {/* Export 1: Occupancy & Locations */}
          <div className="p-4 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/20 transition-all group flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 rounded-lg bg-emerald-100 text-emerald-700">
                  <Layers className="w-4 h-4" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  {isKh ? 'កាតាឡុកពេញលេញ' : 'Full Catalog'}
                </span>
              </div>
              <h4 className="font-bold text-slate-800 text-sm">
                {isKh ? 'ទីតាំងហាង និងឃ្លាំងស្តុក' : 'Store & Stock-Room Locations'}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                {isKh
                  ? 'បញ្ជីទីតាំងស្តង់ដារទាំង ៣៧២ តំបន់ ផ្លូវដើរ ជួរធ្នើ ថ្នាក់សីតុណ្ហភាព និងលំដាប់ផ្លូវដើរ។'
                  : 'Complete registry of all 372 canonical locations, zones, aisles, bays, temperature classes, and walking sequences.'}
              </p>
            </div>
            <button
              onClick={exportOccupancyReport}
              disabled={exporting}
              className="mt-4 flex items-center justify-center gap-2 w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all active:scale-95 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {isKh ? 'ទាញយកបញ្ជីទីតាំង (.xlsx)' : 'Export Locations (.xlsx)'}
            </button>
          </div>

          {/* Export 2: Expiring Soon */}
          <div className="p-4 rounded-xl border border-slate-200 hover:border-violet-300 hover:bg-violet-50/20 transition-all group flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 rounded-lg bg-violet-100 text-violet-700">
                  <Clock className="w-4 h-4" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-violet-700 bg-violet-50 px-2 py-0.5 rounded border border-violet-200">
                  {isKh ? 'អាទិភាព FEFO' : 'FEFO Priority'}
                </span>
              </div>
              <h4 className="font-bold text-slate-800 text-sm">
                {isKh ? 'របាយការណ៍ហានិភ័យផុតកំណត់ (៧/១៤/៣០ថ្ងៃ)' : 'Expiry Risk Report (7/14/30d)'}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                {isKh
                  ? 'ស្តុកទំនិញជិតផុតកំណត់ត្រូវបានបែងចែកតាមកម្រិតសំខាន់ (<=៧ថ្ងៃ, <=១៤ថ្ងៃ, <=៣០ថ្ងៃ) ជាមួយអាសយដ្ឋានធ្នើ។'
                  : 'Perishable inventory nearing expiration. Tagged by critical threshold (<=7d, <=14d, <=30d) with exact rack addresses.'}
              </p>
            </div>
            <button
              onClick={exportExpiryReport}
              disabled={exporting}
              className="mt-4 flex items-center justify-center gap-2 w-full py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all active:scale-95 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {isKh ? 'ទាញយករបាយការណ៍ផុតកំណត់ (.xlsx)' : 'Export Expiry Report (.xlsx)'}
            </button>
          </div>

          {/* Export 3: Below-Min Replenishment */}
          <div className="p-4 rounded-xl border border-slate-200 hover:border-rose-300 hover:bg-rose-50/20 transition-all group flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 rounded-lg bg-rose-100 text-rose-700">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                  {isKh ? 'ត្រូវការបំពេញ' : 'Refill Needed'}
                </span>
              </div>
              <h4 className="font-bold text-slate-800 text-sm">
                {isKh ? 'កង្វះខាតទំនិញលើធ្នើក្រោមអប្បបរមា' : 'Below-Min Shelf Deficits'}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                {isKh
                  ? 'ធ្នើហាងដែលមានចំនួនទំនិញធ្លាក់ចុះក្រោមចំនួនអប្បបរមានៃប្លង់តាំង ជាមួយការណែនាំទីតាំងឃ្លាំងស្តុកប្រភព។'
                  : 'Store shelves whose on-hand quantity has dropped below minimum planogram facings, with suggested source racks.'}
              </p>
            </div>
            <button
              onClick={exportBelowMinReport}
              disabled={exporting}
              className="mt-4 flex items-center justify-center gap-2 w-full py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all active:scale-95 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {isKh ? 'ទាញយករបាយការណ៍កង្វះខាត (.xlsx)' : 'Export Deficit Report (.xlsx)'}
            </button>
          </div>

          {/* Export 4: Unmapped Products */}
          <div className="p-4 rounded-xl border border-slate-200 hover:border-amber-300 hover:bg-amber-50/20 transition-all group flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 rounded-lg bg-amber-100 text-amber-700">
                  <MapPin className="w-4 h-4" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  {isKh ? 'ទំនិញគ្មានទីតាំង' : 'Orphan Items'}
                </span>
              </div>
              <h4 className="font-bold text-slate-800 text-sm">
                {isKh ? 'ផលិតផលដែលគ្មានប្លង់តាំង' : 'Products Without Planogram'}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                {isKh
                  ? 'ផលិតផលសកម្មដែលមិនទាន់បានចាត់តាំងទីតាំងតាំងបង្ហាញលើធ្នើ សម្រាប់អ្នកគ្រប់គ្រងរៀបចំឡើងវិញ។'
                  : 'Active products currently without any assigned shelf facing. Used by merchandising managers for planogram reset.'}
              </p>
            </div>
            <button
              onClick={exportUnmappedProductsReport}
              disabled={exporting}
              className="mt-4 flex items-center justify-center gap-2 w-full py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all active:scale-95 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {isKh ? 'ទាញយកទំនិញគ្មានប្លង់តាំង (.xlsx)' : 'Export Unmapped (.xlsx)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
