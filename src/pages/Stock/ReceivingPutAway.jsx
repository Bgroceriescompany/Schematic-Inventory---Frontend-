import React, { useState, useEffect } from 'react'
import {
  ScanLine,
  Package,
  Calendar,
  Layers,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Thermometer,
  Sparkles,
  Inbox,
  RefreshCw,
  Search,
  Check,
  MapPin,
  Clock,
  ArrowDownToLine,
  Building2,
  ShieldCheck
} from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import { receivingAPI, productAPI, locationAPI } from '../../api/stockApi'

export default function ReceivingPutAway() {
  const { lang } = useLanguage()
  const isKh = lang === 'kh' || lang === 'km'

  const [activeTab, setActiveTab] = useState('receive') // 'receive' | 'staging'
  const [products, setProducts] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [productQuery, setProductQuery] = useState('')

  // Form fields for Receiving into Staging
  const [qty, setQty] = useState(10)
  const [batchNo, setBatchNo] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [refDoc, setRefDoc] = useState('')
  const [reason, setReason] = useState('Purchase Order Delivery')
  const [submitting, setSubmitting] = useState(false)
  const [receiveSuccess, setReceiveSuccess] = useState(null)
  const [receiveError, setReceiveError] = useState(null)

  // Staging Inventory & Put-Away suggestions
  const [stagingItems, setStagingItems] = useState([])
  const [loadingStaging, setLoadingStaging] = useState(false)
  const [selectedStagingItem, setSelectedStagingItem] = useState(null)
  const [suggestions, setSuggestions] = useState(null)
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [puttingAway, setPuttingAway] = useState(false)
  const [putAwaySuccess, setPutAwaySuccess] = useState(null)
  const [putAwayError, setPutAwayError] = useState(null)

  // Load products for quick search
  useEffect(() => {
    async function load() {
      try {
        setLoadingProducts(true)
        const res = await productAPI.getAll()
        setProducts(res?.data || res || [])
      } catch (err) {
        console.error('Failed to load products:', err)
      } finally {
        setLoadingProducts(false)
      }
    }
    load()
  }, [])

  // Auto-generate refDoc and batch
  useEffect(() => {
    if (!refDoc) {
      setRefDoc('PO-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.floor(Math.random() * 899 + 100))
    }
    if (!batchNo) {
      setBatchNo('BAT-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.floor(Math.random() * 89 + 10))
    }
  }, [])

  // Fetch staging inventory
  const fetchStagingInventory = async () => {
    try {
      setLoadingStaging(true)
      const res = await receivingAPI.getStagingInventory()
      const items = res?.data || []
      setStagingItems(items)
      if (items.length > 0 && !selectedStagingItem) {
        handleSelectStagingItem(items[0])
      }
    } catch (err) {
      console.error('Failed to fetch staging inventory:', err)
    } finally {
      setLoadingStaging(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'staging') {
      fetchStagingInventory()
    }
  }, [activeTab])

  // Select item in staging and fetch suggestions
  const handleSelectStagingItem = async (item) => {
    setSelectedStagingItem(item)
    setPutAwaySuccess(null)
    setPutAwayError(null)
    try {
      setLoadingSuggestions(true)
      const res = await receivingAPI.getPutAwaySuggestions(item.productId, item.batchNo)
      if (res?.success) {
        setSuggestions(res.data)
      } else {
        setSuggestions(res)
      }
    } catch (err) {
      console.error('Failed to get put-away suggestions:', err)
      setSuggestions(null)
    } finally {
      setLoadingSuggestions(false)
    }
  }

  // Submit Receive into Staging
  const handleReceive = async (e) => {
    e.preventDefault()
    if (!selectedProduct) {
      setReceiveError(isKh ? 'សូមស្វែងរក និងជ្រើសរើសផលិតផលដើម្បីទទួល' : 'Please search and select a product to receive')
      return
    }
    if (!qty || qty <= 0) {
      setReceiveError(isKh ? 'បរិមាណត្រូវតែធំជាង ០' : 'Quantity must be greater than 0')
      return
    }

    try {
      setSubmitting(true)
      setReceiveError(null)
      setReceiveSuccess(null)

      const payload = {
        productId: selectedProduct.id,
        qty: parseInt(qty, 10),
        batchNo: batchNo || 'DEFAULT-BATCH',
        expiryDate: expiryDate || null,
        refDoc: refDoc || 'RCV-STAGE-' + Date.now(),
        reason: reason || 'Goods receipt into staging',
        userId: 'Receiver Tom',
      }

      const res = await receivingAPI.receiveIntoStaging(payload)
      setReceiveSuccess({
        product: isKh && selectedProduct.nameKm ? selectedProduct.nameKm : selectedProduct.nameEn,
        qty,
        batchNo: payload.batchNo,
        stagingLocation: 'RECEIVING-STAGE (BG01-SR-RCV-A-B01-A)',
      })

      // Reset form slightly
      setQty(10)
      setBatchNo('BAT-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.floor(Math.random() * 89 + 10))
    } catch (err) {
      console.error('Receiving failed:', err)
      setReceiveError(err?.message || (isKh ? 'បរាជ័យក្នុងការទទួលទំនិញចូលកន្លែងត្រៀម' : 'Failed to receive stock into staging'))
    } finally {
      setSubmitting(false)
    }
  }

  // Execute Put-Away into suggested location
  const handleConfirmPutAway = async (slot) => {
    if (!selectedStagingItem || !slot) return

    try {
      setPuttingAway(true)
      setPutAwayError(null)
      setPutAwaySuccess(null)

      const payload = {
        productId: selectedStagingItem.productId,
        fromLocationId: selectedStagingItem.locationId,
        toLocationId: slot.locationId,
        qty: selectedStagingItem.qty,
        batchNo: selectedStagingItem.batchNo,
        refDoc: 'PUTAWAY-' + Date.now(),
        reason: `Put-away into matching ${slot.temperatureClass} rack ${slot.code}`,
        userId: 'Warehouse Operator',
      }

      await receivingAPI.confirmPutAway(payload)
      setPutAwaySuccess({
        product: selectedStagingItem.productName,
        qty: selectedStagingItem.qty,
        destLocation: slot.canonicalCode || slot.code,
      })

      // Refresh staging inventory
      fetchStagingInventory()
      setSuggestions(null)
      setSelectedStagingItem(null)
    } catch (err) {
      console.error('Put-away failed:', err)
      setPutAwayError(err?.message || (isKh ? 'បរាជ័យក្នុងការរៀបចំទុកទំនិញ' : 'Failed to complete put-away'))
    } finally {
      setPuttingAway(false)
    }
  }

  // Filtered products for search
  const filteredProducts = productQuery.trim()
    ? products.filter(
        (p) =>
          p.nameEn?.toLowerCase().includes(productQuery.toLowerCase()) ||
          p.nameKm?.includes(productQuery) ||
          p.sku?.toLowerCase().includes(productQuery.toLowerCase()) ||
          p.barcode?.includes(productQuery)
      ).slice(0, 8)
    : products.slice(0, 8)

  return (
    <div className="space-y-6">
      {/* Top Banner & Mode Switcher */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-2xl shadow-xl border border-indigo-800/40">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
              {isKh ? 'ដំណាក់កាលទី ៤ • លំហូរការងារ' : 'Phase 4 Workflow'}
            </span>
            <span className="text-xs text-slate-400">
              {isKh ? 'លំហូរចូលឃ្លាំង ២ ជំហាន' : 'Two-Step Inbound Flow'}
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <ArrowDownToLine className="w-6 h-6 text-indigo-400" />
            {isKh ? 'ការទទួលទំនិញ & ការរៀបចំទុកឆ្លាតវៃ' : 'Receiving & Smart Put-Away'}
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            {isKh
              ? 'ទទួលទំនិញចូលទីតាំងត្រៀម BG01-SR-RCV-A-B01-A រួចប្រព័ន្ធនឹងស្វែងរកធ្នើឃ្លាំងដែលត្រូវគ្នាតាមសីតុណ្ហភាព និងទីតាំងជិតបំផុត។'
              : 'Receive goods into staging location BG01-SR-RCV-A-B01-A, then let heuristic matching route stock to temperature-compatible racks.'}
          </p>
        </div>

        {/* Tab Toggle */}
        <div className="flex items-center bg-slate-800/80 p-1.5 rounded-xl border border-slate-700">
          <button
            onClick={() => setActiveTab('receive')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === 'receive'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <ScanLine className="w-4 h-4" />
            {isKh ? '១. ស្កេន & ទទួលទំនិញ' : '1. Scan & Receive'}
          </button>
          <button
            onClick={() => setActiveTab('staging')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === 'staging'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <Layers className="w-4 h-4" />
            {isKh ? '២. ការណែនាំរៀបចំទុក' : '2. Put-Away Suggestions'}
            {stagingItems.length > 0 && (
              <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center">
                {stagingItems.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: RECEIVE INTO STAGING */}
      {activeTab === 'receive' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Form (8 cols) */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-4">
              <ScanLine className="w-5 h-5 text-indigo-600" />
              {isKh ? 'ទម្រង់ទទួលទំនិញចូលស្តុក' : 'Goods Inward Receipt Form'}
            </h3>

            {receiveSuccess && (
              <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 flex-shrink-0" />
                <div className="text-sm">
                  <div className="font-bold">
                    {isKh ? 'បានទទួលចូលកន្លែងត្រៀមដោយជោគជ័យ!' : 'Successfully Received into Staging!'}
                  </div>
                  <div className="mt-0.5 text-emerald-700">
                    {isKh
                      ? `បានទទួលចំនួន ${receiveSuccess.qty} ឯកតា នៃទំនិញ ${receiveSuccess.product} (បាច់: ${receiveSuccess.batchNo}) ចូលទីតាំងត្រៀម: `
                      : `Received ${receiveSuccess.qty} units of ${receiveSuccess.product} (Batch: ${receiveSuccess.batchNo}) into staging location: `}
                    <code className="font-mono bg-emerald-100 px-1 py-0.5 rounded">{receiveSuccess.stagingLocation}</code>.
                  </div>
                  <button
                    onClick={() => setActiveTab('staging')}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900 bg-emerald-200/80 px-3 py-1 rounded-lg hover:bg-emerald-300 transition-colors"
                  >
                    {isKh ? 'បន្តទៅការរៀបចំទុក' : 'Proceed to Put-Away'} <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {receiveError && (
              <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
                <span className="text-sm">{receiveError}</span>
              </div>
            )}

            <form onSubmit={handleReceive} className="space-y-5">
              {/* Product Search & Selection */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  {isKh ? 'ស្កេនបាកូដ ឬស្វែងរកទំនិញ *' : 'Scan Barcode or Search Product *'}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    placeholder={isKh ? 'ស្វែងរកតាម SKU, បាកូដ ឬឈ្មោះផលិតផល...' : 'Search by SKU, barcode, or product name...'}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* Search result pills */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 max-h-48 overflow-y-auto">
                  {filteredProducts.map((p) => {
                    const isSelected = selectedProduct?.id === p.id
                    const displayName = isKh && p.nameKm ? p.nameKm : p.nameEn
                    return (
                      <div
                        key={p.id}
                        onClick={() => {
                          setSelectedProduct(p)
                          setProductQuery(displayName)
                        }}
                        className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between ${
                          isSelected
                            ? 'bg-indigo-50 border-indigo-500 text-indigo-900 font-semibold'
                            : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <div className="truncate mr-2">
                          <div className="font-bold flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/80 font-mono text-[10px] text-slate-700">
                              SKU {p.sku}
                            </span>
                            <span className="truncate">{displayName}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {isKh ? 'សីតុណ្ហភាព:' : 'Temp:'} <span className="font-semibold">{p.temperatureClass || 'AMBIENT'}</span>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-indigo-600 flex-shrink-0" />}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Selected Product Card Preview */}
              {selectedProduct && (
                <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {isKh && selectedProduct.nameKm ? selectedProduct.nameKm : selectedProduct.nameEn}
                      </div>
                      <div className="text-xs text-slate-500">
                        SKU: <span className="font-mono font-semibold">{selectedProduct.sku}</span> • Barcode: {selectedProduct.barcode || 'N/A'} • {isKh ? 'សីតុណ្ហភាព:' : 'Temp:'} <span className="font-semibold text-indigo-700">{selectedProduct.temperatureClass || 'AMBIENT'}</span>
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-200/70 text-indigo-800">
                    {isKh ? 'បានជ្រើសរើស' : 'Selected'}
                  </span>
                </div>
              )}

              {/* Quantity & Batch & Expiry Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    {isKh ? 'ចំនួនទទួល *' : 'Received Quantity *'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    {isKh ? 'លេខកូដបាច់ / Lot *' : 'Batch / Lot Number *'}
                  </label>
                  <input
                    type="text"
                    value={batchNo}
                    onChange={(e) => setBatchNo(e.target.value)}
                    placeholder="e.g. BAT-2610-01"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    {isKh ? 'ថ្ងៃផុតកំណត់ (FEFO)' : 'Expiry Date (FEFO)'}
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Ref Doc & Staging Target info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    {isKh ? 'ឯកសារយោង (PO / វិក្កយបត្រ)' : 'Reference Document (PO / Invoice)'}
                  </label>
                  <input
                    type="text"
                    value={refDoc}
                    onChange={(e) => setRefDoc(e.target.value)}
                    placeholder="e.g. PO-20261015-001"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    {isKh ? 'ទីតាំងត្រៀមគោលដៅ' : 'Target Staging Location'}
                  </label>
                  <input
                    type="text"
                    disabled
                    value="RECEIVING-STAGE (BG01-SR-RCV-A-B01-A)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 text-sm font-mono cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Submit button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <ArrowDownToLine className="w-5 h-5" />
                {submitting
                  ? (isKh ? 'កំពុងទទួលទំនិញ...' : 'Receiving Stock...')
                  : (isKh ? 'បញ្ជាក់ការទទួលចូលកន្លែងត្រៀម' : 'Confirm Receipt into Staging')}
              </button>
            </form>
          </div>

          {/* Right Info Card (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-200 rounded-2xl p-5 text-indigo-950">
              <h4 className="font-bold text-sm flex items-center gap-2 mb-2 text-indigo-900">
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
                {isKh ? 'ពិធីការទទួលទំនិញ ២ ជំហាន' : 'Two-Step Inbound Protocol'}
              </h4>
              <p className="text-xs text-indigo-800 leading-relaxed">
                {isKh
                  ? 'យោងតាមវិធានការសុវត្ថិភាពស្តុក ទំនិញពីអ្នកផ្គត់ផ្គង់មិនត្រូវដាក់លើធ្នើអតិថិជនភ្លាមៗឡើយ។'
                  : 'Under retail inventory safety rules, external supplier shipments are never placed straight into customer aisles.'}
              </p>
              <ul className="mt-3 space-y-2 text-xs text-indigo-900">
                <li className="flex items-start gap-2">
                  <div className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold mt-0.5">1</div>
                  <span>
                    <strong>{isKh ? 'ត្រៀម & សវនកម្ម:' : 'Stage & Audit:'}</strong>{' '}
                    {isKh ? 'ទំនិញត្រូវបានស្កេនចូលកន្លែងត្រៀមជាមួយបាច់ និងកាលបរិច្ឆេទផុតកំណត់។' : 'Inbound goods are scanned into staging with batch lots and expiry dates.'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <div className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold mt-0.5">2</div>
                  <span>
                    <strong>{isKh ? 'រៀបចំទុកឆ្លាតវៃ:' : 'Smart Put-Away:'}</strong>{' '}
                    {isKh ? 'ប្រព័ន្ធណែនាំជួរធ្នើឃ្លាំងដែលត្រូវគ្នានឹងសីតុណ្ហភាព និងទីតាំងជិតបំផុត។' : 'System suggests the ideal warehouse bay matching temperature class & proximity.'}
                  </span>
                </li>
              </ul>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h4 className="font-bold text-sm text-slate-800 mb-2 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-600" />
                {isKh ? 'ស្ថានភាពកន្លែងត្រៀមបច្ចុប្បន្ន' : 'Current Staging Status'}
              </h4>
              <p className="text-xs text-slate-500 mb-3">
                {isKh
                  ? 'ទំនិញកំពុងរង់ចាំការរៀបចំទុកចូលទៅក្នុងធ្នើឃ្លាំងស្តុក។'
                  : 'Items currently in receiving dock waiting to be put away into warehouse racks.'}
              </p>
              <button
                onClick={() => setActiveTab('staging')}
                className="w-full py-2.5 px-3 rounded-xl border border-indigo-300 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100/60 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Layers className="w-4 h-4" />
                {isKh ? 'មើលបញ្ជីត្រៀម & ការណែនាំទីតាំង' : 'View Staging Queue & Suggest Slots'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STAGING INVENTORY & SMART PUT-AWAY */}
      {activeTab === 'staging' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Staging Queue (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Inbox className="w-5 h-5 text-indigo-600" />
                  {isKh ? 'ជួរទំនិញនៅកន្លែងត្រៀម' : 'Staging Area Queue'}
                </h3>
                <button
                  onClick={fetchStagingInventory}
                  disabled={loadingStaging}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors"
                  title={isKh ? 'ផ្ទុកទិន្នន័យឡើងវិញ' : 'Refresh staging inventory'}
                >
                  <RefreshCw className={`w-4 h-4 ${loadingStaging ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {loadingStaging && (
                <div className="py-8 text-center text-xs text-slate-500 animate-pulse">
                  {isKh ? 'កំពុងទាញទិន្នន័យស្តុកត្រៀម...' : 'Loading staging inventory...'}
                </div>
              )}

              {!loadingStaging && stagingItems.length === 0 && (
                <div className="py-12 text-center text-slate-400">
                  <Inbox className="w-10 h-10 mx-auto mb-2 opacity-50" />
                  <p className="text-sm font-semibold">{isKh ? 'កន្លែងត្រៀមគឺទទេ' : 'Staging area is empty'}</p>
                  <p className="text-xs mt-1">
                    {isKh
                      ? 'គ្រប់ទំនិញដែលបានទទួលត្រូវបានរៀបចំទុកចូលធ្នើឃ្លាំងអស់ហើយ។'
                      : 'All received goods have been put away into warehouse racks.'}
                  </p>
                  <button
                    onClick={() => setActiveTab('receive')}
                    className="mt-3 px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg text-xs font-bold hover:bg-indigo-100"
                  >
                    {isKh ? 'ទទួលទំនិញថ្មី' : 'Receive New Goods'}
                  </button>
                </div>
              )}

              <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                {stagingItems.map((item) => {
                  const isSelected = selectedStagingItem?.id === item.id
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelectStagingItem(item)}
                      className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-indigo-50 border-indigo-500 shadow-sm'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="font-bold text-slate-900">{item.productName}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            SKU: <span className="font-mono font-semibold">{item.productSku}</span> • {isKh ? 'បាច់:' : 'Batch:'} {item.batchNo || 'N/A'}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-indigo-100 text-indigo-800">
                          {item.qty} {isKh ? 'ឯកតា' : 'units'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-600">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          {isKh ? 'ផុតកំណត់:' : 'Exp:'} {item.expiryDate || 'N/A'}
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {item.locationCode}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Put-Away Suggestions (7 cols) */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-500" />
                  {isKh ? 'ធ្នើឃ្លាំងស្តុកគោលដៅដែលត្រូវបានណែនាំ' : 'Recommended Stock-Room Destination Racks'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isKh
                    ? `ចម្រាញ់តាមសីតុណ្ហភាពត្រូវគ្នា (${suggestions?.temperatureClass || 'AMBIENT'}) និងពិន្ទុចំណុះ។`
                    : `Filtered by matching temperature class (${suggestions?.temperatureClass || 'AMBIENT'}) and capacity score.`}
                </p>
              </div>
            </div>

            {putAwaySuccess && (
              <div className="mb-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                <div className="text-sm">
                  <strong>{isKh ? 'ការរៀបចំទុកបានបញ្ចប់!' : 'Put-Away Completed!'}</strong>{' '}
                  {isKh
                    ? `បានផ្ទេរ ${putAwaySuccess.qty} ឯកតា នៃ ${putAwaySuccess.product} ចូលទៅកាន់ `
                    : `Transferred ${putAwaySuccess.qty} units of ${putAwaySuccess.product} into `}
                  <code className="font-mono bg-emerald-100 px-1 py-0.5 rounded font-bold">{putAwaySuccess.destLocation}</code>.
                </div>
              </div>
            )}

            {putAwayError && (
              <div className="mb-4 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
                <span className="text-sm">{putAwayError}</span>
              </div>
            )}

            {loadingSuggestions && (
              <div className="py-12 text-center text-xs text-slate-500 animate-pulse">
                {isKh ? 'កំពុងវាយតម្លៃប្លង់ឃ្លាំង និងភាពត្រូវគ្នានៃសីតុណ្ហភាព...' : 'Evaluating warehouse layout and temperature compatibility...'}
              </div>
            )}

            {!loadingSuggestions && !suggestions && (
              <div className="py-12 text-center text-slate-400">
                <p className="text-sm">
                  {isKh
                    ? 'សូមជ្រើសរើសទំនិញពីជួរត្រៀមដើម្បីមើលធ្នើដែលបានណែនាំ។'
                    : 'Select an item from the staging queue to view suggested racks.'}
                </p>
              </div>
            )}

            {!loadingSuggestions && suggestions && (
              <div className="space-y-3">
                {/* Product summary header */}
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-800">{suggestions.productName}</div>
                    <div className="text-[11px] text-slate-500">
                      {isKh ? 'ចំនួនត្រៀម:' : 'Staging Qty:'}{' '}
                      <span className="font-bold text-indigo-700">{suggestions.stagingQty} {isKh ? 'ឯកតា' : 'units'}</span> •{' '}
                      {isKh ? 'សីតុណ្ហភាពតម្រូវ:' : 'Temperature Required:'}{' '}
                      <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">{suggestions.temperatureClass}</span>
                    </div>
                  </div>
                </div>

                {/* Suggestions list */}
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {suggestions.suggestions?.map((slot, idx) => {
                    const isTopRank = idx === 0
                    return (
                      <div
                        key={slot.locationId}
                        className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ${
                          isTopRank
                            ? 'border-indigo-400 bg-gradient-to-r from-indigo-50/50 to-white shadow-sm ring-1 ring-indigo-400/30'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm text-slate-900">
                              {slot.canonicalCode || slot.code}
                            </span>
                            {slot.linked && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                {isKh ? 'ធ្នើភ្ជាប់ចម្បង' : 'Primary Linked Rack'}
                              </span>
                            )}
                            {slot.currentStockQty === 0 && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                {isKh ? 'ទីតាំងទំនេរ' : 'Empty Slot'}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                              {slot.temperatureClass}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-1">
                            {slot.staffGuideName || `${slot.aisle || ''} Bay ${slot.bay || ''} Shelf ${slot.shelf || ''}`} • {isKh ? 'ស្តុកបច្ចុប្បន្ន:' : 'Current Stock:'} <strong className="text-slate-700">{slot.currentStockQty} {isKh ? 'ឯកតា' : 'units'}</strong>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                          <div className="text-right">
                            <span className="text-xs font-bold text-emerald-700 block">
                              {slot.matchScore}% {isKh ? 'ភាពត្រូវគ្នា' : 'Match'}
                            </span>
                          </div>

                          <button
                            onClick={() => handleConfirmPutAway(slot)}
                            disabled={puttingAway}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 disabled:opacity-50 flex items-center gap-1.5 ${
                              isTopRank
                                ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                : 'bg-slate-800 hover:bg-slate-900 text-white'
                            }`}
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                            {isKh ? 'រៀបចំទុកនៅទីនេះ' : 'Put Away Here'}
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
