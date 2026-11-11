import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { STOCK_AREAS } from '../utils/productLocationStock';
import './ProductStockLocationsModal.css';

export default function ProductStockLocationsModal({ product: selectedStockProduct, onClose, lang = 'en', isDark = false }) {
  const closeButton = useRef(null);
  const dialog = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    const handleKey = event => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      if (event.key === 'Tab') {
        const buttons = dialog.current?.querySelectorAll('button');
        if (!buttons?.length) return;
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
      previous?.focus({ preventScroll: true });
    };
  }, [onClose]);
  const tr = (en, kh) => (lang === 'en' ? en : kh)
  const locs = Array.isArray(selectedStockProduct.stockLocations) ? selectedStockProduct.stockLocations : []
  const AREA_STYLE = {
    STORE: { icon: '🏬', color: '#16a34a' },
    STOCK_ROOM: { icon: '📦', color: '#7c3aed' },
    WAREHOUSE: { icon: '🏭', color: '#d97706' },
  }
  const areaTotals = STOCK_AREAS.map((ar) => {
    const rows = locs.filter((l) => l.locationArea === ar.id)
    return {
      ...ar,
      ...(AREA_STYLE[ar.id] || { icon: '📍', color: '#64748b' }),
      count: rows.length,
      qty: rows.reduce((s, l) => s + (Number(l.qty) || 0), 0),
    }
  })
  const grandTotal = locs.reduce((sum, loc) => sum + (Number(loc.qty) || 0), 0)
  const maxQty = Math.max(1, ...locs.map((l) => Number(l.qty) || 0))
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const expiryState = (d) => {
    if (!d) return null
    const dt = new Date(d)
    if (Number.isNaN(dt.getTime())) return null
    const days = Math.round((dt - today) / 86400000)
    if (days < 0) return { tone: 'red', label: tr('Expired', 'ផុតកំណត់') }
    if (days <= 30) return { tone: 'amber', label: tr(`${days}d left`, `នៅសល់ ${days} ថ្ងៃ`) }
    return null
  }
  const sorted = [...locs].sort((a, b) => {
    const order = { STORE: 0, STOCK_ROOM: 1, WAREHOUSE: 2 }
    return (order[a.locationArea] ?? 9) - (order[b.locationArea] ?? 9) || (Number(b.qty) || 0) - (Number(a.qty) || 0)
  })
  const productTitle = (lang === 'kh' ? selectedStockProduct.name?.kh : selectedStockProduct.name?.en) || selectedStockProduct.description || '—'
  const unit = selectedStockProduct.uom || selectedStockProduct.unit?.en || ''
  const muted = isDark ? 'text-slate-400' : 'text-slate-500'
  const surface = isDark ? 'bg-slate-800/50 border-slate-700/70' : 'bg-slate-50 border-slate-200'

  return createPortal(
    <div
      className="product-stock-locations-overlay bg-black/60 backdrop-blur-sm"
      onClick={() => onClose()}
    >
      <div
        role="dialog"
        ref={dialog}
        aria-modal="true"
        aria-label={tr('Stock On Hand per Location', 'ស្តុកនៅសល់តាមទីតាំង')}
        onClick={(e) => e.stopPropagation()}
        className={`product-stock-locations-dialog flex flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className={`shrink-0 flex items-start gap-4 px-6 py-5 border-b ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          {selectedStockProduct.image ? (
            <img
              src={selectedStockProduct.image}
              alt=""
              className={`h-14 w-14 shrink-0 rounded-xl object-cover border ${isDark ? 'border-slate-700' : 'border-slate-200'}`}
              onError={(e) => { e.currentTarget.style.display = 'none' }}
            />
          ) : (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-2xl" style={{ background: 'rgba(var(--primary-rgb),0.15)' }}>📍</span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
              {tr('Stock On Hand per Location', 'ស្តុកនៅសល់តាមទីតាំង')}
            </p>
            <h3 className="mt-0.5 truncate text-lg font-black" title={productTitle}>{productTitle}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-mono">
              {selectedStockProduct.code && (
                <span className={`rounded-md px-2 py-0.5 ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                  {tr('Code', 'កូដ')}: {selectedStockProduct.code}
                </span>
              )}
              {selectedStockProduct.barcode && (
                <span className={`rounded-md px-2 py-0.5 ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                  ║▌ {selectedStockProduct.barcode}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose()}
            ref={closeButton}
            aria-label={tr('Close', 'បិទ')}
            style={{ width: 34, height: 34, padding: 0 }}
            className={`shrink-0 rounded-lg flex items-center justify-center transition ${
              isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Area summary cards */}
          <div className="product-stock-locations-summary">
            {areaTotals.map((ar) => (
              <div key={ar.id} className={`rounded-xl border p-3 ${surface}`} style={{ borderLeft: `4px solid ${ar.color}` }}>
                <div className={`flex items-center gap-1.5 text-[11px] font-bold ${muted}`}>
                  <span>{ar.icon}</span>
                  <span className="truncate">{ar[lang] || ar.en}</span>
                </div>
                <div className="mt-1 text-xl font-black" style={{ color: ar.qty > 0 ? ar.color : undefined }}>
                  {ar.qty}
                </div>
                <div className={`text-[10px] ${muted}`}>
                  {ar.count} {tr(ar.count === 1 ? 'location' : 'locations', 'ទីតាំង')}
                </div>
              </div>
            ))}
            <div className="product-stock-locations-total rounded-xl p-3 text-white" style={{ background: 'linear-gradient(135deg, var(--primary), var(--primary-600))' }}>
              <div className="text-[11px] font-bold opacity-90">∑ {tr('Total On Hand', 'សរុប')}</div>
              <div className="mt-1 text-xl font-black">{grandTotal}</div>
              <div className="text-[10px] opacity-90">{unit || tr('units', 'ឯកតា')} · {locs.length} {tr('rows', 'ជួរ')}</div>
            </div>
          </div>

          {/* Location rows */}
          {sorted.length === 0 ? (
            <div className={`rounded-xl border border-dashed py-10 text-center ${isDark ? 'border-slate-700' : 'border-slate-300'}`}>
              <div className="text-3xl">📭</div>
              <p className={`mt-2 text-sm font-semibold ${muted}`}>
                {tr('No location records found for this product.', 'មិនមានទិន្នន័យទីតាំងសម្រាប់ផលិតផលនេះទេ។')}
              </p>
            </div>
          ) : (
            <div className={`overflow-hidden rounded-xl border ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
              <div className={`hidden sm:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.2fr)] gap-3 px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider ${
                isDark ? 'bg-slate-800/60 text-slate-400' : 'bg-slate-100 text-slate-500'
              }`}>
                <span>{tr('Location Code', 'កូដទីតាំង')}</span>
                <span>{tr('Area', 'តំបន់')}</span>
                <span>{tr('Batch / Expiry', 'ឡូត៍ / ផុតកំណត់')}</span>
                <span className="text-right">{tr('Qty On Hand', 'ចំនួន')}</span>
              </div>
              <ul className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                {sorted.map((loc, idx) => {
                  const ar = areaTotals.find((a) => a.id === loc.locationArea)
                  const color = ar?.color || '#64748b'
                  const qty = Number(loc.qty)
                  const hasQty = loc.qty !== null && loc.qty !== undefined && !Number.isNaN(qty)
                  const exp = expiryState(loc.expiryDate)
                  return (
                    <li
                      key={loc.id || idx}
                      className={`grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.2fr)] sm:items-center sm:gap-3 transition ${
                        isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-mono text-[13px] font-bold" title={loc.locationCode || loc.locationFullCode}>
                          {loc.locationCode || loc.locationFullCode || '—'}
                        </div>
                        <div className={`text-[10px] font-mono ${muted}`}>v{loc.version ?? 0}</div>
                      </div>
                      <div>
                        <span
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold"
                          style={{ color, background: `color-mix(in srgb, ${color} 12%, transparent)` }}
                        >
                          {ar?.icon || '📍'} {ar?.[lang] || ar?.en || tr('Unknown', 'មិនស្គាល់')}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                        <span className={`whitespace-nowrap rounded-md px-2 py-0.5 ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                          🏷️ {loc.batchNo || '—'}
                        </span>
                        {loc.expiryDate && (
                          <span
                            className="whitespace-nowrap rounded-md px-2 py-0.5"
                            style={exp
                              ? { color: exp.tone === 'red' ? '#dc2626' : '#d97706', background: exp.tone === 'red' ? 'rgba(220,38,38,0.12)' : 'rgba(217,119,6,0.12)', fontWeight: 700 }
                              : { color: isDark ? '#cbd5e1' : '#334155', background: isDark ? 'rgba(51,65,85,0.6)' : '#f1f5f9' }}
                            title={exp?.label}
                          >
                            📅 {loc.expiryDate}{exp ? ` · ${exp.label}` : ''}
                          </span>
                        )}
                      </div>
                      <div className="sm:text-right">
                        {hasQty ? (
                          <>
                            <div className="text-base font-black">
                              {qty} <span className={`text-[11px] font-semibold ${muted}`}>{unit}</span>
                            </div>
                            <div className={`mt-1 h-1.5 w-full overflow-hidden rounded-full sm:ml-auto sm:max-w-[120px] ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                              <div className="h-full rounded-full" style={{ width: `${Math.max(4, (qty / maxQty) * 100)}%`, background: color }} />
                            </div>
                          </>
                        ) : (
                          <span className={`text-[11px] italic ${muted}`}>{tr('No quantity recorded', 'មិនទាន់មានបរិមាណ')}</span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`shrink-0 flex items-center justify-between gap-3 px-6 py-4 border-t ${isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-200 bg-slate-50/70'}`}>
          <span className={`text-xs ${muted}`}>
            {tr('Total across all locations', 'សរុបគ្រប់ទីតាំង')}: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{grandTotal} {unit}</strong>
          </span>
          <button
            type="button"
            onClick={() => onClose()}
            className="rounded-xl px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-110"
            style={{ background: 'var(--primary)', width: 'auto' }}
          >
            {tr('Close', 'បិទ')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )

}
