import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../../context/LanguageContext'
import { useTheme } from '../../../context/ThemeContext'
import {
  adminProductAPI,
  adminUnitAPI,
  receivingAPI,
} from '../../../api/api'
import { nextAverageCost } from './stockStore'
import { Field, TextInput, SelectInput, PrimaryButton, GhostButton, Pill } from './stockUI'
import { CameraBarcodeScannerModal } from '../../../components/CameraBarcodeScannerModal'
import './ReceiveProductsCreate.css'

// Full-page Stock Receive form (opened by "Create" on the Receive Products
// list). General Information card on top, Product card below, serial-number
// popup per line, and a save confirmation styled like a print preview.

const ORANGE = '#FF9900'

const RECEIVE_OUTLETS = [
  { value: 'Koh Norea', en: 'Koh Norea', kh: 'កោះនរា (Koh Norea)' },
  { value: '271 Warehouse', en: '271 Warehouse', kh: 'ឃ្លាំង 271 (271 Warehouse)' },
]

const RECEIVE_LOCATIONS = [
  { value: 'Main Store Location Code', en: 'Main Store Location Code', kh: 'កូដទីតាំងហាងធំ (Main Store Location Code)' },
  { value: 'Stock Room', en: 'Stock Room', kh: 'បន្ទប់ស្តុក (Stock Room)' },
  { value: 'Warehouse', en: 'Warehouse', kh: 'ឃ្លាំង (Warehouse)' },
]

const RECEIVE_TYPES = ['Purchase Order', 'Return', 'Donation', 'Transfer In', 'Other']
const NOTE_OPTIONS = [
  { value: '', en: '—', kh: '—' },
  { value: 'receive-transfer', en: 'Receive transfer from other outlet', kh: 'ទទួលផ្ទេរពីហាងផ្សេងទៀត' },
  { value: 'goods-receipt', en: 'Goods receipt from supplier', kh: 'ទទួលទំនិញពីអ្នកផ្គត់ផ្គង់' },
  { value: 'customer-return', en: 'Customer return', kh: 'អតិថិជនត្រឡប់មកវិញ' },
]

export const getBaseBarcode = (line) => {
  if (!line) return 'ITEM-001'
  const bc = line.barCode || line.raw?.barCode || line.raw?.barcode
  if (bc && bc !== '—' && String(bc).trim()) return String(bc).trim()
  const code = line.code || line.raw?.code
  if (code && String(code).trim()) return String(code).trim()
  return line.productId ? `PRD-${line.productId}` : 'ITEM-001'
}

export const generateBarcodesForQty = (line, qty, mode = 'product') => {
  const count = Math.max(0, Math.floor(Number(qty) || 0))
  if (count <= 0) return []
  const base = getBaseBarcode(line)
  const hasRealBarcode = Boolean(line.barCode && line.barCode !== '—' && String(line.barCode).trim())

  const results = []
  for (let idx = 0; idx < count; idx++) {
    if (mode === 'product') {
      if (hasRealBarcode) {
        // Manufacturer barcode is printed on each unit in store
        results.push({ serial: base, qty: 1 })
      } else {
        // Code with sequential unit number suffix
        const suffix = String(idx + 1).padStart(count >= 100 ? 3 : 2, '0')
        results.push({ serial: `${base}-${suffix}`, qty: 1 })
      }
    } else if (mode === 'sequential') {
      const suffix = String(idx + 1).padStart(count >= 100 ? 3 : 2, '0')
      results.push({ serial: `${base}-${suffix}`, qty: 1 })
    } else if (mode === 'sn') {
      const yr = new Date().getFullYear()
      const seq = String(1000 + idx + 1).padStart(5, '0')
      results.push({ serial: `SN-${yr}${seq}`, qty: 1 })
    } else {
      results.push({ serial: base, qty: 1 })
    }
  }
  return results
}

