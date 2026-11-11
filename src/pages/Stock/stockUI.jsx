import { Link } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { useLanguage } from '../../../context/LanguageContext'
import { useTheme } from '../../../context/ThemeContext'
import './stockUI.css'

// Shared building blocks for the Stocks sub-module pages (master data +
// transactions). Responsive across dark (#0e1520) and light (#f8fafc) modes,
// with Primary Green var(--primary), Accent Orange var(--accent), and Navy var(--navy).

export const SectionShell = ({ icon, color = 'var(--primary)', title, subtitle, actions, children }) => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const isImg = typeof icon === 'string' && (icon.includes('/') || icon.endsWith('.png') || icon.endsWith('.svg') || icon.endsWith('.webp'))

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Link
            to="/admin/products"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] transition"
            style={{ color: 'var(--primary)' }}
          >
            <ChevronLeftIcon /> {lang === 'en' ? 'Stocks' : 'ផលិតផល'}
          </Link>
          <div className="flex items-center gap-3">
            <span
              className="flex h-12 w-12 items-center justify-center rounded-2xl p-1.5 shadow-lg shadow-black/10 ring-1"
              style={{
                background: `color-mix(in srgb, ${color} 15%, transparent)`,
                borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
              }}
            >
              {isImg ? (
                <img src={icon} alt="" className="h-8 w-8 object-contain drop-shadow-md" />
              ) : (
                <span className="text-2xl">{icon}</span>
              )}
            </span>
            <h1
              className="text-2xl font-extrabold tracking-tight md:text-3xl"
              style={{ color: 'var(--text-heading)' }}
            >
              {title[lang]}
            </h1>
          </div>
          {subtitle && (
            <p
              className="mt-1 max-w-2xl text-sm"
              style={{ color: 'var(--text-muted)' }}
            >
              {subtitle[lang]}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  )
}

// Simple labeled input/select used across all module forms
export const Field = ({ label, required, error, children }) => {
  const { isDark } = useTheme()
  return (
    <label className="block space-y-1.5">
      <span
        className="text-xs font-bold uppercase tracking-wide"
        style={{ color: 'var(--text-muted)' }}
      >
        {label} {required && <span style={{ color: 'var(--accent)' }}>*</span>}
      </span>
      {children}
      {error && <span className="block text-xs font-semibold text-red-500">{error}</span>}
    </label>
  )
}

export const TextInput = (props) => {
  const { isDark } = useTheme()
  return (
    <input
      {...props}
      className={`w-full rounded-lg border px-3 py-2.5 text-sm font-medium outline-none transition ${props.className || ''}`}
      style={{
        background: 'var(--surface)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text)',
        ...props.style,
      }}
    />
  )
}

export const SelectInput = ({ children, className = '', ...props }) => {
  const { isDark } = useTheme()
  return (
    <select
      {...props}
      className={`w-full rounded-lg border px-3 py-2.5 text-sm font-medium outline-none transition pr-10 cursor-pointer ${className}`}
      style={{
        background: 'var(--surface)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text)',
        ...props.style,
      }}
    >
      {children}
    </select>
  )
}

export const PrimaryButton = ({ children, ...props }) => (
  <button
    type="button"
    {...props}
    className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black shadow-lg transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
    style={{
      background: 'var(--primary)',
      color: 'var(--on-primary)',
      boxShadow: '0 4px 14px 0 rgba(var(--primary-rgb), 0.35)',
      ...props.style,
    }}
  >
    {children}
  </button>
)

export const GhostButton = ({ children, ...props }) => {
  const { isDark } = useTheme()
  return (
    <button
      type="button"
      {...props}
      className="inline-flex items-center justify-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40"
      style={{
        borderColor: 'var(--border-strong)',
        color: 'var(--text)',
        background: isDark ? 'transparent' : '#ffffff',
        ...props.style,
      }}
    >
      {children}
    </button>
  )
}

