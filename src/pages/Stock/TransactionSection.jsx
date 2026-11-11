import { requestDeleteConfirmation } from '../../utils/confirmDelete';
import { mergeStockDocuments } from '../../utils/reportData';
import { loadAllLocationStock } from '../../utils/productLocationStock';
import { useEffect, useState } from 'react'
import * as XLSX from 'xlsx'
import { useLanguage } from '../../../context/LanguageContext'
import { useTheme } from '../../../context/ThemeContext'
import { adminProductAPI, adminStockDocAPI, outletAPI, stockAPI, receivingAPI } from '../../../api/api'
import { PageLoader } from '../../../components/PageLoader'
import { useCollection, LOCATIONS } from './stockStore'
import ReceiveProductsCreate from './ReceiveProductsCreate'
import TransactionDocCreate from './TransactionDocCreate'
import fileNewIcon from '../../../assets/icon/3dicons-file-new-dynamic-color.png'
import callOutIcon from '../../../assets/icon/3dicons-call-out-dynamic-color.png'
import toolsIcon from '../../../assets/icon/3dicons-tools-dynamic-color.png'
import { SectionShell, PrimaryButton, Modal, DataTable, Pill } from './stockUI'
import { exportStyledExcel } from '../../../utils/excelExport'
import './TransactionSection.css'

const ORANGE = 'var(--accent)'

// Per-operation configuration.
const OPS = {
  'receive-products': {
    icon: fileNewIcon, color: 'var(--primary)', kind: 'receive',
    title: { en: 'Receive Products', kh: 'ទទួលទំនិញ' },
    subtitle: { en: 'Goods receipt from a supplier or PO — raises on-hand and recalculates moving average cost.', kh: 'ការទទួលទំនិញពីអ្នកផ្គត់ផ្គង់ ឬ PO — បង្កើនស្តុក និងគណនាចំណាយមធ្យមឡើងវិញ។' },
    docPrefix: 'GRN',
  },
  'issue-products': {
    icon: callOutIcon, color: 'var(--accent)', kind: 'issue',
    title: { en: 'Issue Products', kh: 'ដកទំនិញចេញ' },
    subtitle: { en: 'Deduct stock for internal use, write-offs, samples or other non-sale outflows.', kh: 'ដកស្តុកសម្រាប់ប្រើប្រាស់ខាងក្នុង ជាគំរូ ឬការដកចេញផ្សេងទៀត។' },
    docPrefix: 'GI',
    sheet: 'Issue List',
    statusLabel: { en: 'Issued', kh: 'បានដកចេញ' },
    statusTone: 'orange',
    searchFields: ['type', 'outlet'],
  },
  'adjustment-products': {
    icon: toolsIcon, color: 'var(--accent)', kind: 'adjust',
    title: { en: 'Adjustment Products', kh: 'កែតម្រូវស្តុក' },
    subtitle: { en: 'Reconcile physical counts with system quantities (breakage, theft, counting errors).', kh: 'តម្រឹមការរាប់ជាមួយបរិមាណក្នុងប្រព័ន្ធ (ខូច បាត់បង់ កំហុសរាប់)។' },
    docPrefix: 'ADJ',
    sheet: 'Adjustment List',
    statusLabel: { en: 'Adjusted', kh: 'បានកែតម្រូវ' },
    statusTone: 'slate',
    searchFields: ['type', 'outlet'],
  },
}

// Receive List columns (Receive Products only) — mirrors the receive entity.
// "code" is the identity column and is always shown; the rest are offered in
// the Choose Column modal (same layout as Suppliers Group / Product Groups).
const RECEIVE_CODE_COL = { key: 'code', label: { en: 'Code', kh: 'កូដ' } }
const RECEIVE_OPTIONAL_COLS = [
  { key: 'products', label: { en: 'Products', kh: 'ផលិតផល' } },
  { key: 'date', label: { en: 'Date', kh: 'កាលបរិច្ឆេទ' } },
  { key: 'outlet', label: { en: 'Outlet', kh: 'ហាង' } },
  { key: 'location', label: { en: 'Location', kh: 'ទីតាំង' } },
  { key: 'qty', label: { en: 'QTY', kh: 'បរិមាណ' } },
  { key: 'totalCost', label: { en: 'Total Cost', kh: 'ចំណាយសរុប' } },
  { key: 'receiveType', label: { en: 'Receive Type', kh: 'ប្រភេទនៃការទទួល' } },
  { key: 'reference', label: { en: 'Reference', kh: 'យោង' } },
  { key: 'receivedBy', label: { en: 'Received By', kh: 'អ្នកទទួល' } },
  { key: 'status', label: { en: 'Status', kh: 'ស្ថានភាព' } },
]

// Issue / Adjustment list columns — same Choose Column pattern as the Receive
// List: Code is always shown, everything else can be toggled.
const DOC_CODE_COL = { key: 'code', label: { en: 'Code', kh: 'កូដ' } }
const ISSUE_OPTIONAL_COLS = [
  { key: 'products', label: { en: 'Products', kh: 'ផលិតផល' } },
  { key: 'date', label: { en: 'Date', kh: 'កាលបរិច្ឆេទ' } },
  { key: 'totalCost', label: { en: 'Total Cost', kh: 'ចំណាយសរុប' } },
  { key: 'type', label: { en: 'Issue Type', kh: 'ប្រភេទនៃការដកចេញ' } },
  { key: 'outlet', label: { en: 'Outlet', kh: 'ហាង' } },
  { key: 'qty', label: { en: 'QTY', kh: 'បរិមាណ' } },
  { key: 'reference', label: { en: 'Reference', kh: 'យោង' } },
  { key: 'issuedBy', label: { en: 'Issued By', kh: 'អ្នកដកចេញ' } },
  { key: 'note', label: { en: 'Note', kh: 'ចំណាំ' } },
  { key: 'status', label: { en: 'Status', kh: 'ស្ថានភាព' } },
]
const ADJUST_OPTIONAL_COLS = [
  { key: 'products', label: { en: 'Products', kh: 'ផលិតផល' } },
  { key: 'date', label: { en: 'Date', kh: 'កាលបរិច្ឆេទ' } },
  { key: 'totalCost', label: { en: 'Total Cost', kh: 'ចំណាយសរុប' } },
  { key: 'type', label: { en: 'Adjustment Type', kh: 'ប្រភេទនៃការកែតម្រូវ' } },
  { key: 'outlet', label: { en: 'Outlet', kh: 'ហាង' } },
  { key: 'diff', label: { en: 'Total Diff', kh: 'ភាពខុសគ្នា' } },
  { key: 'reference', label: { en: 'Reference', kh: 'យោង' } },
  { key: 'issuedBy', label: { en: 'Adjusted By', kh: 'អ្នកកែតម្រូវ' } },
  { key: 'note', label: { en: 'Note', kh: 'ចំណាំ' } },
  { key: 'status', label: { en: 'Status', kh: 'ស្ថានភាព' } },
]



