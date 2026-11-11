import { requestDeleteConfirmation } from '../../utils/confirmDelete';
import { outletStockProducts } from '../../utils/outletStock';
import { loadAllLocationStock } from '../../utils/productLocationStock';
import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../../context/LanguageContext'
import { useTheme } from '../../../context/ThemeContext'
import { adminProductAPI, adminUnitAPI, adminIssueDocAPI, adminAdjustmentDocAPI, adminStockDocAPI, outletAPI, stockAPI, adminLocationCodeAPI } from '../../../api/api'
import { LOCATIONS } from './stockStore'
import { Field, TextInput, SelectInput, PrimaryButton, GhostButton, Pill } from './stockUI'
import './TransactionDocCreate.css'

const ORANGE = 'var(--accent)'

const FALLBACK_OUTLETS = [
  { code: 'OUT-001', description: 'Koh Norea', name: 'Koh Norea', secondLanguage: 'កោះនរា (Koh Norea)' },
  { code: 'OUT-002', description: '271 Warehouse', name: '271 Warehouse', secondLanguage: 'ឃ្លាំង 271 (271 Warehouse)' },
]

// Full-page Stock document form (opened by "Create" on the Issue Products /
// Adjustment Products / Request Transfer lists). Layout mirrors
// ReceiveProductsCreate: General Information card on top, Product card below
// with live search and a line table, then a save confirmation styled like a
// print preview.

const CONFIG = {
  'issue-products': {
    kind: 'issue',
    codePrefix: 'GI',
    types: ['Internal Use', 'Write-off', 'Sample', 'Damaged Goods', 'Other'],
    typeLabel: { en: 'Issue Type', kh: 'ប្រភេទនៃការដកចេញ' },
    byLabel: { en: 'Issued By', kh: 'អ្នកដកចេញ' },
    dateLabel: { en: 'Issue Date', kh: 'កាលបរិច្ឆេទដកចេញ' },
    sheetTitle: { en: 'STOCK ISSUE NOTE', kh: 'បញ្ជាដកស្តុក' },
    noteOptions: [
      { value: '', en: '—', kh: '—' },
      { value: 'internal-use', en: 'Internal use', kh: 'ប្រើប្រាស់ខាងក្នុង' },
      { value: 'write-off', en: 'Write-off', kh: 'កំណាត់ចោល' },
      { value: 'sample', en: 'Sample for customer', kh: 'គំរូអតិថិជន' },
      { value: 'damaged', en: 'Damaged goods', kh: 'ទំនិញខូច' },
    ],
  },
  'adjustment-products': {
    kind: 'adjust',
    codePrefix: 'ADJ',
    types: ['Stock Count', 'Breakage', 'Theft / Loss', 'Correction', 'Other'],
    typeLabel: { en: 'Adjustment Type', kh: 'ប្រភេទនៃការកែតម្រូវ' },
    byLabel: { en: 'Adjusted By', kh: 'អ្នកកែតម្រូវ' },
    dateLabel: { en: 'Adjustment Date', kh: 'កាលបរិច្ឆេទកែតម្រូវ' },
    sheetTitle: { en: 'STOCK ADJUSTMENT NOTE', kh: 'បញ្ជាកែតម្រូវស្តុក' },
    noteOptions: [
      { value: '', en: '—', kh: '—' },
      { value: 'stock-count', en: 'Physical stock count', kh: 'រាប់ស្តុកជាក់ស្តែង' },
      { value: 'breakage', en: 'Breakage', kh: 'ការខូចខាត' },
      { value: 'theft-loss', en: 'Theft or loss', kh: 'ការលួចឬបាត់បង់' },
      { value: 'correction', en: 'Data correction', kh: 'កែតម្រូវទិន្នន័យ' },
    ],
  },
}