// Modal wrapper — click outside closes; Escape handled by caller if needed.
export const Modal = ({ open, onClose, title, children, wide }) => {
  const { isDark } = useTheme()
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center modal-overlay p-3 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={`max-h-[90vh] w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} overflow-y-auto rounded-2xl border p-4 sm:p-6 shadow-2xl modal-panel scrollbar-thin`}
        style={{
          background: 'var(--surface-elevated)',
          borderColor: isDark ? '#233348' : '#e2e8f0',
          color: isDark ? '#f1f5f9' : '#1e293b',
          boxShadow: isDark ? '0 25px 50px -12px rgba(0, 0, 0, 0.7)' : '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mb-4 flex items-center justify-between pb-2 border-b"
          style={{ borderColor: isDark ? '#233348' : '#f1f5f9' }}
        >
          <h3
            className="text-sm sm:text-base font-extrabold"
            style={{ color: 'var(--text-heading)' }}
          >
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg transition"
            style={{
              color: 'var(--text-muted)',
            }}
          >
            <XIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

// Data-table shell with consistent header styling and an empty state.
export const DataTable = ({ headers, rows, emptyText, emptyIcon = '📋' }) => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  return (
    <section
      className="overflow-hidden rounded-2xl border shadow-xl"
      style={{
        background: 'var(--surface-elevated)',
        borderColor: isDark ? '#233348' : '#e2e8f0',
        boxShadow: isDark ? '0 10px 25px -5px rgba(0,0,0,0.5)' : '0 4px 14px rgba(0,0,0,0.05)',
      }}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr
              className="border-b text-xs font-bold uppercase tracking-wide"
              style={{
                background: isDark ? 'rgba(15, 23, 42, 0.6)' : '#f8fafc',
                borderColor: isDark ? '#233348' : '#e2e8f0',
                color: 'var(--text-muted)',
              }}
            >
              {headers.map((h) => (
                <th key={typeof h === 'string' ? h : JSON.stringify(h)} className="whitespace-nowrap px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length} className="px-4 py-14 text-center">
                  <span
                    className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full text-2xl"
                    style={{ background: 'var(--surface-sunken)' }}
                  >
                    {emptyIcon}
                  </span>
                  <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{emptyText[lang]}</p>
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr
                  key={row.id ?? i}
                  className="border-b transition last:border-0"
                  style={{
                    borderColor: isDark ? '#233348' : '#f1f5f9',
                    color: isDark ? '#f1f5f9' : '#1e293b',
                  }}
                >
                  {row.cells.map((cell, j) => (
                    <td key={j} className={`whitespace-nowrap px-4 py-3 ${row.cellClass?.(j) || ''}`}>{cell}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// Small status pill
export const Pill = ({ tone = 'green', children }) => {
  const TONES = {
    green: ['rgba(var(--primary-rgb),0.15)', 'var(--primary)'],
    orange: ['rgba(var(--accent-rgb),0.15)', 'var(--accent)'],
    red: ['rgba(244,63,94,0.15)', '#FB7185'],
    slate: ['rgba(148,163,184,0.12)', '#CBD5E1'],
    blue: ['rgba(56,189,248,0.12)', '#7DD3FC'],
  }
  const [bg, fg] = TONES[tone] || TONES.slate
  return (
    <span className="inline-block rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ backgroundColor: bg, color: fg }}>
      {children}
    </span>
  )
}

// Confirmation Modal Dialog (for Save & Delete actions)
export const ConfirmModal = ({
  open,
  onClose,
  onConfirm,
  title = { en: 'Confirm Action', kh: 'បញ្ជាក់សកម្មភាព' },
  message = { en: 'Are you sure you want to proceed?', kh: 'តើអ្នកប្រាកដជាចង់បន្តឬ?' },
  confirmText,
  cancelText = { en: 'Cancel', kh: 'បោះបង់' },
  type = 'danger', // 'danger' | 'save' | 'primary' | 'warning'
  loading = false,
  zIndex = 10000,
}) => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const t = (val) => (typeof val === 'object' && val !== null ? (lang === 'en' ? val.en : val.kh) : val)

  if (!open) return null

  const isDanger = type === 'danger'
  const isSave = type === 'save' || type === 'primary'

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center modal-overlay p-3 sm:p-4" style={{ zIndex }} onClick={() => { if (!loading) onClose?.() }}>
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md overflow-hidden rounded-3xl border p-5 sm:p-6 shadow-2xl modal-panel"
        style={{
          background: 'var(--surface-elevated)',
          borderColor: isDark ? '#233348' : '#e2e8f0',
          boxShadow: isDark ? '0 25px 50px -12px rgba(0, 0, 0, 0.8)' : '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-4">
          <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${
            isDanger ? 'bg-red-500/20 text-red-400' : isSave ? 'bg-green-500/20 text-green-400' : 'bg-amber-500/20 text-amber-400'
          }`}>
            {isDanger ? '🗑️' : isSave ? '💾' : '⚠️'}
          </div>

          <div className="flex-1 min-w-0">
            <h3
              className="text-base font-extrabold"
              style={{ color: 'var(--text-heading)' }}
            >
              {t(title)}
            </h3>
            <p
              className="mt-1.5 text-xs leading-relaxed font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              {t(message)}
            </p>
          </div>
        </div>

        <div
          className="mt-6 flex items-center justify-end gap-3 border-t pt-4"
          style={{ borderColor: isDark ? '#233348' : '#f1f5f9' }}
        >
          <GhostButton onClick={onClose} disabled={loading}>
            {t(cancelText)}
          </GhostButton>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black shadow-lg transition active:scale-95 disabled:opacity-50 ${
              isDanger
                ? 'bg-red-600 text-white shadow-red-600/30 hover:bg-red-500'
                : 'text-white'
            }`}
            style={!isDanger ? {
              background: 'var(--primary)',
              boxShadow: '0 4px 14px 0 rgba(var(--primary-rgb), 0.35)',
            } : undefined}
          >
            {loading ? (lang === 'en' ? 'Processing…' : 'កំពុងដំណើរការ…') : t(confirmText || (isDanger ? { en: 'Confirm Delete', kh: 'បញ្ជាក់ការលុប' } : { en: 'Confirm', kh: 'យល់ព្រម' }))}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

/* ---------- icons ---------- */
const ChevronLeftIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <polyline points="15 18 9 12 15 6" />
  </svg>
)

const XIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
)
