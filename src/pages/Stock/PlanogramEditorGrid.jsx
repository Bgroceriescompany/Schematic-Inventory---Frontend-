import { requestDeleteConfirmation } from '../../utils/confirmDelete';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { planogramAPI, adminProductAPI } from '../../api/stockApi';
import {
  Grid,
  Filter,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Edit2,
  Trash2,
  Package,
  Calendar,
  X,
  Info,
} from 'lucide-react';

export default function PlanogramEditorGrid() {
  const { lang } = useLanguage();
  const isKh = lang === 'kh' || lang === 'km';
  const { isDark } = useTheme();

  // Grid Data & Filters
  const [gridData, setGridData] = useState({ bays: [], levels: [], slots: {}, shelfStockMap: {} });
  const [loading, setLoading] = useState(false);
  const [zoneFilter, setZoneFilter] = useState('');
  const [aisleFilter, setAisleFilter] = useState('');
  const [searchSku, setSearchSku] = useState('');

  // Products list for assignment modal
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  // Modal State for Add / Edit Assignment
  const [modalMode, setModalMode] = useState(null); // 'CREATE' | 'EDIT'
  const [selectedSlot, setSelectedSlot] = useState(null); // { bay, shelf, locationId, locationCode }
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    productId: '',
    locationId: '',
    facings: 1,
    minQty: 5,
    maxQty: 20,
    isPrimary: true,
    validFrom: '',
    validTo: '',
  });

  // Toast
  const [toastMessage, setToastMessage] = useState(null);
  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Fetch grid
  const fetchGrid = useCallback(async () => {
    try {
      setLoading(true);
      const res = await planogramAPI.getGrid({
        zone: zoneFilter || undefined,
        aisle: aisleFilter || undefined,
      });
      if (res && res.data) {
        setGridData(res.data);
      }
    } catch (err) {
      console.error('Failed to load planogram grid:', err);
    } finally {
      setLoading(false);
    }
  }, [zoneFilter, aisleFilter]);

  // Fetch products catalog for the dropdown/autocomplete
  useEffect(() => {
    setLoadingProducts(true);
    adminProductAPI
      .getAll()
      .then((res) => {
        if (res && res.data) {
          const list = Array.isArray(res.data) ? res.data : res.data.content || [];
          setProducts(list);
        }
      })
      .catch((err) => console.error('Failed to load products:', err))
      .finally(() => setLoadingProducts(false));
  }, []);

  useEffect(() => {
    fetchGrid();
  }, [fetchGrid]);

  // Open modal to create assignment
  const handleOpenCreateModal = (bay, shelf) => {
    const slotKey = `${bay}_${shelf}`;
    setSelectedSlot({ bay, shelf, slotKey });
    setSelectedAssignment(null);
    setFormError('');
    setFormData({
      productId: products[0]?.id || '',
      locationId: '',
      facings: 1,
      minQty: 5,
      maxQty: 20,
      isPrimary: true,
      validFrom: new Date().toISOString().substring(0, 16),
      validTo: '',
    });
    setModalMode('CREATE');
  };

  // Open modal to edit existing assignment
  const handleOpenEditModal = (assignment, bay, shelf) => {
    setSelectedSlot({ bay, shelf, slotKey: `${bay}_${shelf}` });
    setSelectedAssignment(assignment);
    setFormError('');
    setFormData({
      productId: assignment.productId,
      locationId: assignment.locationId,
      facings: assignment.facings || 1,
      minQty: assignment.minQty || 5,
      maxQty: assignment.maxQty || 20,
      isPrimary: assignment.isPrimary !== false,
      validFrom: assignment.validFrom ? assignment.validFrom.substring(0, 16) : '',
      validTo: assignment.validTo ? assignment.validTo.substring(0, 16) : '',
    });
    setModalMode('EDIT');
  };

  // Submit assignment (Create or Update)
  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');
    setIsSubmitting(true);

    try {
      if (modalMode === 'CREATE') {
        // Resolve locationId: if user didn't select specific locationId, use slotKey code or find first matching location
        const targetLocId = formData.locationId || selectedSlot?.locationId || selectedSlot?.slotKey;
        const payload = {
          productId: formData.productId,
          locationId: targetLocId,
          facings: parseInt(formData.facings, 10) || 1,
          minQty: parseInt(formData.minQty, 10) || 5,
          maxQty: parseInt(formData.maxQty, 10) || 20,
          isPrimary: formData.isPrimary,
          validFrom: formData.validFrom ? formData.validFrom : null,
          validTo: formData.validTo ? formData.validTo : null,
        };
        await planogramAPI.createAssignment(payload);
        showToast(isKh ? 'បានបន្ថែម Planogram ជោគជ័យ!' : 'Planogram assignment created!');
      } else {
        const payload = {
          facings: parseInt(formData.facings, 10) || 1,
          minQty: parseInt(formData.minQty, 10) || 5,
          maxQty: parseInt(formData.maxQty, 10) || 20,
          isPrimary: formData.isPrimary,
          validFrom: formData.validFrom ? formData.validFrom : null,
          validTo: formData.validTo ? formData.validTo : null,
        };
        await planogramAPI.updateAssignment(selectedAssignment.id, payload);
        showToast(isKh ? 'បានកែប្រែ Planogram ជោគជ័យ!' : 'Planogram assignment updated!');
      }

      setModalMode(null);
      fetchGrid();
    } catch (err) {
      setFormError(err.message || 'Operation failed. Check date validity overlap.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete assignment
  const handleDeleteAssignment = async (assignmentId) => {
    if (!(await requestDeleteConfirmation(isKh ? 'តើអ្នកប្រាកដជាចង់លុបការចាត់តាំង Planogram នេះឬ?' : 'Delete this planogram assignment?'))) {
      return;
    }
    try {
      await planogramAPI.deleteAssignment(assignmentId);
      showToast(isKh ? 'បានលុបការចាត់តាំងជោគជ័យ!' : 'Assignment deleted!');
      setModalMode(null);
      fetchGrid();
    } catch (err) {
      showToast(err.message || 'Failed to delete assignment', 'error');
    }
  };

  const bays = gridData.bays || [];
  const levels = gridData.levels || [];
  const slots = gridData.slots || {};
  const stockMap = gridData.shelfStockMap || {};

  return (
    <div className="planogram-editor-root" style={{ width: '100%', maxWidth: 1400, margin: '0 auto', paddingBottom: 40 }}>
      {/* Toast */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 28 }}>📐</span>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--text-heading, var(--navy))' }}>
              {isKh ? 'ម៉ាទ្រីស Planogram តាមជួរ & ធ្នើ (Bays x Shelves Grid)' : 'Planogram Grid Editor (Bays x Levels)'}
            </h1>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
              {isKh
                ? 'គ្រប់គ្រងការដាក់តាំងទំនិញលើធ្នើហាង ចំនួនមុខ (Facings), កម្រិតអប្បបរមា/អតិបរមា និងស្តុកជាក់ស្តែង'
                : 'Manager layout visual matrix. Configure facings, min/max refill thresholds and live stock tracking.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="btn small ghost"
          onClick={fetchGrid}
          disabled={loading}
          style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
        >
          <RefreshCw size={16} className={loading ? 'spin' : ''} />
          {isKh ? 'ផ្ទុកទិន្នន័យឡើងវិញ' : 'Refresh Grid'}
        </button>
      </div>

      {/* Filter Toolbar */}
      <div
        style={{
          display: 'flex',
          gap: 14,
          flexWrap: 'wrap',
          alignItems: 'center',
          marginBottom: 16,
          background: isDark ? '#141b24' : '#f8fafc',
          padding: '12px 18px',
          borderRadius: 12,
          border: '1px solid var(--border, #e2e8f0)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Filter size={16} color="#64748b" />
          <span style={{ fontSize: 13, fontWeight: 700 }}>{isKh ? 'តំបន់ (Zone):' : 'Zone:'}</span>
          <input
            type="text"
            placeholder="e.g. BEV, SNK, D&D..."
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid var(--border, #cbd5e1)',
              background: 'var(--card-bg, #fff)',
              color: 'inherit',
              fontSize: 13,
              width: 140,
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{isKh ? 'ជួរ (Aisle):' : 'Aisle:'}</span>
          <input
            type="text"
            placeholder="e.g. A01, A02, AW2..."
            value={aisleFilter}
            onChange={(e) => setAisleFilter(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid var(--border, #cbd5e1)',
              background: 'var(--card-bg, #fff)',
              color: 'inherit',
              fontSize: 13,
              width: 140,
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 200 }}>
          <input
            type="text"
            placeholder={isKh ? 'ស្វែងរក ឬបន្លិច SKU ក្នុងម៉ាទ្រីស...' : 'Highlight SKU in grid...'}
            value={searchSku}
            onChange={(e) => setSearchSku(e.target.value)}
            style={{
              width: '100%',
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid var(--border, #cbd5e1)',
              background: 'var(--card-bg, #fff)',
              color: 'inherit',
              fontSize: 13,
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: 'var(--text-muted, #64748b)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: '#dcfce7', border: '1px solid #15803d' }} />
            <span>{isKh ? 'ស្តុកគ្រប់' : 'Stock OK'}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: '#fee2e2', border: '1px solid #ef4444' }} />
            <span>{isKh ? 'ខ្វះស្តុក (< min)' : 'Deficit (< min)'}</span>
          </div>
        </div>
      </div>

      {/* Grid Container */}
      <div
        style={{
          background: isDark ? '#1a222d' : '#ffffff',
          borderRadius: 16,
          border: '1px solid var(--border, #e2e8f0)',
          padding: 20,
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
          overflowX: 'auto',
        }}
      >
        {loading ? (
          <div style={{ textAlign: 'center', padding: '80px 0', color: 'var(--text-muted, #64748b)' }}>
            <RefreshCw size={32} className="spin" style={{ marginBottom: 12 }} />
            <div>{isKh ? 'កំពុងបង្កើតម៉ាទ្រីស Planogram...' : 'Loading planogram grid matrix...'}</div>
          </div>
        ) : bays.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted, #94a3b8)' }}>
            <Grid size={48} style={{ marginBottom: 12, opacity: 0.5 }} />
            <h3 style={{ margin: 0, fontSize: 16 }}>{isKh ? 'រកមិនឃើញទីតាំងធ្នើហាងទេ' : 'No store floor bays found'}</h3>
            <p style={{ margin: '6px 0 0', fontSize: 13 }}>
              {isKh ? 'សូមជ្រើសរើសតំបន់ ឬជួរផ្សេងទៀត' : 'Try adjusting Zone or Aisle filters.'}
            </p>
          </div>
        ) : (
          <div style={{ minWidth: bays.length * 200 + 100 }}>
            <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 8 }}>
              <thead>
                <tr>
                  <th
                    style={{
                      width: 90,
                      padding: 10,
                      background: isDark ? '#141b24' : '#f1f5f9',
                      borderRadius: 10,
                      fontSize: 12,
                      fontWeight: 800,
                      textAlign: 'center',
                    }}
                  >
                    {isKh ? 'កម្ពស់ធ្នើ' : 'Shelf / Bay'}
                  </th>
                  {bays.map((bay) => (
                    <th
                      key={bay}
                      style={{
                        padding: '10px 14px',
                        background: 'var(--navy)',
                        color: '#fff',
                        borderRadius: 10,
                        fontSize: 13,
                        fontWeight: 800,
                        textAlign: 'center',
                        letterSpacing: 0.5,
                      }}
                    >
                      Bay {bay}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {levels.map((level) => (
                  <tr key={level}>
                    {/* Row Header (Level / Shelf) */}
                    <td
                      style={{
                        padding: 10,
                        background: isDark ? '#141b24' : '#f1f5f9',
                        borderRadius: 10,
                        fontSize: 12,
                        fontWeight: 800,
                        textAlign: 'center',
                        fontFamily: 'monospace',
                      }}
                    >
                      Level {level}
                    </td>

                    {/* Columns (Bays) */}
                    {bays.map((bay) => {
                      const slotKey = `${bay}_${level}`;
                      const slotAssignments = slots[slotKey] || [];
                      const stockCount = stockMap[slotKey] || 0;

                      return (
                        <td
                          key={slotKey}
                          style={{
                            verticalAlign: 'top',
                            background: isDark ? '#141b24' : '#f8fafc',
                            borderRadius: 12,
                            padding: 8,
                            border: '1px solid var(--border, #e2e8f0)',
                            minHeight: 140,
                            minWidth: 190,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontSize: 11 }}>
                            <span style={{ fontFamily: 'monospace', color: 'var(--text-muted, #64748b)', fontWeight: 700 }}>
                              {bay}-{level}
                            </span>
                            <span
                              style={{
                                padding: '1px 6px',
                                borderRadius: 6,
                                fontSize: 10,
                                fontWeight: 700,
                                background: stockCount > 0 ? '#dcfce7' : '#fee2e2',
                                color: stockCount > 0 ? '#15803d' : '#b91c1c',
                              }}
                            >
                              Stock: {stockCount}
                            </span>
                          </div>

                          {/* Assignments in this slot */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {slotAssignments.map((pga) => {
                              const isHighlighted = searchSku && pga.productSku?.toLowerCase().includes(searchSku.toLowerCase());
                              const hasDeficit = stockCount < pga.minQty;

                              return (
                                <div
                                  key={pga.id}
                                  onClick={() => handleOpenEditModal(pga, bay, level)}
                                  style={{
                                    background: isDark ? '#1e293b' : '#ffffff',
                                    borderRadius: 8,
                                    padding: '8px 10px',
                                    border: isHighlighted
                                      ? '2px solid var(--accent)'
                                      : hasDeficit
                                      ? '1.5px solid #ef4444'
                                      : '1px solid var(--border, #cbd5e1)',
                                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                  }}
                                  title="Click to edit assignment"
                                >
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                    <strong style={{ fontSize: 12, color: 'var(--text-heading, var(--navy))' }}>
                                      {pga.productSku}
                                    </strong>
                                    {pga.isPrimary && (
                                      <span
                                        style={{
                                          fontSize: 9,
                                          fontWeight: 800,
                                          padding: '1px 4px',
                                          borderRadius: 4,
                                          background: '#dbeafe',
                                          color: '#1d4ed8',
                                        }}
                                      >
                                        PRI
                                      </span>
                                    )}
                                  </div>

                                  <div
                                    style={{
                                      fontSize: 11,
                                      color: 'var(--text-muted, #64748b)',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                      margin: '2px 0 4px',
                                    }}
                                  >
                                    {pga.productNameEn || pga.productSku}
                                  </div>

                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#64748b' }}>
                                    <span>
                                      Facings: <strong>{pga.facings}</strong>
                                    </span>
                                    <span>
                                      Min: <strong>{pga.minQty}</strong> | Max: <strong>{pga.maxQty}</strong>
                                    </span>
                                  </div>
                                </div>
                              );
                            })}

                            {/* Add Button */}
                            <button
                              type="button"
                              onClick={() => handleOpenCreateModal(bay, level)}
                              style={{
                                width: '100%',
                                padding: '6px',
                                borderRadius: 6,
                                border: '1px dashed var(--border, #cbd5e1)',
                                background: 'transparent',
                                color: 'var(--primary)',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 4,
                                marginTop: 2,
                              }}
                            >
                              <Plus size={12} />
                              {isKh ? 'ចាត់តាំងទំនិញ' : 'Assign Product'}
                            </button>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ================= ASSIGNMENT MODAL (CREATE / EDIT) ================= */}
      {modalMode && (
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
              maxWidth: 540,
              width: '100%',
              padding: 24,
              boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
              border: '1px solid var(--border, #cbd5e1)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                  {modalMode === 'CREATE'
                    ? (isKh ? 'ចាត់តាំងទំនិញលើ Planogram' : 'New Planogram Assignment')
                    : (isKh ? 'កែប្រែការចាត់តាំង Planogram' : 'Edit Planogram Assignment')}
                </h3>
                <div style={{ fontSize: 12, color: 'var(--text-muted, #64748b)', marginTop: 2 }}>
                  Slot: <strong>Bay {selectedSlot?.bay} • Level {selectedSlot?.shelf}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                style={{ background: 'transparent', border: 'none', fontSize: 18, cursor: 'pointer', color: 'inherit' }}
              >
                ✕
              </button>
            </div>

            {/* Error banner */}
            {formError && (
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
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitForm}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Product Selection */}
                {modalMode === 'CREATE' ? (
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'ជ្រើសរើសផលិតផល (Product) *' : 'Select Product *'}
                    </label>
                    <select
                      required
                      value={formData.productId}
                      onChange={(e) => setFormData({ ...formData, productId: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border, #cbd5e1)',
                        background: 'var(--card-bg, #fff)',
                        color: 'inherit',
                        fontSize: 13,
                      }}
                    >
                      <option value="">{isKh ? '-- ជ្រើសរើសផលិតផល --' : '-- Choose a product --'}</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} - {p.nameEn || p.name || p.nameKh}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'ផលិតផល' : 'Product'}
                    </label>
                    <div style={{ padding: '8px 12px', borderRadius: 8, background: isDark ? '#141b24' : '#f1f5f9', fontWeight: 700, fontSize: 13 }}>
                      {selectedAssignment?.productSku} - {selectedAssignment?.productNameEn}
                    </div>
                  </div>
                )}

                {/* Location Input (Only in Create if slot has multiple sub-locations) */}
                {modalMode === 'CREATE' && (
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'កូដទីតាំងជាក់លាក់ (Specific Location Code, Optional)' : 'Specific Location Code (Optional)'}
                    </label>
                    <input
                      type="text"
                      placeholder={`Leave blank to use Bay ${selectedSlot?.bay} Level ${selectedSlot?.shelf}`}
                      value={formData.locationId}
                      onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border, #cbd5e1)',
                        background: 'var(--card-bg, #fff)',
                        color: 'inherit',
                        fontSize: 13,
                      }}
                    />
                  </div>
                )}

                {/* Facings, Min Qty, Max Qty */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'ចំនួនមុខ (Facings) *' : 'Facings *'}
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={formData.facings}
                      onChange={(e) => setFormData({ ...formData, facings: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border, #cbd5e1)',
                        background: 'var(--card-bg, #fff)',
                        color: 'inherit',
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'អប្បបរមា (Min Qty) *' : 'Min Qty *'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={formData.minQty}
                      onChange={(e) => setFormData({ ...formData, minQty: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border, #cbd5e1)',
                        background: 'var(--card-bg, #fff)',
                        color: 'inherit',
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'អតិបរមា (Max Qty) *' : 'Max Qty *'}
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={formData.maxQty}
                      onChange={(e) => setFormData({ ...formData, maxQty: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border, #cbd5e1)',
                        background: 'var(--card-bg, #fff)',
                        color: 'inherit',
                      }}
                    />
                  </div>
                </div>

                {/* Primary Assignment Checkbox */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    id="isPrimary"
                    checked={formData.isPrimary}
                    onChange={(e) => setFormData({ ...formData, isPrimary: e.target.checked })}
                    style={{ width: 16, height: 16, cursor: 'pointer' }}
                  />
                  <label htmlFor="isPrimary" style={{ fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                    {isKh ? 'ជាទីតាំងគោលចម្បង (Primary Location for this product)' : 'Primary location assignment for this product'}
                  </label>
                </div>

                {/* Validity Dates (Overlap Protection) */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'មានសុពលភាពចាប់ពី (Valid From)' : 'Valid From'}
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.validFrom}
                      onChange={(e) => setFormData({ ...formData, validFrom: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border, #cbd5e1)',
                        background: 'var(--card-bg, #fff)',
                        color: 'inherit',
                        fontSize: 12,
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      {isKh ? 'សុពលភាពរហូតដល់ (Valid To, Optional)' : 'Valid To (Optional)'}
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.validTo}
                      onChange={(e) => setFormData({ ...formData, validTo: e.target.value })}
                      placeholder="Indefinite if blank"
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border, #cbd5e1)',
                        background: 'var(--card-bg, #fff)',
                        color: 'inherit',
                        fontSize: 12,
                      }}
                    />
                  </div>
                </div>

                <div style={{ fontSize: 11, color: 'var(--text-muted, #64748b)', background: 'rgba(59, 130, 246, 0.08)', padding: 8, borderRadius: 6, display: 'flex', gap: 6 }}>
                  <Info size={14} color="#3b82f6" />
                  <span>
                    {isKh
                      ? 'ប្រព័ន្ធនឹងទប់ស្កាត់ការចាត់តាំងដែលមានកាលបរិច្ឆេទត្រួតស៊ីគ្នា (Overlapping Validity) សម្រាប់ផលិតផលដូចគ្នានៅទីតាំងនេះ។'
                      : 'The system automatically enforces that validity dates do not overlap for the same product and location.'}
                  </span>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                  <div>
                    {modalMode === 'EDIT' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAssignment(selectedAssignment.id)}
                        style={{
                          background: 'transparent',
                          color: '#ef4444',
                          border: 'none',
                          fontWeight: 700,
                          fontSize: 13,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Trash2 size={16} />
                        {isKh ? 'លុបការចាត់តាំង' : 'Delete'}
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => setModalMode(null)}
                    >
                      {isKh ? 'បោះបង់' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="btn primary"
                      style={{ background: 'var(--primary)', color: '#fff', fontWeight: 700 }}
                    >
                      {isSubmitting
                        ? (isKh ? 'កំពុងរក្សាទុក...' : 'Saving...')
                        : modalMode === 'CREATE'
                        ? (isKh ? 'រក្សាទុក' : 'Save Assignment')
                        : (isKh ? 'ធ្វើបច្ចុប្បន្នភាព' : 'Update Assignment')}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