export const TransactionDocCreate = ({ sectionKey, products, onCreated, onClose }) => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const t = (en, kh) => (lang === 'en' ? en : kh)
  const cfg = CONFIG[sectionKey]

  /* ---------- general information ---------- */
  const [liveProducts, setLiveProducts] = useState(Array.isArray(products) ? products : [])
  const [units, setUnits] = useState([])
  // creating generates a fresh document code (no editing for these documents)
  const [code] = useState(() => `${cfg.codePrefix}-${String(Date.now()).slice(-6)}`)
  const [docType, setDocType] = useState(cfg.types[0] || '')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [reference, setReference] = useState('')
  const [issuedBy, setIssuedBy] = useState('')
  const [outlet, setOutlet] = useState(FALLBACK_OUTLETS[0].description)
  const [outlets, setOutlets] = useState(FALLBACK_OUTLETS)
  const [stockRows, setStockRows] = useState([])
  const [stockLocations, setStockLocations] = useState([])
  const [stockLoading, setStockLoading] = useState(true)
  const [stockError, setStockError] = useState('')
  const [fromLoc, setFromLoc] = useState('main')
  const [toLoc, setToLoc] = useState('branch-a')
  const [noteType, setNoteType] = useState('')
  const [noteText, setNoteText] = useState('')

  /* ---------- product lines ---------- */
  const [lines, setLines] = useState([])
  const [productQuery, setProductQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const searchBoxRef = useRef(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [postedDoc, setPostedDoc] = useState(null) // set after save → print-preview message

  useEffect(() => {
    Promise.all([loadAllLocationStock(params => stockAPI.getOnHand(params)), adminLocationCodeAPI.getAll(), outletAPI.getAll({})])
      .then(([stock, locations, response]) => {
        setStockRows(stock); setStockLocations(Array.isArray(locations?.data) ? locations.data : []);
        if (Array.isArray(response?.data) && response.data.length) { setOutlets(response.data); setOutlet(response.data[0].description || response.data[0].name || response.data[0].code); }
      }).catch(() => setStockError('Could not load outlet stock. Refresh before creating a document.'))
      .finally(() => setStockLoading(false))
    adminUnitAPI.getAll().then((res) => setUnits(Array.isArray(res?.data) ? res.data : [])).catch(() => {})
    adminProductAPI.getAll()
      .then((res) => {
        if (Array.isArray(res?.data) && res.data.length > 0) {
          setLiveProducts(res.data)
        }
      })
      .catch(() => {})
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
    return String(p.name || p.nameKh || p.description || `#${p.id}`)
  }
  // show the unit the way it was created — description first (e.g. "Kilogram (kg)")
  const uomLabel = (u) => u?.description || u?.code || ''
  const uomValue = (u) => u?.code || u?.description || String(u?.id ?? '')
  const isAdjust = cfg.kind === 'adjust'

  /* ---------- product search & add ---------- */
  const selectedOutlet = outlets.find(item => (item.description || item.name || item.code) === outlet)
  const allProductsList = stockLoading || stockError ? [] : outletStockProducts(liveProducts, stockRows, stockLocations, selectedOutlet, outlets)
  const matches = (() => {
    const q = productQuery.trim().toLowerCase()
    if (!q) {
      return allProductsList.slice(0, 40)
    }
    return allProductsList.filter((p) => {
      const codeStr = String(p.code || '').toLowerCase()
      const barCodeStr = String(p.barCode || p.barcode || '').toLowerCase()
      const nameEnStr = String(typeof p.name === 'object' ? (p.name?.en || '') : (p.name || '')).toLowerCase()
      const nameKhStr = String(p.nameKh || (typeof p.name === 'object' ? (p.name?.kh || '') : '') || '').toLowerCase()
      const descStr = String(p.description || '').toLowerCase()
      return codeStr.includes(q) || barCodeStr.includes(q) || nameEnStr.includes(q) || nameKhStr.includes(q) || descStr.includes(q)
    }).slice(0, 40)
  })()

  const addProduct = (p) => {
    if (!p) return
    if (lines.some((l) => l.stockKey === p.stockKey)) {
      setError(t('Product is already added.', 'ផលិតផលបានបន្ថែមរួចហើយ។'))
      return
    }
    setError(null)
    const avg = Number(p.averageCost)
    const std = Number(p.standardCost)
    const validCost = !isNaN(avg) && p.averageCost != null ? avg.toFixed(2) : (!isNaN(std) && p.standardCost != null ? std.toFixed(2) : '0.00')
    setLines([...lines, {
      productId: p.id, stockKey: p.stockKey, locationId: p.locationId, locationCode: p.locationCode, batchNo: p.batchNo,
      code: p.code || (p.id ? `PRD-${p.id}` : ''),
      barCode: p.barCode || p.barcode || '—',
      name: productName(p),
      imageUrl: (typeof p.imageUrl === 'string' && !p.imageUrl.startsWith('blob:')) ? p.imageUrl : '',
      onHand: Number(p.onHand) || 0,
      // adjust pre-fills the counted quantity with the system amount
      qty: isAdjust ? '0' : '1',
      counted: isAdjust ? String(Number(p.onHand) || 0) : '',
      // unit cost defaults to the product's moving average cost or standard cost
      cost: validCost,
      uom: p.uom || p.unit || 'Unit',
      raw: p,
    }])
    setProductQuery('')
    setSearchFocused(false)
  }

  const patchLine = (i, patch) =>
    setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  const removeLine = async (i) => { if (!(await requestDeleteConfirmation("Remove this product line from the document?"))) return; return setLines(lines.filter((_, j) => j !== i)); }

  const lineDiff = (l) => (Number(l.counted) || 0) - (Number(l.onHand) || 0)
  // line cost = qty × unit cost for issues; counted-value change for adjustments
  const lineTotal = (l) => isAdjust
    ? Math.abs(lineDiff(l)) * (Number(l.cost) || 0)
    : (Number(l.qty) || 0) * (Number(l.cost) || 0)
  const grandTotal = lines.reduce((s, l) => s + lineTotal(l), 0)
  const totalItems = lines.reduce((s, l) => s + (isAdjust ? 1 : (Number(l.qty) || 0)), 0)
  const totalDiff = lines.reduce((s, l) => s + (Number(lineDiff(l)) || 0), 0)

  /* ---------- save ---------- */
  const save = async () => {
    if (stockLoading || stockError || saving || postedDoc) return
    if (!lines.length) {
      setError(t('Add at least one product.', 'សូមបន្ថែមផលិតផលយ៉ាងតិចមួយ។'))
      return
    }
    if (cfg.kind === 'transfer-request' && fromLoc === toLoc) {
      setError(t('From and To locations must be different.', 'ទីតាំងចេញនិងទីតាំងទៅត្រូវខុសគ្នា។'))
      return
    }
    const badLine = lines.find((l) => !(isAdjust ? Number.isSafeInteger(Number(l.counted)) && Number(l.counted) >= 0 : Number.isSafeInteger(Number(l.qty)) && Number(l.qty) > 0 && Number(l.qty) <= l.onHand))
    if (badLine) {
      setError(isAdjust
        ? t(`Counted quantity required for ${badLine.name}.`, `ត្រូវការបរិមាណរាប់បានសម្រាប់ ${badLine.name}។`)
        : t(`Quantity required for ${badLine.name}.`, `ត្រូវការបរិមាណសម្រាប់ ${badLine.name}។`))
      return
    }

    const note = NOTE_TEXT(noteType, noteText, lang, cfg)

    // transfer request — workflow-only document, no backend stock movement yet
    if (cfg.kind === 'transfer-request') {
      onCreated({
        kind: cfg.kind,
        code,
        date,
        fromLoc,
        toLoc,
        outlet,
        note,
        lines: lines.map((l) => ({ productId: l.productId, name: l.name, qty: Number(l.qty), uom: l.uom })),
      })
      setPostedDoc({ fails: [], totalItems })
      return
    }

    setSaving(true); setError(null)
    try {
      const response = await stockAPI.postDocumentBatch(lines.map(line => ({
        productId: String(line.productId), locationId: line.locationId, batchNo: line.batchNo,
        newQty: isAdjust ? Number(line.counted) : null, qty: isAdjust ? null : Number(line.qty),
        kind: cfg.kind, expectedQty: line.onHand, refDoc: code, reason: [docType, note].filter(Boolean).join(': '), userId: issuedBy,
      })))
      if (response?.success === false) throw new Error(response.message || 'Stock operation was not confirmed')
      const posted = lines.map(line => ({ ...line, qty: isAdjust ? null : Number(line.qty), counted: isAdjust ? Number(line.counted) : null,
        before: line.onHand, after: isAdjust ? Number(line.counted) : line.onHand - Number(line.qty),
        diff: isAdjust ? Number(line.counted) - line.onHand : -Number(line.qty) }))
      onCreated({ kind: cfg.kind, code, date, type: docType, outlet, reference, issuedBy,
        totalCost: Math.round(grandTotal * 100) / 100, location: [...new Set(lines.map(line => line.locationCode))].join(', '), note, posted })
      setPostedDoc({ fails: [], totalItems })
      window.dispatchEvent(new Event('stock-updated'))
    } catch (err) { setError(err.message || 'Could not save this document.') }
    finally { setSaving(false) }

  }

  return (
    <div className="space-y-5">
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
          {cfg.kind === 'transfer-request' ? (
            <>
              <Field label={t('From Location', 'ទីតាំងចេញ')} required>
                <SelectInput value={fromLoc} onChange={(e) => setFromLoc(e.target.value)}>
                  {LOCATIONS.map((l) => <option key={l.key} value={l.key}>{l[lang]}</option>)}
                </SelectInput>
              </Field>
              <Field label={t('To Location', 'ទីតាំងទៅ')} required>
                <SelectInput value={toLoc} onChange={(e) => setToLoc(e.target.value)}>
                  {LOCATIONS.map((l) => <option key={l.key} value={l.key}>{l[lang]}</option>)}
                </SelectInput>
              </Field>
            </>
          ) : (
            <>
              <Field label={t('Outlet', 'ហាង')} required>
                <SelectInput value={outlet} disabled={saving || !!postedDoc} onChange={(e) => { setOutlet(e.target.value); setLines([]); setProductQuery(''); setError(null); }}>
                  {(outlets.length > 0 ? outlets : FALLBACK_OUTLETS).map((o) => {
                    const val = o.description || o.name || o.code || ''
                    const display = o.code ? `[${o.code}] ${o.description || o.name}` : (o.description || o.name)
                    return <option key={o.id || o.code || val} value={val}>{display}</option>
                  })}
                </SelectInput>
              </Field>
              <Field label={t(cfg.typeLabel.en, cfg.typeLabel.kh)}>
                <SelectInput value={docType} onChange={(e) => setDocType(e.target.value)}>
                  {cfg.types.map((tp) => <option key={tp} value={tp}>{tp}</option>)}
                </SelectInput>
              </Field>
            </>
          )}

          <Field label={t(cfg.dateLabel.en, cfg.dateLabel.kh)} required>
            <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>

          <Field label={t('Reference', 'យោង')}>
            <TextInput value={reference} onChange={(e) => setReference(e.target.value)} placeholder={t('Ref / document no…', 'លេខយោង / ឯកសារ…')} />
          </Field>

          <Field label={t(cfg.byLabel.en, cfg.byLabel.kh)}>
            <TextInput value={issuedBy} onChange={(e) => setIssuedBy(e.target.value)} placeholder={t('Person in charge…', 'អ្នកទទួលបន្ទុក…')} />
          </Field>

          {/* Code — auto generated */}
          <Field label={t('Code', 'កូដ')}>
            <div className="flex items-center gap-2">
              <TextInput value={code} readOnly className="cursor-not-allowed opacity-70" />
              <Pill tone="green">AUTO</Pill>
            </div>
          </Field>

          <Field label={cfg.kind === 'transfer-request'
            ? t('Request Note', 'ចំណាំសំណើ')
            : t(`${cfg.kind === 'issue' ? 'Issue' : 'Adjustment'} Note`, `${cfg.kind === 'issue' ? 'ចំណាំការដកចេញ' : 'ចំណាំការកែតម្រូវ'}`)}>
            <SelectInput value={noteType} onChange={(e) => setNoteType(e.target.value)}>
              {cfg.noteOptions.map((n) => <option key={n.value} value={n.value}>{n[lang]}</option>)}
            </SelectInput>
          </Field>

          {noteType && (
            <Field label={t('Note Detail', 'ពណ៌នាចំណាំ')}>
              <TextInput value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={t('Details…', 'លម្អិត…')} />
            </Field>
          )}
        </div>
      </section>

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
            {outlet}: <span className="text-primary font-mono font-bold">{allProductsList.length}</span> {t('products available', 'ផលិតផល')}
          </span>
        </div>

<p className="px-5 py-3 text-sm" role="status">{stockLoading ? 'Loading outlet stock…' : stockError || (allProductsList.length ? 'Only stock at this outlet is shown by location and batch. Changing outlet clears selected lines.' : 'No available stock is linked to this outlet. Check location assignments or refresh.')}</p>
        {/* product search */}
        <div ref={searchBoxRef} className={`relative border-b p-4 ${
          isDark ? 'border-slate-800' : 'border-slate-200'
        }`}>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 z-10"></span>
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
              style={{ paddingLeft: '40px', paddingRight: productQuery ? '36px' : '16px', height: '42px' }}
              className={`w-full rounded-lg border text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 ${
                isDark
                  ? 'border-slate-700/70 bg-slate-950/60 text-white placeholder:text-slate-500 focus:bg-slate-950'
                  : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:bg-white shadow-sm'
              }`}
            />
            {productQuery && (
              <button
                type="button"
                onClick={() => setProductQuery('')}
                style={{ width: 'auto', padding: '2px 6px' }}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-xs font-bold text-slate-400 hover:text-slate-200"
                title={t('Clear search', 'សម្អាត')}
              >
                ✕
              </button>
            )}
          </div>
          {(searchFocused || productQuery.trim()) && matches.length > 0 && (
            <div className={`absolute left-4 right-4 z-30 mt-1 max-h-72 overflow-hidden rounded-xl border shadow-2xl flex flex-col ${
              isDark ? 'border-slate-700 bg-slate-900 shadow-black/80' : 'border-slate-200 bg-white shadow-slate-300/60'
            }`}>
              <div className={`flex items-center justify-between px-4 py-2 text-[11px] font-semibold border-b ${
                isDark ? 'text-slate-400 bg-slate-950 border-slate-800' : 'text-slate-600 bg-slate-50 border-slate-200'
              }`}>
                <span>{productQuery.trim() ? t(`Search Results (${matches.length})`, `លទ្ធផលស្វែងរក (${matches.length})`) : t(`Available stock at ${outlet} (${allProductsList.length} batches)`, `ផលិតផលទាំងអស់ក្នុងប្រព័ន្ធ (${allProductsList.length})`)}</span>
                <span className={isDark ? 'text-slate-500' : 'text-slate-400'}>{t('Click item to add', 'ចុចដើម្បីបន្ថែម')}</span>
              </div>
              <ul className={`overflow-y-auto divide-y max-h-60 ${isDark ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
                {matches.map((p) => (
                  <li key={p.stockKey}>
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
                          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 mt-0.5">
                            {p.code && <span className={`px-1.5 py-0.5 rounded ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>Code: {p.code}</span>}
                            {(p.barCode || p.barcode) && <span className={`px-1.5 py-0.5 rounded ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>Barcode: {p.barCode || p.barcode}</span>}
                            <span>{p.locationCode} · {p.batchNo || 'No batch'}</span>{p.uom && <span className={isDark ? 'text-slate-500' : 'text-slate-400'}>· {p.uom}</span>}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xs font-semibold text-primary block">{t('on hand', 'ស្តុក')}: {Number(p.onHand) || 0}</span>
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
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className={`border-b text-xs font-bold uppercase tracking-wide ${
                isDark ? 'border-slate-800 bg-slate-800/40 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}>
                <th className="whitespace-nowrap px-4 py-3">{t('Image', 'រូបភាព')}</th>
                <th className="whitespace-nowrap px-4 py-3">{t('Code / Barcode', 'កូដ / បាកូដ')}</th>
                <th className="whitespace-nowrap px-4 py-3">{t('Description', 'ពណ៌នា')}</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">{t('On Hand', 'មានក្នុងស្តុក')}</th>
                {isAdjust ? (
                  <>
                    <th className="whitespace-nowrap px-4 py-3">{t('Counted Qty', 'បរិមាណរាប់បាន')}</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">{t('Diff', 'ភាពខុសគ្នា')}</th>
                  </>
                ) : (
                  <>
                    <th className="whitespace-nowrap px-4 py-3">{t('QTY', 'បរិមាណ')}</th>
                    <th className="whitespace-nowrap px-4 py-3">{t('Cost', 'ចំណាយ')}</th>
                    <th className="whitespace-nowrap px-4 py-3">{t('UOM', 'ឯកតា')}</th>
                  </>
                )}
                <th className="w-16 px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 ? (
                <tr>
                  <td colSpan={isAdjust ? 6 : 7} className="px-4 py-14 text-center">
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
                    isDark ? 'border-slate-800/60 hover:bg-slate-800/40' : 'border-slate-100 hover:bg-slate-50/80'
                  }`}>
                    <td className="px-4 py-3">
                      {l.imageUrl
                        ? <img src={l.imageUrl} alt="" className={`h-10 w-10 rounded-lg object-cover border ${isDark ? 'border-slate-800' : 'border-slate-200'}`} onError={(e) => { e.currentTarget.style.display = 'none' }} />
                        : <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${isDark ? 'bg-slate-800 text-slate-600' : 'bg-slate-100 text-slate-400'}`}>📦</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-mono text-xs font-semibold text-primary">{l.code || `#${l.productId}`}</p>
                      <p className={`font-mono text-[11px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>{l.barCode || '—'}</p>
                    </td>
                    <td className="px-4 py-3"><span className={`font-medium ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{l.name}</span></td>
                    <td className="px-4 py-3 text-right"><span className={isDark ? 'text-slate-400' : 'text-slate-600'}>{Number(l.onHand).toFixed(2)}</span></td>
                    {isAdjust ? (
                      <>
                        <td className="px-4 py-3">
                          <input
                            type="number" min="0"
                            value={l.counted}
                            onChange={(e) => patchLine(i, { counted: e.target.value })}
                            placeholder="0"
                            style={{ width: '104px', padding: '6px 10px' }}
                            className={`rounded-lg border text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 ${
                              isDark
                                ? 'border-slate-700/70 bg-slate-950/60 text-white'
                                : 'border-slate-200 bg-white text-slate-900 shadow-sm'
                            }`}
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Pill tone={lineDiff(l) >= 0 ? 'green' : 'red'}>
                            {lineDiff(l) >= 0 ? `+${lineDiff(l)}` : lineDiff(l)}
                          </Pill>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-3">
                          <input
                            type="number" min="0"
                            value={l.qty}
                            onChange={(e) => patchLine(i, { qty: e.target.value })}
                            placeholder="0"
                            style={{ width: '104px', padding: '6px 10px' }}
                            className={`rounded-lg border text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 ${
                              isDark
                                ? 'border-slate-700/70 bg-slate-950/60 text-white'
                                : 'border-slate-200 bg-white text-slate-900 shadow-sm'
                            }`}
                          />
                        </td>
                        <td className="px-4 py-3">
                          {/* defaults to the product's average cost, editable like Receive */}
                          <input
                            type="number" min="0" step="0.01"
                            value={l.cost}
                            onChange={(e) => patchLine(i, { cost: e.target.value })}
                            title={t('Unit cost (defaults to average cost)', 'ចំណាយ/ឯកតា (លំនាំដើមជាចំណាយមធ្យម)')}
                            style={{ width: '104px', padding: '6px 10px' }}
                            className={`rounded-lg border text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 ${
                              isDark
                                ? 'border-slate-700/70 bg-slate-950/60 text-white'
                                : 'border-slate-200 bg-white text-slate-900 shadow-sm'
                            }`}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={l.uom}
                            onChange={(e) => patchLine(i, { uom: e.target.value })}
                            style={{ width: '120px', padding: '6px 28px 6px 10px' }}
                            className={`rounded-lg border text-sm outline-none transition focus:border-primary cursor-pointer ${
                              isDark
                                ? 'border-slate-700/70 bg-slate-950/60 text-white'
                                : 'border-slate-200 bg-white text-slate-900 shadow-sm'
                            }`}
                          >
                            <option value="">—</option>
                            {(units || []).map((u) => (
                              <option key={u?.id || u?.code || Math.random()} value={uomValue(u)}>{uomLabel(u)}</option>
                            ))}
                          </select>
                        </td>
                      </>
                    )}
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => removeLine(i)} style={{ color: ORANGE }} aria-label={t('Remove', 'ដកចេញ')} title={t('Remove', 'ដកចេញ')}>
                        <TrashIcon />
                      </button>
                    </td>
                  </tr>
                ))
              )}
              {lines.length > 0 && (
                <tr className={isDark ? 'bg-slate-800/30' : 'bg-slate-50/80'}>
                  <td colSpan={isAdjust ? 5 : 6} className={`px-4 py-3 text-right text-xs font-bold uppercase tracking-wide ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    {t('Grand Total', 'សរុបរួម')}
                  </td>
                  {isAdjust ? (
                    <>
                      <td className="px-4 py-3 text-right"><Pill tone={totalDiff >= 0 ? 'green' : 'red'}>{totalDiff >= 0 ? `+${totalDiff}` : totalDiff}</Pill></td>
                      <td className="whitespace-nowrap px-4 py-3 text-right"><span className="font-black text-primary">${grandTotal.toFixed(2)}</span></td>
                    </>
                  ) : (
                    <td colSpan={3} className="px-4 py-3 text-right">
                      <span className="font-black text-primary">${grandTotal.toFixed(2)}</span>
                      <span className={`ml-3 font-semibold ${isDark ? 'text-white' : 'text-slate-800'}`}>{totalItems}<span className={`text-xs font-normal ${isDark ? 'text-slate-500' : 'text-slate-400'}`}> {t('items', 'ទំនិញ')}</span></span>
                    </td>
                  )}
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* footer actions */}
        <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 border-t px-5 py-4 ${
          isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-slate-50/80'
        }`}>
          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
            <GhostButton onClick={onClose}>{t('Cancel', 'បោះបង់')}</GhostButton>
            <div className={`flex items-center gap-2 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              <span>{t('Total Products:', 'ផលិតផលសរុប:')} <strong className={`font-mono ${isDark ? 'text-white' : 'text-slate-800'}`}>{allProductsList.length}</strong></span>
              <span>•</span>
              <span>{t('Added:', 'បានបន្ថែម:')} <strong className="text-primary font-mono">{lines.length}</strong> {t('products', 'មុខទំនិញ')} ({lines.reduce((sum, l) => sum + (Number(l.qty || l.counted) || 0), 0)} {t('units', 'ចំនួន')})</span>
            </div>
          </div>
          <PrimaryButton onClick={save} disabled={saving || !lines.length}>
            {saving ? t('Saving…', 'កំពុងរក្សាទុក…') : t('Save', 'រក្សាទុក')}
          </PrimaryButton>
        </div>
      </section>

      {/* ---------- save confirmation — print-preview style ---------- */}
      {postedDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
          <div role="dialog" aria-modal="true" className={`w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl ${
            isDark ? 'border-slate-700 bg-slate-900 shadow-black/40' : 'border-slate-200 bg-white shadow-slate-300/60'
          }`} onClick={(e) => e.stopPropagation()}>
            {/* fake print-preview sheet */}
            <div className="mx-auto mt-6 w-[85%] rotate-[-1deg] rounded-lg bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-800 shadow-xl border border-slate-200">
              <p className="mb-1 text-center text-xs font-black tracking-widest text-slate-900">B&#39;GROCERIES</p>
              <p className="mb-2 text-center text-[10px] text-slate-500">{t(cfg.sheetTitle.en, cfg.sheetTitle.kh)}</p>
              <div className="border-y border-dashed border-slate-300 py-1.5 text-slate-700">
                <p>{t('Code', 'កូដ')}: {code}</p>
                <p>{t('Date', 'កាលបរិច្ឆេទ')}: {date}</p>
                {cfg.kind === 'transfer-request'
                  ? (<p>{t('Route', 'បណ្តោយ')}: {LOCATIONS.find((l) => l.key === fromLoc)?.[lang]} → {LOCATIONS.find((l) => l.key === toLoc)?.[lang]}</p>)
                  : (<p>{t(cfg.typeLabel.en, cfg.typeLabel.kh)}: {docType}</p>)}
              </div>
              <p className="mt-1.5 text-slate-700">{t('Items', 'ទំនិញ')}: {lines.length} · {t('Total', 'សរុប')}: {postedDoc.totalItems}</p>
            </div>
            <div className="p-5 text-center">
              <p className={`text-base font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>✓ {t('Document saved successfully', 'ឯកសារបានរក្សាទុកដោយជោគជ័យ')}</p>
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
    </div>
  )
}

// Compose the stored note from the preset select + free-text detail
const NOTE_TEXT = (noteType, noteText, lang, cfg) => {
  const preset = cfg.noteOptions.find((n) => n.value === noteType)
  const parts = []
  if (preset && preset.value) parts.push(preset[lang])
  if (noteText.trim()) parts.push(noteText.trim())
  return parts.join(' — ')
}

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

export default TransactionDocCreate
