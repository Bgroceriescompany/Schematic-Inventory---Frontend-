import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../mapping/auth';
import { replenishAPI, stockAPI } from '../../api/stockApi';
import { CameraBarcodeScannerModal } from '../../components/CameraBarcodeScannerModal';
import {
  RefreshCw,
  Plus,
  Play,
  CheckCircle2,
  XCircle,
  QrCode,
  Scan,
  AlertTriangle,
  ArrowRight,
  Package,
  Layers,
  MapPin,
  Calendar,
  User,
  Clock,
  Filter,
  Search,
  ExternalLink,
} from 'lucide-react';

export default function ReplenishmentBoard() {
  const { lang } = useLanguage();
  const isKh = lang === 'kh' || lang === 'km';
  const { isDark } = useTheme();
  const { user } = useAuth();

  // Active view: 'BOARD' (Kanban) or 'SUGGESTIONS' (Automatic Refill Suggestions)
  const [activeTab, setActiveTab] = useState('BOARD');

  // Tasks & Suggestions data
  const [tasks, setTasks] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Create Task Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    productId: '',
    productName: '',
    shelfLocationId: '',
    shelfLocationCode: '',
    sourceLocationId: '',
    sourceLocationCode: '',
    suggestedQty: 10,
    requestedQty: 10,
    batchNo: '',
    expiryDate: '',
    assignedTo: user?.fullName || user?.username || 'Stock Staff',
  });

  // Dual Scan Confirmation Modal state
  const [selectedTask, setSelectedTask] = useState(null);
  const [showScanModal, setShowScanModal] = useState(false);
  const [scanStep, setScanStep] = useState(1); // 1: Source Rack, 2: Shelf Label, 3: Confirm
  const [sourceInputCode, setSourceInputCode] = useState('');
  const [shelfInputCode, setShelfInputCode] = useState('');
  const [confirmedQty, setConfirmedQty] = useState(1);
  const [scanError, setScanError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);

  // Live Camera Scanner
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [cameraTarget, setCameraTarget] = useState('SOURCE'); // 'SOURCE' | 'SHELF'

  // Toast / Status Message
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Fetch tasks
  const fetchTasks = useCallback(async () => {
    try {
      setLoadingTasks(true);
      const res = await replenishAPI.getTasks();
      if (res && res.data) {
        setTasks(res.data);
      }
    } catch (err) {
      console.error('Failed to load replenishment tasks:', err);
    } finally {
      setLoadingTasks(false);
    }
  }, []);

  // Fetch refill suggestions
  const fetchSuggestions = useCallback(async () => {
    try {
      setLoadingSuggestions(true);
      const res = await replenishAPI.getSuggestions();
      if (res && res.data) {
        setSuggestions(res.data);
      }
    } catch (err) {
      console.error('Failed to load suggestions:', err);
    } finally {
      setLoadingSuggestions(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
    fetchSuggestions();
    const interval = setInterval(() => {
      fetchTasks();
      fetchSuggestions();
    }, 25000); // auto-refresh
    return () => clearInterval(interval);
  }, [fetchTasks, fetchSuggestions]);

  // Create Task from suggestion
  const handleCreateFromSuggestion = async (sug) => {
    try {
      const payload = {
        productId: sug.productId,
        shelfLocationId: sug.shelfLocationId,
        sourceLocationId: sug.sourceLocationId,
        suggestedQty: sug.suggestedQty,
        requestedQty: sug.suggestedQty,
        batchNo: sug.batchNo || null,
        expiryDate: sug.expiryDate || null,
        assignedTo: user?.fullName || user?.username || 'Stock Staff',
      };
      await replenishAPI.createTask(payload);
      showToast(
        isKh
          ? `បានបង្កើតភារកិច្ចបំពេញស្តុកសម្រាប់ ${sug.productNameEn || sug.productSku}!`
          : `Replenishment task created for ${sug.productNameEn || sug.productSku}!`
      );
      fetchTasks();
      fetchSuggestions();
      setActiveTab('BOARD');
    } catch (err) {
      showToast(err.message || 'Failed to create task', 'error');
    }
  };

  // Start Task (OPEN -> IN_PROGRESS)
  const handleStartTask = async (task) => {
    try {
      const operator = user?.fullName || user?.username || 'Stock Staff';
      await replenishAPI.startTask(task.id, operator);
      showToast(
        isKh
          ? `បានចាប់ផ្តើមភារកិច្ច ${task.id} (អ្នកទទួលបន្ទុក: ${operator})`
          : `Started task ${task.id} (Operator: ${operator})`
      );
      fetchTasks();
    } catch (err) {
      showToast(err.message || 'Failed to start task', 'error');
    }
  };

  // Open Dual Scan Modal
  const handleOpenScanModal = (task) => {
    setSelectedTask(task);
    setConfirmedQty(task.requestedQty || task.suggestedQty || 1);
    setSourceInputCode('');
    setShelfInputCode('');
    setScanError('');
    if (task.sourceRackScanned && !task.shelfLabelScanned) {
      setScanStep(2);
    } else if (task.sourceRackScanned && task.shelfLabelScanned) {
      setScanStep(3);
    } else {
      setScanStep(1);
    }
    setShowScanModal(true);
  };

  // Confirm Source Rack Scan
  const handleConfirmSourceRack = async (codeToVerify) => {
    const code = (codeToVerify || sourceInputCode).trim();
    if (!code) {
      setScanError(isKh ? 'សូមបញ្ចូល ឬស្កេនកូដធ្នើឃ្លាំងស្តុក!' : 'Please enter or scan the stock-room rack code!');
      return;
    }
    setScanError('');
    setIsVerifying(true);
    try {
      const res = await replenishAPI.scanSourceRack(selectedTask.id, code);
      if (res && res.data) {
        setSelectedTask(res.data);
        setScanStep(2);
        showToast(
          isKh
            ? `✓ ផ្ទៀងផ្ទាត់កូដធ្នើឃ្លាំងស្តុកត្រឹមត្រូវ (${code})!`
            : `✓ Stock-room rack confirmed (${code})!`
        );
        fetchTasks();
      }
    } catch (err) {
      setScanError(err.message || 'Rack verification failed. Ensure barcode matches target stock room slot.');
    } finally {
      setIsVerifying(false);
    }
  };

  // Confirm Shelf Label Scan
  const handleConfirmShelfLabel = async (codeToVerify) => {
    const code = (codeToVerify || shelfInputCode).trim();
    if (!code) {
      setScanError(isKh ? 'សូមបញ្ចូល ឬស្កេនស្លាកកូដធ្នើហាង!' : 'Please enter or scan the store shelf label code!');
      return;
    }
    setScanError('');
    setIsVerifying(true);
    try {
      const res = await replenishAPI.scanShelfLabel(selectedTask.id, code);
      if (res && res.data) {
        setSelectedTask(res.data);
        setScanStep(3);
        showToast(
          isKh
            ? `✓ ផ្ទៀងផ្ទាត់ស្លាកកូដធ្នើហាងត្រឹមត្រូវ (${code})!`
            : `✓ Store shelf label confirmed (${code})!`
        );
        fetchTasks();
      }
    } catch (err) {
      setScanError(err.message || 'Shelf verification failed. Ensure barcode matches target shelf slot.');
    } finally {
      setIsVerifying(false);
    }
  };

  // Complete Replenishment Task
  const handleCompleteTask = async () => {
    if (!selectedTask) return;
    setIsCompleting(true);
    try {
      const payload = {
        confirmedQty: parseInt(confirmedQty, 10) || selectedTask.requestedQty,
        operator: user?.fullName || user?.username || 'Stock Staff',
        notes: `Restocked ${confirmedQty} units from ${selectedTask.sourceLocationCode} to ${selectedTask.shelfLocationCode}`,
      };
      const res = await replenishAPI.completeTask(selectedTask.id, payload);
      showToast(
        isKh
          ? `🎉 បានបញ្ចប់ការបំពេញស្តុកដោយជោគជ័យ! (ឯកសារចលនា: ${res.data?.movementId || 'REPLENISH'})`
          : `🎉 Replenishment complete! (Movement ledger: ${res.data?.movementId || 'REPLENISH'})`
      );
      setShowScanModal(false);
      setSelectedTask(null);
      fetchTasks();
      fetchSuggestions();
    } catch (err) {
      setScanError(err.message || 'Failed to complete task.');
    } finally {
      setIsCompleting(false);
    }
  };

  // Cancel Task
  const handleCancelTask = async (task) => {
    const promptReason = window.prompt(
      isKh ? 'សូមបញ្ជាក់មូលហេតុនៃការបោះបង់:' : 'Enter reason for task cancellation:',
      'Out of stock / Slot unavailable'
    );
    if (!promptReason) return;
    try {
      await replenishAPI.cancelTask(task.id, promptReason);
      showToast(isKh ? `បានបោះបង់ភារកិច្ច ${task.id}` : `Task ${task.id} cancelled`);
      fetchTasks();
      fetchSuggestions();
    } catch (err) {
      showToast(err.message || 'Failed to cancel task', 'error');
    }
  };

  // Camera scan handler
  const handleCameraScanSuccess = (decodedText) => {
    setShowCameraScanner(false);
    if (cameraTarget === 'SOURCE') {
      setSourceInputCode(decodedText);
      handleConfirmSourceRack(decodedText);
    } else if (cameraTarget === 'SHELF') {
      setShelfInputCode(decodedText);
      handleConfirmShelfLabel(decodedText);
    }
  };

  // Filter tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !query ||
        t.id?.toLowerCase().includes(query) ||
        t.productSku?.toLowerCase().includes(query) ||
        t.productNameEn?.toLowerCase().includes(query) ||
        t.shelfLocationCode?.toLowerCase().includes(query) ||
        t.sourceLocationCode?.toLowerCase().includes(query) ||
        t.assignedTo?.toLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [tasks, statusFilter, searchQuery]);

  // Group tasks by Kanban status
  const openTasks = useMemo(() => filteredTasks.filter((t) => t.status === 'OPEN'), [filteredTasks]);
  const inProgressTasks = useMemo(() => filteredTasks.filter((t) => t.status === 'IN_PROGRESS'), [filteredTasks]);
  const doneTasks = useMemo(() => filteredTasks.filter((t) => t.status === 'DONE'), [filteredTasks]);
  const cancelledTasks = useMemo(() => filteredTasks.filter((t) => t.status === 'CANCELLED'), [filteredTasks]);

  return (
    <div className="replenish-board-root" style={{ width: '100%', maxWidth: 1400, margin: '0 auto', paddingBottom: 40 }}>
      {/* Toast Notification */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            top: 24,
            right: 24,
            zIndex: 9999,
            padding: '12px 20px',
            borderRadius: 10,
            background: toastMessage.type === 'error' ? '#ef4444' : 'var(--primary)',
            color: '#fff',
            fontWeight: 700,
            boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            animation: 'fadeIn 0.2s ease',
          }}
        >
          {toastMessage.type === 'error' ? <AlertTriangle size={20} /> : <CheckCircle2 size={20} />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          padding: '20px 24px',
          background: isDark ? '#1a222d' : '#ffffff',
          borderRadius: 16,
          border: '1px solid var(--border, #e2e8f0)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 28 }}>⚡</span>
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--text-heading, var(--navy))' }}>
                {isKh ? 'ផ្ទាំងបំពេញស្តុកធ្នើស្វ័យប្រវត្ត & ភារកិច្ច' : 'Refill Suggestions & Replenishment Tasks'}
              </h1>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
                {isKh
                  ? 'ស្វែងរកធ្នើដែលខ្វះស្តុក គណនាបរិមាណត្រូវបំពេញ និងផ្ទៀងផ្ទាត់ការស្កេនកូដធ្នើឃ្លាំង និងស្លាកធ្នើមុនបញ្ចប់'
                  : 'Automatic stock deficit detection (FEFO), task workflow with strict 2-step scan verification (Stock-Room Rack & Shelf Label).'}
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="btn small ghost"
            onClick={() => {
              fetchTasks();
              fetchSuggestions();
            }}
            disabled={loadingTasks || loadingSuggestions}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <RefreshCw size={16} className={loadingTasks || loadingSuggestions ? 'spin' : ''} />
            {isKh ? 'ផ្ទុកឡើងវិញ' : 'Refresh'}
          </button>

          <button
            type="button"
            className="btn small primary"
            onClick={() => {
              setCreateForm({
                productId: '',
                productName: '',
                shelfLocationId: '',
                shelfLocationCode: '',
                sourceLocationId: '',
                sourceLocationCode: '',
                suggestedQty: 10,
                requestedQty: 10,
                batchNo: '',
                expiryDate: '',
                assignedTo: user?.fullName || user?.username || 'Stock Staff',
              });
              setShowCreateModal(true);
            }}
            style={{
              background: 'var(--primary)',
              color: '#fff',
              border: 'none',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Plus size={16} />
            {isKh ? 'បង្កើតភារកិច្ចថ្មី' : 'Create Task'}
          </button>
        </div>
      </div>

      {/* Main Tab Switcher */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <button
          type="button"
          onClick={() => setActiveTab('BOARD')}
          style={{
            padding: '10px 20px',
            borderRadius: 10,
            border: activeTab === 'BOARD' ? '2px solid var(--primary)' : '1px solid var(--border, #cbd5e1)',
            background: activeTab === 'BOARD' ? 'rgba(var(--primary-rgb), 0.12)' : 'var(--card-bg, #fff)',
            color: activeTab === 'BOARD' ? 'var(--primary)' : 'inherit',
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Layers size={18} />
          {isKh ? 'ផ្ទាំងភារកិច្ច (Kanban Board)' : 'Replenishment Board'}
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 12,
              background: activeTab === 'BOARD' ? 'var(--primary)' : 'var(--badge-bg, #e2e8f0)',
              color: activeTab === 'BOARD' ? '#fff' : 'inherit',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            {tasks.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('SUGGESTIONS')}
          style={{
            padding: '10px 20px',
            borderRadius: 10,
            border: activeTab === 'SUGGESTIONS' ? '2px solid var(--accent)' : '1px solid var(--border, #cbd5e1)',
            background: activeTab === 'SUGGESTIONS' ? 'rgba(var(--accent-rgb), 0.12)' : 'var(--card-bg, #fff)',
            color: activeTab === 'SUGGESTIONS' ? 'var(--accent)' : 'inherit',
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertTriangle size={18} />
          {isKh ? 'ការណែនាំបំពេញស្តុកស្វ័យប្រវត្ត' : 'Refill Suggestions (Auto)'}
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 12,
              background: activeTab === 'SUGGESTIONS' ? 'var(--accent)' : 'var(--badge-bg, #e2e8f0)',
              color: activeTab === 'SUGGESTIONS' ? '#fff' : 'inherit',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            {suggestions.length}
          </span>
        </button>
      </div>

      {/* ================= TAB 1: KANBAN BOARD ================= */}
      {activeTab === 'BOARD' && (
        <div>
          {/* Filter Bar */}
          <div
            style={{
              display: 'flex',
              gap: 12,
              flexWrap: 'wrap',
              alignItems: 'center',
              marginBottom: 16,
              background: isDark ? '#1a222d' : '#f8fafc',
              padding: '10px 16px',
              borderRadius: 12,
              border: '1px solid var(--border, #e2e8f0)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 220 }}>
              <input
                type="text"
                placeholder={isKh ? 'ស្វែងរកតាម SKU, ផលិតផល, ទីតាំង, អ្នកទទួលបន្ទុក...' : 'Search by SKU, product, location, staff...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  border: 'none',
                  background: 'transparent',
                  outline: 'none',
                  fontSize: 13,
                  color: 'inherit',
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Filter size={16} color="#64748b" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border, #cbd5e1)',
                  background: 'var(--card-bg, #fff)',
                  color: 'inherit',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <option value="ALL">{isKh ? 'គ្រប់ស្ថានភាព (All)' : 'All Statuses'}</option>
                <option value="OPEN">OPEN (រង់ចាំចាប់ផ្តើម)</option>
                <option value="IN_PROGRESS">IN_PROGRESS (កំពុងដំណើរការ)</option>
                <option value="DONE">DONE (បានបញ្ចប់)</option>
                <option value="CANCELLED">CANCELLED (បានបោះបង់)</option>
              </select>
            </div>
          </div>

          {/* Kanban Columns Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: 16,
              alignItems: 'start',
            }}
          >
            {/* COLUMN 1: OPEN */}
            <div
              style={{
                background: isDark ? '#141b24' : '#f8fafc',
                borderRadius: 14,
                padding: 14,
                border: '1px solid var(--border, #e2e8f0)',
                minHeight: 480,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b' }} />
                  <strong style={{ fontSize: 14 }}>{isKh ? 'រង់ចាំចាប់ផ្តើម (OPEN)' : 'OPEN'}</strong>
                </div>
                <span style={{ fontSize: 12, fontWeight: 800, padding: '2px 8px', borderRadius: 10, background: '#fef3c7', color: '#b45309' }}>
                  {openTasks.length}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {openTasks.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted, #94a3b8)', fontSize: 13 }}>
                    {isKh ? 'គ្មានភារកិច្ចក្នុងជួរនេះទេ' : 'No open tasks'}
                  </div>
                ) : (
                  openTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      isKh={isKh}
                      isDark={isDark}
                      onStart={() => handleStartTask(task)}
                      onScanModal={() => handleOpenScanModal(task)}
                      onCancel={() => handleCancelTask(task)}
                    />
                  ))
                )}
              </div>
            </div>

            {/* COLUMN 2: IN PROGRESS */}
            <div
              style={{
                background: isDark ? '#141b24' : '#f8fafc',
                borderRadius: 14,
                padding: 14,
                border: '1px solid var(--border, #e2e8f0)',
                minHeight: 480,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#3b82f6' }} />
                  <strong style={{ fontSize: 14 }}>{isKh ? 'កំពុងដំណើរការ (IN PROGRESS)' : 'IN PROGRESS'}</strong>
                </div>
                <span style={{ fontSize: 12, fontWeight: 800, padding: '2px 8px', borderRadius: 10, background: '#dbeafe', color: '#1d4ed8' }}>
                  {inProgressTasks.length}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {inProgressTasks.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted, #94a3b8)', fontSize: 13 }}>
                    {isKh ? 'គ្មានភារកិច្ចកំពុងដំណើរការទេ' : 'No active tasks in progress'}
                  </div>
                ) : (
                  inProgressTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      isKh={isKh}
                      isDark={isDark}
                      onStart={() => handleStartTask(task)}
                      onScanModal={() => handleOpenScanModal(task)}
                      onCancel={() => handleCancelTask(task)}
                    />
                  ))
                )}
              </div>
            </div>

            {/* COLUMN 3: DONE */}
            <div
              style={{
                background: isDark ? '#141b24' : '#f8fafc',
                borderRadius: 14,
                padding: 14,
                border: '1px solid var(--border, #e2e8f0)',
                minHeight: 480,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--primary)' }} />
                  <strong style={{ fontSize: 14 }}>{isKh ? 'បានបញ្ចប់ (DONE)' : 'DONE'}</strong>
                </div>
                <span style={{ fontSize: 12, fontWeight: 800, padding: '2px 8px', borderRadius: 10, background: '#dcfce7', color: '#15803d' }}>
                  {doneTasks.length}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {doneTasks.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted, #94a3b8)', fontSize: 13 }}>
                    {isKh ? 'គ្មានភារកិច្ចដែលបានបញ្ចប់ទេ' : 'No completed tasks yet'}
                  </div>
                ) : (
                  doneTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      isKh={isKh}
                      isDark={isDark}
                      onStart={() => handleStartTask(task)}
                      onScanModal={() => handleOpenScanModal(task)}
                      onCancel={() => handleCancelTask(task)}
                    />
                  ))
                )}
              </div>
            </div>

            {/* COLUMN 4: CANCELLED */}
            <div
              style={{
                background: isDark ? '#141b24' : '#f8fafc',
                borderRadius: 14,
                padding: 14,
                border: '1px solid var(--border, #e2e8f0)',
                minHeight: 480,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#94a3b8' }} />
                  <strong style={{ fontSize: 14 }}>{isKh ? 'បានបោះបង់ (CANCELLED)' : 'CANCELLED'}</strong>
                </div>
                <span style={{ fontSize: 12, fontWeight: 800, padding: '2px 8px', borderRadius: 10, background: '#f1f5f9', color: '#475569' }}>
                  {cancelledTasks.length}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {cancelledTasks.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted, #94a3b8)', fontSize: 13 }}>
                    {isKh ? 'គ្មានភារកិច្ចដែលបានបោះបង់ទេ' : 'No cancelled tasks'}
                  </div>
                ) : (
                  cancelledTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      isKh={isKh}
                      isDark={isDark}
                      onStart={() => handleStartTask(task)}
                      onScanModal={() => handleOpenScanModal(task)}
                      onCancel={() => handleCancelTask(task)}
                    />
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: AUTOMATIC REFILL SUGGESTIONS ================= */}
      {activeTab === 'SUGGESTIONS' && (
        <div
          style={{
            background: isDark ? '#1a222d' : '#ffffff',
            borderRadius: 16,
            border: '1px solid var(--border, #e2e8f0)',
            padding: 20,
            boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                {isKh ? 'បញ្ជីធ្នើដែលខ្វះស្តុក និងការណែនាំបំពេញ (Deficit Slots)' : 'Automatic Shelf Restock Suggestions'}
              </h2>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
                {isKh
                  ? 'រៀបចំតាមលំដាប់កាលបរិច្ឆេទផុតកំណត់ចាស់ជាងគេមុន (FEFO) ពីឃ្លាំងស្តុកទៅកាន់ធ្នើហាង'
                  : 'Derived from Planogram min/max rules and live stock room reserves. Sorted by oldest expiry (FEFO).'}
              </p>
            </div>

            <span
              style={{
                padding: '6px 14px',
                borderRadius: 20,
                background: suggestions.length > 0 ? '#fef3c7' : '#dcfce7',
                color: suggestions.length > 0 ? '#b45309' : '#15803d',
                fontWeight: 800,
                fontSize: 13,
              }}
            >
              {suggestions.length} {isKh ? 'ធ្នើត្រូវបំពេញ' : 'Slots Need Refill'}
            </span>
          </div>

          {loadingSuggestions ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted, #64748b)' }}>
              <RefreshCw size={28} className="spin" style={{ marginBottom: 12 }} />
              <div>{isKh ? 'កំពុងគណនាការណែនាំបំពេញស្តុក...' : 'Calculating refill suggestions...'}</div>
            </div>
          ) : suggestions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#15803d' }}>
              <CheckCircle2 size={48} style={{ marginBottom: 12, opacity: 0.8 }} />
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
                {isKh ? 'ធ្នើទាំងអស់មានស្តុកគ្រប់គ្រាន់!' : 'All shelves are sufficiently stocked!'}
              </h3>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
                {isKh
                  ? 'មិនមានធ្នើណាទាបជាងបរិមាណអប្បបរមា (min_qty) ដែលមានស្តុកក្នុងឃ្លាំងទេ'
                  : 'No slots below min threshold with reserve inventory in stock room.'}
              </p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--border, #cbd5e1)', background: isDark ? '#141b24' : '#f8fafc' }}>
                    <th style={{ padding: '12px 14px' }}>{isKh ? 'ទំនិញ (Product)' : 'Product'}</th>
                    <th style={{ padding: '12px 14px' }}>{isKh ? 'ធ្នើហាង (Shelf)' : 'Target Shelf'}</th>
                    <th style={{ padding: '12px 14px' }}>{isKh ? 'ស្តុកលើធ្នើ (Shelf Stock)' : 'Shelf Qty'}</th>
                    <th style={{ padding: '12px 14px' }}>{isKh ? 'អប្បបរមា / អតិបរមា' : 'Min / Max'}</th>
                    <th style={{ padding: '12px 14px' }}>{isKh ? 'ណែនាំបំពេញ' : 'Suggested Refill'}</th>
                    <th style={{ padding: '12px 14px' }}>{isKh ? 'ប្រភពឃ្លាំង (FEFO)' : 'Source Rack (FEFO)'}</th>
                    <th style={{ padding: '12px 14px' }}>{isKh ? 'ផុតកំណត់ / បាច់' : 'Batch / Expiry'}</th>
                    <th style={{ padding: '12px 14px', textAlign: 'center' }}>{isKh ? 'សកម្មភាព' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.map((sug, idx) => {
                    const deficit = sug.minQty - sug.currentShelfQty;
                    return (
                      <tr
                        key={idx}
                        style={{
                          borderBottom: '1px solid var(--border, #e2e8f0)',
                          background: idx % 2 === 0 ? 'transparent' : (isDark ? 'rgba(255,255,255,0.02)' : '#fafafa'),
                        }}
                      >
                        <td style={{ padding: '12px 14px' }}>
                          <strong style={{ display: 'block', color: 'var(--text-heading, var(--navy))' }}>
                            {sug.productNameEn || sug.productSku}
                          </strong>
                          <span style={{ fontSize: 11, color: 'var(--text-muted, #64748b)' }}>
                            SKU: {sug.productSku}
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              background: 'rgba(var(--primary-rgb), 0.1)',
                              color: 'var(--primary)',
                              padding: '2px 8px',
                              borderRadius: 6,
                            }}
                          >
                            {sug.shelfLocationCode}
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <span
                            style={{
                              fontWeight: 800,
                              color: '#ef4444',
                              background: '#fee2e2',
                              padding: '2px 8px',
                              borderRadius: 8,
                            }}
                          >
                            {sug.currentShelfQty}
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <span style={{ fontSize: 12, color: 'var(--text-muted, #64748b)' }}>
                            Min: <strong>{sug.minQty}</strong> | Max: <strong>{sug.maxQty}</strong>
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <span
                            style={{
                              fontWeight: 800,
                              color: 'var(--accent)',
                              fontSize: 14,
                            }}
                          >
                            +{sug.suggestedQty}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted, #64748b)', display: 'block' }}>
                            (Deficit: {deficit})
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              background: 'rgba(59, 130, 246, 0.1)',
                              color: '#3b82f6',
                              padding: '2px 8px',
                              borderRadius: 6,
                            }}
                          >
                            {sug.sourceLocationCode || 'STOCK_ROOM'}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted, #64748b)', display: 'block' }}>
                            Avail in SR: {sug.stockRoomAvailableQty}
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontSize: 12 }}>
                            {sug.expiryDate ? (
                              <span style={{ color: '#b45309', fontWeight: 600 }}>
                                📅 {sug.expiryDate}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted, #94a3b8)' }}>No expiry</span>
                            )}
                          </div>
                          {sug.batchNo && (
                            <span style={{ fontSize: 11, color: 'var(--text-muted, #64748b)' }}>
                              Batch: {sug.batchNo}
                            </span>
                          )}
                        </td>

                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <button
                            type="button"
                            className="btn small"
                            onClick={() => handleCreateFromSuggestion(sug)}
                            style={{
                              background: 'var(--primary)',
                              color: '#fff',
                              border: 'none',
                              fontWeight: 700,
                              borderRadius: 8,
                              padding: '6px 12px',
                              cursor: 'pointer',
                            }}
                          >
                            {isKh ? '⚡ បង្កើតភារកិច្ច' : '⚡ Refill Now'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================= DUAL SCAN CONFIRMATION MODAL ================= */}
      {showScanModal && selectedTask && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              background: isDark ? '#1e293b' : '#ffffff',
              borderRadius: 20,
              maxWidth: 580,
              width: '100%',
              overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
              border: '1px solid var(--border, #cbd5e1)',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '16px 20px',
                background: 'var(--navy)',
                color: '#fff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <strong style={{ fontSize: 16 }}>
                  {isKh ? 'ការផ្ទៀងផ្ទាត់ស្កេន ២ ដំណាក់កាល (Dual Physical Scan)' : '2-Step Barcode Scan Verification'}
                </strong>
                <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>
                  Task #{selectedTask.id} • {selectedTask.productSku}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowScanModal(false)}
                style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: 20, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Steps Progress Indicator */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border, #e2e8f0)', background: isDark ? '#141b24' : '#f8fafc' }}>
              <div
                style={{
                  flex: 1,
                  padding: '10px 14px',
                  textAlign: 'center',
                  fontWeight: 700,
                  fontSize: 12,
                  color: selectedTask.sourceRackScanned ? '#15803d' : scanStep === 1 ? '#3b82f6' : 'var(--text-muted, #94a3b8)',
                  borderBottom: scanStep === 1 ? '3px solid #3b82f6' : selectedTask.sourceRackScanned ? '3px solid #15803d' : 'none',
                  background: scanStep === 1 ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                }}
              >
                {selectedTask.sourceRackScanned ? '✓ ' : '1. '}
                {isKh ? 'ស្កេនធ្នើឃ្លាំង (Rack)' : '1. Stock Rack'}
              </div>

              <div
                style={{
                  flex: 1,
                  padding: '10px 14px',
                  textAlign: 'center',
                  fontWeight: 700,
                  fontSize: 12,
                  color: selectedTask.shelfLabelScanned ? '#15803d' : scanStep === 2 ? '#3b82f6' : 'var(--text-muted, #94a3b8)',
                  borderBottom: scanStep === 2 ? '3px solid #3b82f6' : selectedTask.shelfLabelScanned ? '3px solid #15803d' : 'none',
                  background: scanStep === 2 ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                }}
              >
                {selectedTask.shelfLabelScanned ? '✓ ' : '2. '}
                {isKh ? 'ស្កេនស្លាកធ្នើ (Shelf)' : '2. Store Shelf'}
              </div>

              <div
                style={{
                  flex: 1,
                  padding: '10px 14px',
                  textAlign: 'center',
                  fontWeight: 700,
                  fontSize: 12,
                  color: scanStep === 3 ? 'var(--primary)' : 'var(--text-muted, #94a3b8)',
                  borderBottom: scanStep === 3 ? '3px solid var(--primary)' : 'none',
                  background: scanStep === 3 ? 'rgba(var(--primary-rgb), 0.08)' : 'transparent',
                }}
              >
                3. {isKh ? 'បញ្ជាក់ & បញ្ចប់' : '3. Complete'}
              </div>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 20 }}>
              {/* Product Info Card */}
              <div
                style={{
                  background: isDark ? '#141b24' : '#f1f5f9',
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 16,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    background: 'var(--primary)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: 18,
                  }}
                >
                  📦
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>
                    {selectedTask.productNameEn || selectedTask.productSku}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted, #64748b)' }}>
                    SKU: <strong>{selectedTask.productSku}</strong> • Requested: <strong>{selectedTask.requestedQty} pcs</strong>
                  </div>
                </div>
              </div>

              {/* Error Message if any */}
              {scanError && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 8,
                    background: '#fee2e2',
                    color: '#b91c1c',
                    fontSize: 13,
                    fontWeight: 600,
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <AlertTriangle size={18} />
                  <span>{scanError}</span>
                </div>
              )}

              {/* STEP 1: SCAN STOCK-ROOM RACK */}
              {scanStep === 1 && (
                <div>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 13, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'ដំណាក់កាលទី ១៖ ស្កេនកូដធ្នើឃ្លាំងស្តុក (Stock-Room Rack Barcode)' : 'Step 1: Scan Stock-Room Rack Barcode'}
                    </label>
                    <div style={{ fontSize: 12, color: 'var(--text-muted, #64748b)' }}>
                      Expected Rack Code:{' '}
                      <strong style={{ fontFamily: 'monospace', color: '#3b82f6', fontSize: 14 }}>
                        {selectedTask.sourceLocationCode || 'STOCK_ROOM'}
                      </strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                    <input
                      type="text"
                      placeholder={isKh ? 'វាយបញ្ចូល ឬស្កេនកូដធ្នើឃ្លាំង...' : 'Enter or scan rack code...'}
                      value={sourceInputCode}
                      onChange={(e) => setSourceInputCode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleConfirmSourceRack();
                      }}
                      style={{
                        flex: 1,
                        padding: '10px 14px',
                        borderRadius: 10,
                        border: '2px solid #3b82f6',
                        fontSize: 14,
                        fontFamily: 'monospace',
                        background: 'var(--card-bg, #fff)',
                        color: 'inherit',
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => handleConfirmSourceRack()}
                      disabled={isVerifying}
                      style={{ background: '#3b82f6', color: '#fff', fontWeight: 700, padding: '0 16px' }}
                    >
                      {isKh ? 'ផ្ទៀងផ្ទាត់' : 'Verify'}
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => {
                        setCameraTarget('SOURCE');
                        setShowCameraScanner(true);
                      }}
                      title="Open Camera Scanner"
                      style={{ padding: '0 14px' }}
                    >
                      <Scan size={20} />
                    </button>
                  </div>

                  {selectedTask.sourceRackScanned && (
                    <div style={{ color: '#15803d', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <CheckCircle2 size={16} />
                      {isKh ? 'បានស្កេនផ្ទៀងផ្ទាត់ធ្នើឃ្លាំងរួចរាល់' : 'Stock room rack confirmed'}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 2: SCAN STORE SHELF LABEL */}
              {scanStep === 2 && (
                <div>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 13, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'ដំណាក់កាលទី ២៖ ស្កេនស្លាកកូដធ្នើហាង (Target Shelf Label Barcode)' : 'Step 2: Scan Target Shelf Label Barcode'}
                    </label>
                    <div style={{ fontSize: 12, color: 'var(--text-muted, #64748b)' }}>
                      Expected Shelf Label:{' '}
                      <strong style={{ fontFamily: 'monospace', color: 'var(--primary)', fontSize: 14 }}>
                        {selectedTask.shelfLocationCode}
                      </strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                    <input
                      type="text"
                      placeholder={isKh ? 'វាយបញ្ចូល ឬស្កេនស្លាកកូដធ្នើហាង...' : 'Enter or scan shelf label code...'}
                      value={shelfInputCode}
                      onChange={(e) => setShelfInputCode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleConfirmShelfLabel();
                      }}
                      style={{
                        flex: 1,
                        padding: '10px 14px',
                        borderRadius: 10,
                        border: '2px solid var(--primary)',
                        fontSize: 14,
                        fontFamily: 'monospace',
                        background: 'var(--card-bg, #fff)',
                        color: 'inherit',
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => handleConfirmShelfLabel()}
                      disabled={isVerifying}
                      style={{ background: 'var(--primary)', color: '#fff', fontWeight: 700, padding: '0 16px' }}
                    >
                      {isKh ? 'ផ្ទៀងផ្ទាត់' : 'Verify'}
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => {
                        setCameraTarget('SHELF');
                        setShowCameraScanner(true);
                      }}
                      title="Open Camera Scanner"
                      style={{ padding: '0 14px' }}
                    >
                      <Scan size={20} />
                    </button>
                  </div>

                  {selectedTask.shelfLabelScanned && (
                    <div style={{ color: '#15803d', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <CheckCircle2 size={16} />
                      {isKh ? 'បានស្កេនផ្ទៀងផ្ទាត់ស្លាកធ្នើហាងរួចរាល់' : 'Target shelf label confirmed'}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: CONFIRM QUANTITY & COMPLETE */}
              {scanStep === 3 && (
                <div>
                  <div
                    style={{
                      background: '#dcfce7',
                      color: '#15803d',
                      padding: 12,
                      borderRadius: 10,
                      fontWeight: 700,
                      fontSize: 13,
                      marginBottom: 16,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <CheckCircle2 size={20} />
                    <span>
                      {isKh
                        ? 'ការស្កេនទាំងពីរត្រូវបានបញ្ជាក់ត្រឹមត្រូវ! សូមផ្ទៀងផ្ទាត់បរិមាណជាក់ស្តែង។'
                        : 'Both scans verified! Confirm actual restocked quantity.'}
                    </span>
                  </div>

                  <div style={{ marginBottom: 16 }}>
                    <label style={{ fontSize: 13, fontWeight: 700, display: 'block', marginBottom: 6 }}>
                      {isKh ? 'បរិមាណជាក់ស្តែងដែលបានដាក់លើធ្នើ (Confirmed Refill Qty):' : 'Confirmed Refill Quantity:'}
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={confirmedQty}
                      onChange={(e) => setConfirmedQty(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        borderRadius: 10,
                        border: '2px solid var(--border, #cbd5e1)',
                        fontSize: 16,
                        fontWeight: 800,
                        background: 'var(--card-bg, #fff)',
                        color: 'inherit',
                      }}
                    />
                  </div>

                  <div style={{ fontSize: 12, color: 'var(--text-muted, #64748b)', marginBottom: 20 }}>
                    Movement: <strong>REPLENISH</strong> • From: <strong>{selectedTask.sourceLocationCode}</strong> → To: <strong>{selectedTask.shelfLocationCode}</strong>
                  </div>

                  <button
                    type="button"
                    className="btn primary"
                    onClick={handleCompleteTask}
                    disabled={isCompleting || !selectedTask.sourceRackScanned || !selectedTask.shelfLabelScanned}
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: 12,
                      background: 'var(--primary)',
                      color: '#fff',
                      fontSize: 15,
                      fontWeight: 800,
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                    }}
                  >
                    <CheckCircle2 size={18} />
                    {isCompleting
                      ? (isKh ? 'កំពុងកត់ត្រា...' : 'Completing & Updating Stock...')
                      : (isKh ? 'បញ្ជាក់ការបំពេញ & ធ្វើបច្ចុប្បន្នភាពស្តុក' : 'Confirm Refill & Execute Movement')}
                  </button>
                </div>
              )}
            </div>

            {/* Modal Footer Controls */}
            <div
              style={{
                padding: '12px 20px',
                background: isDark ? '#141b24' : '#f8fafc',
                borderTop: '1px solid var(--border, #e2e8f0)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                {scanStep > 1 && (
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={() => setScanStep(scanStep - 1)}
                    style={{ fontWeight: 700 }}
                  >
                    ← {isKh ? 'ត្រឡប់ក្រោយ' : 'Back'}
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn small ghost"
                onClick={() => setShowScanModal(false)}
                style={{ fontWeight: 600 }}
              >
                {isKh ? 'បិទ' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= CREATE TASK MODAL ================= */}
      {showCreateModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              background: isDark ? '#1e293b' : '#ffffff',
              borderRadius: 18,
              maxWidth: 520,
              width: '100%',
              padding: 24,
              boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
              border: '1px solid var(--border, #cbd5e1)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                {isKh ? 'បង្កើតភារកិច្ចបំពេញស្តុកថ្មី' : 'Create Replenishment Task'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                style={{ background: 'transparent', border: 'none', fontSize: 18, cursor: 'pointer', color: 'inherit' }}
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await replenishAPI.createTask({
                    productId: createForm.productId,
                    shelfLocationId: createForm.shelfLocationId,
                    sourceLocationId: createForm.sourceLocationId || null,
                    suggestedQty: parseInt(createForm.requestedQty, 10),
                    requestedQty: parseInt(createForm.requestedQty, 10),
                    assignedTo: createForm.assignedTo,
                  });
                  showToast(isKh ? 'បានបង្កើតភារកិច្ចជោគជ័យ!' : 'Task created successfully!');
                  setShowCreateModal(false);
                  fetchTasks();
                } catch (err) {
                  showToast(err.message || 'Failed to create task', 'error');
                }
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    {isKh ? 'លេខសម្គាល់ផលិតផល (Product ID or SKU) *' : 'Product ID or SKU *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.productId}
                    onChange={(e) => setCreateForm({ ...createForm, productId: e.target.value })}
                    placeholder="e.g. prod-1 or SKU-001"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border, #cbd5e1)', background: 'var(--card-bg, #fff)', color: 'inherit' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    {isKh ? 'កូដទីតាំងធ្នើហាង (Store Shelf Location) *' : 'Store Shelf Location *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.shelfLocationId}
                    onChange={(e) => setCreateForm({ ...createForm, shelfLocationId: e.target.value })}
                    placeholder="e.g. BG01-BEV-A01-L-B01-S01-P01"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border, #cbd5e1)', background: 'var(--card-bg, #fff)', color: 'inherit' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    {isKh ? 'កូដធ្នើឃ្លាំងស្តុកប្រភព (Stock Room Source Rack)' : 'Stock Room Source Rack (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={createForm.sourceLocationId}
                    onChange={(e) => setCreateForm({ ...createForm, sourceLocationId: e.target.value })}
                    placeholder="Auto-detected if blank (e.g. BG01-SR-R01-01-01)"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border, #cbd5e1)', background: 'var(--card-bg, #fff)', color: 'inherit' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'បរិមាណត្រូវបំពេញ (Qty) *' : 'Requested Qty *'}
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={createForm.requestedQty}
                      onChange={(e) => setCreateForm({ ...createForm, requestedQty: e.target.value })}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border, #cbd5e1)', background: 'var(--card-bg, #fff)', color: 'inherit' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'អ្នកទទួលបន្ទុក (Assignee)' : 'Assignee'}
                    </label>
                    <input
                      type="text"
                      value={createForm.assignedTo}
                      onChange={(e) => setCreateForm({ ...createForm, assignedTo: e.target.value })}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border, #cbd5e1)', background: 'var(--card-bg, #fff)', color: 'inherit' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => setShowCreateModal(false)}
                  >
                    {isKh ? 'បោះបង់' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="btn primary"
                    style={{ background: 'var(--primary)', color: '#fff', fontWeight: 700 }}
                  >
                    {isKh ? 'រក្សាទុក & បង្កើត' : 'Create Task'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= CAMERA SCANNER MODAL ================= */}
      <CameraBarcodeScannerModal
        isOpen={showCameraScanner}
        onClose={() => setShowCameraScanner(false)}
        onScan={handleCameraScanSuccess}
        title={
          cameraTarget === 'SOURCE'
            ? (isKh ? 'ស្កេនកូដធ្នើឃ្លាំងស្តុក' : 'Scan Stock-Room Rack Barcode')
            : (isKh ? 'ស្កេនស្លាកកូដធ្នើហាង' : 'Scan Store Shelf Label Barcode')
        }
      />
    </div>
  );
}

// Kanban Task Card Component
function TaskCard({ task, isKh, isDark, onStart, onScanModal, onCancel }) {
  const isDone = task.status === 'DONE';
  const isCancelled = task.status === 'CANCELLED';
  const isInProgress = task.status === 'IN_PROGRESS';
  const isOpen = task.status === 'OPEN';

  return (
    <div
      style={{
        background: isDark ? '#1e293b' : '#ffffff',
        borderRadius: 12,
        padding: 14,
        border: '1px solid var(--border, #e2e8f0)',
        boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
        transition: 'transform 0.15s ease, box-shadow 0.15s ease',
      }}
    >
      {/* Header with SKU & Quantity */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
        <div>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted, #64748b)' }}>
            #{task.id?.substring(0, 14)}...
          </span>
          <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--text-heading, var(--navy))', marginTop: 2 }}>
            {task.productNameEn || task.productSku}
          </div>
        </div>
        <span
          style={{
            fontSize: 13,
            fontWeight: 800,
            padding: '3px 8px',
            borderRadius: 8,
            background: isDone ? '#dcfce7' : '#fef3c7',
            color: isDone ? '#15803d' : '#b45309',
          }}
        >
          {isDone ? `${task.confirmedQty} pcs` : `${task.requestedQty} pcs`}
        </span>
      </div>

      {/* Locations Route */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: isDark ? '#141b24' : '#f8fafc',
          padding: '6px 10px',
          borderRadius: 8,
          fontSize: 11,
          fontFamily: 'monospace',
          marginBottom: 10,
        }}
      >
        <span style={{ color: '#3b82f6', fontWeight: 700 }} title="Source Stock Room Rack">
          {task.sourceLocationCode || 'STOCK_ROOM'}
        </span>
        <ArrowRight size={12} color="#94a3b8" />
        <span style={{ color: 'var(--primary)', fontWeight: 700 }} title="Target Store Shelf">
          {task.shelfLocationCode}
        </span>
      </div>

      {/* Scan Status Flags */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            padding: '2px 6px',
            borderRadius: 6,
            background: task.sourceRackScanned ? '#dcfce7' : '#fee2e2',
            color: task.sourceRackScanned ? '#15803d' : '#b91c1c',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          {task.sourceRackScanned ? '✓ Rack Scanned' : '✗ Rack Unscanned'}
        </span>

        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            padding: '2px 6px',
            borderRadius: 6,
            background: task.shelfLabelScanned ? '#dcfce7' : '#fee2e2',
            color: task.shelfLabelScanned ? '#15803d' : '#b91c1c',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          {task.shelfLabelScanned ? '✓ Shelf Scanned' : '✗ Shelf Unscanned'}
        </span>
      </div>

      {/* Footer Info & Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-muted, #64748b)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <User size={12} />
          <span>{task.assignedTo || 'Unassigned'}</span>
        </div>

        {task.expiryDate && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Calendar size={12} />
            <span>{task.expiryDate}</span>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div style={{ marginTop: 12, display: 'flex', gap: 6 }}>
        {isOpen && (
          <button
            type="button"
            className="btn small"
            onClick={onStart}
            style={{
              flex: 1,
              background: '#3b82f6',
              color: '#fff',
              border: 'none',
              fontWeight: 700,
              padding: '6px 10px',
              borderRadius: 8,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
            }}
          >
            <Play size={14} />
            {isKh ? 'ទទួលយក & ចាប់ផ្តើម' : 'Start Task'}
          </button>
        )}

        {isInProgress && (
          <button
            type="button"
            className="btn small"
            onClick={onScanModal}
            style={{
              flex: 1,
              background: 'var(--primary)',
              color: '#fff',
              border: 'none',
              fontWeight: 700,
              padding: '6px 10px',
              borderRadius: 8,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
            }}
          >
            <Scan size={14} />
            {isKh ? 'ស្កេនផ្ទៀងផ្ទាត់ & បញ្ចប់' : 'Scan & Complete'}
          </button>
        )}

        {(isOpen || isInProgress) && (
          <button
            type="button"
            className="btn small ghost"
            onClick={onCancel}
            title={isKh ? 'បោះបង់ភារកិច្ច' : 'Cancel Task'}
            style={{ padding: '6px 8px', borderRadius: 8 }}
          >
            <XCircle size={14} color="#ef4444" />
          </button>
        )}

        {isDone && task.movementId && (
          <div style={{ fontSize: 11, color: '#15803d', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>✓ Ledger:</span>
            <span style={{ fontFamily: 'monospace' }}>{task.movementId.substring(0, 10)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
