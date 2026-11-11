import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLanguage } from '../../../context/LanguageContext'
import { useTheme } from '../../../context/ThemeContext'
import { adminUnitAPI, adminProductAPI } from '../../../api/api'
import { SectionShell, Field, TextInput, PrimaryButton, GhostButton, Modal, Pill, ConfirmModal } from './stockUI'
import './Units.css'

const ORANGE = 'var(--accent)'

// Columns offered in the "Choose Column" modal — the 4 entity fields.
// "code" is the identity column and is always shown.
const COLUMN_DEFS = [
  { key: 'description', label: { en: 'Description', kh: 'ការពិពណ៌នា' } },
  { key: 'nameKh', label: { en: 'Second Language', kh: 'ភាសាទី២' } },
  { key: 'factor', label: { en: 'Factor', kh: 'កត្តា' } },
  { key: 'active', label: { en: 'Active', kh: 'ដំណើរការ' } },
]
const DEFAULT_COLS = ['description', 'nameKh', 'factor', 'active']

const T = {
  subtitle: {
    en: 'Define units such as kg, g, L, ml and piece.',
    kh: 'កំណត់ឯកតាដូចជា គីឡូ ក្រាម លីត្រ មីលីលីត្រ និងដុំ។',
  },
  newBtn: { en: '+ New Unit', kh: '+ ឯកតាថ្មី' },
  // filter bar
  searchByLabel: { en: 'Search By', kh: 'ស្វែងរកដោយ' },
  byCode: { en: 'Code', kh: 'កូដ' },
  byDescription: { en: 'Description', kh: 'ការពិពណ៌នា' },
  bySecondLang: { en: 'Second Language', kh: 'ភាសាទី២' },
  searchPlaceholder: {
    en: 'Type to search units…',
    kh: 'បញ្ចូលដើម្បីស្វែងរកឯកតា…',
  },
  statusLabel: { en: 'Status', kh: 'ស្ថានភាព' },
  allUnits: { en: 'All Units', kh: 'ឯកតាទាំងអស់' },
  activeOnly: { en: 'Active', kh: 'ដំណើរការ' },
  inactiveOnly: { en: 'Inactive', kh: 'អសកម្ម' },
  chooseColumn: { en: 'Choose Column', kh: 'ជ្រើសរើសជួរឈរ' },
  resetCols: { en: 'Reset to Normal', kh: 'កំណត់ឡើងវិញតាមដើម' },
  cancel: { en: 'Cancel', kh: 'បោះបង់' },
  apply: { en: 'Apply', kh: 'អនុវត្ត' },
  noResults: { en: 'No units match your filters.', kh: 'រកមិនឃើញឯកតាវាស់តាមតម្រូវការ។' },
  // columns
  code: { en: 'Code', kh: 'កូដ' },
  description: { en: 'Description', kh: 'ការពិពណ៌នា' },
  secondLang: { en: 'Second Language', kh: 'ភាសាទី២' },
  factor: { en: 'Factor', kh: 'កត្តា' },
  active: { en: 'Active', kh: 'ដំណើរការ' },
  // form
  newTitle: { en: 'Create Unit', kh: 'បង្កើតឯកតា' },
  editTitle: { en: 'Edit Unit', kh: 'កែឯកតា' },
  autoGenTitle: {
    en: 'Leave blank and the backend generates the next free UN code — or type your own',
    kh: 'ទុកចំហចង់បាន — ម៉ាស៊ីនមេនឹងបង្កើតកូដ UN បន្ទាប់ដោយស្វ័យប្រវត្តិ — ឬបញ្ចូលដោយខ្លួនឯង',
  },
  descPlaceholder: { en: 'e.g. Kilogram (kg)', kh: 'ឧ. គីឡូក្រាម' },
  secondLangPlaceholder: { en: 'ឧ. គីឡូក្រាម', kh: 'ឧ. គីឡូក្រាម' },
  factorHint: {
    en: 'Conversion factor relative to the base unit, e.g. kg = 1000, g = 1',
    kh: 'កត្តាបំលែងទាក់ទងនឹងឯកតាមូលដ្ឋាន ឧ. គីឡូ = ១០០០ ក្រាម = ១',
  },
  edit: { en: 'Edit', kh: 'កែ' },
  delete: { en: 'Delete', kh: 'លុប' },
  create: { en: 'Create', kh: 'បង្កើត' },
  save: { en: 'Save', kh: 'រក្សាទុក' },
  deleteConfirm: { en: 'Delete this unit?', kh: 'លុបឯកតានេះ?' },
  confirmDelete: { en: 'Confirm Delete', kh: 'បញ្ជាក់ការលុប' },
  deleteWarning: { en: 'This action cannot be undone.', kh: 'សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។' },
  deleteFailed: { en: 'Could not delete this unit. Please try again.', kh: 'មិនអាចលុបឯកតានេះបានទេ។ សូមព្យាយាមម្ដងទៀត។' },
  empty: { en: 'Nothing here yet — create your first unit.', kh: 'មិនទាន់មានទិន្នន័យទេ — បង្កើតជួរដេកដំបូងរបស់អ្នក។' },
  loadFailed: { en: 'Could not load units from the server.', kh: 'មិនអាចផ្ទុកឯកតាពីម៉ាស៊ីនមេបានទេ។' },
}

