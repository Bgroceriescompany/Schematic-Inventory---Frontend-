import { matchesReportDate } from '../utils/reportDateRange';
import { mergeStockDocuments, inventoryCatalog, readStockHistory, loadReportMovements, buildIssueDocuments, buildTransferActivity } from '../utils/reportData';
import ProductPicture from '../components/ProductPicture';
import { flushSync } from 'react-dom';
import StockAreaReport from './StockAreaReport';
import { buildStockReport, AREA_LABELS } from '../utils/stockReport';
import { loadAllLocationStock } from '../utils/productLocationStock';
import { stockAPI } from '../api/api';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BarChart3,
  Package,
  Download,
  Printer,
  RefreshCw,
  Search,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  Truck,
  TrendingUp,
  X,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  ChevronDown,
  Info,
  DollarSign,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { PageHeader } from '../components/ui';
import { useLang } from '../mapping/i18n';
import { useTheme } from '../context/ThemeContext';
import {
  adminProductAPI,
  adminLocationAPI,
  adminReceiveDocAPI,
  adminIssueDocAPI,
  adminStockDocAPI,
  adminCategoryAPI,
} from '../api/api';
import { exportPhotoReport, waitForReportPictures } from '../utils/reportPhotoExport';
import { enrichProductList } from '../utils/productMeta';
import { getAuditPosts } from '../services/auditService';
import './ReportsPage.css';

const REPORT_TABS = [
  { id: 'overview', icon: BarChart3, en: 'Overview', kh: 'ទិដ្ឋភាពទូទៅ' },
  { id: 'inventory', icon: Package, en: 'Inventory', kh: 'តម្លៃស្តុក & បរិមាណ' },
  { id: 'receive', icon: Truck, en: 'Goods Receive', kh: 'ការទទួលទំនិញ (GRN)' },
  { id: 'issue', icon: FileText, en: 'Goods issues', kh: 'ការដកទំនិញ & ខូចខាត' },
  { id: 'refill', icon: RefreshCw, en: 'Transfer activity', kh: 'សកម្មភាពផ្ទេរស្តុក' },
];

