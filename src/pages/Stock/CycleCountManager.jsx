import { requestDeleteConfirmation } from '../../utils/confirmDelete';
import React, { useState, useEffect } from 'react'
import {
  ListChecks,
  Plus,
  Play,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Filter,
  Check,
  X,
  ShieldCheck,
  ChevronRight,
  Layers,
  ArrowRight,
  Trash2,
  AlertCircle,
  Download
} from 'lucide-react'
import * as XLSX from 'xlsx'
import { useLanguage } from '../../context/LanguageContext'
import { cycleCountAPI } from '../../api/stockApi'

export default function CycleCountManager() {
  const { lang } = useLanguage()
  const isKh = lang === 'kh' || lang === 'km'

  const [sessions, setSessions] = useState([])
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [activeSession, setActiveSession] = useState(null)
  const [loadingActiveSession, setLoadingActiveSession] = useState(false)

  // New session modal
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [zoneCode, setZoneCode] = useState('BEV')
  const [area, setArea] = useState('STORE')
  const [createdBy, setCreatedBy] = useState('Store Auditor')
  const [notes, setNotes] = useState('Routine Zone Cycle Count')
  const [creating, setCreating] = useState(false)

  // Counting inputs: map of lineId -> countedQty
  const [countedInputs, setCountedInputs] = useState({})
  const [savingCounts, setSavingCounts] = useState(false)
  const [lineFilter, setLineFilter] = useState('ALL') // ALL, DISCREPANCY, PENDING, MATCHED
  const [lineSearch, setLineSearch] = useState('')

  // Manager Approval modal/action
  const [approving, setApproving] = useState(false)
  const [approvedBy, setApprovedBy] = useState('Store Manager')
  const [approvalNotes, setApprovalNotes] = useState('Physical counts verified against system')
  const [successMessage, setSuccessMessage] = useState(null)
  const [errorMessage, setErrorMessage] = useState(null)

  const fetchSessions = async () => {
    try {
      setLoadingSessions(true)
      const res = await cycleCountAPI.listSessions()
      const list = res?.data || []
      setSessions(list)
      if (list.length > 0 && !activeSession) {
        loadSession(list[0].id)
      }
    } catch (err) {
      console.error('Failed to load cycle count sessions:', err)
    } finally {
      setLoadingSessions(false)
    }
  }

  const loadSession = async (id) => {
    try {
      setLoadingActiveSession(true)
      setSuccessMessage(null)
      setErrorMessage(null)
      const res = await cycleCountAPI.getSession(id)
      const sess = res?.data || res
      setActiveSession(sess)

      // Initialize counted inputs with existing countedQty
      const inputs = {}
      if (sess.lines) {
        sess.lines.forEach((l) => {
          if (l.countedQty !== null && l.countedQty !== undefined) {
            inputs[l.id] = l.countedQty
          }
        })
      }
      setCountedInputs(inputs)
    } catch (err) {
      console.error('Failed to load session details:', err)
    } finally {
      setLoadingActiveSession(false)
    }
  }

  useEffect(() => {
    fetchSessions()
  }, [])

  // Create Session
  const handleCreateSession = async (e) => {
    e.preventDefault()
    try {
      setCreating(true)
      setErrorMessage(null)
      const payload = {
        zoneCode: zoneCode || null,
        area: area || null,
        createdBy: createdBy || 'Store Staff',
        notes: notes || '',
      }
      const res = await cycleCountAPI.createSession(payload)
      const newSession = res?.data || res
      setShowCreateModal(false)
      fetchSessions()
      if (newSession?.id) {
        loadSession(newSession.id)
      }
      setSuccessMessage(
        isKh
          ? `វគ្គរាប់ស្តុក ${newSession?.sessionNo || ''} ត្រូវបានបង្កើតជាមួយ ${newSession?.totalLines || 0} ជួរទំនិញ។`
          : `Session ${newSession?.sessionNo || ''} created with ${newSession?.totalLines || 0} count lines.`
      )
    } catch (err) {
      setErrorMessage(err?.message || (isKh ? 'បរាជ័យក្នុងការបង្កើតវគ្គរាប់ស្តុក' : 'Failed to create count session'))
    } finally {
      setCreating(false)
    }
  }

  // Start Counting
  const handleStartCounting = async () => {
    if (!activeSession) return
    try {
      const res = await cycleCountAPI.startCounting(activeSession.id)
      setActiveSession(res?.data || res)
      setSuccessMessage(
        isKh
          ? 'របៀបរាប់ស្តុកត្រូវបានបើក! បុគ្គលិកអាចបញ្ចូលចំនួនជាក់ស្តែងបានហើយ។'
          : 'Counting mode active! Staff can now enter physical quantities.'
      )
      fetchSessions()
    } catch (err) {
      setErrorMessage(err?.message || (isKh ? 'បរាជ័យក្នុងការចាប់ផ្តើមរាប់' : 'Failed to start counting'))
    }
  }

  // Save / Record Counts
  const handleSaveCounts = async () => {
    if (!activeSession) return
    try {
      setSavingCounts(true)
      setErrorMessage(null)
      const res = await cycleCountAPI.recordCounts(activeSession.id, countedInputs)
      setActiveSession(res?.data || res)
      setSuccessMessage(
        isKh ? 'ចំនួនរាប់ជាក់ស្តែងត្រូវបានកត់ត្រាដោយជោគជ័យ។' : 'Counted quantities recorded successfully.'
      )
      fetchSessions()
    } catch (err) {
      setErrorMessage(err?.message || (isKh ? 'បរាជ័យក្នុងការកត់ត្រាចំនួនរាប់' : 'Failed to record counts'))
    } finally {
      setSavingCounts(false)
    }
  }

  // Submit for Review
  const handleSubmitReview = async () => {
    if (!activeSession) return
    try {
      const res = await cycleCountAPI.submitReview(activeSession.id)
      setActiveSession(res?.data || res)
      setSuccessMessage(
        isKh ? 'វគ្គរាប់ស្តុកត្រូវបានបញ្ជូនទៅអ្នកគ្រប់គ្រងដើម្បីពិនិត្យឡើងវិញ។' : 'Session submitted for Manager Review.'
      )
      fetchSessions()
    } catch (err) {
      setErrorMessage(err?.message || (isKh ? 'បរាជ័យក្នុងការបញ្ជូនទៅពិនិត្យ' : 'Failed to submit for review'))
    }
  }

  // Manager Approve
  const handleApprove = async () => {
    if (!activeSession) return
    const confirmPrompt = isKh
      ? 'តើអ្នកពិតជាចង់អនុម័តការរាប់ស្តុកនេះមែនទេ? ប្រព័ន្ធនឹងបង្កើតប្រតិបត្តិការកែតម្រូវ ADJUST ក្នុងសៀវភៅស្តុកដោយស្វ័យប្រវត្ត។'
      : 'Approve this cycle count? This will automatically create ADJUST stock movements in the ledger for all discrepancies.'
    if (!window.confirm(confirmPrompt)) {
      return
    }

    try {
      setApproving(true)
      setErrorMessage(null)
      const res = await cycleCountAPI.approve(activeSession.id, approvedBy, approvalNotes)
      setActiveSession(res?.data || res)
      setSuccessMessage(
        isKh
          ? 'វគ្គរាប់ស្តុកត្រូវបានអនុម័តដោយជោគជ័យ! ការកែតម្រូវសៀវភៅស្តុកត្រូវបានអនុវត្ត។'
          : `Cycle count session approved! Inventory ledger adjustments applied.`
      )
      fetchSessions()
    } catch (err) {
      setErrorMessage(err?.message || (isKh ? 'បរាជ័យក្នុងការអនុម័តវគ្គរាប់' : 'Failed to approve session'))
    } finally {
      setApproving(false)
    }
  }

  // Delete Session
  const handleDeleteSession = async (id) => {
    const confirmDelete = isKh
      ? 'តើអ្នកប្រាកដថាចង់លុបវគ្គរាប់ព្រាងនេះមែនទេ?'
      : 'Are you sure you want to delete this draft count session?'
    if (!(await requestDeleteConfirmation(confirmDelete))) return
    try {
      await cycleCountAPI.deleteSession(id)
      if (activeSession?.id === id) {
        setActiveSession(null)
      }
      fetchSessions()
    } catch (err) {
      setErrorMessage(err?.message || (isKh ? 'បរាជ័យក្នុងការលុបវគ្គរាប់' : 'Failed to delete session'))
    }
  }

  // Excel Export
  const handleExportExcel = () => {
    if (!activeSession || !activeSession.lines) return
    const rows = activeSession.lines.map((l) => ({
      'Session No': activeSession.sessionNo,
      Zone: l.zone,
      'Location Code': l.locationCode,
      'Canonical Code': l.canonicalCode || 'N/A',
      'Staff Guide': l.staffGuideName || 'N/A',
      'Product SKU': l.sku,
      'Product Name': l.productName,
      'Batch / Lot': l.batchNo || 'N/A',
      'System Qty': l.systemQty,
      'Counted Qty': l.countedQty !== null && l.countedQty !== undefined ? l.countedQty : 'UNCOUNTED',
      'Variance Qty': l.varianceQty,
      Status: l.status,
    }))

    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Cycle Count Sheet')
    XLSX.writeFile(wb, `BGroceries_${activeSession.sessionNo}_Audit_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  // Filtered lines in active session
  const lines = activeSession?.lines || []
  const filteredLines = lines.filter((line) => {
    const q = lineSearch.toLowerCase().trim()
    const matchesSearch =
      !q ||
      line.productName?.toLowerCase().includes(q) ||
      line.sku?.toLowerCase().includes(q) ||
      line.locationCode?.toLowerCase().includes(q) ||
      line.canonicalCode?.toLowerCase().includes(q) ||
      line.batchNo?.toLowerCase().includes(q)

    let matchesFilter = true
    if (lineFilter === 'DISCREPANCY') matchesFilter = line.status === 'DISCREPANCY'
    else if (lineFilter === 'PENDING') matchesFilter = line.status === 'PENDING'
    else if (lineFilter === 'MATCHED') matchesFilter = line.status === 'MATCHED'

    return matchesSearch && matchesFilter
  })

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-2xl shadow-xl border border-indigo-800/40">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
              {isKh ? 'សវនកម្មស្តុកជាប្រចាំ' : 'Perpetual Inventory Audit'}
            </span>
            <span className="text-xs text-slate-400">
              {isKh ? 'ការកែតម្រូវសៀវភៅស្តុកតឹងរ៉ឹង' : 'Strict Ledger Adjustments'}
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <ListChecks className="w-6 h-6 text-indigo-400" />
            {isKh ? 'ការរាប់ស្តុក & ការគ្រប់គ្រងគម្លាតទំនិញ' : 'Cycle Count & Discrepancy Manager'}
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            {isKh
              ? 'បង្កើតវគ្គរាប់ស្តុកតាមតំបន់ (ព្រាង -> កំពុងរាប់ -> កំពុងពិនិត្យ -> បានអនុម័ត)។ ការអនុម័តរបស់អ្នកគ្រប់គ្រងនឹងបង្កើតប្រតិបត្តិការ ADJUST ជាមួយមូលហេតុច្បាស់លាស់។'
              : 'Create zone count sessions (DRAFT -> COUNTING -> REVIEW -> APPROVED). Manager approval creates ADJUST movements with audit reason.'}
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold transition-all shadow-md active:scale-95"
        >
          <Plus className="w-4 h-4" />
          {isKh ? 'បង្កើតវគ្គរាប់ថ្មី' : 'New Count Session'}
        </button>
      </div>

      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            {successMessage}
          </div>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-700 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
            {errorMessage}
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-rose-700 hover:text-rose-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Grid: Sessions List (4 cols) & Active Session Details (8 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Sessions List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              {isKh ? `វគ្គសវនកម្ម (${sessions.length})` : `Audit Sessions (${sessions.length})`}
            </h3>
            <button
              onClick={fetchSessions}
              disabled={loadingSessions}
              className="p-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSessions ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
            {sessions.length === 0 && !loadingSessions && (
              <div className="py-8 text-center text-xs text-slate-400">
                {isKh
                  ? 'មិនមានវគ្គរាប់ស្តុកនៅឡើយទេ។ សូមចុច "បង្កើតវគ្គរាប់ថ្មី" ដើម្បីចាប់ផ្តើម។'
                  : 'No count sessions found. Click "New Count Session" to begin.'}
              </div>
            )}

            {sessions.map((s) => {
              const isSelected = activeSession?.id === s.id
              let statusBadge = 'bg-slate-100 text-slate-700'
              let statusText = s.status
              if (s.status === 'COUNTING') {
                statusBadge = 'bg-blue-100 text-blue-800 font-bold animate-pulse'
                statusText = isKh ? 'កំពុងរាប់' : 'COUNTING'
              } else if (s.status === 'REVIEW') {
                statusBadge = 'bg-amber-100 text-amber-800 font-bold'
                statusText = isKh ? 'កំពុងពិនិត្យ' : 'REVIEW'
              } else if (s.status === 'APPROVED') {
                statusBadge = 'bg-emerald-100 text-emerald-800 font-bold'
                statusText = isKh ? 'បានអនុម័ត' : 'APPROVED'
              } else if (s.status === 'DRAFT') {
                statusText = isKh ? 'ព្រាង' : 'DRAFT'
              }

              return (
                <div
                  key={s.id}
                  onClick={() => loadSession(s.id)}
                  className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-indigo-50 border-indigo-500 shadow-sm'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-mono font-bold text-slate-900 text-sm">{s.sessionNo}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider ${statusBadge}`}>
                      {statusText}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-500 flex items-center justify-between">
                    <span>{isKh ? 'តំបន់:' : 'Zone:'} <strong className="text-slate-700">{s.zoneCode || (isKh ? 'គ្រប់តំបន់' : 'All Zones')}</strong></span>
                    <span>
                      {isKh
                        ? `${s.countedLines || 0} / ${s.totalLines || 0} ជួរ`
                        : `${s.countedLines || 0} / ${s.totalLines || 0} lines`}
                    </span>
                  </div>

                  {s.discrepancyLines > 0 && (
                    <div className="mt-2 text-[11px] font-bold text-rose-600 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      {isKh ? `រកឃើញគម្លាតចំនួន ${s.discrepancyLines}` : `${s.discrepancyLines} Discrepancies Detected`}
                    </div>
                  )}

                  <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400 pt-2 border-t border-slate-100">
                    <span>{isKh ? 'ដោយ:' : 'By:'} {s.createdBy || 'Staff'}</span>
                    {s.status === 'DRAFT' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          handleDeleteSession(s.id)
                        }}
                        className="text-rose-500 hover:text-rose-700 p-0.5"
                        title={isKh ? 'លុបព្រាង' : 'Delete Draft'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right Column: Active Session Workflow & Lines */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          {!activeSession && !loadingActiveSession && (
            <div className="py-16 text-center text-slate-400">
              <ListChecks className="w-12 h-12 mx-auto mb-3 opacity-30 text-indigo-500" />
              <p className="text-base font-bold text-slate-700">{isKh ? 'មិនមានវគ្គរាប់ត្រូវបានជ្រើសរើស' : 'No session selected'}</p>
              <p className="text-xs text-slate-400 mt-1">
                {isKh ? 'សូមជ្រើសរើសវគ្គសវនកម្មនៅខាងឆ្វេង ឬបង្កើតថ្មីមួយ។' : 'Select an audit session on the left or create a new one.'}
              </p>
            </div>
          )}

          {loadingActiveSession && (
            <div className="py-16 text-center text-slate-400 animate-pulse text-xs">
              {isKh ? 'កំពុងទាញយកព័ត៌មានលម្អិត និងជួរទំនិញ...' : 'Loading session details and count lines...'}
            </div>
          )}

          {activeSession && !loadingActiveSession && (
            <>
              {/* Session Control Header */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xl font-extrabold text-slate-900">
                      {activeSession.sessionNo}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                        activeSession.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : activeSession.status === 'REVIEW'
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : activeSession.status === 'COUNTING'
                          ? 'bg-blue-100 text-blue-800 border border-blue-300'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {isKh
                        ? activeSession.status === 'APPROVED'
                          ? 'បានអនុម័ត'
                          : activeSession.status === 'REVIEW'
                          ? 'កំពុងពិនិត្យ'
                          : activeSession.status === 'COUNTING'
                          ? 'កំពុងរាប់'
                          : 'ព្រាង'
                        : activeSession.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {isKh ? 'តំបន់:' : 'Zone:'} <strong>{activeSession.zoneCode || (isKh ? 'គ្រប់តំបន់' : 'All Zones')}</strong> • {isKh ? 'បង្កើតដោយ:' : 'Created by:'} {activeSession.createdBy} • {isKh ? 'ជួរសរុប:' : 'Total Lines:'} {activeSession.totalLines}
                  </div>
                </div>

                {/* Workflow Action Buttons */}
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Status: DRAFT -> START COUNTING */}
                  {activeSession.status === 'DRAFT' && (
                    <button
                      onClick={handleStartCounting}
                      className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {isKh ? 'ចាប់ផ្តើមរាប់' : 'Start Counting'}
                    </button>
                  )}

                  {/* Status: COUNTING -> SAVE COUNTS & SUBMIT FOR REVIEW */}
                  {activeSession.status === 'COUNTING' && (
                    <>
                      <button
                        onClick={handleSaveCounts}
                        disabled={savingCounts}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {savingCounts ? (isKh ? 'កំពុងរក្សាទុក...' : 'Saving...') : (isKh ? 'រក្សាទុកចំនួនរាប់' : 'Save Counts')}
                      </button>

                      <button
                        onClick={handleSubmitReview}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        {isKh ? 'បញ្ជូនទៅពិនិត្យ' : 'Submit for Review'}
                      </button>
                    </>
                  )}

                  {/* Status: REVIEW -> MANAGER APPROVE */}
                  {activeSession.status === 'REVIEW' && (
                    <button
                      onClick={handleApprove}
                      disabled={approving}
                      className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 disabled:opacity-50"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {approving
                        ? (isKh ? 'កំពុងអនុវត្តការកែតម្រូវ...' : 'Applying Adjustments...')
                        : (isKh ? 'អនុម័ត & កែតម្រូវស្តុក' : 'Manager Approve & Adjust Stock')}
                    </button>
                  )}

                  {/* Excel Export Button */}
                  <button
                    onClick={handleExportExcel}
                    className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all border border-slate-200"
                    title={isKh ? 'ទាញយកបញ្ជីរាប់ជា Excel' : 'Export Count Sheet to Excel'}
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                    Excel
                  </button>
                </div>
              </div>

              {/* Status summary banner for approved */}
              {activeSession.status === 'APPROVED' && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>
                      {isKh
                        ? `អនុម័តដោយ ${activeSession.approvedBy} នៅ ${activeSession.approvedAt?.slice(0, 19).replace('T', ' ')}។ គម្លាតស្តុកទាំងអស់ត្រូវបានកែតម្រូវក្នុងសៀវភៅស្តុកហើយ!`
                        : `Approved by ${activeSession.approvedBy} on ${activeSession.approvedAt?.slice(0, 19).replace('T', ' ')}. All stock variances were ledger-adjusted!`}
                    </span>
                  </div>
                </div>
              )}

              {/* Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                <div className="relative flex-1 max-w-sm">
                  <input
                    type="text"
                    value={lineSearch}
                    onChange={(e) => setLineSearch(e.target.value)}
                    placeholder={isKh ? 'ស្វែងរកផលិតផល, SKU, ទីតាំង...' : 'Search product, SKU, location...'}
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  {[
                    { key: 'ALL', labelEn: 'ALL', labelKh: 'ទាំងអស់' },
                    { key: 'DISCREPANCY', labelEn: 'DISCREPANCY', labelKh: 'មានគម្លាត' },
                    { key: 'PENDING', labelEn: 'PENDING', labelKh: 'មិនទាន់រាប់' },
                    { key: 'MATCHED', labelEn: 'MATCHED', labelKh: 'ត្រូវគ្នា' },
                  ].map((f) => (
                    <button
                      key={f.key}
                      onClick={() => setLineFilter(f.key)}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                        lineFilter === f.key
                          ? 'bg-slate-800 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {isKh ? f.labelKh : f.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lines Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-[460px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-3">{isKh ? 'ទីតាំង' : 'Location'}</th>
                        <th className="py-2.5 px-3">{isKh ? 'ផលិតផល / SKU' : 'Product / SKU'}</th>
                        <th className="py-2.5 px-3">{isKh ? 'លេខបាច់' : 'Batch'}</th>
                        <th className="py-2.5 px-3 text-right">{isKh ? 'ស្តុកក្នុងប្រព័ន្ធ' : 'System Qty'}</th>
                        <th className="py-2.5 px-3 text-center w-28">{isKh ? 'ចំនួនរាប់' : 'Counted Qty'}</th>
                        <th className="py-2.5 px-3 text-right">{isKh ? 'គម្លាត' : 'Variance'}</th>
                        <th className="py-2.5 px-3 text-center">{isKh ? 'ស្ថានភាព' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLines.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-400">
                            {isKh ? 'គ្មានជួរទំនិញត្រូវនឹងលក្ខខណ្ឌចម្រាញ់នេះទេ។' : 'No lines match the current filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredLines.map((line) => {
                          const currentCountVal = countedInputs[line.id]
                          const hasCount = currentCountVal !== undefined && currentCountVal !== ''
                          const intCount = hasCount ? parseInt(currentCountVal, 10) : null
                          const variance = hasCount ? intCount - line.systemQty : line.varianceQty

                          return (
                            <tr key={line.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-2.5 px-3">
                                <div className="font-mono font-bold text-slate-900">{line.locationCode}</div>
                                <div className="text-[10px] text-slate-400 font-mono truncate max-w-[150px]">
                                  {line.canonicalCode || ''}
                                </div>
                              </td>

                              <td className="py-2.5 px-3">
                                <div className="font-bold text-slate-800">{line.productName}</div>
                                <div className="text-[10px] text-slate-500 font-mono">SKU: {line.sku}</div>
                              </td>

                              <td className="py-2.5 px-3">
                                <span className="font-mono text-[11px] text-slate-600 bg-slate-100 px-1 py-0.5 rounded">
                                  {line.batchNo || 'DEFAULT'}
                                </span>
                              </td>

                              <td className="py-2.5 px-3 text-right font-bold text-slate-700">
                                {line.systemQty}
                              </td>

                              <td className="py-2.5 px-3 text-center">
                                {activeSession.status === 'APPROVED' ? (
                                  <span className="font-bold text-slate-800 text-sm">
                                    {line.countedQty !== null ? line.countedQty : '-'}
                                  </span>
                                ) : (
                                  <input
                                    type="number"
                                    min="0"
                                    value={countedInputs[line.id] !== undefined ? countedInputs[line.id] : ''}
                                    onChange={(e) => {
                                      const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0)
                                      setCountedInputs({ ...countedInputs, [line.id]: val })
                                    }}
                                    disabled={activeSession.status !== 'COUNTING'}
                                    placeholder={isKh ? 'រាប់' : 'Count'}
                                    className="w-20 px-2 py-1 text-center font-bold text-slate-900 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:bg-slate-100"
                                  />
                                )}
                              </td>

                              <td className="py-2.5 px-3 text-right">
                                {hasCount ? (
                                  <span
                                    className={`font-black text-xs ${
                                      variance > 0
                                        ? 'text-emerald-600'
                                        : variance < 0
                                        ? 'text-rose-600'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {variance > 0 ? `+${variance}` : variance}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>

                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    line.status === 'DISCREPANCY' || (hasCount && variance !== 0)
                                      ? 'bg-rose-100 text-rose-800'
                                      : line.status === 'MATCHED' || (hasCount && variance === 0)
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {hasCount
                                    ? variance === 0
                                      ? isKh ? 'ត្រូវគ្នា' : 'MATCHED'
                                      : isKh ? 'មានគម្លាត' : 'DISCREPANCY'
                                    : isKh
                                    ? line.status === 'MATCHED' ? 'ត្រូវគ្នា' : line.status === 'DISCREPANCY' ? 'មានគម្លាត' : 'មិនទាន់រាប់'
                                    : line.status}
                                </span>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* CREATE SESSION MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-5 h-5 text-indigo-600" />
                {isKh ? 'បង្កើតវគ្គរាប់ស្តុកថ្មី' : 'Create New Count Session'}
              </h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSession} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  {isKh ? 'ចម្រាញ់តាមតំបន់គោលដៅ' : 'Target Zone Filter'}
                </label>
                <select
                  value={zoneCode}
                  onChange={(e) => setZoneCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                >
                  <option value="">{isKh ? 'គ្រប់តំបន់ (ហាងទាំងមូល)' : 'All Zones (Entire Store)'}</option>
                  <option value="BEV">BEV ({isKh ? 'ភេសជ្ជៈ & ស្រា' : 'Beverages & Wine'})</option>
                  <option value="GRC">GRC ({isKh ? 'គ្រឿងទេស & អាហារស្ងួត' : 'Grocery & Dry Food'})</option>
                  <option value="PRO">PRO ({isKh ? 'បន្លែ & ផ្លែឈើស្រស់' : 'Fresh Produce'})</option>
                  <option value="DND">DND ({isKh ? 'ទឹកដោះគោ & អាហារត្រជាក់' : 'Dairy & Deli'})</option>
                  <option value="PERA">PERA ({isKh ? 'សម្ភារៈថែទាំផ្ទាល់ខ្លួន' : 'Personal Care'})</option>
                  <option value="HBC">HBC ({isKh ? 'សុខភាព & សម្រស់' : 'Health & Beauty'})</option>
                  <option value="SSI">SSI ({isKh ? 'នំចំណី & នាំចូល' : 'Snacks & Imports'})</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  {isKh ? 'ទីតាំងគោលដៅ' : 'Target Area'}
                </label>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="STORE">{isKh ? 'ធ្នើលើកម្រាលហាងចម្បង' : 'Main Store Floor Shelves'}</option>
                  <option value="STOCK_ROOM">{isKh ? 'ធ្នើក្នុងឃ្លាំងស្តុកក្រោយហាង' : 'Backroom / Stock-Room Racks'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  {isKh ? 'បង្កើតដោយ / ឈ្មោះសវនករ' : 'Created By / Auditor Name'}
                </label>
                <input
                  type="text"
                  value={createdBy}
                  onChange={(e) => setCreatedBy(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  {isKh ? 'កំណត់សម្គាល់សវនកម្ម / វិសាលភាព' : 'Audit Notes / Scope'}
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  {isKh ? 'បោះបង់' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md active:scale-95 disabled:opacity-50"
                >
                  {creating
                    ? (isKh ? 'កំពុងបង្កើតវគ្គរាប់...' : 'Generating Session...')
                    : (isKh ? 'បង្កើតវគ្គរាប់' : 'Create Session')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
