import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { planogramAPI, adminProductAPI } from '../../api/stockApi';
import * as XLSX from 'xlsx';
import {
  FileText,
  Package,
  MapPin,
  RefreshCw,
  Download,
  Search,
  Plus,
  AlertCircle,
  CheckCircle2,
  Filter,
} from 'lucide-react';

export default function PlanogramReports() {
  const { lang } = useLanguage();
  const isKh = lang === 'kh' || lang === 'km';
  const { isDark } = useTheme();

  // Active Report Tab: 'UNASSIGNED_PRODUCTS' | 'EMPTY_LOCATIONS'
  const [activeReport, setActiveReport] = useState('UNASSIGNED_PRODUCTS');

  // Data
  const [unassignedProducts, setUnassignedProducts] = useState([]);
  const [emptyLocations, setEmptyLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Quick Assign Modal state
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({
    productId: '',
    productName: '',
    locationId: '',
    locationCode: '',
    facings: 1,
    minQty: 5,
    maxQty: 20,
    isPrimary: true,
  });
  const [isAssigning, setIsAssigning] = useState(false);
  const [assignError, setAssignError] = useState('');

  // Toast
  const [toastMessage, setToastMessage] = useState(null);
  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Fetch reports
  const fetchReports = useCallback(async () => {
    try {
      setLoading(true);
      const [pRes, lRes] = await Promise.all([
        planogramAPI.getUnassignedProducts(),
        planogramAPI.getEmptyLocations(),
      ]);
      if (pRes && pRes.data) setUnassignedProducts(pRes.data);
      if (lRes && lRes.data) setEmptyLocations(lRes.data);
    } catch (err) {
      console.error('Failed to load planogram reports:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // Export to Excel
  const handleExportExcel = () => {
    if (activeReport === 'UNASSIGNED_PRODUCTS') {
      const data = filteredProducts.map((p) => ({
        'Product ID': p.id,
        SKU: p.sku,
        'Name EN': p.nameEn || p.name,
        'Name KM': p.nameKm || p.nameKh || '',
        Barcode: p.barcode || p.barCode || '',
        'Price ($)': p.price || p.basePrice || 0,
        Unit: p.unit || p.uom || 'UNIT',
        'Temperature Class': p.temperatureClass || 'AMBIENT',
        Status: p.status || 'ACTIVE',
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Unassigned Products');
      XLSX.writeFile(wb, `Unassigned_Products_Report_${new Date().toISOString().substring(0, 10)}.xlsx`);
    } else {
      const data = filteredLocations.map((l) => ({
        'Location ID': l.id,
        Code: l.code,
        'Full Code': l.fullCode || l.code,
        Area: l.area || 'STORE',
        Zone: l.zone || '',
        Aisle: l.aisle || '',
        Bay: l.bay || '',
        Shelf: l.shelf || '',
        Position: l.position || '',
        'Temp Class': l.temperatureClass || 'AMBIENT',
        Status: l.status || 'ACTIVE',
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Empty Store Locations');
      XLSX.writeFile(wb, `Empty_Floor_Locations_Report_${new Date().toISOString().substring(0, 10)}.xlsx`);
    }
    showToast(isKh ? 'បានទាញយករបាយការណ៍ជា Excel ជោគជ័យ!' : 'Exported report to Excel!');
  };

  // Open Quick Assign from Product
  const handleOpenAssignFromProduct = (product) => {
    setAssignForm({
      productId: product.id,
      productName: `${product.sku} - ${product.nameEn || product.name || ''}`,
      locationId: emptyLocations[0]?.id || '',
      locationCode: emptyLocations[0]?.code || '',
      facings: 1,
      minQty: 5,
      maxQty: 20,
      isPrimary: true,
    });
    setAssignError('');
    setShowAssignModal(true);
  };

  // Open Quick Assign from Location
  const handleOpenAssignFromLocation = (location) => {
    setAssignForm({
      productId: unassignedProducts[0]?.id || '',
      productName: unassignedProducts[0] ? `${unassignedProducts[0].sku} - ${unassignedProducts[0].nameEn || ''}` : '',
      locationId: location.id,
      locationCode: location.code,
      facings: 1,
      minQty: 5,
      maxQty: 20,
      isPrimary: true,
    });
    setAssignError('');
    setShowAssignModal(true);
  };

  // Submit Quick Assign
  const handleExecuteAssign = async (e) => {
    e.preventDefault();
    if (!assignForm.productId || !assignForm.locationId) {
      setAssignError(isKh ? 'សូមជ្រើសរើសផលិតផល និងទីតាំងធ្នើ!' : 'Please select both product and location!');
      return;
    }
    setIsAssigning(true);
    setAssignError('');
    try {
      await planogramAPI.createAssignment({
        productId: assignForm.productId,
        locationId: assignForm.locationId,
        facings: parseInt(assignForm.facings, 10) || 1,
        minQty: parseInt(assignForm.minQty, 10) || 5,
        maxQty: parseInt(assignForm.maxQty, 10) || 20,
        isPrimary: assignForm.isPrimary,
        validFrom: new Date().toISOString(),
      });
      showToast(isKh ? 'បានចាត់តាំងផលិតផលលើ Planogram ជោគជ័យ!' : 'Product assigned to shelf slot successfully!');
      setShowAssignModal(false);
      fetchReports();
    } catch (err) {
      setAssignError(err.message || 'Failed to assign product. Check for overlap.');
    } finally {
      setIsAssigning(false);
    }
  };

  // Filtered lists
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return unassignedProducts;
    return unassignedProducts.filter(
      (p) =>
        p.sku?.toLowerCase().includes(q) ||
        p.nameEn?.toLowerCase().includes(q) ||
        p.nameKm?.toLowerCase().includes(q) ||
        p.barcode?.toLowerCase().includes(q)
    );
  }, [unassignedProducts, searchQuery]);

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return emptyLocations;
    return emptyLocations.filter(
      (l) =>
        l.code?.toLowerCase().includes(q) ||
        l.fullCode?.toLowerCase().includes(q) ||
        l.zone?.toLowerCase().includes(q) ||
        l.aisle?.toLowerCase().includes(q)
    );
  }, [emptyLocations, searchQuery]);

  return (
    <div className="planogram-reports-root" style={{ width: '100%', maxWidth: 1400, margin: '0 auto', paddingBottom: 40 }}>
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
          {toastMessage.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Header */}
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
          <span style={{ fontSize: 28 }}>📑</span>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--text-heading, var(--navy))' }}>
              {isKh ? 'របាយការណ៍សវនកម្ម Planogram & ទីតាំងទំនេរ' : 'Planogram Discrepancy & Coverage Reports'}
            </h1>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
              {isKh
                ? 'តាមដានផលិតផលដែលមិនទាន់មានទីតាំងធ្នើហាង និងទីតាំងធ្នើដែលទំនេរគ្មានទំនិញ'
                : 'Identify products without a location assignment and empty store shelves to maximize floor coverage.'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="btn small ghost"
            onClick={fetchReports}
            disabled={loading}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
            {isKh ? 'ផ្ទុកឡើងវិញ' : 'Refresh'}
          </button>

          <button
            type="button"
            className="btn small primary"
            onClick={handleExportExcel}
            style={{
              background: 'var(--navy)',
              color: '#fff',
              border: 'none',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Download size={16} />
            {isKh ? 'ទាញយក Excel' : 'Export Excel'}
          </button>
        </div>
      </div>

      {/* Tabs Switcher */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button
          type="button"
          onClick={() => {
            setActiveReport('UNASSIGNED_PRODUCTS');
            setSearchQuery('');
          }}
          style={{
            padding: '10px 20px',
            borderRadius: 10,
            border: activeReport === 'UNASSIGNED_PRODUCTS' ? '2px solid #ef4444' : '1px solid var(--border, #cbd5e1)',
            background: activeReport === 'UNASSIGNED_PRODUCTS' ? 'rgba(239, 68, 68, 0.12)' : 'var(--card-bg, #fff)',
            color: activeReport === 'UNASSIGNED_PRODUCTS' ? '#ef4444' : 'inherit',
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Package size={18} />
          {isKh ? 'ផលិតផលគ្មានទីតាំង (Unassigned)' : 'Products Without Location'}
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 12,
              background: activeReport === 'UNASSIGNED_PRODUCTS' ? '#ef4444' : 'var(--badge-bg, #e2e8f0)',
              color: activeReport === 'UNASSIGNED_PRODUCTS' ? '#fff' : 'inherit',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            {unassignedProducts.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveReport('EMPTY_LOCATIONS');
            setSearchQuery('');
          }}
          style={{
            padding: '10px 20px',
            borderRadius: 10,
            border: activeReport === 'EMPTY_LOCATIONS' ? '2px solid #f59e0b' : '1px solid var(--border, #cbd5e1)',
            background: activeReport === 'EMPTY_LOCATIONS' ? 'rgba(245, 158, 11, 0.12)' : 'var(--card-bg, #fff)',
            color: activeReport === 'EMPTY_LOCATIONS' ? '#b45309' : 'inherit',
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <MapPin size={18} />
          {isKh ? 'ទីតាំងធ្នើហាងទំនេរ (Empty Shelves)' : 'Empty Floor Locations'}
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 12,
              background: activeReport === 'EMPTY_LOCATIONS' ? '#f59e0b' : 'var(--badge-bg, #e2e8f0)',
              color: activeReport === 'EMPTY_LOCATIONS' ? '#fff' : 'inherit',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            {emptyLocations.length}
          </span>
        </button>
      </div>

      {/* Filter / Search Bar */}
      <div
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          marginBottom: 16,
          background: isDark ? '#141b24' : '#f8fafc',
          padding: '10px 16px',
          borderRadius: 12,
          border: '1px solid var(--border, #e2e8f0)',
        }}
      >
        <input
          type="text"
          placeholder={
            activeReport === 'UNASSIGNED_PRODUCTS'
              ? (isKh ? 'ស្វែងរកតាម SKU, ឈ្មោះផលិតផល, Barcode...' : 'Search unassigned products by SKU, name, barcode...')
              : (isKh ? 'ស្វែងរកតាមកូដទីតាំង, Zone, Aisle...' : 'Search empty locations by code, zone, aisle...')
          }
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
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer' }}
          >
            ✕
          </button>
        )}
      </div>

      {/* ================= TAB 1: UNASSIGNED PRODUCTS TABLE ================= */}
      {activeReport === 'UNASSIGNED_PRODUCTS' && (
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
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted, #64748b)' }}>
              <RefreshCw size={28} className="spin" style={{ marginBottom: 12 }} />
              <div>{isKh ? 'កំពុងផ្ទុកទិន្នន័យផលិតផល...' : 'Loading unassigned products...'}</div>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#15803d' }}>
              <CheckCircle2 size={48} style={{ marginBottom: 12, opacity: 0.8 }} />
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
                {isKh ? 'អបអរសាទរ! ផលិតផលទាំងអស់ត្រូវបានចាត់តាំងទីតាំងធ្នើរួចរាល់' : '100% Planogram Coverage!'}
              </h3>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
                {isKh ? 'គ្មានផលិតផលណាមួយដែលគ្មានទីតាំងតាំងបង្ហាញទេ' : 'All active products in catalog have at least one store floor shelf slot.'}
              </p>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border, #cbd5e1)', background: isDark ? '#141b24' : '#f8fafc' }}>
                  <th style={{ padding: '12px 14px' }}>SKU</th>
                  <th style={{ padding: '12px 14px' }}>{isKh ? 'ឈ្មោះផលិតផល' : 'Product Name'}</th>
                  <th style={{ padding: '12px 14px' }}>Barcode</th>
                  <th style={{ padding: '12px 14px' }}>{isKh ? 'តម្លៃ' : 'Base Price'}</th>
                  <th style={{ padding: '12px 14px' }}>{isKh ? 'កម្រិតសីតុណ្ហភាព' : 'Temp Class'}</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>{isKh ? 'សកម្មភាព' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.slice(0, 100).map((prod, idx) => (
                  <tr
                    key={prod.id || idx}
                    style={{
                      borderBottom: '1px solid var(--border, #e2e8f0)',
                      background: idx % 2 === 0 ? 'transparent' : (isDark ? 'rgba(255,255,255,0.02)' : '#fafafa'),
                    }}
                  >
                    <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontWeight: 800, color: '#3b82f6' }}>
                      {prod.sku}
                    </td>

                    <td style={{ padding: '12px 14px' }}>
                      <strong style={{ display: 'block', color: 'var(--text-heading, var(--navy))' }}>
                        {prod.nameEn || prod.name}
                      </strong>
                      {(prod.nameKm || prod.nameKh) && (
                        <span style={{ fontSize: 12, color: 'var(--text-muted, #64748b)' }}>
                          {prod.nameKm || prod.nameKh}
                        </span>
                      )}
                    </td>

                    <td style={{ padding: '12px 14px', fontFamily: 'monospace', color: 'var(--text-muted, #64748b)' }}>
                      {prod.barcode || prod.barCode || '—'}
                    </td>

                    <td style={{ padding: '12px 14px', fontWeight: 700 }}>
                      ${Number(prod.price || prod.basePrice || 0).toFixed(2)}
                    </td>

                    <td style={{ padding: '12px 14px' }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: 6,
                          background:
                            prod.temperatureClass === 'FROZEN'
                              ? '#dbeafe'
                              : prod.temperatureClass === 'CHILLED'
                              ? '#e0e7ff'
                              : '#f1f5f9',
                          color:
                            prod.temperatureClass === 'FROZEN'
                              ? '#1d4ed8'
                              : prod.temperatureClass === 'CHILLED'
                              ? '#4338ca'
                              : '#475569',
                        }}
                      >
                        {prod.temperatureClass || 'AMBIENT'}
                      </span>
                    </td>

                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleOpenAssignFromProduct(prod)}
                        className="btn small"
                        style={{
                          background: 'var(--primary)',
                          color: '#fff',
                          border: 'none',
                          fontWeight: 700,
                          borderRadius: 8,
                          padding: '6px 12px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Plus size={14} />
                        {isKh ? 'ចាត់តាំងធ្នើ' : 'Assign to Shelf'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {filteredProducts.length > 100 && (
            <div style={{ textAlign: 'center', padding: '14px', fontSize: 12, color: 'var(--text-muted, #64748b)' }}>
              Showing first 100 of {filteredProducts.length} unassigned products. Use search to narrow down.
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: EMPTY LOCATIONS TABLE ================= */}
      {activeReport === 'EMPTY_LOCATIONS' && (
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
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted, #64748b)' }}>
              <RefreshCw size={28} className="spin" style={{ marginBottom: 12 }} />
              <div>{isKh ? 'កំពុងផ្ទុកទីតាំងទំនេរ...' : 'Loading empty store locations...'}</div>
            </div>
          ) : filteredLocations.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#15803d' }}>
              <CheckCircle2 size={48} style={{ marginBottom: 12, opacity: 0.8 }} />
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
                {isKh ? 'គ្រប់ទីតាំងធ្នើហាងទាំងអស់ត្រូវបានបំពេញដោយផលិតផល' : 'Zero Empty Shelf Slots!'}
              </h3>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
                {isKh ? 'មិនមានទីតាំងធ្នើហាងទំនេរទេ' : 'Every active store shelf has assigned planogram products.'}
              </p>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border, #cbd5e1)', background: isDark ? '#141b24' : '#f8fafc' }}>
                  <th style={{ padding: '12px 14px' }}>{isKh ? 'កូដទីតាំង (Code)' : 'Location Code'}</th>
                  <th style={{ padding: '12px 14px' }}>{isKh ? 'កូដពេញ (Full Code)' : 'Full Code'}</th>
                  <th style={{ padding: '12px 14px' }}>Zone</th>
                  <th style={{ padding: '12px 14px' }}>Aisle</th>
                  <th style={{ padding: '12px 14px' }}>Bay / Shelf</th>
                  <th style={{ padding: '12px 14px' }}>{isKh ? 'សីតុណ្ហភាព' : 'Temp Class'}</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>{isKh ? 'សកម្មភាព' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredLocations.slice(0, 100).map((loc, idx) => (
                  <tr
                    key={loc.id || idx}
                    style={{
                      borderBottom: '1px solid var(--border, #e2e8f0)',
                      background: idx % 2 === 0 ? 'transparent' : (isDark ? 'rgba(255,255,255,0.02)' : '#fafafa'),
                    }}
                  >
                    <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontWeight: 800, color: '#f59e0b' }}>
                      {loc.code}
                    </td>

                    <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontSize: 12, color: 'var(--text-muted, #64748b)' }}>
                      {loc.fullCode || loc.code}
                    </td>

                    <td style={{ padding: '12px 14px', fontWeight: 600 }}>{loc.zone || '—'}</td>
                    <td style={{ padding: '12px 14px', fontWeight: 600 }}>{loc.aisle || '—'}</td>
                    <td style={{ padding: '12px 14px' }}>
                      Bay: <strong>{loc.bay || '—'}</strong> | Shelf: <strong>{loc.shelf || '—'}</strong>
                    </td>

                    <td style={{ padding: '12px 14px' }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: 6,
                          background: '#f1f5f9',
                          color: '#475569',
                        }}
                      >
                        {loc.temperatureClass || 'AMBIENT'}
                      </span>
                    </td>

                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleOpenAssignFromLocation(loc)}
                        className="btn small"
                        style={{
                          background: 'var(--primary)',
                          color: '#fff',
                          border: 'none',
                          fontWeight: 700,
                          borderRadius: 8,
                          padding: '6px 12px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Plus size={14} />
                        {isKh ? 'ចាត់តាំងទំនិញ' : 'Assign Product'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {filteredLocations.length > 100 && (
            <div style={{ textAlign: 'center', padding: '14px', fontSize: 12, color: 'var(--text-muted, #64748b)' }}>
              Showing first 100 of {filteredLocations.length} empty locations. Use search to narrow down.
            </div>
          )}
        </div>
      )}

      {/* ================= QUICK ASSIGN MODAL ================= */}
      {showAssignModal && (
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
                {isKh ? 'ចាត់តាំង Planogram លើធ្នើហាង' : 'Assign Product to Store Slot'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                style={{ background: 'transparent', border: 'none', fontSize: 18, cursor: 'pointer', color: 'inherit' }}
              >
                ✕
              </button>
            </div>

            {assignError && (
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
                <AlertCircle size={18} />
                <span>{assignError}</span>
              </div>
            )}

            <form onSubmit={handleExecuteAssign}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    {isKh ? 'ផលិតផល *' : 'Product *'}
                  </label>
                  <select
                    required
                    value={assignForm.productId}
                    onChange={(e) => setAssignForm({ ...assignForm, productId: e.target.value })}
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
                    {unassignedProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} - {p.nameEn || p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    {isKh ? 'ទីតាំងធ្នើហាងទំនេរ (Empty Store Shelf) *' : 'Empty Store Shelf *'}
                  </label>
                  <select
                    required
                    value={assignForm.locationId}
                    onChange={(e) => setAssignForm({ ...assignForm, locationId: e.target.value })}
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
                    {emptyLocations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} (Zone: {l.zone}, Aisle: {l.aisle})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Facings</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={assignForm.facings}
                      onChange={(e) => setAssignForm({ ...assignForm, facings: e.target.value })}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #cbd5e1)', background: 'var(--card-bg, #fff)', color: 'inherit' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Min Qty</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={assignForm.minQty}
                      onChange={(e) => setAssignForm({ ...assignForm, minQty: e.target.value })}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #cbd5e1)', background: 'var(--card-bg, #fff)', color: 'inherit' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Max Qty</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={assignForm.maxQty}
                      onChange={(e) => setAssignForm({ ...assignForm, maxQty: e.target.value })}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #cbd5e1)', background: 'var(--card-bg, #fff)', color: 'inherit' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => setShowAssignModal(false)}
                  >
                    {isKh ? 'បោះបង់' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isAssigning}
                    className="btn primary"
                    style={{ background: 'var(--primary)', color: '#fff', fontWeight: 700 }}
                  >
                    {isAssigning ? (isKh ? 'កំពុងចាត់តាំង...' : 'Assigning...') : (isKh ? 'ចាត់តាំងលើធ្នើ' : 'Assign to Shelf')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