export default function ReportsPage({ onNavigateTab }) {
  const langContext = useLang();
  const lang = langContext?.lang || 'en';
  const themeContext = useTheme();
  const isDark = themeContext?.isDark ?? false;
  const isKh = lang === 'kh' || lang === 'km';
  const t = (en, kh) => (isKh ? kh : en);

  // Active Report Tab
  const [activeReport, setActiveReport] = useState('overview');

  // Loading & Refresh State
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const [locationStock, setLocationStock] = useState([]);
  const [stockError, setStockError] = useState('');
  const [dataWarning, setDataWarning] = useState('');
  const [unavailableSources, setUnavailableSources] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [preparingPrint, setPreparingPrint] = useState(false);
  const [exportMessage, setExportMessage] = useState('');
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); };
  }, []);

  // Master Data State
  const [products, setProducts] = useState([]);
  const [locations, setLocations] = useState([]);
  const [receiveDocs, setReceiveDocs] = useState([]);
  const [issueDocs, setIssueDocs] = useState([]);
  const [refillLogs, setRefillLogs] = useState([]);
  const [categories, setCategories] = useState([]);

  const productLookup = useMemo(() => {
    const lookup = new Map();
    products.forEach(p => { if (p.id != null) lookup.set('id:' + p.id, p); [p.code, p.sku].filter(Boolean).forEach(code => lookup.set('sku:' + String(code).toUpperCase(), p)); });
    return lookup;
  }, [products]);
  const reportProduct = row => {
    const product = productLookup.get('id:' + (row.productId ?? row.id)) || productLookup.get('sku:' + String(row.productSku || row.sku || row.code || '').toUpperCase()) || {};
    const rawName = row.productName || row.nameSnapshot || row.nameEn || row.name || row.description || product.nameEn || product.name || '';
    return { src: row.imageUrl || row.image || row.photo || row.raw?.imageUrl || product.imageUrl || product.image || '', name: typeof rawName === 'object' ? rawName.en || rawName.kh || '' : rawName,
      sku: row.productSku || row.sku || row.code || product.code || product.sku || '', quantity: row.qty ?? row.quantity ?? row.quantityRefilled };
  };
  const documentPictures = docs => docs.flatMap(doc => (doc.lines?.length ? doc.lines : [doc]).map(line => ({ ...reportProduct(line), reference: doc.code || doc.reference || doc.id || '' })));
  const productCell = row => {
    const product = productLookup.get('id:' + (row.productId ?? row.id)) || productLookup.get('sku:' + String(row.productSku || row.sku || row.code || '').toUpperCase()) || {};
    const rawName = row.description || row.name || row.nameSnapshot || row.productName || product.name || product.nameEn || row.productSku || 'Product';
    const name = typeof rawName === 'object' ? rawName.en || rawName.kh || '' : rawName;
    return <div className="report-product-cell"><ProductPicture src={reportProduct(row).src} name={name} loading={printing ? "eager" : "lazy"}/><div>{name}<small>{row.productSku || product.code || product.sku || row.code || ''}</small></div></div>;
  };

  // Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('ALL'); // ALL, TODAY, 7DAYS, MONTH, CUSTOM
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Sorting & Pagination
  const [sortField, setSortField] = useState('');
  const [sortAsc, setSortAsc] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  // Row Inspection Modal (for full breakdown of GRN / Issue / Adjustment / Product)
  const [selectedItem, setSelectedItem] = useState(null);

  // ----------------------------------------------------
  // Load Master Operations Data
  // ----------------------------------------------------
  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        pRes,
        locRes,
        rcvRes,
        issRes,

        catRes,
        stockRes,
        movementRes,
      ] = await Promise.allSettled([
        adminProductAPI.getAll(),
        adminLocationAPI.getAll ? adminLocationAPI.getAll() : Promise.resolve({ data: [] }),
        adminReceiveDocAPI.getAll ? adminReceiveDocAPI.getAll() : adminStockDocAPI.getAll('RECEIVE'),
        adminIssueDocAPI.getAll ? adminIssueDocAPI.getAll() : adminStockDocAPI.getAll('ISSUE'),
        adminCategoryAPI.getAll ? adminCategoryAPI.getAll() : Promise.resolve({ data: [] }),
        loadAllLocationStock(params => stockAPI.getOnHand(params)),
        loadReportMovements(params => stockAPI.getMovements(params)),
      ]);

      setLocationStock(stockRes.status === 'fulfilled' ? stockRes.value : []);
      setStockError(stockRes.status === 'rejected' ? 'Could not load location stock.' : pRes.status === 'rejected' ? 'Could not load the product catalog for valuation.' : '');
      const failedSources = [['Products', pRes], ['Locations', locRes], ['Receipts', rcvRes], ['Issue documents', issRes], ['Stock movements', movementRes], ['Categories', catRes]].filter(([, r]) => r.status === 'rejected').map(([name]) => name);
      setUnavailableSources(failedSources);
      setUpdatedAt(new Date());
      setDataWarning(failedSources.length ? `Unavailable sources: ${failedSources.join(', ')}. Cached records may be shown; missing data does not mean zero activity.` : '');
      // 1. Products
      let rawProds = pRes.status === 'fulfilled' && Array.isArray(pRes.value?.data) ? pRes.value.data : [];
      if (pRes.status === 'rejected') {
        try {
          const stored = localStorage.getItem('bgs-stock-products');
          if (stored) rawProds = JSON.parse(stored);
        } catch {}
      }
      const enriched = inventoryCatalog(enrichProductList(rawProds), stockRes.status === 'fulfilled' ? stockRes.value : null);
      setProducts(enriched);

      // 2. Locations
      let rawLocs = locRes.status === 'fulfilled' && Array.isArray(locRes.value?.data) ? locRes.value.data : [];
      if (locRes.status === 'rejected') {
        try {
          const stored = localStorage.getItem('bgs-stock-locations');
          if (stored) rawLocs = JSON.parse(stored);
        } catch {}
      }
      setLocations(rawLocs);

      // 3. Receive Documents (GRN)
      let rcv = rcvRes.status === 'fulfilled' && Array.isArray(rcvRes.value?.data) ? rcvRes.value.data : [];
      if (rcvRes.status === 'rejected') {
        try {
          const stored = localStorage.getItem('bgs-stock-ledger-receive-products');
          if (stored) rcv = JSON.parse(stored);
        } catch {}
      }
      setReceiveDocs(mergeStockDocuments(rcv, readStockHistory('receive-products')));

      // 4. Issue Documents
      let iss = issRes.status === 'fulfilled' && Array.isArray(issRes.value?.data) ? issRes.value.data : [];
      if (issRes.status === 'rejected') {
        try {
          const stored = localStorage.getItem('bgs-stock-ledger-issue-products');
          if (stored) iss = JSON.parse(stored);
        } catch {}
      }

      // Categories
      const cats = catRes.status === 'fulfilled' && Array.isArray(catRes.value?.data) ? catRes.value.data : [];
      setCategories(cats);

      // 8. Refill & Replenishment Logs
      let auditPosts = [];
      try {
        auditPosts = getAuditPosts();
      } catch {}

      let refillHistory = [];
      try {
        const histRaw = localStorage.getItem('bgs_add_product_refill_history');
        if (histRaw) refillHistory = JSON.parse(histRaw);
      } catch {}

      const movements = movementRes.status === 'fulfilled' ? movementRes.value : [];
      const history = [...(Array.isArray(refillHistory) ? refillHistory : []), ...(Array.isArray(auditPosts) ? auditPosts : [])];
      setIssueDocs(buildIssueDocuments(mergeStockDocuments(iss, readStockHistory('issue-products')), movements, history));
      setRefillLogs(buildTransferActivity(movements, history));
    } catch (err) {
      console.warn('ReportsPage: error loading master data', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData, refreshKey]);

  useEffect(() => {
    const refresh = () => setRefreshKey(key => key + 1);
    const events = ['refill_history_updated', 'stock_updated', 'products_updated'];
    events.forEach(event => window.addEventListener(event, refresh));
    return () => events.forEach(event => window.removeEventListener(event, refresh));
  }, []);

  // Reset pagination when changing tabs or search
  useEffect(() => {
    setCurrentPage(1);
  }, [activeReport, searchQuery, dateFilter, customStartDate, customEndDate, categoryFilter, statusFilter, pageSize]);

  // ----------------------------------------------------
  // Date Filtering Helper
  // ----------------------------------------------------
  const matchesDateRange = value => matchesReportDate(value, dateFilter, customStartDate, customEndDate);

  // ----------------------------------------------------
  // Filtered Datasets per Active Report
  // ----------------------------------------------------

  // 1. Inventory Report Items
  const inventoryRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && String(p.categoryId || p.categoryName || p.category) !== categoryFilter) return false;
      const onHand = Number(p.onHand) || 0;
      if (statusFilter === 'OUT_OF_STOCK' && onHand > 0) return false;
      if (statusFilter === 'LOW_STOCK' && (onHand <= 0 || onHand > (Number(p.minStockThreshold) || 10))) return false;
      if (statusFilter === 'IN_STOCK' && onHand <= 0) return false;

      if (!q) return true;
      const code = String(p.code || p.sku || '').toLowerCase();
      const barcode = String(p.barCode || p.barcode || '').toLowerCase();
      const name = String(typeof p.name === 'object' ? p.name?.en : p.name || p.description || '').toLowerCase();
      const nameKh = String(p.nameKh || '').toLowerCase();
      return code.includes(q) || barcode.includes(q) || name.includes(q) || nameKh.includes(q);
    });
  }, [products, searchQuery, categoryFilter, statusFilter]);

  // 2. Receive (GRN) Report Items
  const enrichedLookup = useMemo(() => new Map(products.map(p => [String(p.id), p])), [products]);
  const receiveRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return receiveDocs.filter((d) => {
      if (!matchesDateRange(d.date || d.createdAt)) return false;
      if (statusFilter !== 'ALL' && d.status !== statusFilter && d.receiveType !== statusFilter) return false;
      if (!q) return true;
      const code = String(d.code || '').toLowerCase();
      const supplier = String(d.supplier || '').toLowerCase();
      const productText = (d.lines || []).map(line => { const p = enrichedLookup.get(String(line.productId)); return [line.name, line.nameSnapshot, p?.name, p?.code, p?.barCode].map(value => typeof value === 'object' ? value?.en || '' : value || '').join(' '); }).join(' ').toLowerCase();
      const receivedBy = String(d.receivedBy || '').toLowerCase();
      const outlet = String(d.outlet || d.locationKey || '').toLowerCase();
      return code.includes(q) || supplier.includes(q) || receivedBy.includes(q) || outlet.includes(q) || productText.includes(q);
    });
  }, [receiveDocs, enrichedLookup, searchQuery, dateFilter, customStartDate, customEndDate, statusFilter]);

  // 3. Issue Report Items
  const issueRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return issueDocs.filter((d) => {
      if (!matchesDateRange(d.date || d.createdAt)) return false;
      if (statusFilter !== 'ALL' && d.type !== statusFilter && d.issueType !== statusFilter) return false;
      if (!q) return true;
      const code = String(d.code || '').toLowerCase();
      const issuedBy = String(d.issuedBy || '').toLowerCase();
      const note = String(d.note || '').toLowerCase();
      const productText = (d.lines || []).map(line => [line.name, line.productSku, enrichedLookup.get(String(line.productId))?.name].map(value => typeof value === 'object' ? value?.en || '' : value || '').join(' ')).join(' ').toLowerCase();
      return code.includes(q) || issuedBy.includes(q) || note.includes(q) || productText.includes(q) || String(d.location || '').toLowerCase().includes(q);
    });
  }, [issueDocs, enrichedLookup, searchQuery, dateFilter, customStartDate, customEndDate, statusFilter]);

  // Refill Activity Report Items
  const refillRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return refillLogs.filter((r) => {
      if (!matchesDateRange(r.timestamp)) return false;
      if (!q) return true;
      const sku = String(r.productSku || '').toLowerCase();
      const name = String(r.productName || '').toLowerCase();
      const loc = String(r.locationCode || '').toLowerCase();
      const staff = String(r.staffName || '').toLowerCase();
      return sku.includes(q) || name.includes(q) || loc.includes(q) || staff.includes(q);
    });
  }, [refillLogs, searchQuery, dateFilter, customStartDate, customEndDate]);

  // ----------------------------------------------------
  // High-Level Operational Metrics (Overview)
  // ----------------------------------------------------
  const metrics = useMemo(() => {
    // Inventory
    const totalProducts = products.length;
    const totalInventoryValue = products.reduce((sum, p) => sum + ((Number(p.onHand) || 0) * (Number(p.cost || p.averageCost || p.standardCost || 0))), 0);
    const totalUnitsOnHand = products.reduce((sum, p) => sum + (Number(p.onHand) || 0), 0);
    const outOfStockCount = products.filter((p) => (Number(p.onHand) || 0) <= 0).length;
    const inStockCount = totalProducts - outOfStockCount;

    // Goods Receive (GRN)
    const totalGrnValue = receiveDocs.reduce((sum, d) => sum + (Number(d.totalCost) || 0), 0);
    const totalGrnCount = receiveDocs.length;

    // Goods Issues & Waste
    const totalIssueValue = issueDocs.reduce((sum, d) => sum + (Number(d.totalCost) || 0), 0);
    const totalIssueCount = issueDocs.length;

    return {
      totalProducts,
      totalInventoryValue,
      totalUnitsOnHand,
      outOfStockCount,
      inStockCount,
      totalGrnValue,
      totalGrnCount,
      totalIssueValue,
      totalIssueCount,

    };
  }, [products, receiveDocs, issueDocs]);

  // ----------------------------------------------------
  // Dynamic Sorting & Pagination
  // ----------------------------------------------------
  const currentDataset = useMemo(() => {
    switch (activeReport) {
      case 'inventory': return inventoryRows;
      case 'receive': return receiveRows;
      case 'issue': return issueRows;
      case 'refill': return refillRows;
      default: return [];
    }
  }, [activeReport, inventoryRows, receiveRows, issueRows, refillRows]);

  const sortedData = useMemo(() => {
    if (!sortField) return currentDataset;
    return [...currentDataset].sort((a, b) => {
      let vA = a[sortField];
      let vB = b[sortField];
      if (typeof vA === 'string') vA = vA.toLowerCase();
      if (typeof vB === 'string') vB = vB.toLowerCase();
      if (vA < vB) return sortAsc ? -1 : 1;
      if (vA > vB) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [currentDataset, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return printing ? sortedData : sortedData.slice(start, start + pageSize);
  }, [sortedData, currentPage, pageSize, printing]);

  useEffect(() => { setCurrentPage(p => Math.min(p, totalPages)); }, [totalPages]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  // ----------------------------------------------------
  // 1-Click Excel Export Functionality
  // ----------------------------------------------------
  const handleExportExcel = async () => {
    if (exporting) return;
    setExporting(true); setExportMessage('Preparing Excel with product pictures…');
    const saveReport = async opts => {
      const unavailable = await exportPhotoReport(opts);
      setExportMessage(unavailable ? `Excel exported. ${unavailable} pictures could not be loaded and are marked in the file.` : 'Excel exported with product pictures.');
    };
    try {
    const dateStr = new Date().toISOString().slice(0, 10);

    if (activeReport === 'overview') {
      const rows = buildStockReport(locationStock, products, locations);
      await saveReport({
        filename: `Reports_Overview_${dateStr}.xlsx`,
        sheetName: 'Stock overview',
        title: 'Reports Overview — All stock areas',
        headers: ['Area', 'Location', 'SKU', 'Product', 'Barcode', 'Batch', 'Quantity', 'Unit', 'Unit cost', 'Stock value'],
        data: rows.map(row => [AREA_LABELS[row.area] || row.area, row.locationCode, row.sku, row.name, row.barcode, row.batchNo || '', row.qty ?? '', row.unit, row.cost ?? '', row.value ?? '']),
        images: rows.map(row => row.imageUrl),
      });
    } else if (activeReport === 'inventory') {
      const headers = ['Product Code', 'Barcode', 'Description (EN)', 'Description (KH)', 'Category', 'Unit', 'Cost ($)', 'Price ($)', 'On Hand', 'Inventory Value ($)', 'Stock Status'];
      const data = sortedData.map((p) => [
        p.code || `PRD-${p.id}`,
        p.barCode || p.barcode || '—',
        typeof p.name === 'object' ? p.name?.en : p.name || `Product #${p.id}`,
        p.nameKh || (typeof p.name === 'object' ? p.name?.kh : '') || '—',
        p.categoryName || p.category || 'General',
        p.uom || p.unit || 'Unit',
        Number(p.cost || p.averageCost || p.standardCost || 0),
        Number(p.basePrice || p.price || 0),
        Number(p.onHand) || 0,
        Math.round(((Number(p.onHand) || 0) * (Number(p.cost || p.averageCost || 0))) * 100) / 100,
        (Number(p.onHand) || 0) <= 0 ? 'Out of Stock' : (Number(p.onHand) || 0) <= 10 ? 'Low Stock' : 'In Stock',
      ]);
      await saveReport({
        filename: `BGroceries_Inventory_Valuation_Report_${dateStr}.xlsx`,
        sheetName: 'Inventory Valuation',
        images: sortedData.map(row => reportProduct(row).src),
        title: "B'GROCERIES — INVENTORY VALUATION & ON-HAND REPORT",
        headers,
        data,
      });
    } else if (activeReport === 'receive') {
      const headers = ['GRN Code', 'Date', 'Receive Type', 'Outlet / Warehouse', 'Location', 'Total Cost ($)', 'Line Items', 'Received By', 'Status', 'Serials / Barcodes'];
      const data = sortedData.map((d) => [
        d.code || '—',
        d.date ? String(d.date).slice(0, 10) : '—',
        d.receiveType || d.type || 'Goods Receive',
        d.outlet || d.receivedBy || 'Main Store',
        d.location || d.locationKey || 'Stock Room',
        Number(d.totalCost) || 0,
        Array.isArray(d.lines) ? d.lines.length : 1,
        d.receivedBy || 'Staff',
        d.status || 'Received',
        Array.isArray(d.lines) ? d.lines.map((l) => l.serials).filter(Boolean).join('; ') : '',
      ]);
      await saveReport({
        filename: `BGroceries_Goods_Receive_Report_${dateStr}.xlsx`,
        sheetName: 'Goods Receive (GRN)',
        pictureRows: documentPictures(sortedData),
        title: "B'GROCERIES — GOODS RECEIVE (GRN) OPERATIONS REPORT",
        headers,
        data,
      });
    } else if (activeReport === 'issue') {
      const headers = ['Issue Code', 'Date', 'Issue Reason / Type', 'Outlet', 'Total Value ($)', 'Line Items', 'Issued By', 'Reference / Note'];
      const data = sortedData.map((d) => [
        d.code || '—',
        d.date ? String(d.date).slice(0, 10) : '—',
        d.issueType || d.type || 'Internal Use',
        d.outlet || 'Main Store',
        Number(d.totalCost) || 0,
        Array.isArray(d.lines) ? d.lines.length : 1,
        d.issuedBy || 'Staff',
        d.note || d.reference || '',
      ]);
      await saveReport({
        filename: `BGroceries_Goods_Issue_Report_${dateStr}.xlsx`,
        sheetName: 'Goods Issue & Loss',
        pictureRows: documentPictures(sortedData),
        title: "B'GROCERIES — GOODS ISSUE & SHRINKAGE REPORT",
        headers,
        data,
      });
    } else if (activeReport === 'refill') {
      const headers = ['Timestamp', 'Product SKU', 'Product Description', 'Location Code', 'Quantity Transferred', 'Operator / Staff', 'Verification Status', 'Notes'];
      const data = sortedData.map((r) => [
        r.timestamp ? String(r.timestamp).replace('T', ' ').slice(0, 16) : '—',
        r.productSku || '—',
        r.productName || '—',
        r.locationCode || '—',
        r.quantityRefilled ?? 0,
        r.staffName || 'Staff',
        r.status || 'Verified',
        r.notes || '',
      ]);
      await saveReport({
        filename: `BGroceries_Transfer_Activity_Report_${dateStr}.xlsx`,
        sheetName: 'Transfer Activity',
        images: sortedData.map(row => reportProduct(row).src),
        title: "B'GROCERIES — TRANSFER ACTIVITY REPORT",
        headers,
        data,
      });
    }
    } catch (error) { setExportMessage('Export failed: ' + error.message); } finally { setExporting(false); }
  };

  // ----------------------------------------------------
  // Print Handler
  // ----------------------------------------------------
  const handlePrint = async () => {
    if (preparingPrint) return;
    setPreparingPrint(true);
    try {
      flushSync(() => setPrinting(true));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await waitForReportPictures(document.querySelector('.reports-page-container'));
      window.print();
    } finally { setPreparingPrint(false); setPrinting(false); }
  };

  return (
    <div className="reports-page-container">
      {exportMessage && <p className="no-print" role="status">{exportMessage}</p>}
      {/* Printable Report Letterhead (visible only in Print preview) */}
      <div className="print-only-header professional-letterhead">
        <div className="print-brand">B’GROCERIES <span>HYPERSTORE</span></div>
        <h1>{REPORT_TABS.find(tab => tab.id === activeReport)?.en} Report</h1>
        <div className="print-report-meta">
          <div><strong>Generated</strong><span>{new Date().toLocaleString('en-GB', { timeZone: 'Asia/Bangkok' })} (UTC+7)</span></div>
          {activeReport !== 'overview' && <><div><strong>Period</strong><span>{activeReport === 'inventory' ? 'Current stock snapshot' : dateFilter === 'CUSTOM' ? (customStartDate || 'Beginning') + ' — ' + (customEndDate || 'Present') : dateFilter.replaceAll('_', ' ')}</span></div>
          <div><strong>Records</strong><span>{currentDataset.length}</span></div>
          <div><strong>Filters</strong><span>{[searchQuery && 'Search: ' + searchQuery, categoryFilter !== 'ALL' && 'Category: ' + categoryFilter, statusFilter !== 'ALL' && 'Status: ' + statusFilter].filter(Boolean).join(' · ') || 'All records in the selected period'}</span></div></>}
        </div>
      </div>

      <header className="reports-workspace-header">
        <div className="reports-header-title"><span className="reports-header-icon"><BarChart3 size={27}/></span><div><span className="reports-eyebrow">B’GROCERIES / OPERATIONS</span><h1>{t('Reports', 'របាយការណ៍')}</h1><p>{t('Know your stock. Follow every movement.', 'តាមដានស្តុក និងចលនាទំនិញ។')}</p></div></div>
        <div className="reports-header-actions"><span className="reports-updated">{loading ? t('Updating…', 'កំពុងទាញយក…') : updatedAt ? 'Updated ' + updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span><button className="area-action" onClick={() => setRefreshKey(k => k + 1)} disabled={loading}><RefreshCw size={15} className={loading ? 'animate-spin' : ''}/>{t('Refresh', 'ទាញយកឡើងវិញ')}</button><button className="area-action" onClick={handlePrint} disabled={loading || preparingPrint}><Printer size={15}/>{preparingPrint ? 'Loading pictures…' : t('Print report', 'បោះពុម្ព')}</button><button type="button" className="area-action primary" onClick={handleExportExcel} title={activeReport === 'overview' ? 'Export all overview stock to Excel (.xlsx)' : 'Export filtered report to Excel (.xlsx)'} disabled={loading || exporting || (activeReport === 'overview' ? !!stockError || !locationStock.length : !currentDataset.length)}><Download size={15}/>{exporting ? 'Preparing pictures…' : t('Export Excel', 'ទាញយក Excel')}</button></div>
      </header>

      {dataWarning && <div role="alert" className="area-report-error">{dataWarning}</div>}
      {/* Reports Navigation Tabs Bar */}
      <div className={`p-1.5 rounded-2xl border ${isDark ? 'border-slate-800 bg-[#162232]' : 'border-slate-200 bg-white shadow-sm'}`}>
        <div className="report-nav-tabs" aria-label="Report categories">
          {REPORT_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeReport === tab.id;
            return (
              <button
                key={tab.id}
                aria-pressed={isActive}
                type="button"
                onClick={() => { setSearchQuery(''); setDateFilter('ALL'); setActiveReport(tab.id); setCategoryFilter('ALL'); setStatusFilter('ALL'); setSortField(''); setCurrentPage(1); }}
                className={`report-tab-pill ${isActive ? 'active' : isDark ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
              >
                <Icon size={16} />
                <span>{t(tab.en, tab.kh)}</span>
                
                {tab.id === 'inventory' && metrics.outOfStockCount > 0 && (
                  <span className="ml-1 inline-flex items-center justify-center px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-500 text-white">
                    {metrics.outOfStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ---------------------------------------------------- */}
      {/* 1. EXECUTIVE OVERVIEW DASHBOARD VIEW */}
      {/* ---------------------------------------------------- */}
      {activeReport === 'overview' && <>
        <div className="reports-summary-strip">
          {[{ label: t('Catalog products', 'មុខទំនិញ'), count: products.length, icon: Package, tab: 'inventory', source: 'Products', tone: 'green' }, { label: t('Goods Receive', 'ប័ណ្ណទទួលទំនិញ'), count: receiveDocs.length, icon: Truck, tab: 'receive', source: 'Receipts', tone: 'blue' }, { label: t('Goods issues', 'ប័ណ្ណដកទំនិញ'), count: issueDocs.length, icon: FileText, tab: 'issue', source: 'Issues', tone: 'orange' }, { label: t('Transfer records', 'កំណត់ត្រាផ្ទេរ'), count: refillLogs.length, icon: RefreshCw, tab: 'refill', tone: 'purple' }].map(card => { const Icon = card.icon; const unavailable = unavailableSources.includes(card.source); return <button key={card.tab} className={'reports-summary-item ' + card.tone} onClick={() => { setSearchQuery(''); setDateFilter('ALL'); setCategoryFilter('ALL'); setSortField(''); setActiveReport(card.tab); setCurrentPage(1); setStatusFilter('ALL'); }}><span className="reports-summary-icon"><Icon size={20}/></span><div><span>{card.label}</span><strong>{loading ? '…' : unavailable ? '—' : card.count.toLocaleString()}</strong><small>{unavailable ? 'Source unavailable' : 'View report →'}</small></div></button>; })}
        </div>
        <StockAreaReport stock={locationStock} products={products} locations={locations} loading={loading} error={stockError} isKh={isKh}/>
      </>}

      {/* ---------------------------------------------------- */}
      {/* 2. REPORT FILTER CONTROLS (for tabular reports) */}
      {/* ---------------------------------------------------- */}
      {activeReport !== 'overview' && (
        <div className={`report-filter-bar ${isDark ? 'bg-[#162232]' : 'bg-white shadow-sm'}`}>
          {/* Search box */}
          <div className="relative min-w-[240px] flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('Search by code, barcode, product, location, or note…', 'ស្វែងរកតាមកូដ បារកូដ ឈ្មោះ ទីតាំង ឬចំណាំ…')}
              className={`w-full h-10 rounded-xl border pl-10 pr-9 text-xs font-medium outline-none transition focus:border-primary ${
                isDark ? 'border-slate-700 bg-slate-900 text-white placeholder:text-slate-500' : 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            )}
          </div>

          {/* Date Presets (for dated reports) */}
          {['receive', 'issue', 'refill'].includes(activeReport) && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {['ALL', 'TODAY', 'YESTERDAY', '7DAYS', 'MONTH', 'CUSTOM'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDateFilter(d)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
                    dateFilter === d
                      ? 'bg-primary text-white border-primary'
                      : isDark
                      ? 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {d === 'ALL' && t('All Time', 'ទាំងអស់')}
                  {d === 'TODAY' && t('Today', 'ថ្ងៃនេះ')}
                  {d === 'YESTERDAY' && t('Yesterday', 'ម្សិលមិញ')}
                  {d === '7DAYS' && t('Last 7 Days', '៧ ថ្ងៃចុងក្រោយ')}
                  {d === 'MONTH' && t('Last 30 Days', '៣០ ថ្ងៃចុងក្រោយ')}
                  {d === 'CUSTOM' && t('Custom Date', 'ជ្រើសកាលបរិច្ឆេទ')}
                </button>
              ))}
            </div>
          )}

          {/* Custom Date Pickers */}
          {dateFilter === 'CUSTOM' && ['receive', 'issue', 'refill'].includes(activeReport) && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className={`h-9 px-2.5 rounded-lg border text-xs outline-none focus:border-primary ${
                  isDark ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
                }`}
              />
              <span className="text-xs text-slate-400">→</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className={`h-9 px-2.5 rounded-lg border text-xs outline-none focus:border-primary ${
                  isDark ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
                }`}
              />
            </div>
          )}

          {/* Status / Level Selectors */}
          {activeReport === 'inventory' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`h-10 px-3 rounded-xl border text-xs font-semibold outline-none focus:border-primary ${
                isDark ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-slate-50 text-slate-900'
              }`}
            >
              <option value="ALL">{t('Stock: All Levels', 'ស្តុក៖ ទាំងអស់')}</option>
              <option value="IN_STOCK">{t('In Stock (> 0)', 'មានក្នុងស្តុក (> ០)')}</option>
              <option value="LOW_STOCK">{t('Low Stock (≤ 10)', 'ទំនិញជិតអស់ (≤ ១០)')}</option>
              <option value="OUT_OF_STOCK">{t('Out of Stock (0)', 'អស់ពីស្តុក (០)')}</option>
            </select>
          )}

          

          
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* 3. REPORT DATA TABLE */}
      {activeReport !== 'overview' && <div className="report-section-heading"><div><span className="reports-eyebrow">{activeReport === 'inventory' ? 'PRODUCT CATALOG' : 'OPERATIONS HISTORY'}</span><h2>{activeReport === 'inventory' ? 'All Products' : REPORT_TABS.find(tab => tab.id === activeReport)?.en}</h2><p>{activeReport === 'inventory' ? 'Your Stock module catalog, including products with zero stock.' : activeReport === 'receive' ? 'The same Goods Receive records saved in Stock, with product pictures and quantities.' : 'Search, review and export your operational records.'}</p></div><button className="area-action" onClick={() => { setSearchQuery(''); setCategoryFilter('ALL'); setStatusFilter('ALL'); setDateFilter('ALL'); }}>Clear filters</button></div>}
      {activeReport !== 'overview' && <div className="report-reading-guide"><div><span>FILTERED RECORDS</span><strong>{currentDataset.length.toLocaleString()}</strong></div><div><span>REPORT</span><strong>{REPORT_TABS.find(tab => tab.id === activeReport)?.en}</strong></div><p>Select a row for details. Select a product picture to enlarge it. Print and Excel export include every filtered record.</p></div>}
      {/* ---------------------------------------------------- */}
      {activeReport !== 'overview' && (
        <div className={`report-table-card ${isDark ? 'bg-[#162232]' : 'bg-white'}`}>
          {/* Table summary sub-bar */}
          <div className={`px-5 py-3 border-b flex items-center justify-between text-xs ${
            isDark ? 'border-slate-800 text-slate-400 bg-slate-950/40' : 'border-slate-100 text-slate-500 bg-slate-50/50'
          }`}>
            <span>
              {t('Showing', 'បង្ហាញ')} <strong className={isDark ? 'text-white' : 'text-slate-900'}>{paginatedData.length}</strong> {t('of', 'នៃ')} <strong className={isDark ? 'text-white' : 'text-slate-900'}>{sortedData.length}</strong> {t('report records', 'កំណត់ត្រា')}
            </span>
            <div className="flex items-center gap-2">
              <span>{t('Rows per page:', 'ចំនួនក្នុងមួយទំព័រ៖')}</span>
              <strong>{pageSize}</strong>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="report-table">
              <thead>
                <tr className={isDark ? 'bg-slate-950/60 text-slate-400 border-b border-slate-800' : 'bg-slate-50 text-slate-600 border-b border-slate-200'}>
                  {activeReport === 'inventory' && (
                    <>
                      <th onClick={() => handleSort('code')} className="cursor-pointer">{t('Code', 'កូដ')}</th>
                      <th onClick={() => handleSort('barcode')} className="cursor-pointer">{t('Barcode', 'បារកូដ')}</th>
                      <th onClick={() => handleSort('name')} className="cursor-pointer">{t('Description', 'ឈ្មោះទំនិញ')}</th>
                      <th>{t('Category', 'ប្រភេទ')}</th>
                      <th className="text-right">{t('Unit Cost', 'តម្លៃដើម')}</th>
                      <th className="text-right">{t('Price', 'តម្លៃលក់')}</th>
                      <th onClick={() => handleSort('onHand')} className="text-right cursor-pointer">{t('On Hand', 'ក្នុងស្តុក')}</th>
                      <th className="text-right">{t('Inventory Value', 'តម្លៃស្តុកសរុប')}</th>
                      <th className="text-center">{t('Status', 'ស្ថានភាព')}</th>
                    </>
                  )}

                  {activeReport === 'receive' && (
                    <>
                      <th onClick={() => handleSort('code')} className="cursor-pointer">{t('GRN Code', 'កូដទទួល')}</th>
                      <th onClick={() => handleSort('date')} className="cursor-pointer">{t('Date', 'កាលបរិច្ឆេទ')}</th>
                      <th>Products</th><th>{t('Receive Type', 'ប្រភេទនៃការទទួល')}</th>
                      <th>{t('Outlet', 'ហាង')}</th>
                      <th>{t('Location', 'ទីតាំង')}</th>
                      <th className="text-right">{t('Total Cost', 'ចំណាយសរុប')}</th>
                      <th className="text-center">{t('Items', 'មុខទំនិញ')}</th>
                      <th>{t('Received By', 'អ្នកទទួល')}</th>
                      <th className="text-center">{t('Status', 'ស្ថានភាព')}</th>
                    </>
                  )}

                  {activeReport === 'issue' && (
                    <>
                      <th onClick={() => handleSort('code')} className="cursor-pointer">{t('Issue Code', 'កូដដក')}</th>
                      <th onClick={() => handleSort('date')} className="cursor-pointer">{t('Date', 'កាលបរិច្ឆេទ')}</th>
                      <th>{t('Products / Quantity', 'ទំនិញ / ចំនួន')}</th>
                      <th>{t('Reason / Type', 'មូលហេតុ / ប្រភេទ')}</th>
                      <th>{t('Outlet', 'ហាង')}</th>
                      <th className="text-right">{t('Total Cost', 'តម្លៃសរុប')}</th>
                      <th>{t('Issued By', 'អ្នកដក')}</th>
                      <th>{t('Note / Ref', 'ចំណាំ')}</th>
                    </>
                  )}



                  

                  

                  {activeReport === 'refill' && (
                    <>
                      <th onClick={() => handleSort('timestamp')} className="cursor-pointer">{t('Timestamp', 'ពេលវេលា')}</th>
                      <th>{t('Product SKU', 'កូដទំនិញ')}</th>
                      <th>{t('Product Name', 'ឈ្មោះទំនិញ')}</th>
                      <th>{t('Shelf Location', 'ទីតាំងធ្នើរ')}</th>
                      <th className="text-right">{t('Quantity Transferred', 'ចំនួនផ្ទេរ')}</th>
                      <th>{t('Staff', 'បុគ្គលិក')}</th>
                      <th className="text-center">{t('Status', 'ស្ថានភាព')}</th>
                    </>
                  )}
                </tr>
              </thead>

              <tbody className={`divide-y ${isDark ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
                {paginatedData.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-5 py-12 text-center text-slate-400">
                      <p className="text-base font-semibold">{t('No report records found.', 'មិនមានកំណត់ត្រារបាយការណ៍ទេ។')}</p>
                      <p className="mt-1 text-xs">{t('Try adjusting your search keywords, status filters, or date range.', 'សាកល្បងកែសម្រួលពាក្យស្វែងរក តម្រង ឬកាលបរិច្ឆេទ។')}</p>
                    </td>
                  </tr>
                ) : (
                  paginatedData.map((row, idx) => {
                    const rowKey = row.id || row.code || idx;

                    // 1. INVENTORY ROW
                    if (activeReport === 'inventory') {
                      const rawCost = row.averageCost ?? row.cost ?? row.standardCost;
                      const cost = rawCost == null || rawCost === '' || !Number.isFinite(Number(rawCost)) ? null : Number(rawCost);
                      const price = Number(row.basePrice || row.price || 0);
                      const onHand = Number(row.onHand) || 0;
                      const val = cost == null ? null : cost * onHand;

                      return (
                        <tr
                          key={rowKey}
                          onClick={() => setSelectedItem({ type: 'product', data: row })}
                          className={`transition cursor-pointer ${isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}`}
                        >
                          <td className="font-mono text-xs font-bold text-primary">{row.code || `#${row.id}`}</td>
                          <td className="font-mono text-xs text-slate-400">{row.barCode || row.barcode || '—'}</td>
                          <td className="font-medium text-slate-800 dark:text-slate-200">
                            {productCell(row)}
                          </td>
                          <td className="text-slate-500 text-xs">{row.categoryName || row.category || 'General'}</td>
                          <td className="text-right font-mono text-xs">{cost == null ? '—' : '$' + cost.toFixed(2)}</td>
                          <td className="text-right font-mono text-xs">${price.toFixed(2)}</td>
                          <td className="text-right font-mono text-xs font-bold text-slate-900 dark:text-white">{onHand}</td>
                          <td className="text-right font-mono text-xs font-black text-emerald-600 dark:text-emerald-400">{val == null ? '—' : '$' + val.toFixed(2)}</td>
                          <td className="text-center">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              onHand <= 0
                                ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                                : onHand <= 10
                                ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                                : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                            }`}>
                              {onHand <= 0 ? t('Out of Stock', 'អស់ពីស្តុក') : onHand <= 10 ? t('Low Stock', 'ជិតអស់') : t('In Stock', 'មានស្តុក')}
                            </span>
                          </td>
                        </tr>
                      );
                    }

                    // 2. GOODS RECEIVE ROW
                    if (activeReport === 'receive') {
                      return (
                        <tr
                          key={rowKey}
                          onClick={() => setSelectedItem({ type: 'receive', data: row })}
                          className={`transition cursor-pointer ${isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}`}
                        >
                          <td className="font-mono text-xs font-bold text-primary">{row.code || '—'}</td>
                          <td className="font-mono text-xs text-slate-400">{row.date ? String(row.date).slice(0, 10) : '—'}</td>
                          <td><div className="report-receive-products">{(printing ? (row.lines || []) : (row.lines || []).slice(0, 2)).map((line, i) => <div key={i}>{productCell(line)}<small>Quantity: {line.qty ?? '—'}</small></div>)}{!printing && row.lines?.length > 2 && <small>+{row.lines.length - 2} more products</small>}</div></td><td className="font-semibold text-slate-800 dark:text-slate-200">{row.receiveType || row.type || 'Goods Receive'}</td>
                          <td className="text-slate-500 text-xs">{row.outlet || '—'}</td>
                          <td className="text-slate-500 text-xs">{row.location || row.locationKey || '—'}</td>
                          <td className="text-right font-mono text-xs font-black text-emerald-600 dark:text-emerald-400">${Number(row.totalCost || 0).toFixed(2)}</td>
                          <td className="text-center font-mono text-xs">{Array.isArray(row.lines) ? row.lines.length : 1}</td>
                          <td className="text-xs text-slate-400">{row.receivedBy || 'Staff'}</td>
                          <td className="text-center">
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                              {row.status || 'Received'}
                            </span>
                          </td>
                        </tr>
                      );
                    }

                    // 3. GOODS ISSUE ROW
                    if (activeReport === 'issue') {
                      return (
                        <tr
                          key={rowKey}
                          onClick={() => setSelectedItem({ type: 'issue', data: row })}
                          className={`transition cursor-pointer ${isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}`}
                        >
                          <td className="font-mono text-xs font-bold text-amber-500">{row.code || '—'}</td>
                          <td className="font-mono text-xs text-slate-400">{row.date ? String(row.date).slice(0, 10) : '—'}</td>
                          <td><div className="report-receive-products">{(printing ? (row.lines || []) : (row.lines || []).slice(0, 2)).map((line, i) => <div key={i}>{productCell(line)}<small>Quantity: {line.qty ?? '—'}</small></div>)}{!printing && row.lines?.length > 2 && <small>+{row.lines.length - 2} more products</small>}</div></td>
                          <td className="font-semibold text-slate-800 dark:text-slate-200">{row.issueType || row.type || 'Internal Use'}</td>
                          <td className="text-slate-500 text-xs">{row.outlet || 'Main Store'}</td>
                          <td className="text-right font-mono text-xs font-black text-rose-500">${Number(row.totalCost || 0).toFixed(2)}</td>
                          <td className="text-xs text-slate-400">{row.issuedBy || 'Staff'}</td>
                          <td className="text-xs text-slate-500 truncate max-w-[200px]">{row.note || row.reference || '—'}</td>
                        </tr>
                      );
                    }

                    // 4. ADJUSTMENTS ROW
// 7. REFILL ROW
                    if (activeReport === 'refill') {
                      return (
                        <tr
                          key={rowKey}
                          className={`transition ${isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}`}
                        >
                          <td className="font-mono text-xs text-slate-400">
                            {row.timestamp ? String(row.timestamp).replace('T', ' ').slice(0, 16) : '—'}
                          </td>
                          <td className="font-mono text-xs font-bold text-primary">{row.productSku}</td>
                          <td className="font-medium text-slate-800 dark:text-slate-200">{productCell(row)}</td>
                          <td className="font-mono text-xs text-slate-500">{row.locationCode}</td>
                          <td className="text-right font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            +{row.quantityRefilled}
                          </td>
                          <td className="text-xs text-slate-400">{row.staffName}</td>
                          <td className="text-center">
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                              {row.status || 'Verified'}
                            </span>
                          </td>
                        </tr>
                      );
                    }

                    return null;
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table Pagination Controller */}
          <div className="report-pagination">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
              {t('Page', 'ទំព័រ')} <strong className={isDark ? 'text-white' : 'text-slate-900'}>{currentPage}</strong> {t('of', 'នៃ')} <strong className={isDark ? 'text-white' : 'text-slate-900'}>{totalPages}</strong>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className={`inline-flex items-center gap-1.5 p-1.5 rounded-lg border transition disabled:opacity-30 ${
                  isDark ? 'border-slate-700 hover:bg-slate-800 text-white' : 'border-slate-200 hover:bg-slate-100 text-slate-800'
                }`}
              >
                <ChevronLeft size={16} /><span>{t('Previous', 'មុន')}</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className={`inline-flex items-center gap-1.5 p-1.5 rounded-lg border transition disabled:opacity-30 ${
                  isDark ? 'border-slate-700 hover:bg-slate-800 text-white' : 'border-slate-200 hover:bg-slate-100 text-slate-800'
                }`}
              >
                <span>{t('Next', 'បន្ទាប់')}</span><ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* 4. DETAIL BREAKDOWN INSPECTION MODAL */}
      {/* ---------------------------------------------------- */}
      <footer className="print-report-footer"><p>Report reflects the selected filters and recorded stock at the time of generation.</p><div className="print-signatures"><div><span>Prepared by</span><hr/><small>Name / Signature / Date</small></div><div><span>Checked by</span><hr/><small>Name / Signature / Date</small></div><div><span>Approved by</span><hr/><small>Name / Signature / Date</small></div></div><p className="print-end">B’GROCERIES HYPERSTORE · Internal operational report</p></footer>
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setSelectedItem(null)}>
          <div
            role="dialog"
            aria-modal="true"
            className={`w-full max-w-2xl max-h-[85vh] overflow-hidden rounded-2xl border shadow-2xl flex flex-col ${
              isDark ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className={`p-4 sm:p-5 border-b flex items-center justify-between ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-2.5">
                <FileText className="text-primary" size={20} />
                <div>
                  <h3 className="text-sm font-black">
                    {selectedItem.data.code || selectedItem.data.sku || 'Record Details'}
                  </h3>
                  <p className="text-xs text-slate-400 font-medium">
                    {t('Detailed report line inspection & serials', 'ព័ត៌មានលម្អិតនៃរបាយការណ៍ & ស៊ីរីល')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                ✕
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {selectedItem.type === 'product' && <><div className="report-detail-product">{productCell(selectedItem.data)}</div><div className="report-detail-grid">{[['On hand', selectedItem.data.onHand ?? '—'], ['Unit', selectedItem.data.uom || selectedItem.data.unit || '—'], ['Barcode', selectedItem.data.barCode || selectedItem.data.barcode || '—'], ['Category', selectedItem.data.categoryName || selectedItem.data.category || '—'], ['Unit cost', selectedItem.data.averageCost ?? selectedItem.data.cost ?? selectedItem.data.standardCost ?? '—'], ['Selling price', selectedItem.data.basePrice ?? selectedItem.data.price ?? '—']].map(([label, value]) => <div key={label}><span>{label}</span><strong>{typeof value === 'object' ? value.name || value.en || '—' : value}</strong></div>)}</div></>}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 font-mono">
                {selectedItem.data.date && (
                  <div>
                    <span className="text-[10px] text-slate-400 block">{t('Date', 'កាលបរិច្ឆេទ')}</span>
                    <strong>{String(selectedItem.data.date).slice(0, 10)}</strong>
                  </div>
                )}
                {selectedItem.data.outlet && (
                  <div>
                    <span className="text-[10px] text-slate-400 block">{t('Outlet', 'ហាង')}</span>
                    <strong>{selectedItem.data.outlet}</strong>
                  </div>
                )}
                {selectedItem.data.location && (
                  <div>
                    <span className="text-[10px] text-slate-400 block">{t('Location', 'ទីតាំង')}</span>
                    <strong>{selectedItem.data.location}</strong>
                  </div>
                )}
                {selectedItem.data.totalCost != null && (
                  <div>
                    <span className="text-[10px] text-slate-400 block">{t('Total Cost', 'តម្លៃសរុប')}</span>
                    <strong className="text-emerald-500 font-black">${Number(selectedItem.data.totalCost).toFixed(2)}</strong>
                  </div>
                )}
                {selectedItem.data.status && (
                  <div>
                    <span className="text-[10px] text-slate-400 block">{t('Status', 'ស្ថានភាព')}</span>
                    <strong>{selectedItem.data.status}</strong>
                  </div>
                )}
              </div>

              {/* Line Items Table if present */}
              {Array.isArray(selectedItem.data.lines) && selectedItem.data.lines.length > 0 && (
                <div>
                  <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400 mb-2">
                    {t('Document Line Items & Barcodes', 'មុខទំនិញក្នុងប័ណ្ណ & បារកូដ')} ({selectedItem.data.lines.length})
                  </h4>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-950 text-slate-500 font-bold border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="p-2.5">{t('Product', 'ទំនិញ')}</th>
                          <th className="p-2.5 text-right">{t('QTY', 'ចំនួន')}</th>
                          <th className="p-2.5 text-right">{t('Unit Cost', 'តម្លៃដើម')}</th>
                          <th className="p-2.5">{t('Serials / Unit Barcodes', 'ស៊ីរីល / បារកូដឯកតា')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                        {selectedItem.data.lines.map((l, lIdx) => (
                          <tr key={lIdx}>
                            <td className="p-2.5 font-sans font-medium">{productCell(l)}</td>
                            <td className="p-2.5 text-right font-bold">{l.qty}</td>
                            <td className="p-2.5 text-right">${Number(l.unitCost || l.cost || 0).toFixed(2)}</td>
                            <td className="p-2.5 text-slate-400">
                              {Array.isArray(l.serials)
                                ? l.serials.map((s) => (typeof s === 'string' ? s : s?.serial)).filter(Boolean).join(', ')
                                : l.serials || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className={`p-4 border-t flex justify-end ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-100 bg-slate-50'}`}>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition"
              >
                {t('Close', 'បិទ')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