export const ReceiveProductsCreate = ({ products, onPosted, onClose }) => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const t = (en, kh) => (lang === 'en' ? en : kh)

  /* ---------- general information ---------- */
  const [liveProducts, setLiveProducts] = useState(Array.isArray(products) ? products : [])
  const [units, setUnits] = useState([])

  const [code] = useState(() => `GRN-${crypto.randomUUID()}`)
  const [outlet, setOutlet] = useState(RECEIVE_OUTLETS[0].value)
  const [location, setLocation] = useState(RECEIVE_LOCATIONS[0].value)
  const [receiveType, setReceiveType] = useState('Purchase Order')
  const [receiveDate, setReceiveDate] = useState(new Date().toISOString().slice(0, 10))
  const [noteType, setNoteType] = useState('')
  const [noteText, setNoteText] = useState('')

  /* ---------- product lines ---------- */
  const [lines, setLines] = useState([])
  const [productQuery, setProductQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const searchBoxRef = useRef(null)
  const [productSearchScannerOpen, setProductSearchScannerOpen] = useState(false)
  const saveGuard = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [postedDoc, setPostedDoc] = useState(null) // set after save → print-preview message
  // index of the line whose serial popup is open (-1 = closed)
  const [serialIdx, setSerialIdx] = useState(-1)

  useEffect(() => {
    let cancelled = false

    adminUnitAPI.getAll()
      .then((res) => {
        if (cancelled) return
        const data = res?.data || res
        if (Array.isArray(data)) setUnits(data)
      })
      .catch(() => {})

    adminProductAPI.getAll()
      .then((res) => {
        if (cancelled) return
        const data = res?.data || res
        if (Array.isArray(data) && data.length > 0) setLiveProducts(data)
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSearchFocused(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const productName = (p) => {
    if (!p) return ''
    if (typeof p.name === 'object' && p.name !== null) {
      return String(lang === 'kh' ? (p.name.kh || p.name.en) : (p.name.en || p.name.kh)) || `#${p.id}`
    }
    if (lang === 'kh' && p.nameKh) return String(p.nameKh)
    return String(p.name || p.nameEn || p.nameKh || p.description || `#${p.id}`)
  }
  // show the unit the way it was created — description first (e.g. "Kilogram (kg)")
  const uomLabel = (u) => u?.description || u?.code || ''
  const uomValue = (u) => u?.code || u?.description || String(u?.id ?? '')

  /* ---------- product search & add ---------- */
  const allProductsList = liveProducts.length > 0 ? liveProducts : (Array.isArray(products) ? products : [])
  const matches = (() => {
    const q = productQuery.trim().toLowerCase()
    if (!q) {
      return allProductsList.slice(0, 40)
    }
    return allProductsList.filter((p) => {
      const codeStr = String(p.code || p.sku || '').toLowerCase()
      const barCodeStr = String(p.barCode || p.barcode || '').toLowerCase()
      const nameEnStr = String(typeof p.name === 'object' ? (p.name?.en || '') : (p.name || '')).toLowerCase()
      const nameKhStr = String(p.nameKh || (typeof p.name === 'object' ? (p.name?.kh || '') : '') || '').toLowerCase()
      const descStr = String(p.description || '').toLowerCase()
      return codeStr.includes(q) || barCodeStr.includes(q) || nameEnStr.includes(q) || nameKhStr.includes(q) || descStr.includes(q)
    }).slice(0, 40)
  })()

  const addProduct = (p) => {
    if (!p) return
    if (lines.some((l) => String(l.productId) === String(p.id))) {
      setError(t('Product is already added.', 'ផលិតផលបានបន្ថែមរួចហើយ។'))
      return
    }
    setError(null)
    const std = Number(p.standardCost)
    const avg = Number(p.averageCost)
    const validCost = !isNaN(std) && p.standardCost != null ? std.toFixed(2) : (!isNaN(avg) && p.averageCost != null ? avg.toFixed(2) : '0.00')
    setLines([...lines, {
      productId: p.id,
      code: p.code || p.sku || (p.id ? `PRD-${p.id}` : ''),
      barCode: p.barCode || p.barcode || '—',
      name: productName(p),
      imageUrl: (typeof p.imageUrl === 'string' && !p.imageUrl.startsWith('blob:')) ? p.imageUrl : '',
      onHand: Number(p.onHand ?? p.stockQty) || 0,
      qty: '',
      cost: validCost,
      uom: p.uom || p.unit || 'Unit',
      averageCost: p.averageCost,
      availableStock: p.availableStock,
      raw: p,
      serials: [],
    }])
    setProductQuery('')
    setSearchFocused(false)
  }

  const handleProductBarcodeScanned = (scannedCode) => {
    const raw = String(scannedCode || '').trim()
    if (!raw) return
    const target = raw.toLowerCase()
    const matched = allProductsList.find((p) => {
      const b = String(p.barCode || p.barcode || '').trim().toLowerCase()
      const c = String(p.code || p.sku || '').trim().toLowerCase()
      return b === target || c === target || String(p.id) === target
    })
    if (matched) {
      addProduct(matched)
      setProductSearchScannerOpen(false)
    } else {
      setProductQuery(raw)
      setProductSearchScannerOpen(false)
      setSearchFocused(true)
    }
  }

  const patchLine = (i, patch) =>
    setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  const removeLine = (i) => setLines(lines.filter((_, j) => j !== i))

  const lineTotal = (l) => (Number(l.qty) || 0) * (Number(l.cost) || 0)
  const grandTotal = lines.reduce((s, l) => s + lineTotal(l), 0)

  /* ---------- QTY & Barcode Handlers ---------- */
  const handleQtyEnter = (index, line) => {
    let numericQty = Number(line.qty)
    if (!Number.isSafeInteger(numericQty) || numericQty <= 0) {
      setError('Enter a positive whole quantity before generating barcodes.'); return;
    }
    if (!numericQty || numericQty <= 0) {
      numericQty = 1
    }

    const currentSerials = Array.isArray(line.serials) ? line.serials : []
    let normalized = currentSerials.map((s) => (typeof s === 'string' ? { serial: s, qty: 1 } : { serial: s?.serial || '', qty: 1 }))

    // If empty or length doesn't match numericQty or any slot is empty, auto-generate!
    if (normalized.length !== numericQty || normalized.some((s) => !s.serial)) {
      normalized = generateBarcodesForQty({ ...line, qty: numericQty }, numericQty, 'product')
    }

    patchLine(index, { qty: numericQty, serials: normalized })
    setSerialIdx(index)
  }

  const handleQuickAutoFill = (index, line) => {
    const numericQty = Math.max(1, Math.floor(Number(line.qty) || 1))
    const normalized = generateBarcodesForQty({ ...line, qty: numericQty }, numericQty, 'product')
    patchLine(index, { qty: numericQty, serials: normalized })
  }

  const handleStepQty = (index, line, delta) => {
    const current = Math.max(0, Math.floor(Number(line.qty) || 0))
    const next = Math.max(0, current + delta)
    let updatedSerials = line.serials || []
    if (updatedSerials.length > 0) {
      if (next === 0) {
        updatedSerials = []
      } else if (next > updatedSerials.length) {
        const extra = generateBarcodesForQty({ ...line, qty: next }, next, 'product')
        updatedSerials = [...updatedSerials, ...extra.slice(updatedSerials.length)]
      } else {
        updatedSerials = updatedSerials.slice(0, next)
      }
    }
    patchLine(index, {
      qty: next === 0 ? '' : next,
      serials: updatedSerials,
    })
  }

  /* ---------- save (post to backend, then confirm) ---------- */
  const save = async () => {
    if (saveGuard.current || postedDoc) return
    if (!lines.length) {
      setError(t('Add at least one product.', 'សូមបន្ថែមផលិតផលយ៉ាងតិចមួយ។'))
      return
    }
    const badQty = lines.find((l) => (!Number.isSafeInteger(Number(l.qty)) || Number(l.qty) <= 0))
    if (badQty) {
      setError(t(`Quantity required for ${badQty.name}.`, `ត្រូវការបរិមាណសម្រាប់ ${badQty.name}។`))
      return
    }
    saveGuard.current = true
    setSaving(true)
    setError(null)

    const posted = []
    const fails = []

    const totalCost = Math.round(lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.cost) || 0), 0) * 100) / 100

    try {
      const result = await receivingAPI.receiveBatchIntoStaging(lines.map(l => ({
        productId: String(l.productId), qty: Number(l.qty),
        refDoc: code, reason: noteText || 'Goods received into staging',
        expiryDate: l.raw?.expiryDate || null,
      })));
      if (result?.success === false || !Array.isArray(result?.data)) throw new Error(result?.message || 'Receipt was not confirmed');
    } catch (err) {
      setError(err.message || 'Receipt failed. Stock was not confirmed. Retry with the same receipt code.');
      saveGuard.current = false;
      setSaving(false);
      return;
    }


    for (const l of lines) {
      posted.push({ ...l, qty: Number(l.qty), cost: Number(l.cost) || 0 })
    }

    try {
      const key = 'bg_serial_information_records_v1';
      const records = JSON.parse(localStorage.getItem(key) || '[]');
      for (const line of posted) {
        const labels = line.serials?.length ? line.serials : generateBarcodesForQty(line, line.qty, 'product');
        labels.forEach((entry, i) => records.push({ id: code + '-' + line.productId + '-' + i,
          productId: line.productId, productCode: line.code, productName: line.name,
          serial: typeof entry === 'string' ? entry : entry.serial,
          barcode: line.barCode && line.barCode !== '—' ? line.barCode : getBaseBarcode(line),
          qty: 1, status: 'Available', receivedDate: receiveDate, receiveCode: code }));
      }
      localStorage.setItem(key, JSON.stringify(records));
    } catch (err) { console.warn('Could not save local barcode labels', err); }
    saveGuard.current = false
    setSaving(false)
    window.dispatchEvent(new CustomEvent('products_updated'))
    window.dispatchEvent(new CustomEvent('stock_locations_updated'))
    if (!posted.length && fails.length) {
      setError(t('Nothing was saved.', 'មិនមានអ្វីបានរក្សាទុកទេ។'))
      return
    }

    onPosted({
      code,
      date: receiveDate,
      supplier: '',
      totalCost,
      receiveType,
      reference: '',
      receivedBy: outlet,
      status: 'Received',
      outlet,
      location: 'RECEIVING-STAGE',
      plannedLocation: location,
      noteType: NOTE_OPTIONS.find((n) => n.value === noteType)?.[lang] || '',
      note: noteText,
      lines: posted.map((l) => ({
        productId: l.productId, name: l.name, qty: l.qty, unitCost: l.cost,
        serials: l.serials, before: Number(l.raw.onHand) || 0, after: (Number(l.raw.onHand) || 0) + l.qty,
      })),
    })
    setPostedDoc({ fails, totalCost })
  }

  return (<>
    <fieldset disabled={saving || !!postedDoc} className="space-y-5 min-w-0">
      {/* ---------- general information ---------- */}
      <section className={`rounded-2xl border shadow-sm ${
        isDark ? 'border-slate-800 bg-[#162232]' : 'border-slate-200 bg-white'
      }`}>
        <h2 className={`border-b px-5 py-4 text-sm font-extrabold uppercase tracking-wide ${
          isDark ? 'border-slate-800 text-white' : 'border-slate-200 text-slate-900'
        }`}>
          {t('General Information', 'ព័ត៌មានទូទៅ')}
        </h2>
        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t('Outlet', 'ហាង')} required>
            <SelectInput value={outlet} onChange={e => setOutlet(e.target.value)}>
              {RECEIVE_OUTLETS.map(o => <option key={o.value} value={o.value}>{o[lang] || o.en}</option>)}
            </SelectInput>
          </Field>
          <Field label={t('Receive Type', 'ប្រភេទនៃការទទួល')}>
            <SelectInput value={receiveType} onChange={(e) => setReceiveType(e.target.value)}>
              {RECEIVE_TYPES.map((rt) => <option key={rt} value={rt}>{rt}</option>)}
            </SelectInput>
          </Field>

          <Field label={t('Receive Date', 'កាលបរិច្ឆេទទទួល')} required>
            <TextInput type="date" value={receiveDate} onChange={(e) => setReceiveDate(e.target.value)} />
          </Field>

          <Field label={t('Planned storage area', 'ទីតាំងរក្សាទុក')}>
            <SelectInput value={location} onChange={e => setLocation(e.target.value)}>
              {RECEIVE_LOCATIONS.map(l => <option key={l.value} value={l.value}>{l[lang] || l.en}</option>)}
            </SelectInput>
          </Field>
          <p className="text-sm text-slate-500">Stock is received into RECEIVING-STAGE. Use Put Away or Custom Route to move it to a storage location.</p>
          <Field label={t('Note Detail', 'ពណ៌នាចំណាំ')}>
              <TextInput value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={t('Details…', 'លម្អិត…')} />
            </Field>
        </div>
      </section>

      <button type="button" onClick={() => setProductSearchScannerOpen(true)} className="rounded-xl border px-4 py-2">Scan product barcode</button>
      {/* ---------- product side ---------- */}
      <section className={`overflow-hidden rounded-2xl border shadow-sm ${
        isDark ? 'border-slate-800 bg-[#162232]' : 'border-slate-200 bg-white'
      }`}>
        <div className={`flex items-center justify-between border-b px-5 py-4 ${
          isDark ? 'border-slate-800' : 'border-slate-200'
        }`}>
          <h2 className={`text-sm font-extrabold uppercase tracking-wide ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}>
            {t('Product', 'ផលិតផល')}
          </h2>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold border ${
            isDark ? 'bg-slate-800/80 border-slate-700/60 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
          }`}>
            {t('Store Catalog', 'កាតាឡុក')}: <span className="text-[#77BC1F] font-mono font-bold">{allProductsList.length}</span> {t('products available', 'ផលិតផល')}
          </span>
        </div>

        {/* product search — only products not yet added appear */}
        <div ref={searchBoxRef} className={`relative border-b p-4 ${
          isDark ? 'border-slate-800' : 'border-slate-200'
        }`}>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"></span>
            <input
              type="text"
              value={productQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setProductQuery(e.target.value)
                setSearchFocused(true)
              }}
              onKeyDown={(e) => { if (e.key === 'Enter' && matches.length) addProduct(matches[0]) }}
              placeholder={t('Search product by code / barcode / description…', 'ស្វែងរកផលិតផលតាមកូដ / បាកូដ / ពណ៌នា…')}
              className={`w-full rounded-lg border py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[#77BC1F] focus:ring-4 focus:ring-[#77BC1F]/10 ${
                isDark
                  ? 'border-slate-700/70 bg-slate-950/60 text-white placeholder:text-slate-500 focus:bg-slate-950'
                  : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:bg-white shadow-sm'
              }`}
            />
          </div>
          {(searchFocused || productQuery.trim()) && matches.length > 0 && (
            <div className={`absolute left-4 right-4 z-30 mt-1 max-h-72 overflow-hidden rounded-xl border shadow-2xl flex flex-col ${
              isDark ? 'border-slate-700 bg-slate-900 shadow-black/80' : 'border-slate-200 bg-white shadow-slate-300/60'
            }`}>
              <div className={`flex items-center justify-between px-4 py-2 text-[11px] font-semibold border-b ${
                isDark ? 'text-slate-400 bg-slate-950 border-slate-800' : 'text-slate-600 bg-slate-50 border-slate-200'
              }`}>
                <span>{productQuery.trim() ? t(`Search Results (${matches.length})`, `លទ្ធផលស្វែងរក (${matches.length})`) : t(`All Catalog Products (${allProductsList.length})`, `ផលិតផលទាំងអស់ក្នុងប្រព័ន្ធ (${allProductsList.length})`)}</span>
                <span className={isDark ? 'text-slate-500' : 'text-slate-400'}>{t('Click item to add', 'ចុចដើម្បីបន្ថែម')}</span>
              </div>
              <ul className={`overflow-y-auto divide-y max-h-60 ${isDark ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
                {matches.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => addProduct(p)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition ${
                        isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {p.imageUrl && !p.imageUrl.startsWith('blob:') && (
                          <img src={p.imageUrl} alt="" className={`h-7 w-7 rounded object-cover border shrink-0 ${isDark ? 'border-slate-700/60' : 'border-slate-200'}`} />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`font-semibold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>{productName(p)}</span>
                            {p.nameKh && typeof p.name !== 'object' && lang !== 'kh' && (
                              <span className={`text-xs truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>({p.nameKh})</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] font-mono mt-0.5">
                            {p.code && (
                              <span className={`px-1.5 py-0.5 rounded text-[10px] ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                                Code: {p.code}
                              </span>
                            )}
                            {(p.barCode || p.barcode) && (
                              <span className={`px-1.5 py-0.5 rounded text-[10px] ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                                Barcode: {p.barCode || p.barcode}
                              </span>
                            )}
                            {p.uom && <span className={isDark ? 'text-slate-500' : 'text-slate-400'}>· {p.uom}</span>}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className={`text-xs font-semibold block ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>{t('on hand', 'ស្តុក')}: {Number(p.onHand) || 0}</span>
                        {p.basePrice != null && <span className={`text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>${Number(p.basePrice).toFixed(2)}</span>}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {error && (
            <p className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-400">{error}</p>
          )}
        </div>

        {/* added-product table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className={`border-b text-xs font-bold uppercase tracking-wide ${
                isDark ? 'border-slate-800 bg-slate-950/60 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}>
                <th className="whitespace-nowrap px-4 py-3">{t('Image', 'រូបភាព')}</th>
                <th className="whitespace-nowrap px-4 py-3">{t('Code / Barcode', 'កូដ / បាកូដ')}</th>
                <th className="whitespace-nowrap px-4 py-3">{t('Description', 'ពណ៌នា')}</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">{t('On Hand', 'មានក្នុងស្តុក')}</th>
                <th className="whitespace-nowrap px-4 py-3">{t('QTY', 'បរិមាណ')}</th>
                <th className="whitespace-nowrap px-4 py-3">{t('Cost', 'ចំណាយ')}</th>
                <th className="whitespace-nowrap px-4 py-3">{t('Serials', 'ស៊ីរីល')}</th>
                <th className="whitespace-nowrap px-4 py-3">{t('UOM', 'ឯកតា')}</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">{t('Total Cost', 'ចំណាយសរុប')}</th>
                <th className="w-16 px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-14 text-center">
                    <span className={`mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full ${
                      isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                    }`}></span>
                    <p className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{t('No products added yet — search above to add.', 'មិនទាន់បានបន្ថែមផលិតផល — ស្វែងរកខាងលើដើម្បីបន្ថែម។')}</p>
                    <p className={`mt-1 text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>{t(`You have ${allProductsList.length} product(s) available in your store catalog.`, `អ្នកមាន ${allProductsList.length} ផលិតផលនៅក្នុងកាតាឡុកហាងរបស់អ្នក។`)}</p>
                  </td>
                </tr>
              ) : (
                lines.map((l, i) => (
                  <tr key={l.productId} className={`border-b transition last:border-0 ${
                    isDark ? 'border-slate-800/60 hover:bg-slate-800/40' : 'border-slate-100 hover:bg-slate-50'
                  }`}>
                    <td className="px-4 py-3">
                      {l.imageUrl
                        ? <img src={l.imageUrl} alt="" className="h-10 w-10 rounded-lg object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                        : <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${isDark ? 'bg-slate-800 text-slate-500' : 'bg-slate-100 text-slate-400'}`}>📦</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-mono text-xs font-semibold text-[#77BC1F]">{l.code || `#${l.productId}`}</p>
                      <p className={`font-mono text-[11px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>{l.barCode || '—'}</p>
                    </td>
                    <td className="px-4 py-3"><span className={isDark ? 'text-slate-200' : 'text-slate-800'}>{l.name}</span></td>
                    <td className="px-4 py-3 text-right"><span className={isDark ? 'text-slate-400' : 'text-slate-500'}>{Number(l.onHand).toFixed(2)}</span></td>
                    <td className="px-4 py-3">
                      <button type="button" aria-label={'Decrease quantity for ' + l.name} onClick={() => handleStepQty(i,l,-1)} className="mr-2">−</button>
                      <input
                        type="number" min="1" step="1" aria-label={'Quantity for ' + l.name}
                        value={l.qty}
                        onChange={(e) => patchLine(i, { qty: e.target.value })}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleQtyEnter(i, l); } }}
                        placeholder="0"
                        className={`w-20 rounded-lg border px-2 py-1.5 text-sm outline-none transition focus:border-[#77BC1F] ${
                          isDark ? 'border-slate-700/70 bg-slate-950/60 text-white' : 'border-slate-200 bg-white text-slate-900 shadow-sm'
                        }`}
                      />
                      <button type="button" aria-label={'Increase quantity for ' + l.name} onClick={() => handleStepQty(i,l,1)} className="ml-2">+</button>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number" min="0" step="0.01"
                        value={l.cost}
                        onChange={(e) => patchLine(i, { cost: e.target.value })}
                        onKeyDown={(e) => {
                          // Enter after typing a cost opens the serial popup
                          if (e.key === 'Enter' && Number(l.cost) > 0) setSerialIdx(i)
                        }}
                        title={t('Type a cost then press Enter to add serials', 'បញ្ចូលចំណាយរួចចុច Enter ដើម្បីបន្ថែមស៊ីរីល')}
                        className={`w-24 rounded-lg border px-2 py-1.5 text-sm outline-none transition focus:border-[#77BC1F] ${
                          isDark ? 'border-slate-700/70 bg-slate-950/60 text-white' : 'border-slate-200 bg-white text-slate-900 shadow-sm'
                        }`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => setSerialIdx(i)} className="inline-flex items-center gap-1.5">
                        <Pill tone={l.serials.length ? 'green' : 'slate'}>
                          {l.serials.length ? `${l.serials.length} ${t('barcodes', 'បារកូដ')}` : t('Add barcodes', 'បារកូដ')}
                        </Pill>
                      </button>
                      <button type="button" onClick={() => handleQuickAutoFill(i,l)} className="ml-2 text-xs text-emerald-500">Auto-fill</button>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-sm">{l.uom || l.raw?.unit || 'UNIT'}</span>
                      <span className="block text-xs text-slate-500">Product base unit</span>
                    </td>
                    <td className="px-4 py-3 text-right"><span className={`font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>${lineTotal(l).toFixed(2)}</span></td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => removeLine(i)} style={{ color: ORANGE }} aria-label={t('Remove', 'ដកចេញ')} title={t('Remove', 'ដកចេញ')}>
                        <TrashIcon />
                      </button>
                    </td>
                  </tr>
                ))
              )}
              {lines.length > 0 && (
                <tr className={isDark ? 'bg-slate-800/30' : 'bg-slate-50'}>
                  <td colSpan={8} className={`px-4 py-3 text-right text-xs font-bold uppercase tracking-wide ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {t('Grand Total', 'សរុបរួម')}
                  </td>
                  <td className="px-4 py-3 text-right"><span className={`font-black ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>${grandTotal.toFixed(2)}</span></td>
                  <td />
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* footer actions */}
        <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 border-t px-5 py-4 ${
          isDark ? 'border-slate-800 bg-slate-900/60 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-600'
        }`}>
          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
            <GhostButton onClick={onClose}>{t('Cancel', 'បោះបង់')}</GhostButton>
            <div className="flex items-center gap-2 text-xs">
              <span>{t('Total Products:', 'ផលិតផលសរុប:')} <strong className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{allProductsList.length}</strong></span>
              <span>•</span>
              <span>{t('Added:', 'បានបន្ថែម:')} <strong className="text-[#77BC1F] font-mono">{lines.length}</strong> {t('items', 'មុខទំនិញ')} ({lines.reduce((sum, l) => sum + (Number(l.qty) || 0), 0)} {t('units', 'ចំនួន')})</span>
            </div>
          </div>
          <PrimaryButton onClick={save} disabled={saving || !!postedDoc || !lines.length}>
            {saving ? t('Saving…', 'កំពុងរក្សាទុក…') : t('Save', 'រក្សាទុក')}
          </PrimaryButton>
        </div>
      </section>

      {productSearchScannerOpen && <CameraBarcodeScannerModal isOpen onClose={() => setProductSearchScannerOpen(false)} onDetected={handleProductBarcodeScanned} title="Scan product barcode" />}
      {/* ---------- serial-number popup ---------- */}
      {serialIdx >= 0 && lines[serialIdx] && (
        <SerialPopup
          line={lines[serialIdx]}
          lang={lang}
          onCancel={() => setSerialIdx(-1)}
          onOk={(serials) => { patchLine(serialIdx, { serials }); setSerialIdx(-1) }}
        />
      )}

    </fieldset>
    {/* ---------- save confirmation — print-preview style ---------- */}
      {postedDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
          <div role="dialog" aria-modal="true" className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/40" onClick={(e) => e.stopPropagation()}>
            {/* fake print-preview sheet */}
            <div className="mx-auto mt-6 w-[85%] rotate-[-1deg] rounded-lg bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-800 shadow-xl">
              <p className="mb-1 text-center text-xs font-black tracking-widest">B&#39;GROCERIES</p>
              <p className="mb-2 text-center text-[10px] text-slate-500">{t('STOCK RECEIVE NOTE', 'បញ្ជាទទួលស្តុក')}</p>
              <div className="border-y border-dashed border-slate-300 py-1.5">
                <p>{t('Code', 'កូដ')}: {code}</p>
                <p>{t('Date', 'កាលបរិច្ឆេទ')}: {receiveDate}</p>
                <p>{t('Receive Type', 'ប្រភេទនៃការទទួល')}: {receiveType}</p>
                {outlet && <p>{t('Outlet', 'ហាង')}: {outlet}</p>}
                <p>{t('Location', 'ទីតាំង')}: RECEIVING-STAGE</p>
              </div>
              <p className="mt-1.5">{t('Items', 'ទំនិញ')}: {lines.length} · {t('Total', 'សរុប')}: ${postedDoc.totalCost.toFixed(2)}</p>
            </div>
            <div className="p-5 text-center">
              <p className="text-base font-extrabold text-white">✓ {t('Document saved successfully', 'ឯកសារបានរក្សាទុកដោយជោគជ័យ')}</p>
              {postedDoc.fails.length > 0 && (
                <p className="mt-1 text-xs font-semibold" style={{ color: ORANGE }}>
                  {t(`${postedDoc.fails.length} line(s) failed`, `${postedDoc.fails.length} ជួរដេកបរាជ័យ`)}
                </p>
              )}
              <PrimaryButton className="mt-4 w-full justify-center" onClick={onClose}>
                {t('Continue', 'បន្ត')}
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

const SerialPopup = ({ line, lang, onCancel, onOk }) => {
  const count = Math.max(0, Math.floor(Number(line.qty) || 0));
  const [items, setItems] = useState(() => {
    const generated = generateBarcodesForQty(line, count, 'product');
    return generated.map((fallback, i) => {
      const saved = line.serials?.[i];
      return saved ? { serial: typeof saved === 'string' ? saved : saved.serial, qty: 1 } : fallback;
    });
  });
  const [scanIndex, setScanIndex] = useState(null);
  const [paste, setPaste] = useState('');
  const t = (en, kh) => lang === 'kh' ? kh : en;
  const patch = (i, value) => setItems(rows => rows.map((row, idx) => idx === i ? { serial: value, qty: 1 } : row));
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Unit barcodes">
    <section className="w-full max-w-3xl max-h-[90vh] overflow-auto rounded-2xl bg-slate-900 p-5 text-white space-y-4">
      <h2 className="text-lg font-bold">{line.name} · {count} {t('unit barcodes', 'បារកូដ')}</h2>
      <p>{t('Each unit keeps the product barcode. Edit or scan a barcode below.', 'កែប្រែ ឬស្កេនបារកូដខាងក្រោម។')}</p>
      <div className="flex flex-wrap gap-2">
        <GhostButton onClick={() => setItems(generateBarcodesForQty(line, count, 'product'))}>Fill product barcode</GhostButton>
        <GhostButton onClick={() => setItems(generateBarcodesForQty(line, count, 'sequential'))}>Sequential</GhostButton>
        <GhostButton onClick={() => setItems(generateBarcodesForQty(line, count, 'sn'))}>Serial numbers</GhostButton>
        <GhostButton onClick={() => setItems(rows => rows.map(() => ({serial: '', qty: 1})))}>Clear</GhostButton>
      </div>
      <div className="flex gap-2"><textarea aria-label="Paste barcodes" value={paste} onChange={e => setPaste(e.target.value)} placeholder="Paste barcodes, one per line" className="flex-1 bg-slate-950 rounded p-2" />
        <GhostButton onClick={() => { const values = paste.split(/[\s,;]+/).filter(Boolean); setItems(rows => rows.map((row,i) => values[i] ? {serial: values[i], qty:1} : row)); }}>Apply pasted</GhostButton></div>
      <div className="max-h-80 overflow-y-auto space-y-2">{items.map((item, i) => <div key={i} className="flex items-center gap-2">
        <span className="w-16">#{i+1}</span><input aria-label={'Unit ' + (i+1) + ' barcode'} value={item.serial} onChange={e => patch(i,e.target.value)} className="min-w-0 flex-1 bg-slate-950 border border-slate-700 rounded p-2" />
        <GhostButton onClick={() => setScanIndex(i)}>Scan</GhostButton>
      </div>)}</div>
      <div className="flex justify-end gap-3"><GhostButton onClick={onCancel}>Cancel</GhostButton><PrimaryButton onClick={() => onOk(items)} disabled={items.some(item => !item.serial.trim())}>OK</PrimaryButton></div>
      {scanIndex !== null && <CameraBarcodeScannerModal isOpen onClose={() => setScanIndex(null)} onDetected={value => {patch(scanIndex, String(value || '').trim()); setScanIndex(null);}} title="Scan unit barcode" />}
    </section>
  </div>;
};

/* ---------- icons ---------- */
const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.5" y2="16.5" />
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

export default ReceiveProductsCreate