// Thumbnail + description chips for a document's product lines
// (same cell style as the Receive List).
const ProductChips = ({ lines, products }) => {
  const { isDark } = useTheme()
  return (
    <span className="flex max-w-[320px] flex-wrap items-center gap-x-4 gap-y-1.5">
      {(lines || []).length === 0 && <span className={isDark ? 'text-slate-500' : 'text-slate-400'}>—</span>}
      {(lines || []).map((l, i) => {
        const p = (products || []).find((x) => String(x.id) === String(l.productId))
        const img = p && typeof p.imageUrl === 'string' && !p.imageUrl.startsWith('blob:') ? p.imageUrl : ''
        const rawDesc = typeof p?.name === 'object' ? (p.name?.en || p.name?.kh) : (p?.name || l.name || `#${l.productId}`)
        const desc = typeof rawDesc === 'object' ? (rawDesc?.en || rawDesc?.kh || `#${l.productId}`) : String(rawDesc || `#${l.productId}`)
        const qty = l.counted ?? l.qty
        return (
          <span key={i} className="inline-flex items-center gap-2" title={`${desc}${qty != null ? ` × ${qty}` : ''}`}>
            {img
              ? <img src={img} alt="" className={`h-8 w-8 rounded-lg object-cover ring-1 ${isDark ? 'ring-slate-700' : 'ring-slate-200'}`} onError={(e) => { e.currentTarget.style.display = 'none' }} />
              : <span className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm ring-1 ${isDark ? 'ring-slate-700' : 'ring-slate-200'}`} style={{ backgroundColor: 'rgba(var(--primary-rgb),0.12)' }}>🥫</span>}
            <span className={isDark ? 'text-slate-200' : 'text-slate-800'}>{desc}</span>
            {qty != null && <span className={`font-mono text-xs ${isDark ? 'text-emerald-400' : 'text-emerald-600 font-bold'}`}>×{qty}</span>}
          </span>
        )
      })}
    </span>
  )
}

export const TransactionSection = ({ sectionKey }) => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const op = OPS[sectionKey] || OPS['adjustment-products']
  const [products, setProducts] = useState([])
  // full-page create form (same pattern as Receive Products)
  const [showCreatePage, setShowCreatePage] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [repairingReceipt, setRepairingReceipt] = useState(false)
  // Receive List: search + column visibility (receive only)
  const [receiveQuery, setReceiveQuery] = useState('')
  const [receiveSearchBy, setReceiveSearchBy] = useState('any')
  const [showReceiveCols, setShowReceiveCols] = useState(false)
  const [receiveVisibleCols, setReceiveVisibleCols] = useState(() => new Set(RECEIVE_OPTIONAL_COLS.map((c) => c.key)))
  const [receiveColDraft, setReceiveColDraft] = useState(receiveVisibleCols)
  // Issue/Adjustment/Transfer-request list search
  const [docQuery, setDocQuery] = useState('')
  const [docSearchBy, setDocSearchBy] = useState('any')
  // Choose Column for the Issue / Adjustment lists (same pattern as Receive)
  const [showDocCols, setShowDocCols] = useState(false)
  const [docVisibleCols, setDocVisibleCols] = useState(() => new Set(['products', 'date', 'totalCost', 'type', 'outlet', 'qty', 'diff', 'reference', 'issuedBy', 'note', 'status']))
  const [docColDraft, setDocColDraft] = useState(docVisibleCols)

  // Date range filter
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  // ledgers — shared transfer workflow + per-op posting history
  const [requests, requestApi] = useCollection('tr-requests')
  const [localHistory, historyApi] = useCollection(`ledger-${sectionKey}`)
  const [liveHistory, setLiveHistory] = useState([])
  const [outlets, setOutlets] = useState([])
  const [loading, setLoading] = useState(false)

  const docTypeMap = {
    'receive': 'RECEIVE',
    'issue': 'ISSUE',
    'adjust': 'ADJUST',
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const [pRes, sRes, oRes] = await Promise.allSettled([
        adminProductAPI.getAll(),
        docTypeMap[op?.kind] ? adminStockDocAPI.getAll(docTypeMap[op.kind]) : Promise.resolve(null),
        outletAPI.getAll({}),
      ])
      if (pRes.status === 'fulfilled' && Array.isArray(pRes.value?.data)) {
        setProducts(pRes.value.data)
      }
      if (oRes.status === 'fulfilled' && Array.isArray(oRes.value?.data)) {
        setOutlets(oRes.value.data)
      }
      if (sRes.status === 'fulfilled' && Array.isArray(sRes.value?.data)) {
        const backendDocs = sRes.value.data.map((d) => ({
          id: d.id,
          code: d.code,
          date: d.date,
          type: d.receiveType || d.docType || d.issueType || d.adjustmentType,
          supplier: d.supplier,
          receiveType: d.receiveType,
          reference: d.reference || '',
          receivedBy: d.receivedBy || '',
          issuedBy: d.issuedBy || d.adjustedBy || d.receivedBy || '',
          outlet: d.outlet || d.locationKey || '',
          location: d.location || d.locationKey || '',
          totalCost: d.totalCost ?? 0,
          status: d.status || (op.kind === 'receive' ? 'Received' : op.statusLabel?.[lang] || 'Completed'),
          note: d.note || '',
          posted: (d.lines || []).map((l) => ({
            productId: l.productId,
            name: l.nameSnapshot || `#${l.productId}`,
            qty: l.qty,
            counted: l.countedQty,
            before: l.qtyBefore,
            after: l.qtyAfter,
            unitCost: l.unitCost,
            diff: l.qty != null ? l.qty : (l.countedQty != null && l.qtyBefore != null ? l.countedQty - l.qtyBefore : 0),
            serials: l.serials,
          })),
          lines: (d.lines || []).map((l) => ({
            productId: l.productId,
            name: l.nameSnapshot || `#${l.productId}`,
            qty: l.qty,
            counted: l.countedQty,
            before: l.qtyBefore,
            after: l.qtyAfter,
            unitCost: l.unitCost,
            diff: l.qty != null ? l.qty : (l.countedQty != null && l.qtyBefore != null ? l.countedQty - l.qtyBefore : 0),
            serials: l.serials,
          })),
        }))
        setLiveHistory(backendDocs)
      } else if (op?.kind === 'adjust' && (!localHistory || localHistory.length === 0) && pRes.status === 'fulfilled' && Array.isArray(pRes.value?.data)) {
        const productsWithStock = pRes.value.data.filter((p) => Number(p.onHand) > 0)
        if (productsWithStock.length > 0) {
          const initAdj = {
            id: `adj-init-${Date.now()}`,
            code: `ADJ-INIT-0001`,
            date: new Date().toISOString().slice(0, 10),
            type: 'Stock Count',
            reference: 'Initial Inventory',
            issuedBy: 'System / Import',
            outlet: 'Main Store',
            note: 'Initial inventory count from imported catalog',
            totalCost: Math.round(productsWithStock.reduce((sum, p) => sum + ((Number(p.onHand) || 0) * (Number(p.basePrice || p.averageCost || 0))), 0) * 100) / 100,
            status: 'Completed',
            lines: productsWithStock.map((p) => ({
              productId: p.id,
              name: typeof p.name === 'object' ? p.name?.en : (p.name || p.description || p.code),
              counted: Number(p.onHand) || 0,
              countedQty: Number(p.onHand) || 0,
              before: 0,
              qtyBefore: 0,
              diff: Number(p.onHand) || 0,
              qtyDiff: Number(p.onHand) || 0,
              qty: Number(p.onHand) || 0,
              unitCost: Number(p.basePrice || p.averageCost || 0),
              uom: p.uom || 'PCS',
            })),
          }
          historyApi.add(initAdj)
        }
      }
    } catch {
      // fallback to local collection
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    const handleSync = () => loadData()
    window.addEventListener('products_updated', handleSync)
    window.addEventListener('stock_adjustment_updated', handleSync)
    window.addEventListener('storage', handleSync)
    return () => {
      window.removeEventListener('products_updated', handleSync)
      window.removeEventListener('stock_adjustment_updated', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [sectionKey])

  const history = mergeStockDocuments(liveHistory, localHistory)

  if (!op) return null

  const t = (en, kh) => (lang === 'en' ? en : kh)
  const selectCls = `w-full rounded-lg border pl-3 pr-10 py-2.5 text-sm font-medium outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 cursor-pointer ${
    isDark
      ? 'border-slate-700/70 bg-slate-950/60 text-white focus:bg-slate-950 hover:border-slate-600'
      : 'border-slate-200 bg-white text-slate-800 focus:bg-white hover:border-slate-300 shadow-sm'
  }`
  const ghostBtnCls = `inline-flex items-center justify-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
    isDark
      ? 'border-slate-700 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
      : 'border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50 shadow-sm'
  }`
  const isTransferFlow = ['transfer-request', 'transfer-ship', 'transfer-receive'].includes(op.kind)
  const hasDocList = ['receive', 'issue', 'adjust', 'transfer-request'].includes(op.kind)
  // Optional columns offered in the Choose Column modal (issue/adjust only;
  // transfer-request keeps its fixed layout).
  const docOptionalCols = op.kind === 'issue' ? ISSUE_OPTIONAL_COLS : ADJUST_OPTIONAL_COLS
  const visibleDocCols = op.kind === 'issue' || op.kind === 'adjust'
    ? docOptionalCols.filter((c) => docVisibleCols.has(c.key))
    : op.cols

  const toggleDocCol = (key) => {
    const next = new Set(docColDraft)
    if (next.has(key)) {
      if (next.size === 1) return // never allow zero visible columns
      next.delete(key)
    } else {
      next.add(key)
    }
    setDocColDraft(next)
  }

  const openDocColModal = () => {
    setDocColDraft(new Set(docVisibleCols))
    setShowDocCols(true)
  }

  /* ---------- document list (Receive-style, non-receive sections) ---------- */
  // Normalize every stored record into the document shape used by the list:
  // { id, code, date, lines: [...] }. Legacy per-line rows from the old modal
  // workflow are wrapped into one pseudo-document per line so nothing vanishes.
  const locLabel = (key) => {
    if (!key) return '—'
    const foundOutlet = outlets.find((o) => o.code === key || String(o.id) === String(key) || o.description === key || o.name === key)
    if (foundOutlet) return foundOutlet.description || foundOutlet.name || foundOutlet.code
    return LOCATIONS.find((l) => l.key === key)?.[lang] || key || '—'
  }

  let docs = []
  if (op.kind === 'transfer-request') {
    docs = requests.map((r) => ({
      raw: r,
      id: r.id,
      code: r.code || r.docNo,
      date: r.date || String(r.createdAt || '').slice(0, 10),
      fromLoc: r.fromLoc,
      toLoc: r.toLoc,
      note: r.note || '',
      status: r.status || 'PENDING',
      lines: (r.lines || []).map((l) => ({ productId: l.productId, name: l.name, qty: l.qty })),
    }))
  } else if (op.kind === 'issue' || op.kind === 'adjust') {
    docs = history.map((d) => {
      if (d.posted) {
        return {
          id: d.id,
          code: d.code || d.docNo,
          date: d.date || String(d.createdAt || '').slice(0, 10),
          type: d.type || '',
          outlet: d.outlet || '',
          reference: d.reference || '',
          issuedBy: d.issuedBy || '',
          totalCost: d.totalCost ?? 0,
          note: d.note || '',
          status: d.status || op.statusLabel?.[lang],
          lines: (d.posted || []).map((l) => ({ ...l })),
        }
      }
      // legacy single-line row from the old modal workflow
      return {
        legacy: true,
        id: d.id,
        code: d.docNo,
        date: String(d.createdAt || '').slice(0, 10),
        type: '', outlet: '', note: '',
        reference: '', issuedBy: '', totalCost: 0,
        status: op.statusLabel?.[lang],
        lines: [{ productId: d.productId, name: d.name, qty: d.qty, counted: null, before: d.before, after: d.after, diff: d.diff }],
      }
    })
  }

  const dq = docQuery.trim().toLowerCase()
  const filteredDocs = docs.filter((d) => {
    if (fromDate && d.date && d.date < fromDate) return false
    if (toDate && d.date && d.date > toDate) return false
    if (!dq) return true
    if (docSearchBy === 'code') return String(d.code || '').toLowerCase().includes(dq)
    if (docSearchBy === 'type') return String(d.type || '').toLowerCase().includes(dq)
    if (docSearchBy === 'outlet') return String(d.outlet || '').toLowerCase().includes(dq)
    if (docSearchBy === 'fromLoc') return locLabel(d.fromLoc).toLowerCase().includes(dq)
    if (docSearchBy === 'toLoc') return locLabel(d.toLoc).toLowerCase().includes(dq)
    return (
      [d.code, d.type, d.outlet].some((v) => String(v || '').toLowerCase().includes(dq)) ||
      (op.kind === 'transfer-request' &&
        [locLabel(d.fromLoc), locLabel(d.toLoc)].some((v) => v.toLowerCase().includes(dq))) ||
      (d.lines || []).some((l) => String(l.name || '').toLowerCase().includes(dq))
    )
  })

  const exportDocs = () => {
    // Issue/Adjust respect the visible columns; transfer-request keeps its fixed set
    const optional = op.kind === 'issue' || op.kind === 'adjust'
      ? docOptionalCols.filter((c) => docVisibleCols.has(c.key))
      : op.cols
    const cols = [DOC_CODE_COL, ...optional]
    const headers = cols.map((c) => (typeof c.label === 'object' ? c.label.en : c.label))
    const rows = filteredDocs.map((d) =>
      cols.map((c) => {
        if (c.key === 'products') return (d.lines || []).map((l) => `${l.name} ×${l.counted ?? l.qty}`).join(', ')
        if (c.key === 'qty') return (d.lines || []).reduce((sum, l) => sum + (Number(l.qty) || 0), 0)
        if (c.key === 'diff') return (d.lines || []).reduce((sum, l) => sum + (Number(l.diff) || 0), 0)
        if (c.key === 'route') return `${locLabel(d.fromLoc)} → ${locLabel(d.toLoc)}`
        if (c.key === 'outlet') return locLabel(d.outlet)
        if (c.key === 'status') return d.status || ''
        const v = d[c.key]
        return typeof v === 'number' ? v : (v ?? '')
      })
    )
    exportStyledExcel({
      filename: `b-groceries-${sectionKey}-list.xlsx`,
      sheetName: op.sheet || 'Documents',
      title: `${(op.title?.en || sectionKey).toUpperCase()} DOCUMENT REPORT`,
      subtitle: `Total Documents: ${rows.length}`,
      headers,
      data: rows,
    })
  }

  /* ---------- save callback from the full-page create form ---------- */
  const handleDocCreated = (doc) => {
    if (doc.kind === 'transfer-request') {
      requestApi.add({
        docNo: doc.code, code: doc.code, date: doc.date,
        fromLoc: doc.fromLoc, toLoc: doc.toLoc, status: 'PENDING', note: doc.note,
        lines: doc.lines.map((l) => ({ productId: l.productId, name: l.name, qty: l.qty })),
      })
      setFeedback({ tone: 'green', text: t(`✓ Request ${doc.code} created`, `✓ បានបង្កើតសំណើ ${doc.code}`), fails: [] })
    } else {
      historyApi.add({
        code: doc.code, date: doc.date, type: doc.type, outlet: doc.outlet,
        reference: doc.reference || '', issuedBy: doc.issuedBy || '',
        totalCost: doc.totalCost ?? 0,
        status: op.statusLabel?.[lang] || 'Saved',
        note: doc.note,
        posted: doc.posted,
      })
      setFeedback({ tone: 'green', text: t(`✓ Document ${doc.code} saved`, `✓ ឯកសារ ${doc.code} បានរក្សាទុក`), fails: [] })
    }
  }

  // Called by the Receive create form after posting — records the document
  // in the Receive List and returns to it.
  const restoreReceipt = async (doc) => {
    if (repairingReceipt) return;
    setRepairingReceipt(true);
    try {
      const lines = doc.lines || doc.posted || [];
      if (!doc.code || !lines.length) throw new Error('This receipt has no valid product lines.');
      for (const line of lines) {
        if (!products.some(p => String(p.id) === String(line.productId))) throw new Error('A product on this receipt no longer exists. Restore the original product before posting its stock.');
        if (!Number.isSafeInteger(Number(line.qty)) || Number(line.qty) <= 0) throw new Error('Receipt quantities must be positive whole units.');
      }
      const movements = await loadAllLocationStock(params => stockAPI.getMovements(params));
      for (const line of lines) {
        const history = movements.filter(m => String(m.productId) === String(line.productId));
        const original = history.filter(m => m.refDoc === doc.code && m.type === 'RECEIVE');
        if (!original.length && history.length) throw new Error('This product already has stock history. Review the original receipt before restoring it to avoid duplicate stock.');
      }
      const result = await receivingAPI.receiveBatchIntoStaging(lines.map(l => ({ productId: String(l.productId), qty: Number(l.qty), refDoc: doc.code,
        batchNo: l.batchNo || null, expiryDate: l.expiryDate || l.raw?.expiryDate || null, reason: 'Restore previously saved receipt ' + doc.code })));
      if (result?.success === false || !Array.isArray(result?.data)) throw new Error('Stock posting was not confirmed.');
      historyApi.update(doc.id, { stockPosted: true, location: 'RECEIVING-STAGE', plannedLocation: doc.location });
      setFeedback({ tone: 'green', text: 'Receipt stock verified in the ledger. Transfer it from Receive Stage to Warehouse.', fails: [] });
      window.dispatchEvent(new CustomEvent('products_updated'));
      window.dispatchEvent(new CustomEvent('stock_locations_updated'));
    } catch (err) { setFeedback({ tone: 'red', text: err.message, fails: [] }); }
    finally { setRepairingReceipt(false); }
  };
  const handleReceiveCreated = (doc) => {
    historyApi.add({ ...doc, stockPosted: true })
    setShowCreatePage(false)
    setFeedback({ tone: 'green', text: t(`✓ Document ${doc.code} saved`, `✓ ឯកសារ ${doc.code} បានរក្សាទុក`), fails: [] })
  }


  /* ---------- transfer-request delete ---------- */
  // Removing a request only moves workflow state; issue/adjust/receive
  // documents are permanent records with no delete action.
  const deleteDoc = async (d) => {
    if (!(await requestDeleteConfirmation(`Delete transfer request "${d.code || d.id}"?`))) return;

    requestApi.remove(d.raw ? d.raw.id : d.id)
    setFeedback({ tone: 'green', text: t(`✓ Transfer ${d.code} deleted`, `✓ ការផ្ទេរ ${d.code} បានលុប`), fails: [] })
  }

  // Deleting a receive document would have to undo what posting it did, but
  // documents are kept as permanent records — no delete action is exposed.

  /* ---------- transfer workflow actions (ship / receive pages) ---------- */
  const shipRequests = () => {
    const pending = requests.filter((r) => r.status === 'PENDING')
    pending.forEach((r) => requestApi.update(r.id, { status: 'IN-TRANSIT' }))
    setFeedback({ tone: 'blue', text: t(`${pending.length} request(s) marked In-Transit`, `${pending.length} សំណើជាកំពុងដឹកជញ្ជូន`), fails: [] })
  }

  const receiveTransfers = () => {
    const transit = requests.filter((r) => r.status === 'IN-TRANSIT')
    transit.forEach((r) => requestApi.update(r.id, { status: 'RECEIVED' }))
    setFeedback({ tone: 'green', text: t(`${transit.length} transfer(s) received into stock`, `${transit.length} ការផ្ទេរបានទទួល`), fails: [] })
  }

  const closeCreatePage = () => {
    setShowCreatePage(false)
  }

  /* ---------- Receive List: filtering + export ---------- */
  let filteredReceiveDocs = []
  if (op.kind === 'receive') {
    const q = receiveQuery.trim().toLowerCase()
    const match = (doc) => {
      if (fromDate && doc.date && doc.date < fromDate) return false
      if (toDate && doc.date && doc.date > toDate) return false
      if (!q) return true
      switch (receiveSearchBy) {
        case 'code': return String(doc.code || doc.docNo || '').toLowerCase().includes(q)
        case 'outlet': return String(doc.outlet || doc.receivedBy || '').toLowerCase().includes(q)
        case 'location': return String(doc.location || doc.locationKey || '').toLowerCase().includes(q)
        case 'receiveType': return String(doc.receiveType || '').toLowerCase().includes(q)
        case 'receivedBy': return String(doc.receivedBy || doc.outlet || '').toLowerCase().includes(q)
        case 'product': return (doc.lines || []).some((l) => String(l.name || '').toLowerCase().includes(q))
        default:
          return (
            [doc.code, doc.docNo, doc.outlet, doc.location, doc.receiveType, doc.reference, doc.receivedBy]
              .some((v) => String(v || '').toLowerCase().includes(q)) ||
            (doc.lines || []).some((l) => String(l.name || '').toLowerCase().includes(q))
          )
      }
    }
    filteredReceiveDocs = history.filter(match)
  }

  const toggleReceiveCol = (key) => {
    const next = new Set(receiveColDraft)
    if (next.has(key)) {
      if (next.size === 1) return // never allow zero visible columns
      next.delete(key)
    } else {
      next.add(key)
    }
    setReceiveColDraft(next)
  }

  const openReceiveColModal = () => {
    setReceiveColDraft(new Set(receiveVisibleCols))
    setShowReceiveCols(true)
  }

  const exportReceiveList = () => {
    const cols = [RECEIVE_CODE_COL, ...RECEIVE_OPTIONAL_COLS.filter((c) => receiveVisibleCols.has(c.key))]
    const headers = cols.map((c) => (typeof c.label === 'object' ? c.label.en : c.label))
    const rows = filteredReceiveDocs.map((d) =>
      cols.map((c) => {
        if (c.key === 'qty') return (d.lines || []).reduce((sum, l) => sum + (Number(l.qty) || 0), 0)
        if (c.key === 'products') return (d.lines || []).map((l) => `${l.name} ×${l.qty}`).join(', ')
        if (c.key === 'outlet') return d.outlet || d.receivedBy || ''
        if (c.key === 'location') return d.location || d.locationKey || ''
        const v = d[c.key]
        return typeof v === 'number' ? v : (v ?? '')
      })
    )
    exportStyledExcel({
      filename: 'b-groceries-receive-list.xlsx',
      sheetName: 'Receive Products',
      title: 'GOODS RECEIVE (GRN) DOCUMENTS REPORT',
      subtitle: `Total Receive Documents: ${rows.length}`,
      headers,
      data: rows,
    })
  }

  /* ---------- cell renderer for the issue/adjust/transfer-request list ---------- */
  const renderCell = (d, key) => {
    switch (key) {
      case 'products': return <ProductChips lines={d.lines} products={products} />
      case 'date': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{d.date || '—'}</span>
      case 'type': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{d.type || '—'}</span>
      case 'outlet': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{locLabel(d.outlet)}</span>
      case 'route': return (
        <span className={`inline-flex items-center gap-2 whitespace-nowrap ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
          {locLabel(d.fromLoc)} <span className="font-bold text-primary">→</span> {locLabel(d.toLoc)}
        </span>
      )
      case 'qty': return (
        <span className={`font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
          {(d.lines || []).reduce((sum, l) => sum + (Number(l.qty) || 0), 0)}
          <span className={`ml-1.5 text-xs font-normal ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>{t('items', 'ទំនិញ')}</span>
        </span>
      )
      case 'diff': {
        const totalDiff = (d.lines || []).reduce((sum, l) => sum + (Number(l.diff) || 0), 0)
        return <Pill tone={totalDiff >= 0 ? 'green' : 'red'}>{totalDiff >= 0 ? `+${totalDiff}` : totalDiff}</Pill>
      }
      case 'totalCost': return <span className={`font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>${Number(d.totalCost || 0).toFixed(2)}</span>
      case 'reference': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{d.reference || '—'}</span>
      case 'issuedBy': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{d.issuedBy || '—'}</span>
      case 'note': return <span className={`block max-w-[220px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`} title={d.note}>{d.note || '—'}</span>
      case 'status':
        if (op.kind === 'transfer-request') {
          return <Pill tone={d.status === 'RECEIVED' ? 'green' : d.status === 'IN-TRANSIT' ? 'blue' : 'orange'}>{d.status}</Pill>
        }
        return <Pill tone={op.statusTone}>{d.status || op.statusLabel?.[lang]}</Pill>
      default: return null
    }
  }

  // Search-field labels for the Search By dropdown (per section)
  const SEARCH_FIELD_LABELS = {
    type: op.kind === 'adjust'
      ? { en: 'Adjustment Type', kh: 'ប្រភេទនៃការកែតម្រូវ' }
      : { en: 'Issue Type', kh: 'ប្រភេទនៃការដកចេញ' },
    outlet: { en: 'Outlet', kh: 'ហាង' },
    fromLoc: { en: 'From Location', kh: 'ទីតាំងចេញ' },
    toLoc: { en: 'To Location', kh: 'ទីតាំងទៅ' },
  }

  return (
    <PageLoader loading={loading} message={lang === 'en' ? 'Loading data…' : 'កំពុងផ្ទុកទិន្នន័យ…'}>
    <SectionShell
      icon={op.icon}
      color={op.color}
      title={op.title}
      subtitle={op.subtitle}
      actions={hasDocList && (
        <PrimaryButton onClick={() => setShowCreatePage(true)}>
          {`+ ${t('Create', 'បង្កើត')}`}
        </PrimaryButton>
      )}
    >
      {/* full-page create forms */}
      {hasDocList && showCreatePage && (op.kind === 'receive'
        ? <ReceiveProductsCreate products={products} onPosted={handleReceiveCreated} onClose={closeCreatePage} />
        : <TransactionDocCreate sectionKey={sectionKey} products={products} onCreated={handleDocCreated} onClose={closeCreatePage} />)}

      {feedback && (
        <div className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
          feedback.tone === 'green' ? 'border-green-500/40 bg-green-500/10 text-green-300'
            : feedback.tone === 'blue' ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
              : feedback.tone === 'red' ? 'border-red-500/40 bg-red-500/10 text-red-300'
                : 'border-orange-500/40 bg-orange-500/10'
        }`} style={feedback.tone === 'orange' ? { color: ORANGE } : undefined}>
          <p>{feedback.text}</p>
          {(feedback.fails || []).map((f, i) => <p key={i} className="text-xs text-slate-400">• {f}</p>)}
        </div>
      )}

      {/* ship page — review pending requests */}
      {isTransferFlow && op.kind !== 'transfer-request' && (
        <>
          <DataTable
            headers={[t('Doc No', 'លេខឯកសារ'), t('From', 'ពី'), t('To', 'ទៅ'), t('Items', 'ទំនិញ'), t('Action', 'សកម្មភាព')]}
            rows={requests
              .filter((r) => (op.kind === 'transfer-ship' ? r.status === 'PENDING' : r.status !== 'PENDING'))
              .map((r) => ({
                id: r.id,
                cells: [
                  <span key="d" className="font-mono text-xs text-slate-300">{r.code || r.docNo}</span>,
                  <span key="f" className="text-slate-200">{LOCATIONS.find((l) => l.key === r.fromLoc)?.[lang]}</span>,
                  <span key="t2" className="text-slate-200">{LOCATIONS.find((l) => l.key === r.toLoc)?.[lang]}</span>,
                  <span key="i" className="text-slate-300">{(r.lines || []).map((l) => `${l.name} ×${l.qty}`).join(', ')}</span>,
                  <button
                    key="del"
                    type="button"
                    onClick={() => deleteDoc({ raw: r, id: r.id, code: r.code || r.docNo })}
                    className="transition hover:scale-110"
                    style={{ color: ORANGE }}
                    aria-label={t('Delete', 'លុប')}
                    title={t('Delete', 'លុប')}
                  >
                    <TrashIcon />
                  </button>,
                ],
              }))}
            emptyText={op.kind === 'transfer-ship'
              ? { en: 'No pending requests.', kh: 'មិនមានសំណើរង់ចាំទេ។' }
              : { en: 'No in-transit transfers yet.', kh: 'មិនទាន់មានការផ្ទេរកំពុងដឹកទេ។' }}
            emptyIcon={op.icon}
          />
          {op.kind === 'transfer-ship' && (
            <div className="flex justify-end">
              <PrimaryButton onClick={shipRequests} disabled={!requests.some((r) => r.status === 'PENDING')}>
                {t('Mark All Pending as In-Transit', 'ដាក់សំណើទាំងអស់ជាកំពុងដឹក')}
              </PrimaryButton>
            </div>
          )}
          {op.kind === 'transfer-receive' && (
            <div className="flex justify-end">
              <PrimaryButton onClick={receiveTransfers} disabled={!requests.some((r) => r.status === 'IN-TRANSIT')}>
                {t('Receive All In-Transit', 'ទទួលទាំងអស់')}
              </PrimaryButton>
            </div>
          )}
        </>
      )}

      {/* Show the Receive List only outside the create form. */}
      {op.kind === 'receive' && !showCreatePage && (
        <section className={`overflow-hidden rounded-2xl border shadow-sm ${
          isDark ? 'border-slate-800 bg-[#162232]' : 'border-slate-200 bg-white'
        }`}>
          {/* Filter bar */}
          <div className={`tx-filter-bar border-b ${
            isDark ? 'border-slate-800 bg-slate-900/30' : 'border-slate-200 bg-slate-50/40'
          }`}>
            <select
              value={receiveSearchBy}
              onChange={(e) => setReceiveSearchBy(e.target.value)}
              aria-label={t('Search By', 'ស្វែងរកដោយ')}
              className={`tx-filter-select border outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 cursor-pointer ${
                isDark
                  ? 'border-slate-700/80 bg-slate-950/70 text-white hover:border-slate-600'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 shadow-xs'
              }`}
            >
              <option value="any">{t('Search By', 'ស្វែងរកដោយ')}: {t('Any', 'ណាមួយ')}</option>
              <option value="code">{t('Search By', 'ស្វែងរកដោយ')}: {t('Code', 'កូដ')}</option>
              <option value="outlet">{t('Search By', 'ស្វែងរកដោយ')}: {t('Outlet', 'ហាង')}</option>
              <option value="location">{t('Search By', 'ស្វែងរកដោយ')}: {t('Location', 'ទីតាំង')}</option>
              <option value="receiveType">{t('Search By', 'ស្វែងរកដោយ')}: {t('Receive Type', 'ប្រភេទនៃការទទួល')}</option>
              <option value="product">{t('Search By', 'ស្វែងរកដោយ')}: {t('Product', 'ផលិតផល')}</option>
            </select>

            <div className="tx-filter-search">
              <span className="tx-filter-search-icon text-slate-400"></span>
              <input
                type="text"
                value={receiveQuery}
                onChange={(e) => setReceiveQuery(e.target.value)}
                placeholder={t('Type to search receive list…', 'បញ្ចូលដើម្បីស្វែងរកបញ្ជីទទួល…')}
                className={`tx-filter-search-input border outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 ${
                  isDark
                    ? 'border-slate-700/80 bg-slate-950/70 text-white placeholder:text-slate-500 focus:bg-slate-950'
                    : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:bg-white shadow-xs'
                }`}
              />
              {receiveQuery && (
                <button
                  type="button"
                  onClick={() => setReceiveQuery('')}
                  title={t('Clear search', 'សម្អាតការស្វែងរក')}
                  className={`tx-filter-search-clear ${
                    isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800'
                  }`}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Date range filter */}
            <div className="tx-date-range-group">
              <div className={`tx-date-pill border ${
                isDark ? 'border-slate-700/80 bg-slate-950/70 text-slate-300' : 'border-slate-200 bg-white text-slate-700 shadow-xs'
              }`}>
                <span className={`tx-date-label ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('From', 'ពី')}:</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  aria-label={t('From Date', 'កាលបរិច្ឆេទចាប់ពី')}
                  className={`tx-date-input ${
                    isDark ? 'text-white [color-scheme:dark]' : 'text-slate-900 [color-scheme:light]'
                  }`}
                />
              </div>
              <div className={`tx-date-pill border ${
                isDark ? 'border-slate-700/80 bg-slate-950/70 text-slate-300' : 'border-slate-200 bg-white text-slate-700 shadow-xs'
              }`}>
                <span className={`tx-date-label ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('To', 'ដល់')}:</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  aria-label={t('To Date', 'កាលបរិច្ឆេទដល់')}
                  className={`tx-date-input ${
                    isDark ? 'text-white [color-scheme:dark]' : 'text-slate-900 [color-scheme:light]'
                  }`}
                />
              </div>
              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => { setFromDate(''); setToDate('') }}
                  className={`tx-action-btn border ${
                    isDark ? 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20' : 'border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100'
                  }`}
                  title={t('Clear Date Filter', 'សម្អាតកាលបរិច្ឆេទ')}
                >
                  ✕ {t('Clear', 'សម្អាត')}
                </button>
              )}
            </div>

            <div className="tx-toolbar-actions">
              <button
                type="button"
                onClick={exportReceiveList}
                title={t('Export File Excel', 'នាំចេញ Excel')}
                className={`tx-action-btn border ${
                  isDark
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 hover:border-emerald-400'
                    : 'border-emerald-200 bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 shadow-xs'
                }`}
              >
                <DownloadIcon /> <span>{t('Export File Excel', 'នាំចេញ Excel')}</span>
              </button>
              <button
                type="button"
                onClick={openReceiveColModal}
                title={t('Choose Column', 'ជ្រើសរើសជួរឈរ')}
                className={`tx-action-btn border ${
                  isDark
                    ? 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-slate-600 hover:bg-slate-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 shadow-xs'
                }`}
              >
                <ColumnsIcon /> <span>{t('Choose Column', 'ជ្រើសរើសជួរឈរ')}</span>
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className={`border-b text-xs font-bold uppercase tracking-wide ${
                  isDark ? 'border-slate-800 bg-slate-950/60 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}>
                  <th className="whitespace-nowrap px-4 py-3">{t('Code', 'កូដ')}</th>
                  {RECEIVE_OPTIONAL_COLS.filter((col) => receiveVisibleCols.has(col.key)).map((col) => (
                    <th key={col.key} className="whitespace-nowrap px-4 py-3">{col.label[lang]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredReceiveDocs.length === 0 ? (
                  <tr>
                    <td colSpan={1 + receiveVisibleCols.size} className="px-4 py-14 text-center">
                      <span className={`mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full ${
                        isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                      }`}></span>
                      <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {history.length === 0 ? t('No documents posted yet.', 'មិនទាន់មានឯកសារកត់ត្រាទេ។') : t('No documents match your filters.', 'រកមិនឃើញឯកសារតាមតម្រូវការ។')}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredReceiveDocs.map((d) => (
                    <tr key={d.id} className={`border-b transition last:border-0 ${
                      isDark ? 'border-slate-800/60 hover:bg-slate-800/40' : 'border-slate-100 hover:bg-slate-50'
                    }`}>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="font-mono font-semibold text-primary">{d.code}</span>
                      </td>
                      {RECEIVE_OPTIONAL_COLS.filter((col) => receiveVisibleCols.has(col.key)).map((col) => {
                        const renderReceiveCell = (key) => {
                          switch (key) {
                            // each received item: picture thumbnail + description
                            case 'products': return <ProductChips lines={d.lines} products={products} />
                            case 'date': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{d.date || '—'}</span>
                            case 'outlet': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{d.outlet || d.receivedBy || '—'}</span>
                            case 'location': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{d.location || d.locationKey || '—'}</span>
                            case 'qty': return (
                              <span className={`font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                {(d.lines || []).reduce((sum, l) => sum + (Number(l.qty) || 0), 0)}
                                <span className={`ml-1.5 text-xs font-normal ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>{t('items', 'ទំនិញ')}</span>
                              </span>
                            )
                            case 'totalCost': return <span className={`font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>${Number(d.totalCost || 0).toFixed(2)}</span>
                            case 'receiveType': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{d.receiveType || '—'}</span>
                            case 'reference': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{d.reference || '—'}</span>
                            case 'receivedBy': return <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{d.receivedBy || d.outlet || '—'}</span>
                            case 'status': return <span className="flex flex-col gap-2"><Pill tone={d.stockPosted || d.location === 'RECEIVING-STAGE' ? 'green' : 'orange'}>{d.stockPosted || d.location === 'RECEIVING-STAGE' ? 'Received into stage' : 'Saved receipt · stock unverified'}</Pill>
                              {!d.stockPosted && d.location !== 'RECEIVING-STAGE' && <button type="button" disabled={repairingReceipt} onClick={() => restoreReceipt(d)} className="rounded-lg border px-3 py-2">{repairingReceipt ? 'Verifying…' : 'Restore missing received stock'}</button>}</span>
                            default: return null
                          }
                        }
                        return <td key={col.key} className="whitespace-nowrap px-4 py-3">{renderReceiveCell(col.key)}</td>
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ---------- Issue / Adjustment / Transfer-request document list ----------
          Same layout as the Receive List: filter bar, search, Excel export,
          product chips, status pills. */}
      {(op.kind === 'issue' || op.kind === 'adjust' || op.kind === 'transfer-request') && (
        <section className={`overflow-hidden rounded-2xl border shadow-sm ${
          isDark ? 'border-slate-800 bg-[#162232]' : 'border-slate-200 bg-white'
        }`}>
          {/* Filter bar */}
          <div className={`tx-filter-bar border-b ${
            isDark ? 'border-slate-800 bg-slate-900/30' : 'border-slate-200 bg-slate-50/40'
          }`}>
            <select
              value={docSearchBy}
              onChange={(e) => setDocSearchBy(e.target.value)}
              aria-label={t('Search By', 'ស្វែងរកដោយ')}
              className={`tx-filter-select border outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 cursor-pointer ${
                isDark
                  ? 'border-slate-700/80 bg-slate-950/70 text-white hover:border-slate-600'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 shadow-xs'
              }`}
            >
              <option value="any">{t('Search By', 'ស្វែងរកដោយ')}: {t('Any', 'ណាមួយ')}</option>
              <option value="code">{t('Search By', 'ស្វែងរកដោយ')}: {t('Code', 'កូដ')}</option>
              {(op.searchFields || []).map((f) => (
                <option key={f} value={f}>
                  {t('Search By', 'ស្វែងរកដោយ')}: {SEARCH_FIELD_LABELS[f][lang]}
                </option>
              ))}
            </select>

            <div className="tx-filter-search">
              <span className="tx-filter-search-icon text-slate-400"></span>
              <input
                type="text"
                value={docQuery}
                onChange={(e) => setDocQuery(e.target.value)}
                placeholder={t('Type to search…', 'បញ្ចូលដើម្បីស្វែងរក…')}
                className={`tx-filter-search-input border outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 ${
                  isDark
                    ? 'border-slate-700/80 bg-slate-950/70 text-white placeholder:text-slate-500 focus:bg-slate-950'
                    : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:bg-white shadow-xs'
                }`}
              />
              {docQuery && (
                <button
                  type="button"
                  onClick={() => setDocQuery('')}
                  title={t('Clear search', 'សម្អាតការស្វែងរក')}
                  className={`tx-filter-search-clear ${
                    isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800'
                  }`}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Date range filter */}
            <div className="tx-date-range-group">
              <div className={`tx-date-pill border ${
                isDark ? 'border-slate-700/80 bg-slate-950/70 text-slate-300' : 'border-slate-200 bg-white text-slate-700 shadow-xs'
              }`}>
                <span className={`tx-date-label ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('From', 'ពី')}:</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  aria-label={t('From Date', 'កាលបរិច្ឆេទចាប់ពី')}
                  className={`tx-date-input ${
                    isDark ? 'text-white [color-scheme:dark]' : 'text-slate-900 [color-scheme:light]'
                  }`}
                />
              </div>
              <div className={`tx-date-pill border ${
                isDark ? 'border-slate-700/80 bg-slate-950/70 text-slate-300' : 'border-slate-200 bg-white text-slate-700 shadow-xs'
              }`}>
                <span className={`tx-date-label ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('To', 'ដល់')}:</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  aria-label={t('To Date', 'កាលបរិច្ឆេទដល់')}
                  className={`tx-date-input ${
                    isDark ? 'text-white [color-scheme:dark]' : 'text-slate-900 [color-scheme:light]'
                  }`}
                />
              </div>
              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => { setFromDate(''); setToDate('') }}
                  className={`tx-action-btn border ${
                    isDark ? 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20' : 'border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100'
                  }`}
                  title={t('Clear Date Filter', 'សម្អាតកាលបរិច្ឆេទ')}
                >
                  ✕ {t('Clear', 'សម្អាត')}
                </button>
              )}
            </div>

            <div className="tx-toolbar-actions">
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                title={t('Refresh Data', 'ផ្ទុកទិន្នន័យឡើងវិញ')}
                className={`tx-action-btn border ${
                  isDark
                    ? 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-slate-600 hover:bg-slate-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 shadow-xs'
                }`}
              >
                🔄 <span>{loading ? t('Loading…', 'កំពុងផ្ទុក…') : t('Refresh', 'ផ្ទុកឡើងវិញ')}</span>
              </button>
              <button
                type="button"
                onClick={exportDocs}
                title={t('Export File Excel', 'នាំចេញ Excel')}
                className={`tx-action-btn border ${
                  isDark
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 hover:border-emerald-400'
                    : 'border-emerald-200 bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 shadow-xs'
                }`}
              >
                <DownloadIcon /> <span>{t('Export File Excel', 'នាំចេញ Excel')}</span>
              </button>
              {(op.kind === 'issue' || op.kind === 'adjust') && (
                <button
                  type="button"
                  onClick={openDocColModal}
                  title={t('Choose Column', 'ជ្រើសរើសជួរឈរ')}
                  className={`tx-action-btn border ${
                    isDark
                      ? 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-slate-600 hover:bg-slate-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 shadow-xs'
                  }`}
                >
                  <ColumnsIcon /> <span>{t('Choose Column', 'ជ្រើសរើសជួរឈរ')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className={`border-b text-xs font-bold uppercase tracking-wide ${
                  isDark ? 'border-slate-800 bg-slate-950/60 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}>
                  <th className="whitespace-nowrap px-4 py-3">{t('Code', 'កូដ')}</th>
                  {visibleDocCols.map((col) => (
                    <th key={col.key} className="whitespace-nowrap px-4 py-3">{col.label[lang]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={visibleDocCols.length + 1} className="px-4 py-14 text-center">
                      <span className={`mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full ${
                        isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                      }`}></span>
                      <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {docs.length === 0 ? t('No documents posted yet.', 'មិនទាន់មានឯកសារកត់ត្រាទេ។') : t('No documents match your filters.', 'រកមិនឃើញឯកសារតាមតម្រូវការ។')}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((d) => (
                    <tr key={d.id} className={`border-b transition last:border-0 ${
                      isDark ? 'border-slate-800/60 hover:bg-slate-800/40' : 'border-slate-100 hover:bg-slate-50'
                    }`}>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="font-mono font-semibold text-primary">{d.code}</span>
                      </td>
                      {visibleDocCols.map((col) => (
                        <td key={col.key} className="whitespace-nowrap px-4 py-3">{renderCell(d, col.key)}</td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ---------- Receive List: Choose Column modal ---------- */}
      {showReceiveCols && (
        <Modal open onClose={() => setShowReceiveCols(false)} title={t('Choose Column', 'ជ្រើសរើសជួរឈរ')}>
          {/* checkbox grid — the entity columns (Code is always shown) */}
          <div className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
            {RECEIVE_OPTIONAL_COLS.map((col) => {
              const checked = receiveColDraft.has(col.key)
              return (
                <label
                  key={col.key}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    checked ? (isDark ? 'text-white font-bold' : 'text-slate-900 font-bold') : (isDark ? 'text-slate-400' : 'text-slate-500')
                  } ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleReceiveCol(col.key)}
                    className="h-4 w-4 cursor-pointer rounded accent-primary"
                    style={{ width: '16px', height: '16px', padding: 0 }}
                  />
                  {col.label[lang]}
                </label>
              )
            })}
          </div>

          {/* footer actions */}
          <div className={`mt-4 flex items-center justify-between gap-3 border-t pt-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
            <button
              type="button"
              onClick={() => setReceiveColDraft(new Set(RECEIVE_OPTIONAL_COLS.map((c) => c.key)))}
              title={t('Reset to Normal', 'កំណត់ឡើងវិញតាមដើម')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
              }`}
              style={{ color: ORANGE }}
            >
              <ResetIcon /> {t('Reset to Normal', 'កំណត់ឡើងវិញតាមដើម')}
            </button>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowReceiveCols(false)}
                className={`rounded-lg border px-5 py-2 text-sm font-bold transition ${
                  isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t('Cancel', 'បោះបង់')}
              </button>
              <button
                type="button"
                onClick={() => { setReceiveVisibleCols(new Set(receiveColDraft)); setShowReceiveCols(false) }}
                className="rounded-lg bg-primary px-5 py-2 text-sm font-black text-white shadow-md shadow-primary/20 transition hover:bg-primary-600"
              >
                {t('Apply', 'អនុវត្ត')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ---------- Issue / Adjustment List: Choose Column modal ---------- */}
      {showDocCols && (
        <Modal open onClose={() => setShowDocCols(false)} title={t('Choose Column', 'ជ្រើសរើសជួរឈរ')}>
          <p className={`mb-3 text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {t('Code is always shown.', 'កូដត្រូវបានបង្ហាញជានិច្ច។')}
          </p>
          {/* checkbox grid — the entity columns (Code is always shown) */}
          <div className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
            {docOptionalCols.map((col) => {
              const checked = docColDraft.has(col.key)
              return (
                <label
                  key={col.key}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    checked ? (isDark ? 'text-white font-bold' : 'text-slate-900 font-bold') : (isDark ? 'text-slate-400' : 'text-slate-500')
                  } ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDocCol(col.key)}
                    className="h-4 w-4 cursor-pointer rounded accent-primary"
                    style={{ width: '16px', height: '16px', padding: 0 }}
                  />
                  {col.label[lang]}
                </label>
              )
            })}
          </div>

          {/* footer actions */}
          <div className={`mt-4 flex items-center justify-between gap-3 border-t pt-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
            <button
              type="button"
              onClick={() => setDocColDraft(new Set(docOptionalCols.map((c) => c.key)))}
              title={t('Reset to Normal', 'កំណត់ឡើងវិញតាមដើម')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
              }`}
              style={{ color: ORANGE }}
            >
              <ResetIcon /> {t('Reset to Normal', 'កំណត់ឡើងវិញតាមដើម')}
            </button>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowDocCols(false)}
                className={`rounded-lg border px-5 py-2 text-sm font-bold transition ${
                  isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t('Cancel', 'បោះបង់')}
              </button>
              <button
                type="button"
                onClick={() => { setDocVisibleCols(new Set(docColDraft)); setShowDocCols(false) }}
                className="rounded-lg bg-primary px-5 py-2 text-sm font-black text-white shadow-md shadow-primary/20 transition hover:bg-primary-600"
              >
                {t('Apply', 'អនុវត្ត')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </SectionShell>
    </PageLoader>
  )
}

/* ---------- icons ---------- */
const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.5" y2="16.5" />
  </svg>
)

const DownloadIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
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

const TrashIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
)

export default TransactionSection
