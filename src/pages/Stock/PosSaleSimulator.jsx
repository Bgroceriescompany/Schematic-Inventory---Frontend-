import { requestDeleteConfirmation } from '../../utils/confirmDelete';
import React, { useState, useEffect } from 'react'
import {
  ShoppingCart,
  Route,
  Zap,
  Repeat,
  Package,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  MapPin,
  Footprints,
  Calendar,
  Layers,
  Sparkles,
  Download
} from 'lucide-react'
import * as XLSX from 'xlsx'
import { useLanguage } from '../../context/LanguageContext'
import { saleAPI, productAPI } from '../../api/stockApi'

export default function PosSaleSimulator() {
  const { lang } = useLanguage()
  const isKh = lang === 'kh' || lang === 'km'

  const [products, setProducts] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(false)

  // Order details
  const [refDoc, setRefDoc] = useState('')
  const [orderSource, setOrderSource] = useState('POS') // POS, WEB, APP
  const [orderItems, setOrderItems] = useState([])

  // Product selector state
  const [selectedProductId, setSelectedProductId] = useState('')
  const [selectedQty, setSelectedQty] = useState(1)

  // Submission & Results
  const [submitting, setSubmitting] = useState(false)
  const [saleResult, setSaleResult] = useState(null)
  const [errorMessage, setErrorMessage] = useState(null)

  // Auto-generate refDoc
  const generateNewRefDoc = () => {
    const id = 'POS-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.floor(Math.random() * 8999 + 1000)
    setRefDoc(id)
    setSaleResult(null)
    setErrorMessage(null)
  }

  useEffect(() => {
    generateNewRefDoc()
    loadProducts()
  }, [])

  const loadProducts = async () => {
    try {
      setLoadingProducts(true)
      const res = await productAPI.getAll()
      const list = res?.data || res || []
      setProducts(list)
      if (list.length > 0) {
        setSelectedProductId(list[0].id)
        // Add 2 default items to show off simulation immediately
        setOrderItems([
          { productId: list[0].id, productName: list[0].nameEn, sku: list[0].sku, qty: 2 },
          list.length > 1 ? { productId: list[1].id, productName: list[1].nameEn, sku: list[1].sku, qty: 1 } : null
        ].filter(Boolean))
      }
    } catch (err) {
      console.error('Failed to load products for sale simulator:', err)
    } finally {
      setLoadingProducts(false)
    }
  }

  const handleAddItem = () => {
    if (!selectedProductId || selectedQty <= 0) return
    const prod = products.find((p) => p.id === selectedProductId)
    if (!prod) return

    const existingIndex = orderItems.findIndex((i) => i.productId === selectedProductId)
    if (existingIndex >= 0) {
      const updated = [...orderItems]
      updated[existingIndex].qty += parseInt(selectedQty, 10)
      setOrderItems(updated)
    } else {
      setOrderItems([
        ...orderItems,
        {
          productId: prod.id,
          productName: prod.nameEn,
          sku: prod.sku,
          qty: parseInt(selectedQty, 10),
        },
      ])
    }
  }

  const handleRemoveItem = async (index) => {
    if (!(await requestDeleteConfirmation("Remove this product from the order?"))) return;

    setOrderItems(orderItems.filter((_, i) => i !== index))
  }

  const handleProcessSale = async () => {
    if (orderItems.length === 0) {
      setErrorMessage(isKh ? 'សូមបន្ថែមផលិតផលយ៉ាងហោចណាស់មួយមុខទៅក្នុងការបញ្ជាទិញ។' : 'Please add at least one product to the order.')
      return
    }

    try {
      setSubmitting(true)
      setErrorMessage(null)

      const payload = {
        refDoc: refDoc.trim(),
        orderSource,
        operatorId: 'POS-Cashier-04',
        items: orderItems.map((i) => ({ productId: i.productId, qty: i.qty })),
      }

      const res = await saleAPI.processSale(payload)
      if (res?.success) {
        setSaleResult(res.data)
      } else {
        setSaleResult(res)
      }
    } catch (err) {
      console.error('Sale simulation failed:', err)
      setErrorMessage(err?.message || (isKh ? 'ការកាត់ស្តុកការលក់បានបរាជ័យ' : 'Sale deduction failed'))
    } finally {
      setSubmitting(false)
    }
  }

  // Export pick list to Excel
  const handleExportPickList = () => {
    if (!saleResult || !saleResult.pickList) return
    const rows = saleResult.pickList.map((p, idx) => ({
      'Pick Step': idx + 1,
      'Walking Sequence': p.walkingSequence,
      Zone: p.zone,
      'Location Code': p.locationCode,
      'Canonical Code': p.canonicalCode || 'N/A',
      'Staff Guide': p.staffGuideName || 'N/A',
      'Product SKU': p.sku,
      'Product Name': p.productName,
      'Temp Class': p.temperatureClass || 'AMBIENT',
      'Batch / Lot': p.batchNo || 'N/A',
      'Expiry Date (FEFO)': p.expiryDate || 'N/A',
      'Pick Quantity': p.pickQty,
    }))

    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Walking Path Pick List')
    XLSX.writeFile(wb, `BGroceries_PickList_${saleResult.refDoc}_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-2xl shadow-xl border border-indigo-800/40">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/30 text-emerald-200 border border-emerald-400/30">
              {isKh ? 'ប្រព័ន្ធបញ្ជាទិញ POS & វេបសាយ' : 'POS & Web Order API'}
            </span>
            <span className="text-xs text-slate-400">POST /api/stock/sale</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-emerald-400" />
            {isKh ? 'កម្មវិធីត្រាប់តាមការលក់ POS & ការបញ្ជាទិញវេបសាយ' : 'POS & Web Order Sale Simulator'}
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            {isKh
              ? 'ត្រាប់តាមការលក់ជាមួយភាពមិនប្រែប្រួលតឹងរ៉ឹង (Idempotency) តាម ref_doc ការកាត់ស្តុក FEFO លើធ្នើ និងបញ្ជីរើសទំនិញតាមផ្លូវដើរ។'
              : 'Simulate sale orders with strict idempotency by ref_doc, FEFO shelf deductions, and walking-sequence pick lists.'}
          </p>
        </div>

        <button
          onClick={generateNewRefDoc}
          className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-all border border-slate-700"
        >
          <Repeat className="w-3.5 h-3.5" />
          {isKh ? 'បង្កើតឯកសារយោងថ្មី' : 'Generate New Ref Doc'}
        </button>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2 text-sm font-semibold">
          <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
          {errorMessage}
        </div>
      )}

      {/* Main Grid: Order Builder (5 cols) & Pick List Results (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Order Builder Form */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Package className="w-5 h-5 text-indigo-600" />
              {isKh ? 'កំណត់រចនាសម្ព័ន្ធការបញ្ជាទិញ' : 'Order Payload Config'}
            </h3>
            <span className="text-xs font-mono font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
              {orderSource}
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                {isKh ? 'ឯកសារយោង (សោ Idempotency) *' : 'Reference Document (Idempotency Key) *'}
              </label>
              <input
                type="text"
                value={refDoc}
                onChange={(e) => setRefDoc(e.target.value)}
                required
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-mono font-bold text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                {isKh
                  ? 'ការផ្ញើ ref_doc ដដែលជាការសាកល្បង Idempotency: មិនកាត់ស្តុកស្ទួនឡើយ!'
                  : 'Replaying the same ref_doc tests idempotency: no double deductions!'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                {isKh ? 'ប្រភពនៃការបញ្ជាទិញ' : 'Order Origin Channel'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {['POS', 'WEB', 'MOBILE_APP'].map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setOrderSource(src)}
                    className={`py-2 rounded-xl text-xs font-bold transition-all border ${
                      orderSource === src
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {src}
                  </button>
                ))}
              </div>
            </div>

            {/* Add product selector */}
            <div className="pt-2 border-t border-slate-100">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                {isKh ? 'បន្ថែមទំនិញទៅក្នុងកន្ត្រក' : 'Add Items to Order'}
              </label>
              <div className="flex gap-2">
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {products.map((p) => {
                    const name = isKh && p.nameKm ? p.nameKm : p.nameEn
                    return (
                      <option key={p.id} value={p.id}>
                        {p.sku} - {name} ({p.temperatureClass || 'AMBIENT'})
                      </option>
                    )
                  })}
                </select>

                <input
                  type="number"
                  min="1"
                  max="50"
                  value={selectedQty}
                  onChange={(e) => setSelectedQty(e.target.value)}
                  className="w-16 px-2 py-2 rounded-xl border border-slate-300 text-xs text-center font-bold text-slate-800"
                />

                <button
                  type="button"
                  onClick={handleAddItem}
                  className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors"
                  title={isKh ? 'បន្ថែមទំនិញ' : 'Add product to order'}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Current cart items list */}
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {orderItems.map((item, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div className="truncate mr-2">
                    <div className="font-bold text-slate-900 truncate">{item.productName}</div>
                    <div className="text-[10px] text-slate-500 font-mono">SKU: {item.sku}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-lg text-xs">
                      {item.qty} {isKh ? 'ឯកតា' : 'units'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="text-slate-400 hover:text-rose-600 p-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Execute Sale Button */}
            <button
              onClick={handleProcessSale}
              disabled={submitting || orderItems.length === 0}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Zap className="w-4 h-4" />
              {submitting
                ? (isKh ? 'កំពុងដំណើរការកាត់ស្តុក...' : 'Executing POST /api/stock/sale...')
                : (isKh ? 'ដំណើរការកាត់ស្តុកការលក់' : 'Execute Sale Deduction')}
            </button>
          </div>
        </div>

        {/* Pick List & Walking Path (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Route className="w-5 h-5 text-indigo-600" />
                {isKh ? 'បញ្ជីរើសទំនិញតាមផ្លូវដើរ' : 'Walking Path Pick List'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isKh
                  ? 'រៀបចំដោយស្វ័យប្រវត្តតាមលំដាប់ផ្លូវដើរ ដើម្បីឱ្យអ្នករើសដើរតែមួយជុំជាប់គ្នាក្នុងហាង។'
                  : 'Automatically sorted by walking sequence so pickers walk a single continuous loop.'}
              </p>
            </div>

            {saleResult && (
              <button
                onClick={handleExportPickList}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                {isKh ? 'ទាញយក' : 'Export'}
              </button>
            )}
          </div>

          {!saleResult && (
            <div className="py-16 text-center text-slate-400">
              <Footprints className="w-12 h-12 mx-auto mb-3 opacity-30 text-indigo-500" />
              <p className="text-sm font-bold text-slate-700">{isKh ? 'រង់ចាំការដំណើរការលក់' : 'Awaiting Sale Execution'}</p>
              <p className="text-xs text-slate-400 mt-1">
                {isKh
                  ? 'ចុច "ដំណើរការកាត់ស្តុកការលក់" ដើម្បីសាកល្បងការកាត់ស្តុក និងបង្កើតផ្លូវដើររើសទំនិញ។'
                  : 'Click "Execute Sale Deduction" to test stock deduction and walking route generation.'}
              </p>
            </div>
          )}

          {saleResult && (
            <div className="space-y-4">
              {/* Idempotency status badge */}
              <div
                className={`p-4 rounded-xl border flex items-center justify-between ${
                  saleResult.idempotentReplay
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                }`}
              >
                <div className="flex items-center gap-3">
                  {saleResult.idempotentReplay ? (
                    <Repeat className="w-6 h-6 text-amber-600 flex-shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 flex-shrink-0" />
                  )}
                  <div>
                    <div className="font-bold text-sm">
                      {saleResult.idempotentReplay
                        ? (isKh ? 'បានផ្ទៀងផ្ទាត់ Idempotency (គ្មានការកាត់ស្តុកស្ទួន)' : 'Idempotent Replay Verified (No Double Deduction)')
                        : (isKh ? 'ការលក់ត្រូវបានដំណើរការ & ស្តុកត្រូវបានកាត់' : 'Sale Processed & Stock Deducted')}
                    </div>
                    <div className="text-xs opacity-80 mt-0.5 font-mono">
                      Ref Doc: <strong>{saleResult.refDoc}</strong> • {isKh ? 'ចំនួនរើសសរុប:' : 'Total Pick Qty:'} {saleResult.totalQty} {isKh ? 'ឯកតា' : 'units'} {isKh ? 'លើ' : 'across'} {saleResult.pickList?.length} {isKh ? 'ទីតាំង' : 'locations'}
                    </div>
                  </div>
                </div>

                <span
                  className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider ${
                    saleResult.idempotentReplay
                      ? 'bg-amber-200 text-amber-900'
                      : 'bg-emerald-200 text-emerald-900'
                  }`}
                >
                  {saleResult.idempotentReplay
                    ? (isKh ? 'ការស្នើសុំដដែល' : 'Cached Replay')
                    : (isKh ? 'ការលក់ថ្មី' : 'New Sale')}
                </span>
              </div>

              {/* Walking path route visualizer */}
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {saleResult.pickList?.map((pick, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-slate-200 hover:border-indigo-300 bg-white transition-all flex items-start gap-3 relative overflow-hidden"
                  >
                    {/* Step number badge */}
                    <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-xs flex-shrink-0 shadow-sm">
                      #{idx + 1}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-900 text-sm">
                          {pick.canonicalCode || pick.locationCode}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-indigo-100 text-indigo-800">
                          {isKh ? `រើស ${pick.pickQty} ឯកតា` : `Pick ${pick.pickQty} units`}
                        </span>
                      </div>

                      <div className="text-xs font-bold text-slate-800 mt-1">
                        {pick.productName} <span className="font-mono text-slate-500 font-normal">({pick.sku})</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-2">
                        <span className="flex items-center gap-1 font-semibold text-indigo-700">
                          <Footprints className="w-3 h-3 text-indigo-500" />
                          {isKh ? `លំដាប់ #${pick.walkingSequence}` : `Seq #${pick.walkingSequence}`}
                        </span>
                        <span>{isKh ? 'តំបន់:' : 'Zone:'} <strong>{pick.zone}</strong></span>
                        {pick.aisle && <span>{isKh ? 'ផ្លូវដើរ:' : 'Aisle:'} <strong>{pick.aisle}</strong></span>}
                        {pick.bay && <span>{isKh ? 'ជួរ:' : 'Bay:'} <strong>{pick.bay}</strong></span>}
                        {pick.shelf && <span>{isKh ? 'ថ្នាក់:' : 'Shelf:'} <strong>{pick.shelf}</strong></span>}
                        {pick.batchNo && (
                          <span className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-slate-700">
                            {isKh ? 'បាច់:' : 'Batch:'} {pick.batchNo}
                          </span>
                        )}
                        {pick.expiryDate && (
                          <span className="text-amber-700 font-semibold">
                            {isKh ? 'ផុតកំណត់:' : 'Exp:'} {pick.expiryDate}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