const t = (key, lang) => T[key][lang]

// Left/right slide toggle used for the Active tick box.
// A plain <span> wraps it (NOT <label>) — clicking a label around a button
// re-fires the click, toggling twice and cancelling the slide animation.
export const ToggleSwitch = ({ checked, onChange, label }) => {
  const { isDark } = useTheme()
  return (
    <span className="flex cursor-pointer select-none items-center gap-2.5" onClick={onChange}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        tabIndex={-1}
        className={`pointer-events-none relative block h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
          checked ? '' : isDark ? 'bg-slate-700' : 'bg-slate-300'
        }`}
        style={checked ? { backgroundColor: 'var(--primary)' } : {}}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${
            checked ? 'translate-x-[20px]' : 'translate-x-0'
          }`}
        />
      </button>
      {label && <span className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{label}</span>}
    </span>
  )
}

// Status dot shown in the table's Active column.
const Dot = ({ on }) => {
  const { isDark } = useTheme()
  return (
    <span
      className="inline-block h-2.5 w-2.5 rounded-full"
      style={{ backgroundColor: on ? 'var(--primary)' : isDark ? '#475569' : '#cbd5e1' }}
      title={on ? '✓' : '—'}
    />
  )
}

const EMPTY_FORM = { id: null, code: '', description: '', nameKh: '', factor: '', active: true }

export const Units = () => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const [items, setItems] = useState([])
  const [loadError, setLoadError] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  // Filter bar state — same shape as the Product Groups page
  const [query, setQuery] = useState('')
  const [searchBy, setSearchBy] = useState('description') // code | description | nameKh
  const [status, setStatus] = useState('all') // all | active | inactive
  // choose-column modal: draft edits live here until "Apply"
  const [visibleCols, setVisibleCols] = useState(new Set(DEFAULT_COLS))
  const [showColModal, setShowColModal] = useState(false)
  const [colDraft, setColDraft] = useState(new Set(DEFAULT_COLS))

  // Fetch the unit list; `refresh` is also used after create/update/delete.
  // State updates only happen in the async callbacks, never synchronously
  // inside the effect body.
  const refresh = useCallback(async () => {
    try {
      const [uRes, prdRes] = await Promise.allSettled([
        adminUnitAPI.getAll(),
        adminProductAPI.getAll(),
      ])

      let unitList = []
      if (uRes.status === 'fulfilled' && Array.isArray(uRes.value?.data)) {
        unitList = [...uRes.value.data]
      }

      // Check if products have units of measure not yet in unitList
      if (prdRes.status === 'fulfilled' && Array.isArray(prdRes.value?.data)) {
        const prdUoms = [...new Set(prdRes.value.data.map((p) => p.uom).filter((u) => u && String(u).trim() !== ''))]
        const existingNames = new Set(unitList.map((u) => (u.description || u.code || '').trim().toLowerCase()))

        for (const uName of prdUoms) {
          const clean = String(uName).trim()
          if (!existingNames.has(clean.toLowerCase())) {
            const created = await adminUnitAPI.create({
              description: clean,
              nameKh: clean,
              factor: 1,
              active: true,
            })
            if (created?.data) {
              unitList = [created.data, ...unitList]
              existingNames.add(clean.toLowerCase())
            }
          }
        }
      }

      setItems(unitList)
      setLoadError(null)
    } catch (err) {
      setLoadError(err.message || T.loadFailed[lang])
    }
  }, [lang])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    const handleSync = () => refresh()
    window.addEventListener('units_updated', handleSync)
    window.addEventListener('products_updated', handleSync)
    window.addEventListener('storage', handleSync)
    return () => {
      window.removeEventListener('units_updated', handleSync)
      window.removeEventListener('products_updated', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [refresh])

  const filtered = items.filter((it) => {
    // text search restricted to the chosen field
    if (query.trim()) {
      const needle = query.trim().toLowerCase()
      const hay = String(it[searchBy] ?? '').toLowerCase()
      if (!hay.includes(needle)) return false
    }
    // status filter
    if (status === 'active' && it.active === false) return false
    if (status === 'inactive' && it.active !== false) return false
    return true
  })

  // keep at least one column visible so the table never renders empty-headed
  const toggleColDraft = (key) =>
    setColDraft((prev) => {
      const next = new Set(prev)
      if (next.has(key)) {
        if (next.size > 1) next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })

  const openColModal = () => {
    setColDraft(new Set(visibleCols))
    setShowColModal(true)
  }

  const applyColumns = () => {
    setVisibleCols(new Set(colDraft))
    setShowColModal(false)
  }

  // restore the default column selection inside the open modal
  const resetColumns = () => setColDraft(new Set(DEFAULT_COLS))

  const openAdd = () => {
    setForm({ ...EMPTY_FORM })
    setFormOpen(true)
  }

  const openEdit = (item) => {
    setForm({
      id: item.id,
      code: item.code || '',
      description: item.description || '',
      nameKh: item.nameKh || '',
      // keep the raw backend value; '' renders as an empty input
      factor: item.factor ?? '',
      active: item.active !== false,
    })
    setFormOpen(true)
  }

  // Code is optional: leave it blank and the backend assigns the next free
  // UN-#### automatically; a typed code must be unique (409 otherwise).
  // Factor is parsed to a number — blank clears it on the backend.
  const saveForm = async (e) => {
    e.preventDefault()
    const factorRaw = String(form.factor).trim()
    const payload = {
      code: form.code.trim() || undefined,
      description: form.description.trim(),
      nameKh: form.nameKh.trim() || undefined,
      factor: factorRaw === '' || isNaN(Number(factorRaw)) ? null : Number(factorRaw),
      active: form.active,
    }
    try {
      if (form.id != null) await adminUnitAPI.update(form.id, payload)
      else await adminUnitAPI.create(payload)
      setFormOpen(false)
      refresh()
    } catch (err) {
      window.alert(err.message)
    }
  }

  const removeItem = (item) => {
    setDeleteError('')
    setPendingDelete(item)
  }

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return
    setDeleting(true)
    setDeleteError('')
    try {
      const response = await adminUnitAPI.delete(pendingDelete.id)
      if (response?.success === false) throw new Error(response.message || t('deleteFailed', lang))
      setPendingDelete(null)
      await refresh()
    } catch (err) {
      setDeleteError(err.message || t('deleteFailed', lang))
    } finally {
      setDeleting(false)
    }
  }

  // cell renderer per visible column key
  const renderCell = (item, key) => {
    switch (key) {
      case 'code':
        return <span className="font-mono font-semibold" style={{ color: 'var(--primary)' }}>{item.code || '—'}</span>
      case 'description':
        return <span className={isDark ? 'text-slate-200' : 'text-slate-800'}>{item.description || '—'}</span>
      case 'nameKh':
        return <span className={isDark ? 'text-slate-200' : 'text-slate-800'}>{item.nameKh || '—'}</span>
      case 'factor':
        return <span className={`font-mono ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{item.factor ?? '—'}</span>
      case 'active':
        return <Dot on={item.active !== false} />
      default:
        return null
    }
  }

  // adaptive select styling with brand green focus
  const selectCls = `w-full rounded-lg border px-3 pr-10 py-2.5 text-sm font-medium outline-none transition cursor-pointer ${
    isDark
      ? 'border-slate-700/70 bg-slate-950/60 text-white hover:border-slate-600 focus:bg-slate-950'
      : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 focus:bg-white'
  } focus:border-primary focus:ring-4 focus:ring-primary/15`

  const ghostBtnCls = `inline-flex items-center justify-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
    isDark
      ? 'border-slate-700 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
      : 'border-slate-300 text-slate-700 bg-white hover:border-slate-400 hover:bg-slate-100'
  }`

  return (
    <SectionShell
      icon="⚖️"
      color="var(--primary)"
      title={{ en: 'Units', kh: 'ឯកតា' }}
      subtitle={T.subtitle}
      actions={<PrimaryButton onClick={openAdd}>{t('newBtn', lang)}</PrimaryButton>}
    >
      {loadError && (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300">
          {loadError}
        </p>
      )}

      {/* Data table card */}
      <section className={`overflow-hidden rounded-2xl border shadow-xl ${
        isDark ? 'border-slate-700/60 bg-slate-900/80 shadow-black/20' : 'border-slate-200 bg-white shadow-slate-200/50'
      }`}>
        {/* Filter bar */}
        <div className={`flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center ${
          isDark ? 'border-slate-700/60' : 'border-slate-200'
        }`}>
          {/* Search By dropdown */}
          <select
            value={searchBy}
            onChange={(e) => setSearchBy(e.target.value)}
            aria-label={t('searchByLabel', lang)}
            className={`${selectCls} w-full sm:w-auto sm:min-w-[170px]`}
          >
            <option value="code">{t('searchByLabel', lang)}: {t('byCode', lang)}</option>
            <option value="description">{t('searchByLabel', lang)}: {t('byDescription', lang)}</option>
            <option value="nameKh">{t('searchByLabel', lang)}: {t('bySecondLang', lang)}</option>
          </select>

          {/* Search input */}
          <div className="relative min-w-0 flex-1">
            <span className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${
              isDark ? 'text-slate-500' : 'text-slate-400'
            }`}></span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchPlaceholder', lang)}
              className={`w-full rounded-lg border py-2.5 pl-10 pr-4 text-sm outline-none transition ${
                isDark
                  ? 'border-slate-700/70 bg-slate-950/60 text-white placeholder:text-slate-500 focus:bg-slate-950'
                  : 'border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:bg-white'
              } focus:border-primary focus:ring-4 focus:ring-primary/15`}
            />
          </div>

          {/* Status dropdown */}
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label={t('statusLabel', lang)}
            className={`${selectCls} w-full sm:w-auto sm:min-w-[150px]`}
          >
            <option value="all">{t('allUnits', lang)}</option>
            <option value="active">{t('activeOnly', lang)}</option>
            <option value="inactive">{t('inactiveOnly', lang)}</option>
          </select>

          {/* Choose Column trigger */}
          <button type="button" onClick={openColModal} title={t('chooseColumn', lang)} className={ghostBtnCls}>
            <ColumnsIcon /> <span className="hidden xl:inline">{t('chooseColumn', lang)}</span>
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className={`border-b text-xs font-bold uppercase tracking-wide ${
                isDark ? 'border-slate-700/60 bg-slate-800/40 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}>
                <th className="whitespace-nowrap px-4 py-3">{t('code', lang)}</th>
                {COLUMN_DEFS.filter((col) => visibleCols.has(col.key)).map((col) => (
                  <th key={col.key} className="whitespace-nowrap px-4 py-3">{col.label[lang]}</th>
                ))}
                <th className="w-24 px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={2 + visibleCols.size} className="px-4 py-14 text-center">
                    <span className={`mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full ${
                      isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                    }`}></span>
                    <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {items.length === 0 ? t('empty', lang) : t('noResults', lang)}
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className={`border-b transition last:border-0 ${
                    isDark ? 'border-slate-800/60 hover:bg-slate-800/40' : 'border-slate-200 hover:bg-slate-50/80'
                  }`}>
                    <td className="whitespace-nowrap px-4 py-3">{renderCell(item, 'code')}</td>
                    {COLUMN_DEFS.filter((col) => visibleCols.has(col.key)).map((col) => (
                      <td key={col.key} className="whitespace-nowrap px-4 py-3">{renderCell(item, col.key)}</td>
                    ))}
                    <td className="px-4 py-3">
                      <span className="flex items-center justify-end gap-2">
                        <GhostButton onClick={() => openEdit(item)}>{t('edit', lang)}</GhostButton>
                        <button
                          type="button"
                          onClick={() => removeItem(item)}
                          className="transition hover:scale-110"
                          style={{ color: ORANGE }}
                          aria-label={t('delete', lang)}
                          title={t('delete', lang)}
                        >
                          <TrashIcon />
                        </button>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Choose Column modal */}
      {showColModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowColModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('chooseColumn', lang)}
            className={`w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl ${
              isDark ? 'border-slate-700 bg-slate-900 shadow-black/40' : 'border-slate-200 bg-white shadow-xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* header */}
            <div className={`flex items-center justify-between border-b px-5 py-4 ${
              isDark ? 'border-slate-700/60' : 'border-slate-200'
            }`}>
              <h3 className={`text-base font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>{t('chooseColumn', lang)}</h3>
              <button
                type="button"
                onClick={() => setShowColModal(false)}
                aria-label={t('cancel', lang)}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  isDark ? 'text-slate-500 hover:bg-slate-800 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                }`}
              >
                <XSmallIcon />
              </button>
            </div>

            {/* checkbox grid — the 3 entity columns (Code is always shown) */}
            <div className="grid grid-cols-1 gap-x-6 gap-y-1 p-5 sm:grid-cols-2">
              {COLUMN_DEFS.map((col) => {
                const checked = colDraft.has(col.key)
                return (
                  <label
                    key={col.key}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                      checked
                        ? isDark ? 'text-white' : 'text-slate-900 font-bold'
                        : isDark ? 'text-slate-400' : 'text-slate-600'
                    } ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColDraft(col.key)}
                      className="h-4 w-4 cursor-pointer rounded accent-primary"
                    />
                    {col.label[lang]}
                  </label>
                )
              })}
            </div>

            {/* footer actions */}
            <div className={`flex items-center justify-between gap-3 border-t px-5 py-4 ${
              isDark ? 'border-slate-700/60' : 'border-slate-200'
            }`}>
              <button
                type="button"
                onClick={resetColumns}
                title={t('resetCols', lang)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                  isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
                style={{ color: ORANGE }}
              >
                <ResetIcon /> {t('resetCols', lang)}
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowColModal(false)}
                  className={`rounded-lg border px-5 py-2 text-sm font-bold transition ${
                    isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {t('cancel', lang)}
                </button>
                <button
                  type="button"
                  onClick={applyColumns}
                  className="rounded-lg px-5 py-2 text-sm font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
                  style={{
                    backgroundColor: 'var(--primary)',
                    boxShadow: '0 4px 14px 0 rgba(var(--primary-rgb), 0.35)',
                  }}
                >
                  {t('apply', lang)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {pendingDelete && createPortal(
        <ConfirmModal
          open
          title={T.deleteConfirm}
          message={`${pendingDelete.code || ''} — ${pendingDelete.description || pendingDelete.nameKh || ''}. ${t('deleteWarning', lang)}${deleteError ? ` ${deleteError}` : ''}`}
          confirmText={T.confirmDelete}
          cancelText={T.cancel}
          type="danger"
          loading={deleting}
          zIndex={10000}
          onClose={() => { if (!deleting) { setPendingDelete(null); setDeleteError('') } }}
          onConfirm={confirmDelete}
        />,
        document.body
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={form.id == null ? t('newTitle', lang) : t('editTitle', lang)}
      >
        <form onSubmit={saveForm}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Code — Auto-generated by the backend when left blank */}
            <Field label={t('code', lang)}>
              <div className="flex items-center gap-2">
                <TextInput value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="UN-0001" />
                {!form.id && !form.code && (
                  <Pill tone="green">AUTO</Pill>
                )}
              </div>
              <span className="mt-1 block text-xs text-slate-500">{t('autoGenTitle', lang)}</span>
            </Field>

            <Field label={t('secondLang', lang)}>
              <TextInput
                value={form.nameKh}
                onChange={(e) => setForm({ ...form, nameKh: e.target.value })}
                placeholder={t('secondLangPlaceholder', lang)}
              />
            </Field>

            <Field label={t('description', lang)} required>
              <TextInput
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder={t('descPlaceholder', lang)}
              />
            </Field>

            {/* Factor — conversion relative to the base unit (optional) */}
            <Field label={t('factor', lang)}>
              <TextInput
                type="number"
                step="any"
                value={form.factor}
                onChange={(e) => setForm({ ...form, factor: e.target.value })}
                placeholder="e.g. 1000"
              />
              <span className="mt-1 block text-xs text-slate-500">{t('factorHint', lang)}</span>
            </Field>
          </div>

          <div className="mt-4 flex flex-wrap gap-6">
            <ToggleSwitch
              checked={form.active}
              onChange={() => setForm({ ...form, active: !form.active })}
              label={t('active', lang)}
            />
          </div>

          <div className="mt-5 flex justify-end gap-3">
            <GhostButton onClick={() => setFormOpen(false)}>{t('cancel', lang)}</GhostButton>
            <PrimaryButton type="submit" disabled={!String(form.description).trim()}>
              {form.id == null ? t('create', lang) : t('save', lang)}
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </SectionShell>
  )
}

/* ---------- icons ---------- */

const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.5" y2="16.5" />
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

const XSmallIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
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

export default Units
