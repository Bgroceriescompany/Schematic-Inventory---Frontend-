import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { activityLogAPI, auditPostAPI, stockAPI } from '../../api/api';
import { getAuditPosts } from '../../services/auditService';
import { loadReportMovements } from '../../utils/reportData';
import { matchesReportDate, reportTimestamp } from '../../utils/reportDateRange';
import { mergeAuditRecords } from '../../utils/auditReportData';
import './RefillAuditReport.css';

export default function RefillAuditReport() {
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const isKh = lang === 'km' || lang === 'kh';

  // Primary State
  const [auditRecords, setAuditRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sourceError, setSourceError] = useState('');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  // Filters State
  const [dateFilter, setDateFilter] = useState('ALL'); // ALL, TODAY, YESTERDAY, 7DAYS, MONTH, CUSTOM
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [areaFilter, setAreaFilter] = useState('ALL'); // ALL, STORE, STOCK_ROOM
  const [verificationFilter, setVerificationFilter] = useState('ALL'); // ALL, PHOTO_ONLY, NO_PHOTO
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // Show Toast helper
  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  }, []);

  // Load and consolidate ONLY REAL AUDIT & REFILL RECORDS (Strictly no demo/mock data)
  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    try {
      const realRecords = [];
      const [movementResult, postResult, activityResult] = await Promise.allSettled([
        loadReportMovements(params => stockAPI.getMovements(params)),
        auditPostAPI.getAll(),
        activityLogAPI.getAll(),
      ]);
      const missing = [];
      if (movementResult.status === 'rejected') missing.push('stock movements');
      if (postResult.status === 'rejected' || postResult.value?.success === false || !Array.isArray(postResult.value?.data)) missing.push('saved audits');
      setSourceError(missing.length ? 'Could not load ' + missing.join(' and ') + '. Showing available records; please refresh to retry.' : '');

      // 1. Primary real refill history recorded via AddProductRefillLocation.jsx
      try {
        const bgsRaw = localStorage.getItem('bgs_add_product_refill_history');
        if (bgsRaw) {
          const bgsList = JSON.parse(bgsRaw);
          if (Array.isArray(bgsList)) {
            for (const item of bgsList) {
              const itemArea = (item.area || '').toUpperCase() === 'WAREHOUSE' || String(item.locationCode || '').toUpperCase().startsWith('WH')
                ? 'WAREHOUSE'
                : (item.area || '').toUpperCase() === 'STOCK_ROOM' || String(item.locationCode || '').toUpperCase().startsWith('SR-')
                ? 'STOCK_ROOM'
                : 'STORE';
              realRecords.push({
                id: item.movementId || item.id || `REF-${realRecords.length}`,
                timestamp: reportTimestamp(item),
                reference: item.refDoc || item.docCode,
                locationCode: item.locationCode || item.targetLocation || '—',
                area: itemArea,
                productSku: item.productSku || '—',
                productName: item.productName || '—',
                category: item.category || 'General',
                quantity: Number(item.quantity ?? item.quantityRefilled ?? item.quantityChange) || 0,
                unit: item.unit || 'units',
                stockBefore: item.stockBefore ?? '—',
                stockAfter: item.stockAfter ?? '—',
                operator: item.operator || 'Staff',
                operatorRole: 'Store Operator',
                batchLot: item.batchLot || '—',
                expiryDate: item.expiryDate || '—',
                sourceLocation: item.sourceLocation || '—',
                sourceChannel: item.sourceLocation ? `Source: ${item.sourceLocation}` : 'Shelf Transfer',
                photo: item.photoProof || item.photo || null,
                verified: Boolean(item.photoProof || item.photo || item.status === 'VERIFIED'),
                verificationBadge: (item.photoProof || item.photo) ? '📸 Photo Verified' : '✅ Verified Refill',
                notes: item.notes || '',
                tags: itemArea === 'WAREHOUSE' ? ['#WarehouseInbound'] : itemArea === 'STOCK_ROOM' ? ['#StockRoomRestock'] : ['#StoreShelfRefill'],
              });
            }
          }
        }
      } catch (e) {
        console.warn('Error reading bgs_add_product_refill_history:', e);
      }

      // 2. Real refill history from RefillManagement.jsx (refill_history)
      try {
        const refHistRaw = localStorage.getItem('refill_history');
        if (refHistRaw) {
          const refList = JSON.parse(refHistRaw);
          if (Array.isArray(refList)) {
            for (const item of refList) {
              realRecords.push({
                id: item.movementId || item.id || `RF-${realRecords.length}`,
                timestamp: reportTimestamp(item),
                locationCode: item.storeLocation || item.locationCode || '—',
                area: 'STORE',
                productSku: item.productSku || item.product || '—',
                productName: item.productName || item.product || '—',
                category: 'General',
                quantity: Number(item.quantity) || 1,
                unit: 'units',
                stockBefore: '—',
                stockAfter: '—',
                operator: item.refillBy || 'Staff',
                operatorRole: 'Refill Staff',
                batchLot: item.batchLot || '—',
                expiryDate: '—',
                sourceLocation: item.stockRoomLocation || 'Stock Room',
                sourceChannel: `Stock Room (${item.stockRoomLocation || 'Reserve'})`,
                photo: item.photo || item.photoProof || null,
                verified: Boolean(item.photo || item.photoProof || item.status === 'VERIFIED'),
                verificationBadge: (item.photo || item.photoProof) ? '📸 Photo Verified' : '✅ Verified Refill',
                notes: item.notes || '',
                tags: ['#RefillManagement'],
              });
            }
          }
        }
      } catch (e) {
        console.warn('Error reading refill_history:', e);
      }

      // 3. Real user-created posts from auditService (store_mapping_audit_posts_v3)
      // Load all audit types, including transfers and stock audits.
      try {
        const remotePosts = postResult.status === 'fulfilled' && Array.isArray(postResult.value?.data) ? postResult.value.data : [];
        const localPosts = getAuditPosts();
        const remoteIds = new Set(remotePosts.map(post => String(post.id)));
        const auditList = [...remotePosts, ...localPosts.filter(post => !remoteIds.has(String(post.backendId || post.id)))];
        for (const p of auditList) {
          const postArea = (p.area || '').toUpperCase() === 'WAREHOUSE' || p.locationCode?.toUpperCase().startsWith('WH')
            ? 'WAREHOUSE'
            : (p.area || '').toUpperCase() === 'STOCK_ROOM' || p.locationCode?.startsWith('SR-')
            ? 'STOCK_ROOM'
            : 'STORE';
          realRecords.push({
            id: p.backendId || p.movementId || p.id,
            timestamp: reportTimestamp(p),
            locationCode: p.locationCode || 'N/A',
            area: postArea,
            productSku: p.productSku || '—',
            productName: p.productName || 'Refilled Product',
            category: p.productCategory || 'General',
            quantity: Math.abs(Number(p.quantityChange ?? (p.quantityAfter - p.quantityBefore)) || 0),
            unit: p.unit || 'units',
            stockBefore: p.quantityBefore ?? '—',
            stockAfter: p.quantityAfter ?? p.quantityChange ?? '—',
            operator: p.authorFullName || p.authorUsername || p.author?.fullName || p.author?.username || p.operator || 'Staff',
            operatorRole: p.author?.role || 'Operator',
            batchLot: p.batchLot || '—',
            expiryDate: p.expiryDate || '—',
            sourceLocation: postArea !== 'STORE' ? 'Supplier Dock' : 'Stock Room Reserve',
            sourceChannel: p.sourceChannel || 'Internal Movement',
            photo: p.photoProofUrl || p.photoProof || p.photo || null,
            verified: Boolean(p.photoProofUrl || p.photoProof || p.photo || p.status === 'VERIFIED'),
            verificationBadge: (p.photoProofUrl || p.photoProof || p.photo) ? '📸 Photo Verified' : (p.proofBadge || p.status || 'Recorded Audit'),
            notes: p.note || '',
            tags: p.tags || ['#AuditPost'],
          });
        }
      } catch (e) {
        console.warn('Error reading store_mapping_audit_posts_v3:', e);
      }

      // 4. Real Backend Activity Logs from REST API (if available)
      try {
        const logRes = activityResult.status === 'fulfilled' ? activityResult.value : null;
        const backendItems = Array.isArray(logRes?.data) ? logRes.data : Array.isArray(logRes) ? logRes : [];
        for (const log of backendItems) {
          const isRefillEntity = /REFILL|TRANSFER|AUDIT|DEDUCT/.test([log.entityType, log.actionType].join(' ').toUpperCase());
          if (isRefillEntity) {
            let meta = {};
            try {
              if (typeof log.metadata === 'string') meta = JSON.parse(log.metadata);
              else if (typeof log.metadata === 'object' && log.metadata !== null) meta = log.metadata;
            } catch {}

            const metaArea = (meta.area || '').toUpperCase() === 'WAREHOUSE'
              ? 'WAREHOUSE'
              : (meta.area || '').toUpperCase() === 'STOCK_ROOM'
              ? 'STOCK_ROOM'
              : 'STORE';
            realRecords.push({
              id: `ACT-${log.id}`,
              timestamp: reportTimestamp(log),
              locationCode: meta.locationCode || meta.storeLocation || log.locationCode || '—',
              area: metaArea,
              productSku: meta.productSku || meta.sku || '—',
              productName: meta.productName || meta.product || log.description || '—',
              category: meta.category || 'General',
              quantity: Number(meta.quantity) || 1,
              unit: meta.unit || 'units',
              stockBefore: meta.stockBefore ?? '—',
              stockAfter: meta.stockAfter ?? '—',
              operator: log.userFullName || log.username || meta.operator || 'Staff',
              operatorRole: log.userRole || 'Staff',
              batchLot: meta.batchLot || '—',
              expiryDate: meta.expiryDate || '—',
              sourceLocation: meta.sourceLocation || '—',
              sourceChannel: 'Server Log',
              photo: meta.photo || meta.photoProof || null,
              verified: true,
              verificationBadge: (meta.photo || meta.photoProof) ? '📸 Photo Verified' : '✅ Server Logged',
              notes: log.description || meta.notes || '',
              tags: ['#BackendActivity'],
            });
          }
        }
      } catch (e) {
        // Backend activity logs call non-critical
      }

      // The server ledger retains older transfers after browser history is compacted.
      if (movementResult.status === 'fulfilled') {
        for (const row of movementResult.value) {
          realRecords.push({
            id: row.id, timestamp: reportTimestamp(row), movementId: row.id, reference: row.refDoc,
            locationCode: row.toLocationCode || row.fromLocationCode || '—',
            sourceLocation: row.fromLocationCode || '—',
            area: row.toLocationArea || row.fromLocationArea || 'STORE',
            productSku: row.productSku || '—', productName: row.productName || row.productSku || '—',
            quantity: Math.abs(Number(row.qty) || 0), unit: row.unit || 'units',
            stockBefore: '—', stockAfter: '—', operator: row.staffName || row.userId || 'Staff',
            operatorRole: 'Operator', batchLot: row.batchNo || '—', expiryDate: row.expiryDate || '—',
            sourceChannel: 'Stock Ledger', photo: null, verified: false, verificationBadge: 'Recorded Movement',
            notes: row.reason || '', tags: ['#' + (row.type || 'Movement')],
          });
        }
      }

      const deduped = mergeAuditRecords(realRecords);

      // Sort by newest timestamp first
      deduped.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      // Set ONLY real records! (No mock fallbacks)
      setAuditRecords(deduped);
      setIsLoading(false);
    } catch (err) {
      console.error('Failed to load real refill audit data:', err);
      setAuditRecords([]);
      setIsLoading(false);
    }
  }, []);

  // Listen to external audit / refill events for real-time live synchronization
  useEffect(() => {
    loadRecords();
    const handleStorageUpdate = () => loadRecords();
    window.addEventListener('store_audit_updated', handleStorageUpdate);
    window.addEventListener('refill_history_updated', handleStorageUpdate);
    window.addEventListener('stock_locations_updated', handleStorageUpdate);
    window.addEventListener('storage', handleStorageUpdate);
    window.addEventListener('focus', handleStorageUpdate);
    return () => {
      window.removeEventListener('store_audit_updated', handleStorageUpdate);
      window.removeEventListener('refill_history_updated', handleStorageUpdate);
      window.removeEventListener('stock_locations_updated', handleStorageUpdate);
      window.removeEventListener('storage', handleStorageUpdate);
      window.removeEventListener('focus', handleStorageUpdate);
    };
  }, [loadRecords]);

  // Relative Time Formatter
  const formatTimeAgo = useCallback((iso) => {
    try {
      const diffMs = Date.now() - new Date(iso).getTime();
      const diffMin = Math.round(diffMs / 60000);
      if (!Number.isFinite(diffMs)) return isKh ? 'មិនមានកាលបរិច្ឆេទ' : 'Date unavailable';
      if (diffMin < 1) return isKh ? 'អម្បាញ់មិញ' : 'Just now';
      if (diffMin < 60) return isKh ? `${diffMin} នាទីមុន` : `${diffMin}m ago`;
      const diffHour = Math.floor(diffMin / 60);
      if (diffHour < 24) return isKh ? `${diffHour} ម៉ោងមុន` : `${diffHour}h ago`;
      const diffDay = Math.floor(diffHour / 24);
      return isKh ? `${diffDay} ថ្ងៃមុន` : `${diffDay}d ago`;
    } catch {
      return '';
    }
  }, [isKh]);

  // Filtered Real Records
  const filteredRecords = useMemo(() => {
    return auditRecords.filter((rec) => {
      if (!matchesReportDate(rec.timestamp, dateFilter, customStartDate, customEndDate)) return false;

      // 2. Area Filter
      if (areaFilter !== 'ALL' && rec.area !== areaFilter) return false;

      // 3. Verification Filter
      if (verificationFilter === 'PHOTO_ONLY' && !rec.photo) return false;
      if (verificationFilter === 'NO_PHOTO' && rec.photo) return false;

      // 4. Keyword Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchSku = (rec.productSku || '').toLowerCase().includes(q);
        const matchName = (rec.productName || '').toLowerCase().includes(q);
        const matchLoc = (rec.locationCode || '').toLowerCase().includes(q);
        const matchOp = (rec.operator || '').toLowerCase().includes(q);
        const matchBatch = (rec.batchLot || '').toLowerCase().includes(q);
        const matchNotes = (rec.notes || '').toLowerCase().includes(q);
        const matchTags = (rec.tags || []).some((t) => t.toLowerCase().includes(q));

        if (!matchSku && !matchName && !matchLoc && !matchOp && !matchBatch && !matchNotes && !matchTags) {
          return false;
        }
      }

      return true;
    });
  }, [auditRecords, dateFilter, customStartDate, customEndDate, areaFilter, verificationFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const activePage = Math.min(currentPage, totalPages);
  const pageStart = (activePage - 1) * pageSize;
  const paginatedRecords = filteredRecords.slice(pageStart, pageStart + pageSize);

  useEffect(() => {
    setCurrentPage(1);
  }, [dateFilter, customStartDate, customEndDate, areaFilter, verificationFilter, searchQuery]);

  useEffect(() => {
    setCurrentPage(page => Math.min(page, totalPages));
  }, [totalPages]);

  // Executive KPI Metrics from Real Records
  const stats = useMemo(() => {
    const totalOps = filteredRecords.length;
    const totalUnits = filteredRecords.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
    const storeCount = filteredRecords.filter((r) => r.area === 'STORE').length;
    const stockRoomCount = filteredRecords.filter((r) => r.area === 'STOCK_ROOM').length;
    const warehouseCount = filteredRecords.filter((r) => r.area === 'WAREHOUSE').length;
    const photoVerifiedCount = filteredRecords.filter((r) => Boolean(r.photo)).length;
    const photoRate = totalOps > 0 ? Math.round((photoVerifiedCount / totalOps) * 100) : 0;

    const uniqueProducts = new Set(filteredRecords.map((r) => r.productSku || r.productName).filter(Boolean)).size;
    const uniqueLocations = new Set(filteredRecords.map((r) => r.locationCode).filter((c) => c && c !== '—')).size;

    // Top replenished products
    const productCounts = {};
    for (const r of filteredRecords) {
      const key = r.productName || r.productSku;
      if (key && key !== '—') {
        productCounts[key] = (productCounts[key] || 0) + (Number(r.quantity) || 1);
      }
    }
    const topProducts = Object.entries(productCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    // Operator contribution
    const opCounts = {};
    for (const r of filteredRecords) {
      const op = r.operator || 'Staff';
      opCounts[op] = (opCounts[op] || 0) + 1;
    }
    const topOperators = Object.entries(opCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    return {
      totalOps,
      totalUnits,
      storeCount,
      stockRoomCount,
      warehouseCount,
      photoVerifiedCount,
      photoRate,
      uniqueProducts,
      uniqueLocations,
      topProducts,
      topOperators,
    };
  }, [filteredRecords]);

  // Select all checkbox
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(new Set(filteredRecords.map((r) => r.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleToggleSelectRow = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Export Real Data to Excel (.xlsx)
  const handleExportExcel = () => {
    const recordsToExport = selectedIds.size > 0
      ? filteredRecords.filter((r) => selectedIds.has(r.id))
      : filteredRecords;

    if (recordsToExport.length === 0) {
      alert(isKh ? 'មិនមានទិន្នន័យជាក់ស្តែងដើម្បីនាំចេញទេ!' : 'No real records available to export!');
      return;
    }

    const exportRows = recordsToExport.map((item, idx) => ({
      'Audit ID': item.id,
      'Index': idx + 1,
      'Timestamp': new Date(item.timestamp).toLocaleString(),
      'Location Code': item.locationCode,
      'Area Type':
        item.area === 'WAREHOUSE'
          ? 'Warehouse Bulk'
          : item.area === 'STOCK_ROOM'
          ? 'Stock Room Reserve'
          : 'Main Store Shelf',
      'Product SKU': item.productSku,
      'Product Name': item.productName,
      'Category': item.category,
      'Quantity Refilled': item.quantity,
      'Unit': item.unit,
      'Stock Before': item.stockBefore,
      'Stock After': item.stockAfter,
      'Source Channel / Rack': item.sourceChannel,
      'Batch / Lot #': item.batchLot,
      'Expiry Date': item.expiryDate,
      'Operator / Inspector': item.operator,
      'Photo Verified?': item.photo ? 'YES (Photo Attached)' : 'NO',
      'Remarks & Audit Notes': item.notes,
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Refill Audit Log');

    const dateStr = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `BGS_Real_Refill_Audit_Report_${dateStr}.xlsx`);
    showToast(isKh ? 'បានទាញយកឯកសារ Excel ជោគជ័យ!' : 'Exported Excel report successfully!');
  };

  // Export Real Data to CSV
  const handleExportCSV = () => {
    const recordsToExport = selectedIds.size > 0
      ? filteredRecords.filter((r) => selectedIds.has(r.id))
      : filteredRecords;

    if (recordsToExport.length === 0) {
      alert(isKh ? 'មិនមានទិន្នន័យជាក់ស្តែងដើម្បីនាំចេញទេ!' : 'No real records available to export!');
      return;
    }

    const headers = [
      'Audit ID',
      'Date Time',
      'Location Code',
      'Area',
      'Product SKU',
      'Product Name',
      'Quantity',
      'Unit',
      'Operator',
      'Batch Lot',
      'Photo Proof',
      'Notes',
    ];

    const rows = recordsToExport.map((r) => [
      `"${r.id}"`,
      `"${new Date(r.timestamp).toLocaleString()}"`,
      `"${r.locationCode}"`,
      `"${r.area}"`,
      `"${r.productSku}"`,
      `"${(r.productName || '').replace(/"/g, '""')}"`,
      r.quantity,
      `"${r.unit}"`,
      `"${r.operator}"`,
      `"${r.batchLot}"`,
      r.photo ? '"YES"' : '"NO"',
      `"${(r.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Real_Refill_Audit_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(isKh ? 'បានទាញយកឯកសារ CSV ជោគជ័យ!' : 'Exported CSV report successfully!');
  };

  // Print Report Handler
  const handlePrintReport = () => {
    window.print();
  };

  return (
    <div className={`refill-audit-report-container ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
      {/* Toast Notification */}
      {sourceError && <p role="alert" className="rounded-xl border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">{sourceError}</p>}
      {toastMessage && (
        <div className={`fixed bottom-6 right-6 z-[9999] rounded-2xl px-4 py-3 shadow-2xl text-xs font-bold flex items-center gap-2 animate-bounce border ${
          isDark
            ? 'bg-slate-900 border-emerald-500 text-white'
            : 'bg-white border-emerald-500 text-slate-800 shadow-emerald-500/10'
        }`}>
          <span className="text-emerald-500 font-bold">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Print-Only Header (Appears on physical paper printouts) */}
      <div className="print-only-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 'bold', margin: 0 }}>
              B'GROCERIES SUPERMARKET — REFILL & RESTOCK AUDIT REPORT
            </h1>
            <p style={{ fontSize: '11px', color: '#666', margin: '4px 0 0' }}>
              Real Shelf Replenishment & Verification Log · Generated: {new Date().toLocaleString()}
            </p>
          </div>
          <div style={{ textAlign: 'right', fontSize: '11px' }}>
            <strong>Total Operations:</strong> {stats.totalOps} | <strong>Units:</strong> {stats.totalUnits}
          </div>
        </div>
      </div>

      {/* TOP HEADER & ACTION CONTROLS BAR (No Print) */}
      <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5 mb-6 border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => navigate('/admin/stock')}
            className={`p-2.5 rounded-2xl border transition hover:scale-105 active:scale-95 cursor-pointer ${
              isDark ? 'border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300' : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs'
            }`}
            title="Back to Stock Hub"
          >
            ←
          </button>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-primary/20 text-primary text-lg font-black shadow-xs">
                📜
              </span>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight font-['Montserrat'] text-slate-900 dark:text-white">
                {isKh ? 'របាយការណ៍សវនកម្មការបំពេញស្តុក និងផ្ទេរស្តុក' : 'Audit, Refill & Transfer Report'}
              </h1>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase px-2.5 py-0.5 tracking-wider">
                ● Live Real-Time Data
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-3xl leading-relaxed">
              {isKh
                ? 'កំណត់ត្រាសវនកម្មជាក់ស្តែងនៃការបំពេញធ្នើទំនិញក្នុងហាង និងស្តុកឃ្លាំង (ទិន្នន័យពិតពីប្រព័ន្ធ ដោយគ្មានទិន្នន័យសាកល្បង)។'
                : 'Saved audits and all stock activity, including receipts, refills, transfers and deductions across all stock areas. Date filters use Bangkok calendar days.'}
            </p>
          </div>
        </div>

        {/* Global Toolbar Buttons */}
        <div className="flex items-center gap-2 flex-wrap self-start md:self-center">
          <button
            type="button"
            onClick={() => navigate('/admin/products/stock-transfer')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary hover:brightness-110 text-white font-bold text-xs shadow-md transition active:scale-95 cursor-pointer"
          >
            <span>➕</span>
            <span>{isKh ? 'បំពេញស្តុកថ្មី' : 'Transfer Stock'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredRecords.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500 hover:text-white disabled:opacity-40 disabled:pointer-events-none text-emerald-600 dark:text-emerald-400 font-bold text-xs transition active:scale-95 shadow-xs cursor-pointer"
            title="Export filtered real records to Microsoft Excel"
          >
            <span>📥</span>
            <span>Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredRecords.length === 0}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border font-bold text-xs transition active:scale-95 shadow-xs disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${
              isDark ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Export to CSV text file"
          >
            <span>📄</span>
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handlePrintReport}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border font-bold text-xs transition active:scale-95 shadow-xs cursor-pointer ${
              isDark ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Print clean audit log for physical documentation"
          >
            <span>🖨️</span>
            <span>{isKh ? 'បោះពុម្ព' : 'Print Report'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              loadRecords();
              showToast(isKh ? 'បានទាញយកទិន្នន័យថ្មី!' : 'Synced live audit data!');
            }}
            className={`p-2 rounded-xl border transition active:scale-95 cursor-pointer ${
              isDark ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-xs'
            }`}
            title="Refresh Data"
          >
            🔄
          </button>
        </div>
      </div>

      {/* EXECUTIVE KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        {/* Card 1: Total Operations */}
        <div className={`rar-stat-card p-4 rounded-2xl border transition-all duration-200 ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/90 shadow-xs hover:border-slate-300 hover:shadow-md'
        }`}>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
            <span>{isKh ? 'សរុបប្រតិបត្តិការ' : 'Total Refills'}</span>
            <span className="text-base">📋</span>
          </div>
          <div className="text-2xl font-black font-mono text-primary mt-2">
            {stats.totalOps}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {stats.uniqueLocations} unique slots
          </div>
        </div>

        {/* Card 2: Units Replenished */}
        <div className={`rar-stat-card p-4 rounded-2xl border transition-all duration-200 ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/90 shadow-xs hover:border-slate-300 hover:shadow-md'
        }`}>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
            <span>{isKh ? 'ចំនួនទំនិញបំពេញ' : 'Units Refilled'}</span>
            <span className="text-base">📦</span>
          </div>
          <div className="text-2xl font-black font-mono text-sky-600 dark:text-sky-400 mt-2">
            +{stats.totalUnits.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {stats.uniqueProducts} product SKUs
          </div>
        </div>

        {/* Card 3: Store Shelves */}
        <div className={`rar-stat-card p-4 rounded-2xl border transition-all duration-200 ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/90 shadow-xs hover:border-slate-300 hover:shadow-md'
        }`}>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
            <span>{isKh ? 'ធ្នើក្នុងហាង' : 'Store Shelves'}</span>
            <span className="text-base">🏪</span>
          </div>
          <div className="text-2xl font-black font-mono text-amber-600 dark:text-amber-400 mt-2">
            {stats.storeCount}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            Customer facing
          </div>
        </div>

        {/* Card 4: Stock Room & Warehouse Bins */}
        <div className={`rar-stat-card p-4 rounded-2xl border transition-all duration-200 ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/90 shadow-xs hover:border-slate-300 hover:shadow-md'
        }`}>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
            <span>{isKh ? 'ឃ្លាំងស្តុក (SR/WH)' : 'Stock Room / WH'}</span>
            <span className="text-base">🏬</span>
          </div>
          <div className="text-2xl font-black font-mono text-purple-600 dark:text-purple-400 mt-2">
            {stats.stockRoomCount + stats.warehouseCount}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {stats.stockRoomCount} SR · {stats.warehouseCount} WH
          </div>
        </div>

        {/* Card 5: Photo Verification Rate */}
        <div className={`rar-stat-card p-4 rounded-2xl border transition-all duration-200 ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/90 shadow-xs hover:border-slate-300 hover:shadow-md'
        }`}>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
            <span>{isKh ? 'អត្រាមានរូបភាព' : 'Photo Proof'}</span>
            <span className="text-base">📸</span>
          </div>
          <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-2">
            {stats.photoRate}%
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {stats.photoVerifiedCount} verified items
          </div>
        </div>

        {/* Card 6: Active Operators */}
        <div className={`rar-stat-card p-4 rounded-2xl border transition-all duration-200 ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/90 shadow-xs hover:border-slate-300 hover:shadow-md'
        }`}>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
            <span>{isKh ? 'បុគ្គលិកសកម្ម' : 'Staff Active'}</span>
            <span className="text-base">👥</span>
          </div>
          <div className="text-2xl font-black font-mono text-indigo-600 dark:text-indigo-400 mt-2">
            {stats.topOperators.length}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            Audit participants
          </div>
        </div>
      </div>

      {/* ANALYTICS SNAPSHOT (Shown when real data exists) */}
      {filteredRecords.length > 0 && (
        <div className="no-print grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
          {/* Sub-Card 1: Area Breakdown Distribution */}
          <div className={`p-4 rounded-2xl border shadow-xs ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200/90'
          }`}>
            <h3 className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400 tracking-wider mb-3 flex items-center justify-between">
              <span>{isKh ? 'បំណែងចែកតាមតំបន់' : 'Replenishment by Area'}</span>
              <span>📍</span>
            </h3>
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-slate-700 dark:text-slate-200">Store Shelves</span>
                  <span className="font-mono text-amber-600 dark:text-amber-500">{stats.storeCount} ops ({stats.totalOps > 0 ? Math.round((stats.storeCount / stats.totalOps) * 100) : 0}%)</span>
                </div>
                <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200/50 dark:border-transparent">
                  <div
                    className="h-full bg-amber-500 rounded-full"
                    style={{ width: `${stats.totalOps > 0 ? (stats.storeCount / stats.totalOps) * 100 : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-slate-700 dark:text-slate-200">Stock Room Reserve Racks</span>
                  <span className="font-mono text-purple-600 dark:text-purple-500">{stats.stockRoomCount} ops ({stats.totalOps > 0 ? Math.round((stats.stockRoomCount / stats.totalOps) * 100) : 0}%)</span>
                </div>
                <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200/50 dark:border-transparent">
                  <div
                    className="h-full bg-purple-500 rounded-full"
                    style={{ width: `${stats.totalOps > 0 ? (stats.stockRoomCount / stats.totalOps) * 100 : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-slate-700 dark:text-slate-200">Warehouse Bulk Racks</span>
                  <span className="font-mono text-amber-600 dark:text-amber-400">{stats.warehouseCount} ops ({stats.totalOps > 0 ? Math.round((stats.warehouseCount / stats.totalOps) * 100) : 0}%)</span>
                </div>
                <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200/50 dark:border-transparent">
                  <div
                    className="h-full bg-amber-600 rounded-full"
                    style={{ width: `${stats.totalOps > 0 ? (stats.warehouseCount / stats.totalOps) * 100 : 0}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Sub-Card 2: Top Replenished Products */}
          <div className={`p-4 rounded-2xl border shadow-xs ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200/90'
          }`}>
            <h3 className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400 tracking-wider mb-3 flex items-center justify-between">
              <span>{isKh ? 'ផលិតផលបំពេញច្រើនជាងគេ' : 'Top Replenished SKUs'}</span>
              <span>🔥</span>
            </h3>
            <div className="space-y-2">
              {stats.topProducts.map(([name, units], idx) => (
                <div key={name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 truncate pr-2">
                    <span className="h-5 w-5 rounded-md bg-primary/15 text-primary text-[10px] font-black flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="truncate font-semibold text-slate-800 dark:text-slate-200">{name}</span>
                  </div>
                  <span className="font-mono font-bold text-sky-600 dark:text-sky-400 shrink-0">+{units} units</span>
                </div>
              ))}
            </div>
          </div>

          {/* Sub-Card 3: Top Active Operators */}
          <div className={`p-4 rounded-2xl border shadow-xs ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200/90'
          }`}>
            <h3 className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400 tracking-wider mb-3 flex items-center justify-between">
              <span>{isKh ? 'បុគ្គលិកទទួលបន្ទុកសកម្ម' : 'Operator Activity'}</span>
              <span>🎖️</span>
            </h3>
            <div className="space-y-2">
              {stats.topOperators.map(([opName, count], idx) => (
                <div key={opName} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 text-[10px] font-black flex items-center justify-center">
                      {opName.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{opName}</span>
                  </div>
                  <span className="font-mono text-slate-500 dark:text-slate-400 text-[11px] font-bold">{count} refills verified</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* FILTER & SEARCH TOOLBAR (No Print) */}
      <div className={`no-print p-4 rounded-2xl border mb-6 space-y-3 ${
        isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/90 shadow-xs'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Quick Date Range Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto rar-scrollbar pb-1 text-xs">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mr-1">Time:</span>
            {[
              { key: 'ALL', label: 'All Time' },
              { key: 'TODAY', label: 'Today' },
              { key: 'YESTERDAY', label: 'Yesterday' },
              { key: '7DAYS', label: 'Last 7 Days' },
              { key: 'MONTH', label: 'Last 30 Days' },
              { key: 'CUSTOM', label: 'Custom' },
            ].map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setDateFilter(pill.key)}
                className={`px-3 py-1.5 rounded-xl font-bold text-xs transition active:scale-95 shrink-0 cursor-pointer ${
                  dateFilter === pill.key
                    ? 'bg-primary text-white shadow-sm'
                    : isDark
                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : 'bg-slate-100 border border-slate-200/80 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Area & Proof Selectors */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Area Filter */}
            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold outline-none cursor-pointer transition ${
                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-white focus:bg-white focus:border-primary'
              }`}
            >
              <option value="ALL">🏢 All Areas (Store, Stock Room & Warehouse)</option>
              <option value="STORE">🏪 Store Shelves Only</option>
              <option value="STOCK_ROOM">🏬 Stock Room Reserve Only</option>
              <option value="WAREHOUSE">🏭 Warehouse Bulk Only</option>
            </select>

            {/* Photo Verification Filter */}
            <select
              value={verificationFilter}
              onChange={(e) => setVerificationFilter(e.target.value)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold outline-none cursor-pointer transition ${
                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-white focus:bg-white focus:border-primary'
              }`}
            >
              <option value="ALL"> All Verification Types</option>
              <option value="PHOTO_ONLY">📸 Photo Proof Only</option>
              <option value="NO_PHOTO">⚪ Without Photo Proof</option>
            </select>
          </div>
        </div>

        {/* Custom Date Pickers (Shown if CUSTOM selected) */}
        {dateFilter === 'CUSTOM' && (
          <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/60 text-xs">
            <span className="text-slate-600 dark:text-slate-400 font-bold">From:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className={`rounded-xl border px-3 py-1 text-xs outline-none ${
                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-800'
              }`}
            />
            <span className="text-slate-600 dark:text-slate-400 font-bold">To:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className={`rounded-xl border px-3 py-1 text-xs outline-none ${
                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-800'
              }`}
            />
          </div>
        )}

        {/* Universal Search Bar */}
        <div className="relative pt-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isKh
                ? 'ស្វែងរកតាម SKU, ឈ្មោះផលិតផល, កូដទីតាំង, អ្នកប្រតិបត្តិ ឬលេខបាច់...'
                : 'Search audit records by SKU, Product Name, Location Code, Operator, Batch / Lot #, or Remarks…'
            }
            className={`w-full rounded-xl border pl-9 pr-4 py-2 text-xs font-mono outline-none transition focus:ring-2 focus:ring-primary/30 ${
              isDark ? 'bg-slate-950/80 border-slate-700 text-white placeholder-slate-500' : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-primary'
            }`}
          />
        </div>
      </div>

      {/* MASTER AUDIT LOG TABLE */}
      <div className={`rounded-2xl border overflow-hidden shadow-xs ${
        isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200/90'
      }`}>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <strong className="text-sm font-black font-mono text-slate-900 dark:text-white">
              Real Audit Entries ({filteredRecords.length})
            </strong>
            {selectedIds.size > 0 && (
              <span className="text-xs bg-primary/20 text-primary font-bold px-2 py-0.5 rounded-lg">
                {selectedIds.size} selected
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Real physical restocking verification transactions
          </span>
        </div>

        <div className="overflow-x-auto rar-scrollbar">
          <table className="audit-table w-full text-left text-xs border-collapse">
            <thead>
              <tr className={`border-b ${
                isDark ? 'border-slate-800 bg-slate-950/60 text-slate-400' : 'border-slate-200 bg-slate-100/90 text-slate-700'
              }`}>
                <th className="no-print p-3 text-center w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all filtered records"
                    checked={selectedIds.size === filteredRecords.length && filteredRecords.length > 0}
                    onChange={handleSelectAll}
                    disabled={filteredRecords.length === 0}
                    className="cursor-pointer rounded"
                  />
                </th>
                <th className="p-3 font-bold">Date & Time</th>
                <th className="p-3 font-bold">Location Code</th>
                <th className="p-3 font-bold">Area</th>
                <th className="p-3 font-bold">Product Details</th>
                <th className="p-3 font-bold text-right">Quantity</th>
                <th className="p-3 font-bold">Delta (B / A)</th>
                <th className="p-3 font-bold">Source / Channel</th>
                <th className="p-3 font-bold">Batch / Lot</th>
                <th className="p-3 font-bold">Operator</th>
                <th className="no-print p-3 font-bold text-center">{isKh ? 'សកម្មភាព' : 'Action'}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="11" className="p-12 text-center text-xs text-slate-400">
                    <div className="inline-block h-6 w-6 border-2 border-primary border-t-transparent rounded-full animate-spin mb-2" />
                    <p>Loading real audit records…</p>
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan="11" className="p-12 text-center">
                    <div className={`flex h-16 w-16 mx-auto items-center justify-center rounded-3xl text-3xl mb-3 border ${
                      isDark ? 'bg-slate-800/60 border-slate-700/60 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-500'
                    }`}>
                      📋
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mb-1">
                      {isKh ? 'មិនទាន់មានកំណត់ត្រាបំពេញស្តុកជាក់ស្តែង' : 'No Real Refill Records Found'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-5 leading-relaxed">
                      {isKh
                        ? 'កំណត់ត្រាសវនកម្មជាក់ស្តែងនឹងបង្ហាញនៅទីនេះដោយស្វ័យប្រវត្តិ នៅពេលអ្នកធ្វើការបំពេញស្តុក ឬដាក់ទំនិញលើធ្នើក្នុងផ្ទាំង Add Product & Refill Location។'
                        : 'Real-time audit entries will be recorded here automatically whenever physical shelf replenishments or warehouse restocks are confirmed in Add Product & Refill Location.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/admin/products/stock-transfer')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:brightness-110 text-white font-bold text-xs shadow-md transition active:scale-95 cursor-pointer"
                    >
                      <span>➕</span>
                      <span>{isKh ? 'បំពេញស្តុកជាក់ស្តែងឥឡូវនេះ' : 'Perform First Refill Operation'}</span>
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((row) => (
                  <tr
                    key={row.id}
                    className={`rar-table-row border-b transition-colors ${
                      isDark ? 'border-slate-800/60 hover:bg-slate-800/40' : 'border-slate-100 hover:bg-slate-50/80'
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="no-print p-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(row.id)}
                        onChange={() => handleToggleSelectRow(row.id)}
                        className="cursor-pointer rounded"
                      />
                    </td>

                    {/* Timestamp */}
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-mono text-slate-800 dark:text-slate-300 font-semibold">
                        {new Date(row.timestamp).toLocaleDateString()}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {new Date(row.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {formatTimeAgo(row.timestamp)}
                      </div>
                    </td>

                    {/* Location Code */}
                    <td className="p-3 font-mono font-bold whitespace-nowrap">
                      <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] border font-bold ${
                        row.area === 'WAREHOUSE'
                          ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400'
                          : row.area === 'STOCK_ROOM'
                          ? 'border-purple-300 bg-purple-50 text-purple-700 dark:border-purple-500/30 dark:bg-purple-500/10 dark:text-purple-400'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400'
                      }`}>
                        {row.locationCode}
                      </span>
                    </td>

                    {/* Area */}
                    <td className="p-3 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        row.area === 'WAREHOUSE'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400'
                          : row.area === 'STOCK_ROOM'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-400'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400'
                      }`}>
                        {row.area === 'WAREHOUSE'
                          ? '🏭 Warehouse'
                          : row.area === 'STOCK_ROOM'
                          ? '🏬 Stock Room'
                          : '🏪 Main Store'}
                      </span>
                    </td>

                    {/* Product */}
                    <td className="p-3 min-w-[180px]">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {row.productName}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <span>SKU: {row.productSku}</span>
                        {row.category && (
                          <span className="opacity-75">· {row.category}</span>
                        )}
                      </div>
                    </td>

                    {/* Quantity Refilled */}
                    <td className="p-3 text-right font-mono font-bold whitespace-nowrap">
                      <span className="inline-block px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400 text-xs font-black">
                        +{row.quantity} {row.unit}
                      </span>
                    </td>

                    {/* Delta (Before / After) */}
                    <td className="p-3 font-mono text-[11px] whitespace-nowrap text-slate-500 dark:text-slate-400">
                      <span>{row.stockBefore}</span>
                      <span className="mx-1 text-slate-400 dark:text-slate-600">→</span>
                      <span className="text-slate-900 dark:text-white font-bold">{row.stockAfter}</span>
                    </td>

                    {/* Source / Channel */}
                    <td className="p-3 text-slate-600 dark:text-slate-400 text-[11px] whitespace-nowrap truncate max-w-[140px]">
                      {row.sourceChannel || row.sourceLocation || 'Reserve Bin'}
                    </td>

                    {/* Batch / Lot & Expiry */}
                    <td className="p-3 font-mono text-[11px] whitespace-nowrap">
                      <div className="text-slate-800 dark:text-slate-300 font-semibold">{row.batchLot || '—'}</div>
                      {row.expiryDate && row.expiryDate !== 'N/A' && row.expiryDate !== '—' && (
                        <div className="text-[10px] text-slate-500">Exp: {row.expiryDate}</div>
                      )}
                    </td>

                    {/* Operator */}
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-bold text-xs text-slate-900 dark:text-white">{row.operator}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">{row.operatorRole || 'Operator'}</div>
                    </td>

                    {/* Action */}
                    <td className="no-print p-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        {row.photo && (
                          <button
                            type="button"
                            onClick={() => setLightboxPhoto(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-500 hover:text-white dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-400 text-[11px] font-bold transition hover:scale-105 active:scale-95 cursor-pointer shadow-xs"
                            title={isKh ? 'មើលរូបភាពភស្តុតាង' : 'View Proof Picture'}
                          >
                            <span>📸</span>
                            <span>{isKh ? 'ភស្តុតាង' : 'Proof'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(row)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition hover:scale-105 active:scale-95 cursor-pointer shadow-xs ${
                            isDark
                              ? 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          {isKh ? 'ពិនិត្យលម្អិត' : 'Inspect'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {!isLoading && <nav className="rar-pagination no-print" aria-label={isKh ? 'ទំព័រកំណត់ត្រាសវនកម្ម' : 'Audit records pagination'}>
        <span role="status" aria-live="polite">
          {isKh
            ? `បង្ហាញ ${filteredRecords.length ? pageStart + 1 : 0}–${Math.min(pageStart + pageSize, filteredRecords.length)} នៃ ${filteredRecords.length} កំណត់ត្រា`
            : `Showing ${filteredRecords.length ? pageStart + 1 : 0}–${Math.min(pageStart + pageSize, filteredRecords.length)} of ${filteredRecords.length} records`}
        </span>
        <div className="rar-pagination-controls">
          <button type="button" className="btn ghost" disabled={activePage === 1} onClick={() => setCurrentPage(activePage - 1)}>{isKh ? 'មុន' : 'Previous'}</button>
          <span>{isKh ? `ទំព័រ ${activePage} នៃ ${totalPages}` : `Page ${activePage} of ${totalPages}`}</span>
          <button type="button" className="btn ghost" disabled={activePage === totalPages} onClick={() => setCurrentPage(activePage + 1)}>{isKh ? 'បន្ទាប់' : 'Next'}</button>
        </div>
      </nav>}

      {/* PHOTO LIGHTBOX MODAL */}
      {lightboxPhoto && (
        <div
          className="no-print fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-fade-in"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className={`relative max-w-2xl w-full rounded-3xl overflow-hidden shadow-2xl p-5 border transition-colors ${
              isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <span>📸</span>
                  <span>{isKh ? 'រូបភាពបញ្ជាក់ការផ្ទៀងផ្ទាត់លើធ្នើទំនិញ' : 'Physical Shelf Verification Proof Picture'}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {lightboxPhoto.locationCode} · {lightboxPhoto.productName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxPhoto.photo}
                  target="_blank"
                  rel="noreferrer"
                  download={`refill-proof-${lightboxPhoto.locationCode}.jpg`}
                  className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition ${
                    isDark
                      ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                      : 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900'
                  }`}
                  title={isKh ? 'បើករូបភាពពេញ' : 'Open full image in new tab'}
                >
                  <span>↗</span>
                  <span className="hidden sm:inline">{isKh ? 'បើកពេញ' : 'Open Full'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className={`h-8 w-8 rounded-full flex items-center justify-center font-bold transition cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900'
                  }`}
                >
                  ✕
                </button>
              </div>
            </div>

            <div className={`flex items-center justify-center rounded-2xl overflow-hidden max-h-[500px] border ${
              isDark ? 'bg-black/60 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}>
              <img
                src={lightboxPhoto.photo}
                alt="Verification Proof"
                className="max-h-[460px] w-auto object-contain"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs border-t border-slate-200 dark:border-slate-800 pt-3">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[10px]">Operator:</span>
                <strong className="text-slate-900 dark:text-white">{lightboxPhoto.operator}</strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[10px]">Quantity:</span>
                <strong className="text-primary">+{lightboxPhoto.quantity} {lightboxPhoto.unit}</strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[10px]">Batch/Lot:</span>
                <strong className="font-mono text-slate-800 dark:text-slate-200">{lightboxPhoto.batchLot || 'N/A'}</strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[10px]">Timestamp:</span>
                <strong className="text-slate-700 dark:text-slate-300 font-mono text-[10px]">
                  {new Date(lightboxPhoto.timestamp).toLocaleTimeString()}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DETAILED INSPECTION MODAL */}
      {selectedRecord && (
        <div
          className="no-print fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-fade-in"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            className={`relative max-w-xl w-full rounded-3xl overflow-hidden shadow-2xl p-6 border space-y-4 ${
              isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold tracking-wider uppercase">
                  Audit Transaction Record
                </span>
                <h3 className="text-lg font-bold font-['Montserrat'] text-slate-900 dark:text-white">
                  {selectedRecord.id}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className={`h-8 w-8 rounded-full flex items-center justify-center font-bold transition cursor-pointer ${
                  isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900'
                }`}
              >
                ✕
              </button>
            </div>

            <div className={`grid grid-cols-2 gap-3 text-xs p-4 rounded-2xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Location Code:</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                  {selectedRecord.locationCode}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Area Zone:</span>
                <span className="font-semibold text-slate-800 dark:text-white">
                  {selectedRecord.area === 'WAREHOUSE'
                    ? 'Warehouse Bulk Rack'
                    : selectedRecord.area === 'STOCK_ROOM'
                    ? 'Stock Room Reserve Rack'
                    : 'Main Store Shelf Slot'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Product SKU:</span>
                <span className="font-mono text-slate-800 dark:text-white font-bold">{selectedRecord.productSku}</span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Product Name:</span>
                <span className="font-semibold text-slate-800 dark:text-white">{selectedRecord.productName}</span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Replenished Qty:</span>
                <span className="font-mono font-bold text-primary text-sm">
                  +{selectedRecord.quantity} {selectedRecord.unit}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Stock Before / After:</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {selectedRecord.stockBefore} → {selectedRecord.stockAfter}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Operator:</span>
                <span className="font-bold text-slate-900 dark:text-white">{selectedRecord.operator}</span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Batch / Lot #:</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">{selectedRecord.batchLot || 'N/A'}</span>
              </div>
            </div>

            {selectedRecord.photo && (
              <div className={`border rounded-2xl overflow-hidden p-3 flex items-center justify-between gap-3 ${
                isDark ? 'bg-black/40 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                <div
                  className="flex items-center gap-3 cursor-pointer group"
                  onClick={() => setLightboxPhoto(selectedRecord)}
                >
                  <div className="relative">
                    <img
                      src={selectedRecord.photo}
                      alt="Proof"
                      className="h-16 w-16 object-cover rounded-xl border border-slate-200 dark:border-slate-700 group-hover:scale-105 transition-transform"
                    />
                    <div className="absolute inset-0 bg-black/40 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-bold">
                      
                    </div>
                  </div>
                  <div className="text-xs">
                    <strong className="text-emerald-600 dark:text-emerald-400 block font-bold">✓ {isKh ? 'រូបភាពបញ្ជាក់ការបំពេញស្តុក' : 'Photo Evidence Attached'}</strong>
                    <span className="text-slate-500 dark:text-slate-400 text-[11px]">{isKh ? 'ចុចដើម្បីមើលរូបភាពពេញលេញ' : 'Click to inspect high-res photo proof'}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(selectedRecord)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span>📸</span>
                  <span>{isKh ? 'ភស្តុតាង' : 'Proof'}</span>
                </button>
              </div>
            )}

            {selectedRecord.notes && (
              <div className={`text-xs p-3 rounded-xl border ${
                isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase mb-1">Audit Remarks:</span>
                <p className="text-slate-700 dark:text-slate-200 italic">"{selectedRecord.notes}"</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border border-slate-200'
                }`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
