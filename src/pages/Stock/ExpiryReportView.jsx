import React, { useState, useEffect } from 'react'
import {
  Clock,
  AlertTriangle,
  Calendar,
  Download,
  Search,
  Filter,
  RefreshCw,
  Package,
  Layers,
  Thermometer,
  ShieldAlert,
  ArrowUpDown
} from 'lucide-react'
import * as XLSX from 'xlsx'
import { useLanguage } from '../../context/LanguageContext'
import { expiryAPI } from '../../api/stockApi'

export default function ExpiryReportView() {
  const { lang } = useLanguage()
  const isKh = lang === 'kh' || lang === 'km'

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedDays, setSelectedDays] = useState(30)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL') // ALL, EXPIRED, CRITICAL, WARNING, UPCOMING
  const [sortField, setSortField] = useState('daysRemaining')
  const [sortAsc, setSortAsc] = useState(true)
  const [exporting, setExporting] = useState(false)

  const fetchReport = async (days = selectedDays) => {
    try {
      setLoading(true)
      const res = await expiryAPI.getExpiryReport(days)
      setItems(res?.data || [])
    } catch (err) {
      console.error('Failed to load expiry report:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReport(selectedDays)
  }, [selectedDays])

  // Summary counts
  const expiredCount = items.filter((i) => i.daysRemaining < 0).length
  const criticalCount = items.filter((i) => i.daysRemaining >= 0 && i.daysRemaining <= 7).length
  const warningCount = items.filter((i) => i.daysRemaining > 7 && i.daysRemaining <= 14).length
  const upcomingCount = items.filter((i) => i.daysRemaining > 14 && i.daysRemaining <= 30).length
  const totalUnitsAtRisk = items.reduce((sum, i) => sum + (i.qty || 0), 0)

  // Filter items
  const filteredItems = items.filter((item) => {
    const q = searchQuery.toLowerCase().trim()
    const matchQuery =
      !q ||
      item.productName?.toLowerCase().includes(q) ||
      item.sku?.toLowerCase().includes(q) ||
      item.locationCode?.toLowerCase().includes(q) ||
      item.canonicalCode?.toLowerCase().includes(q) ||
      item.batchNo?.toLowerCase().includes(q)

    const matchStatus =
      statusFilter === 'ALL' ||
      item.status === statusFilter ||
      (statusFilter === 'EXPIRED' && item.daysRemaining < 0)

    return matchQuery && matchStatus
  })

  // Sort items
  const sortedItems = [...filteredItems].sort((a, b) => {
    let valA = a[sortField]
    let valB = b[sortField]
    if (typeof valA === 'string') valA = valA.toLowerCase()
    if (typeof valB === 'string') valB = valB.toLowerCase()

    if (valA < valB) return sortAsc ? -1 : 1
    if (valA > valB) return sortAsc ? 1 : -1
    return 0
  })

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(true)
    }
  }

  // Excel Export
  const handleExportExcel = () => {
    try {
      setExporting(true)
      const rows = sortedItems.map((item) => ({
        'Product SKU': item.sku,
        'Product Name': item.productName,
        'Temperature Class': item.temperatureClass || 'AMBIENT',
        'Location Code': item.locationCode,
        'Canonical Code': item.canonicalCode || 'N/A',
        'Staff Guide': item.staffGuideName || 'N/A',
        Area: item.area || 'STORE',
        'Batch / Lot': item.batchNo || 'N/A',
        'Expiry Date': item.expiryDate,
        'Days Remaining': item.daysRemaining,
        Risk: item.status,
        'Quantity (Units)': item.qty,
      }))

      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, `Expiry_${selectedDays}Days`)
      XLSX.writeFile(wb, `BGroceries_FEFO_Expiry_Report_${selectedDays}Days_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } catch (err) {
      alert((isKh ? 'បរាជ័យក្នុងការទាញយកឯកសារ Excel: ' : 'Failed to export Excel file: ') + err.message)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-2xl shadow-xl border border-indigo-800/40">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-500/30 text-violet-200 border border-violet-400/30">
              {isKh ? 'អាទិភាព FEFO • ផុតកំណត់មុនចេញមុន' : 'FEFO Priority Tracking'}
            </span>
            <span className="text-xs text-slate-400">
              {isKh ? 'សវនកម្មកាលបរិច្ឆេទផុតកំណត់ចាស់ជាងគេមុន' : 'Oldest-Expiry-First Audit'}
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Clock className="w-6 h-6 text-violet-400" />
            {isKh ? 'របាយការណ៍ហានិភ័យទំនិញឆាប់ខូច និងជិតផុតកំណត់' : 'Perishable & Expiry Risk Ledger'}
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            {isKh
              ? 'តាមដានកម្រិតសំខាន់ (<=៧ថ្ងៃ, <=១៤ថ្ងៃ, <=៣០ថ្ងៃ) ដើម្បីទប់ស្កាត់ការខូចខាតស្តុកលើទំនិញត្រជាក់ ផលិតផលទឹកដោះគោ និងបន្លែផ្លែឈើ។'
              : 'Monitors critical thresholds (<=7 days, <=14 days, <=30 days) to prevent stock write-offs on chilled, dairy, and produce.'}
          </p>
        </div>

        {/* Days Filter Buttons */}
        <div className="flex items-center gap-2 bg-slate-800/90 p-1.5 rounded-xl border border-slate-700">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              onClick={() => setSelectedDays(d)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                selectedDays === d
                  ? 'bg-violet-600 text-white shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              {isKh ? `≤ ${d} ថ្ងៃ` : `≤ ${d} Days`}
            </button>
          ))}
          <button
            onClick={() => fetchReport(selectedDays)}
            disabled={loading}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-700/50 transition-colors ml-1"
            title={isKh ? 'ផ្ទុកឡើងវិញ' : 'Refresh'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-rose-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-rose-500">
              {isKh ? 'ស្តុកផុតកំណត់ហើយ' : 'Expired Stock'}
            </div>
            <div className="text-2xl font-black text-rose-700 mt-0.5">
              {expiredCount} {isKh ? 'បាច់' : 'batches'}
            </div>
            <div className="text-[11px] text-slate-500">
              {isKh ? 'ត្រូវដកចេញជាបន្ទាន់' : 'Immediate removal needed'}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center font-bold">
            !
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-orange-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-orange-500">
              {isKh ? 'អាសន្ន (≤ ៧ ថ្ងៃ)' : 'Critical (≤ 7 Days)'}
            </div>
            <div className="text-2xl font-black text-orange-700 mt-0.5">
              {criticalCount} {isKh ? 'បាច់' : 'batches'}
            </div>
            <div className="text-[11px] text-slate-500">
              {isKh ? 'រើសមុនសម្រាប់លក់/បំពេញ' : 'Pick first for SALE/REFILL'}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center font-bold">
            7d
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-amber-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-500">
              {isKh ? 'ការព្រមាន (≤ ១៤ ថ្ងៃ)' : 'Warning (≤ 14 Days)'}
            </div>
            <div className="text-2xl font-black text-amber-700 mt-0.5">
              {warningCount} {isKh ? 'បាច់' : 'batches'}
            </div>
            <div className="text-[11px] text-slate-500">
              {isKh ? 'ការដាស់តឿនចរន្តលឿន' : 'High turnover alert'}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center font-bold">
            14d
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-indigo-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-500">
              {isKh ? 'ចំនួនសរុបប្រឈមហានិភ័យ' : 'Total Units At Risk'}
            </div>
            <div className="text-2xl font-black text-indigo-900 mt-0.5">
              {totalUnitsAtRisk} {isKh ? 'ឯកតា' : 'units'}
            </div>
            <div className="text-[11px] text-slate-500">
              {isKh ? `លើចំនួន ${items.length} បាច់` : `Across ${items.length} lots`}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold">
            <Package className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Controls Bar */}
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isKh ? 'ស្វែងរកផលិតផល, SKU, កូដទីតាំង ឬលេខបាច់...' : 'Search product, SKU, location code, or batch...'}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>

          <div className="flex items-center gap-2">
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            >
              <option value="ALL">
                {isKh ? `ស្ថានភាពទាំងអស់ (${items.length})` : `All Statuses (${items.length})`}
              </option>
              <option value="EXPIRED">
                {isKh ? `ផុតកំណត់ (${expiredCount})` : `Expired (${expiredCount})`}
              </option>
              <option value="CRITICAL">
                {isKh ? `អាសន្ន ≤៧ថ្ងៃ (${criticalCount})` : `Critical ≤7d (${criticalCount})`}
              </option>
              <option value="WARNING">
                {isKh ? `ព្រមាន ≤១៤ថ្ងៃ (${warningCount})` : `Warning ≤14d (${warningCount})`}
              </option>
              <option value="UPCOMING">
                {isKh ? `ជិតដល់ ≤៣០ថ្ងៃ (${upcomingCount})` : `Upcoming ≤30d (${upcomingCount})`}
              </option>
            </select>

            {/* Excel Export Button */}
            <button
              onClick={handleExportExcel}
              disabled={exporting || sortedItems.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm active:scale-95 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {isKh ? 'ទាញយក Excel (.xlsx)' : 'Export Excel (.xlsx)'}
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">{isKh ? 'ព័ត៌មានផលិតផល' : 'Product Info'}</th>
                <th className="py-3 px-4">{isKh ? 'ទីតាំង & កូដស្តង់ដារ' : 'Location & Canonical Code'}</th>
                <th className="py-3 px-4">{isKh ? 'តំបន់ / សីតុណ្ហភាព' : 'Area / Temp'}</th>
                <th className="py-3 px-4">{isKh ? 'លេខបាច់' : 'Batch / Lot'}</th>
                <th
                  onClick={() => toggleSort('daysRemaining')}
                  className="py-3 px-4 cursor-pointer hover:text-violet-700 select-none"
                >
                  <div className="flex items-center gap-1">
                    {isKh ? 'ថ្ងៃផុតកំណត់ & ចំនួនថ្ងៃសល់' : 'Expiry & Days Remaining'}
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-4 text-center">{isKh ? 'កម្រិតហានិភ័យ' : 'Risk Level'}</th>
                <th
                  onClick={() => toggleSort('qty')}
                  className="py-3 px-4 text-right cursor-pointer hover:text-violet-700 select-none"
                >
                  <div className="flex items-center justify-end gap-1">
                    {isKh ? 'ចំនួនស្តុកលើដៃ' : 'On-Hand Qty'}
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-violet-500" />
                    {isKh
                      ? 'កំពុងគណនាអាយុកាលធ្នើដែលនៅសល់លើគ្រប់បាច់ស្តុក...'
                      : 'Calculating remaining shelf life across all inventory lots...'}
                  </td>
                </tr>
              ) : sortedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Calendar className="w-10 h-10 mx-auto mb-2 opacity-40 text-violet-500" />
                    <p className="font-semibold text-slate-700">
                      {isKh
                        ? `គ្មានទំនិញផុតកំណត់ក្នុងរយៈពេល ${selectedDays} ថ្ងៃទេ`
                        : `No inventory expiring within ${selectedDays} days`}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {isKh
                        ? 'គ្រប់បាច់ទំនិញទាំងអស់សុទ្ធតែមានអាយុកាលគ្រប់គ្រាន់។'
                        : 'All tracked lots have sufficient shelf life.'}
                    </p>
                  </td>
                </tr>
              ) : (
                sortedItems.map((item, idx) => {
                  let badgeClass = 'bg-slate-100 text-slate-700'
                  let riskLabel = item.status

                  if (item.daysRemaining < 0) {
                    badgeClass = 'bg-rose-100 text-rose-800 border-rose-300 font-black'
                    riskLabel = isKh ? 'ផុតកំណត់ហើយ' : 'EXPIRED'
                  } else if (item.daysRemaining <= 7) {
                    badgeClass = 'bg-orange-100 text-orange-800 border-orange-300 font-bold'
                    riskLabel = isKh ? 'អាសន្ន (≤៧ថ្ងៃ)' : 'CRITICAL (≤7d)'
                  } else if (item.daysRemaining <= 14) {
                    badgeClass = 'bg-amber-100 text-amber-800 border-amber-300 font-bold'
                    riskLabel = isKh ? 'ព្រមាន (≤១៤ថ្ងៃ)' : 'WARNING (≤14d)'
                  } else {
                    badgeClass = 'bg-blue-100 text-blue-800 border-blue-200'
                    riskLabel = isKh ? 'ជិតដល់ (≤៣០ថ្ងៃ)' : 'UPCOMING (≤30d)'
                  }

                  return (
                    <tr key={`${item.productId}-${item.locationId}-${item.batchNo}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{item.productName}</div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          SKU: {item.sku}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-800">{item.locationCode}</div>
                        <div className="text-[10px] text-slate-400 font-mono truncate max-w-[200px]" title={item.canonicalCode}>
                          {item.canonicalCode || 'N/A'}
                        </div>
                        {item.staffGuideName && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{item.staffGuideName}</div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-slate-100 text-slate-700">
                          {item.area || 'STORE'}
                        </span>
                        <div className="text-[11px] font-semibold text-indigo-700 mt-0.5">
                          {item.temperatureClass || 'AMBIENT'}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-mono font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                          {item.batchNo || 'DEFAULT'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{item.expiryDate}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.daysRemaining < 0 ? (
                            <span className="text-rose-600 font-bold">
                              {isKh ? `បានផុតកំណត់ ${Math.abs(item.daysRemaining)} ថ្ងៃមុន` : `Expired ${Math.abs(item.daysRemaining)} days ago`}
                            </span>
                          ) : (
                            <span>{isKh ? `នៅសល់ ${item.daysRemaining} ថ្ងៃ` : `${item.daysRemaining} days left`}</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] border ${badgeClass}`}>
                          {riskLabel}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <span className="font-black text-sm text-slate-900">{item.qty}</span>
                        <span className="text-[10px] text-slate-400 ml-1">{isKh ? 'ឯកតា' : 'units'}</span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
