import { saveLinkedLocation } from '../../services/locationAssignment';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../mapping/store';
import { adminLocationCodeAPI, adminProductAPI, adminCategoryAPI, stockAPI, refillAPI } from '../../api/api';
import { api } from '../../mapping/api';
import { getAuditAuthor, createAuditPost, compressProofImage, safeSaveRefillHistory } from '../../services/auditService';
import {
  parseLocationCode,
  getCategoryInfo,
  findLinkedStockRoomInfo,
  toLocationArray,
} from '../../utils/planogramData';
import { CameraBarcodeScannerModal } from '../../components/CameraBarcodeScannerModal';
import ProductSearchModal from './ProductSearchModal';
import TransferLocationSection from './TransferLocationSection';

// 3D Asset Icons
import locationIcon from '../../assets/icon/3dicons-location-dynamic-color.png';
import bagIcon from '../../assets/icon/3dicons-bag-dynamic-color.png';
import linkIcon from '../../assets/icon/3dicons-link-dynamic-color.png';
import cubeIcon from '../../assets/icon/3dicons-cube-dynamic-color.png';
import tickIcon from '../../assets/icon/3dicons-tick-dynamic-color.png';

import './AddProductRefillLocation.css';

const GREEN = '#77BC1F';
const PURPLE = '#a855f7';
const ORANGE = '#f97316';
const BLUE = '#0284c7';

const UOM_OPTIONS = ['pcs', 'can', 'bottle', 'box', 'carton', 'pack', 'bag', 'kg', 'g', 'set'];

const PRESET_SAMPLE_IMAGES = [
  'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=200&h=200&fit=crop', // Coke
  'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=200&h=200&fit=crop', // Milk
  'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=200&h=200&fit=crop', // Chips
  'https://images.unsplash.com/photo-1587132137056-bfbf0166836e?w=200&h=200&fit=crop', // Bananas
  'https://images.unsplash.com/photo-1586190848861-99aa4a171e90?w=200&h=200&fit=crop', // Burger/Food
];

const DEDUCT_REASONS = [
  { id: 'STORE_REPLENISHMENT', labelEn: 'Sales Floor Replenishment (From Reserve to Shelf)', labelKh: 'ផ្ទេរបំពេញធ្នើផ្នែកលក់ (ពីឃ្លាំង)', icon: '🏬' },
  { id: 'STOCK_ROOM_REPLENISHMENT', labelEn: 'Warehouse to Stock Room Transfer (Bulk to Reserve)', labelKh: 'ផ្ទេរស្តុកពីឃ្លាំងធំទៅឃ្លាំងស្តុកបម្រុង (Stock Room)', icon: '🏭' },
  { id: 'DAMAGE_WRITE_OFF', labelEn: 'Damaged / Broken Packaging Write-off', labelKh: 'កាត់កាកសំណល់ខូចខាត / បាក់បែក', icon: '💔' },
  { id: 'EXPIRED_WRITE_OFF', labelEn: 'Expired Product Pull-off / Disposal', labelKh: 'ដកហូតទំនិញផុតកំណត់កាលបរិច្ឆេទ', icon: '⏳' },
  { id: 'INTERNAL_USE', labelEn: 'Internal Store / Kitchen / Testing Use', labelKh: 'ប្រើប្រាស់ផ្ទៃក្នុងហាង / ផ្ទះបាយ', icon: '☕' },
  { id: 'CUSTOMER_PICK', labelEn: 'Customer Order Pick & Dispatch', labelKh: 'រៀបចំទំនិញតាមការកុម្ម៉ង់អតិថិជន', icon: '🛒' },
  { id: 'AUDIT_SHRINK', labelEn: 'Stock Audit Shrinkage Correction', labelKh: 'កែតម្រូវទិន្នន័យបាត់បង់តាមសវនកម្ម', icon: '📉' },
  { id: 'RETURN_SUPPLIER', labelEn: 'Return to Vendor / Supplier', labelKh: 'ប្រគល់ត្រឡប់ជូនអ្នកផ្គត់ផ្គង់', icon: '↩️' },
  { id: 'OTHER', labelEn: 'Other Custom Issue Reason', labelKh: 'មូលហេតុផ្សេងៗទៀត', icon: '📝' },
];

export default function AddProductRefillLocation({ initialMode } = {}) {
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { db, assignProductToBlock, saveProductEntity, setActiveTab, viewLocationProducts } = useStore();
  const isKh = lang === 'kh' || lang === 'km';

  // Primary Workflow Mode: 'REFILL' | 'DEDUCT' | 'TRANSFER' | 'ADD_PRODUCT' | 'HISTORY'
  const [workflowMode, setWorkflowMode] = useState(() => {
    const fromNav = initialMode || routeLocation.state?.mode || sessionStorage.getItem('stock_target_mode');
    const isTransferPath = (routeLocation.pathname || '').includes('transfer');
    if (isTransferPath || fromNav === 'transfer' || fromNav === 'TRANSFER' || fromNav === 'stock-transfer') return 'TRANSFER';
    if (fromNav === 'add-product' || fromNav === 'ADD_PRODUCT') return 'ADD_PRODUCT';
    if (fromNav === 'deduct' || fromNav === 'DEDUCT' || fromNav === 'issue-products') return 'DEDUCT';
    if (fromNav === 'history' || fromNav === 'HISTORY') return 'HISTORY';
    return 'REFILL';
  });

  // Master lists
  const [locations, setLocations] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Location Selection & Scanner
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [locAreaFilter, setLocAreaFilter] = useState(() => {
    const fromArea = (routeLocation.state?.area || sessionStorage.getItem('stock_target_area') || '').toUpperCase();
    if (fromArea === 'STORE' || fromArea === 'STOCK_ROOM' || fromArea === 'WAREHOUSE') return fromArea;
    return 'ALL';
  }); // 'ALL' | 'STORE' | 'STOCK_ROOM' | 'WAREHOUSE'
  const [locOccupancyFilter, setLocOccupancyFilter] = useState('ALL'); // 'ALL' | 'EMPTY' | 'OCCUPIED'
  const [locSearchText, setLocSearchText] = useState('');
  const [isLocDropdownOpen, setIsLocDropdownOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // Product Selection / Creation (For Mode 2: Add Product)
  const [productMode, setProductMode] = useState('EXISTING'); // 'EXISTING' | 'NEW'
  const [selectedProduct, setSelectedProduct] = useState(null);
  // Multiple products queued to be placed on the same location code
  const [selectedProducts, setSelectedProducts] = useState([]);
  const productKey = (p) => String(p?.id ?? p?.code ?? p?.sku ?? '');
  const assignProductsList = useMemo(() => {
    if (selectedProducts.length > 0) return selectedProducts;
    return selectedProduct ? [selectedProduct] : [];
  }, [selectedProducts, selectedProduct]);
  const addProductToAssignList = (p) => {
    if (!p) return;
    setSelectedProducts((prev) => {
      const base = prev.length > 0 ? prev : (selectedProduct ? [selectedProduct] : []);
      if (base.some((x) => productKey(x) === productKey(p))) return base;
      return [...base, p];
    });
    setSelectedProduct((cur) => cur || p);
  };
  const removeProductFromAssignList = (p) => {
    const remaining = assignProductsList.filter((x) => productKey(x) !== productKey(p));
    setSelectedProducts(remaining);
    setSelectedProduct(remaining[0] || null);
  };
  const [prodSearchText, setProdSearchText] = useState('');
  const [isProdSearchModalOpen, setIsProdSearchModalOpen] = useState(false);
  const [saveLoadingStep, setSaveLoadingStep] = useState('');
  const [saveSuccessPopup, setSaveSuccessPopup] = useState(null);
  const [browseToast, setBrowseToast] = useState(null);

  // Auto-dismiss browse selection toast
  useEffect(() => {
    if (!browseToast) return;
    const t = setTimeout(() => setBrowseToast(null), 4000);
    return () => clearTimeout(t);
  }, [browseToast]);

  // Linked Store Location selection for Stock Room items, and Linked Stock Room selection for Warehouse / Store items
  const [selectedLinkedStoreCode, setSelectedLinkedStoreCode] = useState('');
  const [selectedLinkedStockRoomCode, setSelectedLinkedStockRoomCode] = useState('');

  // Inline New Product Form
  const [newProdForm, setNewProdForm] = useState({
    name: '',
    nameKh: '',
    sku: `PRD-${Date.now().toString().slice(-6)}`,
    barCode: '',
    category: 'GROCERY',
    basePrice: '',
    standardCost: '',
    uom: 'pcs',
    initialStock: 24,
    minAlert: 5,
    imageUrl: PRESET_SAMPLE_IMAGES[0],
  });

  // Refill Form Details (For Mode 1: Refill)
  const [refillQty, setRefillQty] = useState(12);
  const [batchLot, setBatchLot] = useState(`LOT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-01`);
  const [expiryDate, setExpiryDate] = useState('');
  const [poNumber, setPoNumber] = useState(`PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-01`);
  const [supplierName, setSupplierName] = useState('');
  const [notes, setNotes] = useState('');
  const [photoProof, setPhotoProof] = useState(null);
  const [showAdvancedRefill, setShowAdvancedRefill] = useState(false);
  const fileInputRef = useRef(null);

  // Deduct / Issue Form Details (For Mode: Deduct / Issue Products)
  const [deductQty, setDeductQty] = useState(1);
  const [deductReason, setDeductReason] = useState('STORE_REPLENISHMENT');
  const [deductDestination, setDeductDestination] = useState('');
  const [deductNotes, setDeductNotes] = useState('');
  const [deductPhotoProof, setDeductPhotoProof] = useState(null);
  const deductFileInputRef = useRef(null);
  const [isDeductConfirmModalOpen, setIsDeductConfirmModalOpen] = useState(false);

  // Activity & Notification state
  const [refillHistory, setRefillHistory] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionSuccess, setActionSuccess] = useState(null);
  const [transferFormVersion, setTransferFormVersion] = useState(0);
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyAreaFilter, setHistoryAreaFilter] = useState('ALL');
  const [historyTypeFilter, setHistoryTypeFilter] = useState('ALL'); // 'ALL' | 'REFILL' | 'DEDUCT' | 'ASSIGN'
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState(null);

  // Live per-location stock state (Phase 1)
  const [productLocationStock, setProductLocationStock] = useState({
    shelfQty: 0,
    stockRoomQty: 0,
    warehouseQty: 0,
    currentLocationQty: 0,
    linkedLocationQty: 0,
    totalQty: 0,
    locations: [],
    loading: false,
  });

  const fetchLocationStock = useCallback(async (product, location, linkedCode) => {
    if (!product) {
      setProductLocationStock({
        shelfQty: 0,
        stockRoomQty: 0,
        warehouseQty: 0,
        currentLocationQty: 0,
        linkedLocationQty: 0,
        totalQty: 0,
        locations: [],
        loading: false,
      });
      return;
    }

    const prodId = product.id || product.code || product.sku;
    try {
      setProductLocationStock((prev) => ({ ...prev, loading: true }));
      const res = await stockAPI.getOnHand({ productId: String(prodId), size: 100 });
      const content = res?.data?.content || [];
      const currentLocCode = (location?.code || location?.fullCode || '').toUpperCase();
      const linkedLocCode = (linkedCode || product.stockRoomLocationCode || '').toUpperCase();

      let shelf = 0;
      let room = 0;
      let warehouse = 0;
      let curr = 0;
      let linked = 0;

      content.forEach((item) => {
        const q = Number(item.qty) || 0;
        const area = (item.locationArea || '').toUpperCase();
        const code = (item.locationCode || item.locationFullCode || '').toUpperCase();

        if (area === 'STORE') shelf += q;
        if (area === 'STOCK_ROOM') room += q;
        if (area === 'WAREHOUSE') warehouse += q;

        if (currentLocCode && (code === currentLocCode || String(item.locationId) === String(location?.id))) {
          curr += q;
        }
        if (linkedLocCode && code === linkedLocCode) {
          linked += q;
        }
      });

      setProductLocationStock({
        shelfQty: shelf,
        stockRoomQty: room,
        warehouseQty: warehouse,
        currentLocationQty: curr,
        linkedLocationQty: linked,
        totalQty: shelf + room + warehouse,
        locations: content,
        loading: false,
      });
    } catch (err) {
      console.warn('Failed to load per-location stock:', err);
      setProductLocationStock((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  // Load initial data
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [locRes, prodRes, catRes] = await Promise.all([
        adminLocationCodeAPI.getAll().catch(() => ({ data: [] })),
        adminProductAPI.getAll().catch(() => ({ data: [] })),
        adminCategoryAPI.getAll().catch(() => ({ data: [] })),
      ]);

      const locList = Array.isArray(locRes?.data) ? locRes.data : [];
      const prodList = Array.isArray(prodRes?.data) ? prodRes.data : [];
      const catList = Array.isArray(catRes?.data) ? catRes.data : [];

      setLocations(locList);
      setProducts(prodList);
      setCategories(catList);

      // Load refill history from localStorage
      try {
        const hist = localStorage.getItem('bgs_add_product_refill_history');
        if (hist) setRefillHistory(JSON.parse(hist));
      } catch {}
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Keep refill history synchronized when transfers, refills, or audits occur
  useEffect(() => {
    const handleHistUpdate = (e) => {
      if (e?.detail?.updatedHistory) {
        setRefillHistory(e.detail.updatedHistory);
      } else {
        try {
          const hist = localStorage.getItem('bgs_add_product_refill_history');
          if (hist) setRefillHistory(JSON.parse(hist));
        } catch {}
      }
    };
    window.addEventListener('refill_history_updated', handleHistUpdate);
    return () => window.removeEventListener('refill_history_updated', handleHistUpdate);
  }, []);

  // Sync with Planogram db state when available
  useEffect(() => {
    if (db?.locationCodes && db.locationCodes.length > locations.length) {
      setLocations(db.locationCodes);
    }
    if (db?.products && db.products.length > products.length) {
      setProducts(db.products);
    }
  }, [db, locations.length, products.length]);

  // When location is selected, auto-populate currently placed product and linked info
  const handleSelectLocation = useCallback(
    (loc) => {
      setSelectedLocation(loc);
      setIsLocDropdownOpen(false);
      setLocSearchText('');

      // Auto-populate currently assigned product
      let foundProd = null;
      if (loc?.productId || loc?.assignedProductSku) {
        foundProd = products.find(
          (p) =>
            (loc.productId != null && String(p.id) === String(loc.productId)) ||
            (loc.assignedProductSku != null && (String(p.code) === String(loc.assignedProductSku) || String(p.sku) === String(loc.assignedProductSku)))
        );
      }

      // Check categoryDesc fallback if not directly assigned
      if (!foundProd && (loc?.categoryDesc || loc?.categoryEn)) {
        const catDesc = (loc.categoryDesc || loc.categoryEn).toLowerCase();
        foundProd = products.find(
          (p) => (p.name || '').toLowerCase().includes(catDesc) || (p.nameKh || '').includes(catDesc)
        );
      }

      // Check db.blocks if available
      if (!foundProd && db?.blocks) {
        const blk = db.blocks.find(
          (b) => (b.code || '').toUpperCase() === (loc.code || loc.fullCode || '').toUpperCase()
        );
        if (blk?.productId) {
          foundProd = products.find((p) => String(p.id) === String(blk.productId));
        }
      }

      setSelectedProducts([]);
      if (foundProd) {
        setSelectedProduct(foundProd);
        setProductMode('EXISTING');
      } else {
        setSelectedProduct(null);
      }

      // Populate linked store location for Stock Room, or linked Stock Room for Warehouse / Store
      const locArea = (loc?.area || '').toUpperCase();
      if (locArea === 'STOCK_ROOM') {
        const linkedStores = toLocationArray(loc.linkedStoreLocations || loc.linkedStoreLocation);
        setSelectedLinkedStoreCode(linkedStores[0] || '');
        setSelectedLinkedStockRoomCode('');
      } else {
        setSelectedLinkedStoreCode('');
        const linkedSR = toLocationArray(
          loc?.linkedStockRoom || loc?.stockRoomLocation || loc?.stockRoomLocationCode
        );
        setSelectedLinkedStockRoomCode(linkedSR[0] || '');
      }
    },
    [products, db]
  );

  const consumedNavigation = useRef(null);

  // Handle incoming location pre-selection from router state or sessionStorage
  useEffect(() => {
    if (consumedNavigation.current === routeLocation.key) return;
    const targetLocCode = routeLocation.state?.locationCode || sessionStorage.getItem('stock_target_location');
    const targetArea = routeLocation.state?.area || sessionStorage.getItem('stock_target_area');
    const targetMode = routeLocation.state?.mode || sessionStorage.getItem('stock_target_mode');
    const targetProdId = routeLocation.state?.productId || sessionStorage.getItem('stock_target_product_id');
    const targetProdSku = routeLocation.state?.productSku || sessionStorage.getItem('stock_target_product_sku');
    const targetQty = routeLocation.state?.quantity || sessionStorage.getItem('stock_target_quantity');

    if (targetArea) {
      const cleanArea = targetArea.trim().toUpperCase();
      if (cleanArea === 'STORE' || cleanArea === 'STOCK_ROOM' || cleanArea === 'WAREHOUSE') {
        setLocAreaFilter(cleanArea);
      }
      sessionStorage.removeItem('stock_target_area');
    }

    if (targetQty) {
      const q = Number(targetQty);
      if (!isNaN(q) && q > 0) {
        setRefillQty(q);
      }
      sessionStorage.removeItem('stock_target_quantity');
    }

    if (targetMode) {
      if (targetMode === 'transfer' || targetMode === 'TRANSFER' || targetMode === 'stock-transfer') {
        setWorkflowMode('TRANSFER');
      } else if (targetMode === 'add-product' || targetMode === 'ADD_PRODUCT') {
        setWorkflowMode('ADD_PRODUCT');
      } else if (targetMode === 'deduct' || targetMode === 'DEDUCT' || targetMode === 'issue-products') {
        setWorkflowMode('DEDUCT');
      } else if (targetMode === 'history' || targetMode === 'HISTORY') {
        setWorkflowMode('HISTORY');
      } else {
        setWorkflowMode('REFILL');
      }
      sessionStorage.removeItem('stock_target_mode');
    }

    if (targetLocCode && (locations.length > 0 || db?.locationCodes?.length > 0 || db?.blocks?.length > 0)) {
      sessionStorage.removeItem('stock_target_location');
      const cleanTarget = targetLocCode.trim().toUpperCase();
      let match = locations.find(
        (l) => (l.code || l.fullCode || '').toUpperCase() === cleanTarget
      );
      if (!match && db?.locationCodes) {
        match = db.locationCodes.find(
          (l) => (l.code || l.fullCode || '').toUpperCase() === cleanTarget
        );
      }
      if (!match && db?.blocks) {
        const blk = db.blocks.find(
          (b) => (b.code || b.locationCode || '').toUpperCase() === cleanTarget
        );
        if (blk) {
          match = {
            id: blk.id,
            code: blk.code || blk.locationCode,
            fullCode: blk.code || blk.locationCode,
            name: blk.code || blk.locationCode,
            area: blk.area || 'STORE',
            productId: blk.productId,
            assignedProductSku: blk.assignedProductSku,
            categoryDesc: blk.categoryDesc,
            categoryEn: blk.categoryEn,
          };
        }
      }
      if (match) {
        consumedNavigation.current = routeLocation.key;
        handleSelectLocation(match);
      }
    }

    if ((targetProdId || targetProdSku) && (products.length > 0 || db?.products?.length > 0)) {
      sessionStorage.removeItem('stock_target_product_id');
      sessionStorage.removeItem('stock_target_product_sku');
      const allProds = products.length > 0 ? products : (db?.products || []);
      const prodMatch = allProds.find(
        (p) =>
          (targetProdId && String(p.id) === String(targetProdId)) ||
          (targetProdSku && (String(p.sku) === String(targetProdSku) || String(p.skuEn) === String(targetProdSku) || String(p.code) === String(targetProdSku)))
      );
      if (prodMatch) {
        setSelectedProduct(prodMatch);
        setProductMode('EXISTING');
      }
    }
  }, [locations, products, db, routeLocation.state, handleSelectLocation]);

  // Barcode scanner trigger handler
  const handleBarcodeScanned = useCallback(
    (scannedText) => {
      setIsScannerOpen(false);
      const clean = scannedText.trim().toUpperCase();

      // Check if matches location code or barcode
      const matchLoc = locations.find(
        (l) =>
          (l.code || l.fullCode || '').toUpperCase() === clean ||
          (l.barcode || '').toUpperCase() === clean
      );
      if (matchLoc) {
        handleSelectLocation(matchLoc);
        return;
      }

      // Check if matches product barcode or SKU
      const matchProd = products.find(
        (p) =>
          (p.barCode || p.barcode || '').toUpperCase() === clean ||
          (p.code || p.sku || '').toUpperCase() === clean
      );
      if (matchProd) {
        setSelectedProduct(matchProd);
        setProductMode('EXISTING');
        return;
      }

      // If not exact match, put into location search
      setLocSearchText(scannedText);
      setIsLocDropdownOpen(true);
    },
    [locations, products, handleSelectLocation]
  );

  // Quick Photo upload handler - only allows uploading once; cannot edit/replace
  const handlePhotoSelect = async (e) => {
    if (photoProof) return;
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (file) {
      const compressed = await compressProofImage(file);
      if (compressed) {
        setPhotoProof(compressed);
      }
    }
  };

  // Filtered location codes list for search/dropdown
  const filteredLocations = useMemo(() => {
    const q = locSearchText.trim().toLowerCase();
    return locations.filter((loc) => {
      const code = (loc.code || loc.fullCode || '').toLowerCase();
      const area = (loc.area || 'STORE').toUpperCase();
      const zone = (loc.zone || loc.zoneName || '').toLowerCase();
      const aisle = (loc.aisle || loc.round || '').toLowerCase();
      const barcode = (loc.barcode || '').toLowerCase();

      // Area filter ('ALL' | 'STORE' | 'STOCK_ROOM' | 'WAREHOUSE')
      if (locAreaFilter === 'STORE' && area !== 'STORE') return false;
      if (locAreaFilter === 'STOCK_ROOM' && area !== 'STOCK_ROOM') return false;
      if (locAreaFilter === 'WAREHOUSE' && area !== 'WAREHOUSE') return false;

      // Occupancy filter
      const isOccupied = Boolean(loc.productId || loc.assignedProductSku);
      if (locOccupancyFilter === 'EMPTY' && isOccupied) return false;
      if (locOccupancyFilter === 'OCCUPIED' && !isOccupied) return false;

      // Search query filter
      if (q) {
        return (
          code.includes(q) ||
          zone.includes(q) ||
          aisle.includes(q) ||
          barcode.includes(q) ||
          (loc.categoryDesc && loc.categoryDesc.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [locations, locSearchText, locAreaFilter, locOccupancyFilter]);

  // Filtered products list for product selector
  const filteredProducts = useMemo(() => {
    const q = prodSearchText.trim().toLowerCase();
    if (!q) return products.slice(0, 50);
    return products
      .filter((p) => {
        const name = (p.name || p.nameEn || p.description || '').toLowerCase();
        const nameKh = (p.nameKh || p.secondLanguage || '').toLowerCase();
        const sku = (p.code || p.sku || '').toLowerCase();
        const bar = (p.barCode || p.barcode || '').toLowerCase();
        const cat = (p.category || '').toLowerCase();
        return (
          name.includes(q) ||
          nameKh.includes(q) ||
          sku.includes(q) ||
          bar.includes(q) ||
          cat.includes(q)
        );
      })
      .slice(0, 50);
  }, [products, prodSearchText]);

  // Calculate detailed link information for selected location (STORE <-> STOCK_ROOM <-> WAREHOUSE)
  const linkedDetails = useMemo(() => {
    if (!selectedLocation) return { isLinked: false, linkedCodes: [], linkedWarehouseCodes: [], primaryCode: null };
    const locCode = selectedLocation.code || selectedLocation.fullCode || '';
    const locArea = (selectedLocation.area || 'STORE').toUpperCase();

    if (locArea === 'STOCK_ROOM') {
      const stores = toLocationArray(
        selectedLocation.linkedStoreLocations || selectedLocation.linkedStoreLocation
      );
      const warehousesDirect = toLocationArray(
        selectedLocation.linkedWarehouseLocations || selectedLocation.linkedWarehouse
      );
      const warehousesReverse = locations
        .filter((l) => {
          if ((l.area || '').toUpperCase() !== 'WAREHOUSE') return false;
          const srList = toLocationArray(l.linkedStockRoom || l.stockRoomLocation || l.stockRoomLocationCode).map((c) =>
            c.toUpperCase()
          );
          return srList.includes(locCode.toUpperCase());
        })
        .map((l) => l.code || l.fullCode);
      const warehouses = [...new Set([...warehousesDirect, ...warehousesReverse].filter(Boolean))];
      return {
        isLinked: stores.length > 0 || warehouses.length > 0,
        linkedCodes: stores,
        linkedWarehouseCodes: warehouses,
        primaryCode: stores[0] || warehouses[0] || null,
        type: 'STORE',
      };
    } else if (locArea === 'WAREHOUSE') {
      // Warehouse location -> find linked stock room(s)
      const srDirect = toLocationArray(
        selectedLocation.linkedStockRoom || selectedLocation.stockRoomLocation || selectedLocation.stockRoomLocationCode
      );
      const srReverse = locations
        .filter((l) => {
          if ((l.area || '').toUpperCase() !== 'STOCK_ROOM') return false;
          const whList = toLocationArray(l.linkedWarehouseLocations || l.linkedWarehouse).map((c) =>
            c.toUpperCase()
          );
          return whList.includes(locCode.toUpperCase());
        })
        .map((l) => l.code || l.fullCode);
      const srCodes = [...new Set([...srDirect, ...srReverse].filter(Boolean))];
      return {
        isLinked: srCodes.length > 0,
        linkedCodes: srCodes,
        linkedWarehouseCodes: [],
        primaryCode: srCodes[0] || null,
        type: 'STOCK_ROOM',
      };
    } else {
      // Main store location -> find linked stock room
      const srDirect = toLocationArray(
        selectedLocation.stockRoomLocation || selectedLocation.linkedStockRoom || selectedLocation.stockRoomLocationCode
      );
      if (srDirect.length > 0) {
        return {
          isLinked: true,
          linkedCodes: srDirect,
          linkedWarehouseCodes: [],
          primaryCode: srDirect[0],
          type: 'STOCK_ROOM',
        };
      }

      // Check reverse search in locations list
      const reverseMatch = locations.find((l) => {
        if ((l.area || '').toUpperCase() !== 'STOCK_ROOM') return false;
        const linkedList = toLocationArray(l.linkedStoreLocations || l.linkedStoreLocation).map((c) =>
          c.toUpperCase()
        );
        return linkedList.includes(locCode.toUpperCase());
      });

      if (reverseMatch) {
        const rCode = reverseMatch.code || reverseMatch.fullCode;
        return {
          isLinked: true,
          linkedCodes: [rCode],
          linkedWarehouseCodes: [],
          primaryCode: rCode,
          type: 'STOCK_ROOM',
        };
      }

      return { isLinked: false, linkedCodes: [], linkedWarehouseCodes: [], primaryCode: null, type: 'STOCK_ROOM' };
    }
  }, [selectedLocation, locations]);

  // Inline Add New Product submit
  const handleCreateNewProduct = async () => {
    if (!newProdForm.name.trim()) {
      alert(isKh ? 'សូមបញ្ចូលឈ្មោះផលិតផល!' : 'Please enter product name!');
      return;
    }

    const payload = {
      code: newProdForm.sku.trim() || `PRD-${Date.now().toString().slice(-6)}`,
      sku: newProdForm.sku.trim() || `PRD-${Date.now().toString().slice(-6)}`,
      barCode: newProdForm.barCode.trim() || newProdForm.sku.trim(),
      name: newProdForm.name.trim(),
      nameKh: newProdForm.nameKh.trim() || newProdForm.name.trim(),
      description: newProdForm.name.trim(),
      category: newProdForm.category || 'GROCERY',
      basePrice: parseFloat(newProdForm.basePrice) || 0,
      standardCost: parseFloat(newProdForm.standardCost) || 0,
      uom: newProdForm.uom || 'pcs',
      onHand: parseInt(newProdForm.initialStock, 10) || 0,
      stockQty: parseInt(newProdForm.initialStock, 10) || 0,
      imageUrl: newProdForm.imageUrl || '',
      active: true,
      createdAt: new Date().toISOString(),
    };

    try {
      let created = null;
      try {
        const res = await adminProductAPI.create(payload);
        created = res?.data || res;
      } catch (err) {
        console.warn('Backend product create fallback to local:', err);
      }

      const finalProd = created || { ...payload, id: `prod-${Date.now()}` };
      setProducts((prev) => [finalProd, ...prev]);
      addProductToAssignList(finalProd);
      setProductMode('EXISTING');
      alert(
        isKh
          ? `ផលិតផល "${finalProd.name}" ត្រូវបានបង្កើត និងជ្រើសរើសដោយជោគជ័យ!`
          : `Product "${finalProd.name}" created and selected successfully!`
      );
    } catch (err) {
      alert(err.message || 'Failed to create product');
    }
  };

  useEffect(() => {
    fetchLocationStock(selectedProduct, selectedLocation, linkedDetails.primaryCode);
  }, [selectedProduct, selectedLocation, linkedDetails.primaryCode, fetchLocationStock]);

  // ACTION 1: EXECUTE REFILL WITH LOCATION CODE (MODE 1)
  const handleConfirmRefill = async () => {
    if (!selectedLocation) {
      alert(isKh ? 'សូមជ្រើសរើសកូដទីតាំងជាមុនសិន!' : 'Please select a location code first!');
      return;
    }

    if (!selectedProduct) {
      alert(
        isKh
          ? 'ទីតាំងនេះមិនទាន់មានផលិតផលទេ។ សូមចុច "បន្ថែមផលិតផល" ជាមុនសិន!'
          : 'No product is currently placed on this location. Please use "Assign Product to Location" first!'
      );
      return;
    }

    const parsedQty = parseInt(refillQty, 10) || 0;
    if (parsedQty <= 0) {
      alert(isKh ? 'សូមបញ្ចូលបរិមាណបំពេញស្តុកធំជាង ០!' : 'Please enter a refill quantity greater than 0!');
      return;
    }

    setIsSubmitting(true);
    setSaveLoadingStep(isKh ? 'កំពុងដំណើរការបំពេញស្តុកលើទីតាំង...' : 'Processing shelf restock and movement ledger...');
    try {
      const locCode = selectedLocation.code || selectedLocation.fullCode;
      const prodId = selectedProduct.id || selectedProduct.code;
      const prodSku = selectedProduct.code || selectedProduct.sku;
      const locArea = (selectedLocation.area || 'STORE').toUpperCase();
      const isStockRoom = locArea === 'STOCK_ROOM';
      const isWarehouse = locArea === 'WAREHOUSE';
      const isInboundArea = isStockRoom || isWarehouse;

      // 1. Execute Movement via Backend Movement Ledger & Refill Complete
      let movementId = null;
      try {
        if (!isInboundArea) {
          // Shelf replenishment: moves from stock room rack to sales floor shelf via StockMovementService & RefillLog
          const fromLocCode = linkedDetails.primaryCode || selectedProduct.stockRoomLocationCode || '';
          const resp = await refillAPI.complete({
            productId: String(prodId),
            productSku: prodSku,
            productName: selectedProduct.name || selectedProduct.description || prodSku,
            locationCode: locCode,
            mainStoreLocationCode: locCode,
            stockRoomLocationCode: fromLocCode,
            quantity: parsedQty,
            batchLot: batchLot,
            expiryDate: expiryDate,
            notes: notes.trim(),
            author: getAuditAuthor(user), operator: getAuditAuthor(user).fullName,
            area: 'STORE',
          });
          const savedLog = resp?.data || resp;
          movementId = savedLog?.movementId || savedLog?.id || null;
        } else {
          // Inbound receiving into Stock Room Bin or Warehouse Rack via StockMovementService receive & RefillLog
          const resp = await stockAPI.receive({
            productId: String(prodId),
            locationId: String(selectedLocation.id || locCode),
            qty: parsedQty,
            batchNo: batchLot,
            expiryDate: expiryDate,
            refDoc: poNumber,
            reason: notes.trim() || `Inbound ${isWarehouse ? 'warehouse' : 'stock room'} receipt from ${supplierName || 'Vendor'}`,
            userId: user?.username || 'operator',
          });
          const savedMovement = resp?.data || resp;
          movementId = savedMovement?.id || null;
        }
      } catch (ledgerErr) {
        console.warn('Backend ledger movement warning during refill, syncing local state:', ledgerErr);
      }

      // Backwards-compatibility local product & slot stock sync
      const currentStock = parseInt(selectedProduct.onHand || selectedProduct.stockQty || 0, 10);
      const hasStockRoomTransfer = !isInboundArea && (productLocationStock.stockRoomQty || 0) >= parsedQty;
      const newStock = (isInboundArea || !hasStockRoomTransfer) ? (currentStock + parsedQty) : currentStock;
      const slotBefore = isWarehouse
        ? (productLocationStock.warehouseQty || currentStock)
        : isStockRoom
        ? (productLocationStock.stockRoomQty || currentStock)
        : (productLocationStock.shelfQty || currentStock);
      const slotAfter = slotBefore + parsedQty;

      const existingLocs = Array.isArray(selectedProduct.locations) ? [...selectedProduct.locations] : (selectedProduct.locationCode ? [selectedProduct.locationCode] : []);
      if (locCode && !existingLocs.map(String).map((s) => s.trim().toUpperCase()).includes(locCode.trim().toUpperCase())) {
        existingLocs.push(locCode);
      }

      const updatedProd = {
        ...selectedProduct,
        locationCode: selectedProduct.locationCode || locCode,
        location: selectedProduct.location || locCode,
        locations: existingLocs,
        ...(isWarehouse && !selectedProduct.warehouseLocationCode ? { warehouseLocationCode: locCode, warehouseLocation: locCode } : {}),
        ...(isStockRoom && !selectedProduct.stockRoomLocationCode ? { stockRoomLocationCode: locCode, stockRoomLocation: locCode } : {}),
        ...(!isWarehouse && !isStockRoom && !selectedProduct.mainStoreLocationCode ? { mainStoreLocationCode: locCode, mainStoreLocation: locCode } : {}),
        onHand: newStock,
        stockQty: newStock,
      };

      if (saveProductEntity) {
        try {
          await saveProductEntity(updatedProd);
        } catch (e) {
          console.warn('saveProductEntity warning:', e);
        }
      }

      try {
        await adminProductAPI.update(selectedProduct.id || prodSku, updatedProd);
      } catch (e) {
        console.warn('Product quantity update sync warning:', e);
      }

      if (typeof localStorage !== 'undefined') {
        try {
          const rawStockProds = localStorage.getItem('bgs-stock-products');
          if (rawStockProds) {
            const list = JSON.parse(rawStockProds);
            const pKey = String(selectedProduct.code || selectedProduct.sku || selectedProduct.id).trim().toUpperCase();
            const updatedStockProds = list.map((item) => {
              const itemKey = String(item.code || item.sku || item.id).trim().toUpperCase();
              return itemKey === pKey ? { ...item, ...updatedProd } : item;
            });
            localStorage.setItem('bgs-stock-products', JSON.stringify(updatedStockProds));
          }
        } catch {}
      }

      // 2. Create Audit Post
      const auditNote = notes.trim() || (isWarehouse
        ? `Inbound receiving into Warehouse Rack ${locCode}: +${parsedQty} ${selectedProduct.uom || 'units'} (PO: ${poNumber}, Lot: ${batchLot}). Supplier: ${supplierName || 'General Distributor'}.${linkedDetails.primaryCode ? ` Feeds Stock Room: ${linkedDetails.primaryCode}.` : ''} Movement ID: ${movementId || 'N/A'}.`
        : isStockRoom
        ? `Inbound receiving into Stock Room Bin ${locCode}: +${parsedQty} ${selectedProduct.uom || 'units'} (PO: ${poNumber}, Lot: ${batchLot}). Supplier: ${supplierName || 'General Distributor'}. Movement ID: ${movementId || 'N/A'}.`
        : `Refilled +${parsedQty} ${selectedProduct.uom || 'units'} to store shelf ${locCode} from Stock Room ${linkedDetails.primaryCode || 'Reserve'} (Lot: ${batchLot}). Movement ID: ${movementId || 'N/A'}. FIFO rotation executed.`);

      try {
        createAuditPost({
          type: 'REFILL',
          movementId: movementId || `MOV-${Date.now()}`,
          area: locArea,
          locationCode: locCode,
          locationName: `${selectedLocation.zoneName || selectedLocation.zone || 'Zone'} · ${selectedLocation.aisle || selectedLocation.round || 'Aisle'} · ${selectedLocation.shelf || selectedLocation.cell || 'Shelf'}`,
          zone: selectedLocation.zoneName || selectedLocation.zone || '',
          aisle: selectedLocation.aisle || selectedLocation.round || '',
          side: selectedLocation.side || '',
          bay: selectedLocation.bay || '',
          shelf: selectedLocation.shelf || selectedLocation.cell || '',
          position: selectedLocation.position || selectedLocation.pos || '',
          stockRoomCode: isStockRoom ? locCode : (linkedDetails.primaryCode || selectedProduct.stockRoomLocationCode || 'SR-Z1-B01'),
          sourceLocation: isInboundArea ? (supplierName || 'Vendor Inbound Dock') : (linkedDetails.primaryCode || selectedProduct.stockRoomLocationCode || 'Stock Room Reserve'),
          batchLot: batchLot || 'LOT-STD',
          expiryDate: expiryDate || '',
          poNumber: poNumber || '',
          supplierName: supplierName || '',
          productSku: prodSku,
          barcode: selectedProduct.barcode || selectedProduct.plu || '',
          brand: selectedProduct.brand || '',
          productName: selectedProduct.name || selectedProduct.description || prodSku,
          productCategory: selectedProduct.category || 'General',
          productImage: selectedProduct.imageUrl || PRESET_SAMPLE_IMAGES[0],
          photoProof: photoProof || null,
          quantityBefore: slotBefore,
          quantityAfter: slotAfter,
          quantityChange: parsedQty,
          unit: selectedProduct.uom || 'units',
          status: 'VERIFIED',
          proofBadge: photoProof ? '📸 Verified Photo Proof' : '✓ Physical Scan Verified',
          sopChecklist: ['FIFO Rotated', 'Expiry Checked', 'QR Tag Verified', 'Facing Aligned'],
          note: auditNote,
          tags: isWarehouse
            ? ['#WarehouseRestock', '#InboundReceiving', '#WarehouseRack', '#AuditVerified']
            : isStockRoom
            ? ['#StockRoomRestock', '#InboundReceiving', '#ReserveRack', '#AuditVerified']
            : ['#StoreShelfRefill', '#StockRoomPick', '#FIFOVerified', '#ShelfRefill'],
          author: {
            id: user?.id || 1,
            username: user?.username || 'operator',
            fullName: user?.fullName || 'Stock Controller',
            role: user?.role || 'STOCK_CONTROLLER',
          },
        });
      } catch (e) {
        console.warn('Audit post logging error:', e);
      }

      // 3. Record in local refill history (using quota-safe storage helper)
      const historyRecord = {
        id: `REF-${Date.now()}`,
        movementId,
        timestamp: new Date().toISOString(),
        locationCode: locCode,
        area: locArea,
        zone: selectedLocation.zone || '',
        productSku: prodSku,
        productName: selectedProduct.name || selectedProduct.description || prodSku,
        productImage: selectedProduct.imageUrl || '',
        operationType: 'REFILL',
        refillType: isWarehouse ? 'WAREHOUSE_INBOUND' : isStockRoom ? 'STOCKROOM_INBOUND' : 'STORE_SHELF_TRANSFER',
        quantity: parsedQty,
        stockBefore: slotBefore,
        stockAfter: slotAfter,
        batchLot,
        sourceLocation: isInboundArea ? (supplierName || 'Supplier Inbound') : (linkedDetails.primaryCode || 'Stock Room Reserve'),
        targetLocation: locCode,
        notes: notes.trim(),
        photoProof,
        author: getAuditAuthor(user), operator: getAuditAuthor(user).fullName,
      };

      const updatedHistory = [historyRecord, ...refillHistory.slice(0, 99)];
      setRefillHistory(updatedHistory);
      safeSaveRefillHistory(updatedHistory);
      window.dispatchEvent(new CustomEvent('refill_history_updated', { detail: { updatedHistory } }));

      // 4. Update local component state & per-location live stocks
      setSelectedProduct(updatedProd);
      setProducts((prev) =>
        prev.map((p) => (p.id === selectedProduct.id || p.code === prodSku ? updatedProd : p))
      );

      await fetchLocationStock(selectedProduct, selectedLocation, linkedDetails.primaryCode);
      window.dispatchEvent(new CustomEvent('products_updated'));

      setActionSuccess({
        type: 'REFILL',
        locationCode: locCode,
        area: locArea,
        productName: selectedProduct.name || prodSku,
        productSku: prodSku,
        quantity: parsedQty,
        newTotal: slotAfter,
        batchLot,
        isStockRoom,
        isWarehouse,
      });

      // Show Popup Modal for user
      setSaveSuccessPopup({
        type: 'REFILL',
        locationCode: locCode,
        location: selectedLocation,
        product: selectedProduct,
        quantity: parsedQty,
        stockBefore: slotBefore,
        stockAfter: slotAfter,
        batchLot,
        poNumber,
        isStockRoom,
        isWarehouse,
        area: locArea,
        timestamp: new Date().toISOString(),
        author: getAuditAuthor(user), operator: getAuditAuthor(user).fullName,
      });

      setPhotoProof(null);
    } catch (err) {
      alert('Error during refill: ' + (err.message || 'Unknown error'));
    } finally {
      setIsSubmitting(false);
      setSaveLoadingStep('');
    }
  };

  // ACTION: TRIGGER DEDUCT CONFIRMATION MODAL POPUP
  const handleOpenDeductConfirm = () => {
    if (!selectedLocation) {
      alert(isKh ? 'សូមជ្រើសរើសកូដទីតាំងជាមុនសិន!' : 'Please select a location code first!');
      return;
    }

    if (!selectedProduct) {
      alert(
        isKh
          ? 'ទីតាំងនេះមិនទាន់មានផលិតផលទេ។ មិនអាចកាត់ស្តុកបានទេ!'
          : 'No product is currently placed on this location slot. Cannot deduct inventory!'
      );
      return;
    }

    const parsedQty = parseInt(deductQty, 10) || 0;
    if (parsedQty <= 0) {
      alert(isKh ? 'សូមបញ្ចូលបរិមាណកាត់ស្តុកធំជាង ០!' : 'Please enter a deduction quantity greater than 0!');
      return;
    }

    setIsDeductConfirmModalOpen(true);
  };

  // ACTION: EXECUTE DEDUCTION & ISSUE UPON MODAL CONFIRMATION
  const executeConfirmDeduct = async () => {
    if (isSubmitting || !selectedLocation || !selectedProduct) return;

    const parsedQty = parseInt(deductQty, 10) || 0;
    if (parsedQty <= 0) return;

    const currentStock = parseInt(selectedProduct.onHand || selectedProduct.stockQty || 0, 10);

    setIsSubmitting(true);
    try {
      const locCode = selectedLocation.code || selectedLocation.fullCode;
      const prodId = selectedProduct.id || selectedProduct.code;
      const prodSku = selectedProduct.code || selectedProduct.sku;
      const locArea = (selectedLocation.area || 'STORE').toUpperCase();
      const isStockRoom = locArea === 'STOCK_ROOM';
      const isWarehouse = locArea === 'WAREHOUSE';

      const newStock = Math.max(0, currentStock - parsedQty);

      // Reason details
      const reasonObj = DEDUCT_REASONS.find((r) => r.id === deductReason) || DEDUCT_REASONS[0];
      const reasonLabel = isKh ? reasonObj.labelKh : reasonObj.labelEn;

      // 1. Execute Ledger Movement for Deduction / Damage
      let movementId = null;
      try {
        if (deductReason === 'DAMAGE_WRITE_OFF' || deductReason === 'EXPIRED_WRITE_OFF') {
          const resp = await stockAPI.damage({
            productId: String(prodId),
            locationId: String(selectedLocation.id || locCode),
            qty: parsedQty,
            batchNo: batchLot || undefined,
            refDoc: `DED-${Date.now()}`,
            reason: reasonLabel + (deductNotes.trim() ? ': ' + deductNotes.trim() : ''),
            userId: user?.username || 'operator',
          });
          const savedMov = resp?.data || resp;
          movementId = savedMov?.id || null;
        } else {
          // Audit shrinkage / discrepancy adjust
          const resp = await stockAPI.adjust({
            productId: String(prodId),
            locationId: String(selectedLocation.id || locCode),
            newQty: newStock,
            countedQty: newStock,
            batchNo: batchLot || undefined,
            refDoc: `DED-${Date.now()}`,
            reason: reasonLabel + (deductNotes.trim() ? ': ' + deductNotes.trim() : ''),
            userId: user?.username || 'operator',
          });
          const savedMov = resp?.data || resp;
          movementId = savedMov?.id || null;
        }
      } catch (err) {
        console.warn('Ledger movement error during deduction, syncing local product:', err);
      }

      // 2. Update Product inventory quantity in backend & store
      const updatedProd = {
        ...selectedProduct,
        onHand: newStock,
        stockQty: newStock,
      };

      try {
        await adminProductAPI.update(selectedProduct.id || prodSku, updatedProd);
      } catch (e) {
        console.warn('Product quantity deduction error:', e);
      }

      // 3. Audit Note
      const auditNote = deductNotes.trim()
        ? `[Deduction/Issue: ${reasonLabel}] ${deductNotes.trim()}`
        : `Deducted -${parsedQty} ${selectedProduct.uom || 'units'} from ${isWarehouse ? 'Warehouse' : isStockRoom ? 'Stock Room' : 'Store'} location ${locCode}. Reason: ${reasonLabel}. Destination: ${deductDestination || (linkedDetails.primaryCode ? `Stock Room ${linkedDetails.primaryCode}` : 'Internal')}. Remaining stock: ${newStock}. Movement ID: ${movementId || 'N/A'}.`;

      // 4. Create Audit Post (Discrepancy / Relocation / Refill Out)
      try {
        createAuditPost({
          type: 'DEDUCT',
          movementId: movementId || `DED-${Date.now()}`,
          area: locArea,
          locationCode: locCode,
          locationName: `${selectedLocation.zoneName || selectedLocation.zone || 'Zone'} · ${selectedLocation.aisle || selectedLocation.round || 'Aisle'} · ${selectedLocation.shelf || selectedLocation.cell || 'Shelf'}`,
          zone: selectedLocation.zoneName || selectedLocation.zone || '',
          aisle: selectedLocation.aisle || selectedLocation.round || '',
          side: selectedLocation.side || '',
          bay: selectedLocation.bay || '',
          shelf: selectedLocation.shelf || selectedLocation.cell || '',
          position: selectedLocation.position || selectedLocation.pos || '',
          stockRoomCode: isStockRoom ? locCode : (linkedDetails.primaryCode || selectedProduct.stockRoomLocationCode || 'SR-Z1-B01'),
          sourceLocation: locCode,
          targetDestination: deductDestination || (isWarehouse && linkedDetails.primaryCode ? `Stock Room ${linkedDetails.primaryCode}` : 'Internal Issue / Write-Off'),
          reason: reasonLabel,
          batchLot: batchLot || 'LOT-STD',
          expiryDate: expiryDate || '',
          productSku: prodSku,
          barcode: selectedProduct.barcode || selectedProduct.plu || '',
          brand: selectedProduct.brand || '',
          productName: selectedProduct.name || selectedProduct.description || prodSku,
          productCategory: selectedProduct.category || 'General',
          productImage: selectedProduct.imageUrl || PRESET_SAMPLE_IMAGES[0],
          photoProof: deductPhotoProof || null,
          quantityBefore: currentStock,
          quantityAfter: newStock,
          quantityChange: -parsedQty,
          unit: selectedProduct.uom || 'units',
          status: deductReason === 'DAMAGE_WRITE_OFF' || deductReason === 'AUDIT_SHRINK' ? 'FLAGGED' : 'VERIFIED',
          proofBadge: deductPhotoProof ? '📸 Verified Photo Proof' : '📤 Verified Stock Deduction',
          sopChecklist: ['Physical Count Verified', 'Deduction Reason Logged', deductPhotoProof ? 'Photo Proof Attached' : 'Ledger Updated'],
          note: auditNote,
          tags: ['#StockDeduct', '#IssueProducts', `#${deductReason}`, isWarehouse ? '#WarehouseIssue' : isStockRoom ? '#StockRoomIssue' : '#InventoryReduction'],
          author: {
            id: user?.id || 1,
            username: user?.username || 'operator',
            fullName: user?.fullName || 'Stock Controller',
            role: user?.role || 'STOCK_CONTROLLER',
          },
        });
      } catch (e) {
        console.warn('Audit post logging error:', e);
      }

      // 5. Record in local history (using quota-safe storage helper)
      const historyRecord = {
        id: `DED-${Date.now()}`,
        movementId,
        timestamp: new Date().toISOString(),
        locationCode: locCode,
        area: locArea,
        zone: selectedLocation.zone || '',
        productSku: prodSku,
        productName: selectedProduct.name || selectedProduct.description || prodSku,
        productImage: selectedProduct.imageUrl || '',
        operationType: 'DEDUCT',
        refillType: `DEDUCT_${deductReason}`,
        reason: reasonLabel,
        quantity: -parsedQty,
        stockBefore: currentStock,
        stockAfter: newStock,
        batchLot: batchLot || '—',
        sourceLocation: locCode,
        targetLocation: deductDestination || (isWarehouse && linkedDetails.primaryCode ? linkedDetails.primaryCode : 'Floor / Disposal'),
        notes: deductNotes.trim() || reasonLabel,
        photoProof: deductPhotoProof,
        author: getAuditAuthor(user), operator: getAuditAuthor(user).fullName,
      };

      const updatedHistory = [historyRecord, ...refillHistory.slice(0, 99)];
      setRefillHistory(updatedHistory);
      safeSaveRefillHistory(updatedHistory);
      window.dispatchEvent(new CustomEvent('refill_history_updated', { detail: { updatedHistory } }));

      // 6. Update local component state & per-location stock
      setSelectedProduct(updatedProd);
      setProducts((prev) =>
        prev.map((p) => (p.id === selectedProduct.id || p.code === prodSku ? updatedProd : p))
      );
      await fetchLocationStock(selectedProduct, selectedLocation, linkedDetails.primaryCode);
      window.dispatchEvent(new CustomEvent('products_updated'));

      // 6. Set success banner
      setActionSuccess({
        type: 'DEDUCT',
        locationCode: locCode,
        area: locArea,
        productName: selectedProduct.name || prodSku,
        productSku: prodSku,
        quantity: -parsedQty,
        newTotal: newStock,
        reason: reasonLabel,
        isStockRoom,
        isWarehouse,
      });

      // 7. Close confirmation popup modal and reset form values so it cannot be double-clicked repeatedly
      setIsDeductConfirmModalOpen(false);
      setDeductQty(1);
      setDeductNotes('');
      setDeductDestination('');
      setDeductPhotoProof(null);
    } catch (err) {
      alert('Error during deduction: ' + (err.message || 'Unknown error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // ACTION 2: ASSIGN / ADD PRODUCT TO LOCATION CODE (MODE 2)
  const handleConfirmAssignProduct = async () => {
    if (isSubmitting) return;
    if (!selectedLocation) {
      alert(isKh ? 'សូមជ្រើសរើសកូដទីតាំងជាមុនសិន!' : 'Please select a location code first!');
      return;
    }

    const productsToAssign = assignProductsList;
    if (productsToAssign.length === 0) {
      alert(isKh ? 'សូមជ្រើសរើស ឬបង្កើតផលិតផលដើម្បីដាក់លើទីតាំង!' : 'Please select or create a product to place on this location!');
      return;
    }
    const primaryProduct = productsToAssign[0];

    setIsSubmitting(true);
    setSaveLoadingStep(isKh ? 'កំពុងចាប់ផ្ដើមរក្សាទុកទិន្នន័យ...' : 'Initiating product assignment save...');
    try {
      const locCode = selectedLocation.code || selectedLocation.fullCode;
      const prodId = primaryProduct.id || primaryProduct.code;
      const prodSku = primaryProduct.code || primaryProduct.sku;
      const locArea = (selectedLocation.area || 'STORE').toUpperCase();
      const isStockRoom = locArea === 'STOCK_ROOM';
      const isWarehouse = locArea === 'WAREHOUSE';
      const namesLabel = productsToAssign.map((p) => p.name || p.code || p.sku).join(', ');

      setSaveLoadingStep(
        isKh
          ? `កំពុងកំណត់ផលិតផល ${productsToAssign.length} ទៅកូដទីតាំង ${locCode}...`
          : `Linking ${productsToAssign.length} product(s) to location code ${locCode}...`
      );

      // 1. Update Location Code entity (Preserve multi-products on slot)
      const updatedProductIds = Array.isArray(selectedLocation.productIds)
        ? [...selectedLocation.productIds]
        : (selectedLocation.productId ? [selectedLocation.productId] : []);
      const updatedSkus = Array.isArray(selectedLocation.assignedProducts)
        ? [...selectedLocation.assignedProducts]
        : (Array.isArray(selectedLocation.assignedProductSkus)
            ? [...selectedLocation.assignedProductSkus]
            : (selectedLocation.assignedProductSku ? [selectedLocation.assignedProductSku] : []));

      productsToAssign.forEach((p) => {
        const pid = p.id || p.code;
        const psku = p.code || p.sku;
        if (pid && !updatedProductIds.map(String).includes(String(pid))) updatedProductIds.push(pid);
        if (psku && !updatedSkus.map(String).includes(String(psku))) updatedSkus.push(psku);
      });

      const updatedLoc = {
        ...selectedLocation,
        productId: updatedProductIds[0] || prodId,
        assignedProductSku: updatedSkus[0] || prodSku,
        productIds: updatedProductIds,
        assignedProducts: updatedSkus,
        assignedProductSkus: updatedSkus,
        categoryDesc: selectedLocation.categoryDesc || primaryProduct.name || primaryProduct.description,
        categoryEn: selectedLocation.categoryEn || primaryProduct.name,
        categoryKm: selectedLocation.categoryKm || primaryProduct.nameKh,
      };

      if (isStockRoom && selectedLinkedStoreCode) {
        const existingLinked = toLocationArray(updatedLoc.linkedStoreLocations || updatedLoc.linkedStoreLocation);
        if (!existingLinked.includes(selectedLinkedStoreCode)) {
          existingLinked.push(selectedLinkedStoreCode);
        }
        updatedLoc.linkedStoreLocations = existingLinked;
        updatedLoc.linkedStoreLocation = existingLinked.join(',');
      } else if ((isWarehouse || locArea === 'STORE') && selectedLinkedStockRoomCode) {
        updatedLoc.linkedStockRoom = selectedLinkedStockRoomCode;
        updatedLoc.stockRoomLocation = selectedLinkedStockRoomCode;
        updatedLoc.stockRoomLocationCode = selectedLinkedStockRoomCode;
      }

      setSaveLoadingStep(isKh ? 'កំពុងរក្សាទុកក្នុងមូលដ្ឋានទិន្នន័យទីតាំង...' : 'Persisting location slot records to database...');
      const { saved: savedLocation, changed } = await saveLinkedLocation(updatedLoc, locations);

      // 2. Assign every product to the Planogram Block / Location Slot in local store & backend
      setSaveLoadingStep(isKh ? 'កំពុងធ្វើសមកាលកម្មជាមួយ Planogram ហាង...' : 'Synchronizing planogram shelf coordinates...');
      const targetBlock = savedLocation.blockId
        ? db?.blocks?.find(b => b.id === savedLocation.blockId)
        : (db?.blocks || []).find(b => (b.code || b.locationCode || '').trim().toUpperCase() === locCode.trim().toUpperCase());
      const targetSlotId = targetBlock ? targetBlock.id : (savedLocation.id || savedLocation.code || locCode);

      if (assignProductToBlock) {
        for (const p of productsToAssign) {
          const pid = p.id || p.code;
          try {
            await assignProductToBlock(targetSlotId, pid, { append: true });
          } catch (e) {
            console.warn('assignProductToBlock warning:', e);
          }
        }
      } else if (targetBlock) {
        for (const p of productsToAssign) {
          const pid = p.id || p.code;
          await api.setBlockProduct(targetBlock.id, pid);
        }
      }

      // 2b. Bidirectionally update all assigned products so they link this location code
      for (const p of productsToAssign) {
        const existingLocs = Array.isArray(p.locations) ? [...p.locations] : (p.locationCode ? [p.locationCode] : []);
        if (!existingLocs.map(String).map((s) => s.trim().toUpperCase()).includes(locCode.trim().toUpperCase())) {
          existingLocs.push(locCode);
        }

        const updatedProdData = {
          ...p,
          locationCode: locCode,
          location: locCode,
          locations: existingLocs,
          ...(isWarehouse ? { warehouseLocationCode: locCode, warehouseLocation: locCode } : {}),
          ...(isStockRoom ? { stockRoomLocationCode: locCode, stockRoomLocation: locCode } : {}),
          ...(!isWarehouse && !isStockRoom ? { mainStoreLocationCode: locCode, mainStoreLocation: locCode } : {}),
        };

        if (saveProductEntity) {
          try {
            await saveProductEntity(updatedProdData);
          } catch (e) {
            console.warn('saveProductEntity warning:', e);
          }
        }
        if (p.id && adminProductAPI?.update) {
          try {
            await adminProductAPI.update(p.id, updatedProdData);
          } catch (e) {
            console.warn('adminProductAPI.update warning:', e);
          }
        }
      }

      // Also synchronize bgs-stock-products in localStorage
      if (typeof localStorage !== 'undefined') {
        try {
          const rawStockProds = localStorage.getItem('bgs-stock-products');
          if (rawStockProds) {
            const list = JSON.parse(rawStockProds);
            const assignSkuSet = new Set(productsToAssign.map((p) => String(p.code || p.sku || p.id).trim().toUpperCase()));
            const updatedStockProds = list.map((item) => {
              const itemKey = String(item.code || item.sku || item.id).trim().toUpperCase();
              if (assignSkuSet.has(itemKey)) {
                const exLocs = Array.isArray(item.locations) ? [...item.locations] : (item.locationCode ? [item.locationCode] : []);
                if (!exLocs.map(String).map((s) => s.trim().toUpperCase()).includes(locCode.trim().toUpperCase())) {
                  exLocs.push(locCode);
                }
                return {
                  ...item,
                  locationCode: locCode,
                  location: locCode,
                  locations: exLocs,
                  ...(isWarehouse ? { warehouseLocationCode: locCode, warehouseLocation: locCode } : {}),
                  ...(isStockRoom ? { stockRoomLocationCode: locCode, stockRoomLocation: locCode } : {}),
                  ...(!isWarehouse && !isStockRoom ? { mainStoreLocationCode: locCode, mainStoreLocation: locCode } : {}),
                };
              }
              return item;
            });
            localStorage.setItem('bgs-stock-products', JSON.stringify(updatedStockProds));
          }
        } catch {}
      }
      // 3. Connect Refill Mappings if Stock Room with Linked Store
      if (isStockRoom && selectedLinkedStoreCode && targetBlock) {
        setSaveLoadingStep(isKh ? 'កំពុងភ្ជាប់ខ្សែសង្វាក់បំពេញស្តុក...' : 'Connecting stock replenishment route...');
        const storeLocation = locations.find(l => (l.code || l.fullCode) === selectedLinkedStoreCode);
        const storeBlk = storeLocation?.blockId ? db?.blocks?.find(b => b.id === storeLocation.blockId) : null;
        if (storeBlk) {
          await api.createMapping(storeBlk.id, targetBlock.id);
        }
      }

      // 4. Log Audit Post (one per product) & Activity History
      setSaveLoadingStep(isKh ? 'កំពុងកត់ត្រាក្នុងកំណត់ហេតុសវនកម្ម...' : 'Recording verified audit entry...');
      const newAssignHistoryRecords = [];
      productsToAssign.forEach((p, idx) => {
        const pSku = p.code || p.sku;
        try {
          createAuditPost({
            type: 'MAPPING',
            area: locArea,
            locationCode: locCode,
            locationName: `${selectedLocation.zoneName || selectedLocation.zone || 'Zone'} · ${selectedLocation.aisle || selectedLocation.round || 'Aisle'}`,
            zone: selectedLocation.zoneName || selectedLocation.zone || '',
            aisle: selectedLocation.aisle || selectedLocation.round || '',
            side: selectedLocation.side || '',
            bay: selectedLocation.bay || '',
            shelf: selectedLocation.shelf || selectedLocation.cell || '',
            position: selectedLocation.position || selectedLocation.pos || '',
            stockRoomCode: isStockRoom ? locCode : (selectedLinkedStockRoomCode || linkedDetails.primaryCode || ''),
            productSku: pSku,
            productName: p.name || p.description || pSku,
            productCategory: p.category || 'General',
            productImage: p.imageUrl || PRESET_SAMPLE_IMAGES[0],
            quantityBefore: p.onHand || 0,
            quantityAfter: p.onHand || 0,
            quantityChange: 0,
            unit: p.uom || 'units',
            status: 'VERIFIED',
            proofBadge: '✓ Product Assigned to Location Slot',
            note: `Assigned product ${p.name} (${pSku}) to ${isWarehouse ? 'Warehouse' : isStockRoom ? 'Stock Room' : 'Main Store'} location code ${locCode}. Planogram slot active.`,
            tags: ['#ProductPlacement', '#LocationCodeAssigned', isWarehouse ? '#Warehouse' : isStockRoom ? '#StockRoom' : '#MainStore'],
            author: {
              id: user?.id || 1,
              username: user?.username || 'operator',
              fullName: user?.fullName || 'Stock Controller',
              role: user?.role || 'STOCK_CONTROLLER',
            },
          });
        } catch (e) {
          console.warn('Audit post logging error:', e);
        }

        newAssignHistoryRecords.push({
          id: `ASN-${Date.now()}-${idx}`,
          timestamp: new Date().toISOString(),
          locationCode: locCode,
          area: locArea,
          zone: selectedLocation.zone || '',
          productSku: pSku,
          productName: p.name || p.description || pSku,
          productImage: p.imageUrl || '',
          operationType: 'ASSIGN',
          refillType: 'ASSIGN_PRODUCT',
          reason: 'Product Assigned to Slot',
          quantity: Number(p.onHand || p.stockQty || 0),
          stockBefore: Number(p.onHand || p.stockQty || 0),
          stockAfter: Number(p.onHand || p.stockQty || 0),
          batchLot: 'SLOT-ASSIGN',
          sourceLocation: selectedLinkedStockRoomCode || selectedLinkedStoreCode || linkedDetails.primaryCode || 'Catalog',
          targetLocation: locCode,
          notes: `Assigned ${p.name || pSku} to ${locArea} slot ${locCode}`,
          photoProof: p.imageUrl || null,
          author: getAuditAuthor(user), operator: getAuditAuthor(user).fullName,
        });
      });

      if (newAssignHistoryRecords.length > 0) {
        const updatedHistory = [...newAssignHistoryRecords, ...refillHistory].slice(0, 100);
        setRefillHistory(updatedHistory);
        safeSaveRefillHistory(updatedHistory);
        window.dispatchEvent(new CustomEvent('refill_history_updated', { detail: { updatedHistory } }));
      }

      // 5. Update local state
      setSelectedLocation(savedLocation);
      const updatedLocations = locations.map(l => changed.find(item => item.id === l.id) || l);
      setLocations(updatedLocations);
      setSelectedProducts([]);

      // 6. Fire system events
      window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: updatedLocations }));
      window.dispatchEvent(new Event('storage'));

      setActionSuccess({
        type: 'ADD_PRODUCT',
        locationCode: locCode,
        area: locArea,
        productName: namesLabel,
        productSku: productsToAssign.map((p) => p.code || p.sku).join(', '),
        isStockRoom,
        isWarehouse,
      });

      // Show Popup Modal for user
      setSaveSuccessPopup({
        type: 'ASSIGN_PRODUCT',
        locationCode: locCode,
        location: savedLocation,
        product: productsToAssign.length > 1
          ? { ...primaryProduct, name: `${productsToAssign.length} products: ${namesLabel}` }
          : primaryProduct,
        products: productsToAssign,
        linkedStoreCode: selectedLinkedStoreCode || selectedLinkedStockRoomCode,
        isStockRoom,
        isWarehouse,
        area: locArea,
        timestamp: new Date().toISOString(),
        author: getAuditAuthor(user), operator: getAuditAuthor(user).fullName,
      });
    } catch (err) {
      alert('Error assigning product: ' + (err.message || 'Unknown error'));
    } finally {
      setIsSubmitting(false);
      setSaveLoadingStep('');
    }
  };

  // Export Refill History to Excel
  const handleExportHistoryToExcel = () => {
    if (refillHistory.length === 0) {
      alert(isKh ? 'មិនមានប្រវត្តិដើម្បីនាំចេញទេ!' : 'No refill history to export!');
      return;
    }

    const exportData = refillHistory.map((item, idx) => ({
      'No.': idx + 1,
      'Timestamp': new Date(item.timestamp).toLocaleString(),
      'Location Code': item.locationCode,
      'Area': item.area === 'WAREHOUSE' ? 'Warehouse Storage' : item.area === 'STOCK_ROOM' ? 'Stock Room Reserve' : 'Main Store Shelf',
      'Product SKU': item.productSku,
      'Product Name': item.productName,
      'Refill Type': item.refillType,
      'Refilled Qty': item.quantity,
      'Source / Pick Location': item.sourceLocation || '—',
      'Target Location': item.targetLocation || item.locationCode,
      'Stock Before': item.stockBefore,
      'Stock After': item.stockAfter,
      'Batch/Lot #': item.batchLot || '—',
      'Operator': item.operator,
      'Notes': item.notes || '—',
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Refill Activity');
    const timestamp = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `BGS_Product_Refill_History_${timestamp}.xlsx`);
  };

  // KPI Calculations
  const stats = useMemo(() => {
    const totalSlots = locations.length;
    const occupiedSlots = locations.filter((l) => l.productId || l.assignedProductSku).length;
    const emptySlots = totalSlots - occupiedSlots;
    const stockRoomCount = locations.filter(
      (l) => (l.area || '').toUpperCase() === 'STOCK_ROOM'
    ).length;
    const warehouseCount = locations.filter(
      (l) => (l.area || '').toUpperCase() === 'WAREHOUSE'
    ).length;
    const todayRefillCount = refillHistory.filter((h) => {
      const d = new Date(h.timestamp);
      const today = new Date();
      return (
        d.getDate() === today.getDate() &&
        d.getMonth() === today.getMonth() &&
        d.getFullYear() === today.getFullYear()
      );
    }).length;

    return { totalSlots, occupiedSlots, emptySlots, stockRoomCount, warehouseCount, todayRefillCount };
  }, [locations, refillHistory]);

  const selectedArea = (selectedLocation?.area || 'STORE').toUpperCase();
  const isSelectedStockRoom = selectedArea === 'STOCK_ROOM';
  const isSelectedWarehouse = selectedArea === 'WAREHOUSE';
  const isSelectedInbound = isSelectedStockRoom || isSelectedWarehouse;

  // Quick preset suggestions when search is empty
  const suggestedSlots = useMemo(() => {
    return locations.slice(0, 5);
  }, [locations]);

  return (
    <div className={`space-y-6 max-w-7xl mx-auto px-1 sm:px-3 ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
      
      {/* 1. CLEAN KPI STATS BAR */}
      <header
        className={`rounded-2xl border p-3 sm:p-4 shadow-sm transition ${
          isDark
            ? 'border-slate-800 bg-slate-900/80 backdrop-blur'
            : 'border-slate-200/90 bg-white'
        }`}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className={`p-2.5 px-3 rounded-xl border text-center transition ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/80 border-slate-200'}`}>
            <div className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{isKh ? 'ទីតាំងសរុប' : 'Total Slots'}</div>
            <div className={`text-lg font-black font-mono leading-tight ${isDark ? 'text-[#77BC1F]' : 'text-emerald-600'}`}>{stats.totalSlots}</div>
            <div className={`text-[10px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500 font-medium'}`}>
              {stats.stockRoomCount} Stock Rooms · {stats.warehouseCount} Warehouse
            </div>
          </div>

          <div className={`p-2.5 px-3 rounded-xl border text-center transition ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/80 border-slate-200'}`}>
            <div className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{isKh ? 'មានទំនិញ' : 'Occupied'}</div>
            <div className={`text-lg font-black font-mono leading-tight ${isDark ? 'text-sky-400' : 'text-sky-600'}`}>{stats.occupiedSlots}</div>
            <div className={`text-[10px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500 font-medium'}`}>{stats.emptySlots} Empty</div>
          </div>

          <div className={`p-2.5 px-3 rounded-xl border text-center transition ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/80 border-slate-200'}`}>
            <div className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{isKh ? 'បំពេញថ្ងៃនេះ' : 'Refills Today'}</div>
            <div className={`text-lg font-black font-mono leading-tight ${isDark ? 'text-purple-400' : 'text-purple-600'}`}>{stats.todayRefillCount}</div>
            <div className={`text-[10px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500 font-medium'}`}>verified ops</div>
          </div>

          <div className={`p-2.5 px-3 rounded-xl border text-center flex flex-col justify-center items-center transition ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/80 border-slate-200'}`}>
            <div className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{isKh ? 'ស្ថានភាព' : 'Status'}</div>
            <div className={`text-xs font-bold font-mono mt-1 flex items-center gap-1.5 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
              <span className={`w-2 h-2 rounded-full animate-pulse ${isDark ? 'bg-emerald-400' : 'bg-emerald-500'}`} />
              Live Sync
            </div>
          </div>
        </div>
      </header>

      {/* 2. MODERN FOUR-WAY WORKFLOW TABS */}
      <nav className="apr-mode-nav">
        <button
          type="button"
          onClick={() => setWorkflowMode('REFILL')}
          className={`apr-mode-btn ${workflowMode === 'REFILL' ? 'active-refill' : ''}`}
        >
          <span className="text-base">🔄</span>
          <span>{isKh ? '១. បំពេញស្តុក (Refill)' : '1. Refill Inventory (+)'}</span>
        </button>

        <button
          type="button"
          onClick={() => setWorkflowMode('DEDUCT')}
          className={`apr-mode-btn ${workflowMode === 'DEDUCT' ? 'active-deduct' : ''}`}
        >
          <span className="text-base">📤</span>
          <span>{isKh ? '២. កាត់ស្តុក / បញ្ចេញ (Deduct)' : '2. Deduct / Issue (-)'}</span>
        </button>

        <button
          type="button"
          onClick={() => setWorkflowMode('TRANSFER')}
          className={`apr-mode-btn ${workflowMode === 'TRANSFER' ? 'active-transfer' : ''}`}
        >
          <span className="text-base">🔁</span>
          <span>{isKh ? '៣. ផ្ទេរស្តុក (Transfer ⇄)' : '3. Transfer Stock (⇄)'}</span>
        </button>

        <button
          type="button"
          onClick={() => setWorkflowMode('ADD_PRODUCT')}
          className={`apr-mode-btn ${workflowMode === 'ADD_PRODUCT' ? 'active-add' : ''}`}
        >
          <span className="text-base">🏷️</span>
          <span>{isKh ? '៤. កំណត់ផលិតផល (Assign)' : '4. Assign Product'}</span>
        </button>

        <button
          type="button"
          onClick={() => setWorkflowMode('HISTORY')}
          className={`apr-mode-btn ${workflowMode === 'HISTORY' ? 'active-history' : ''}`}
        >
          <span className="text-base">📜</span>
          <span>{isKh ? '៥. ប្រវត្តិប្រតិបត្តិការ' : '5. Activity History'}</span>
          {refillHistory.length > 0 && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ml-1 ${
              workflowMode === 'HISTORY' ? 'bg-white/30 text-white' : 'bg-purple-500/20 text-purple-400'
            }`}>
              {refillHistory.length}
            </span>
          )}
        </button>
      </nav>

      {actionSuccess?.type === 'TRANSFER' && <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/60 p-4" onKeyDown={event => { if (event.key === 'Escape') setActionSuccess(null); }}>
        <div role="dialog" aria-modal="true" aria-labelledby="transfer-success-title" className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl ${isDark ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'}`}>
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-3xl text-emerald-500" aria-hidden="true">✓</div>
          <h2 id="transfer-success-title" className="text-xl font-bold">Transfer successful</h2>
          <p className="mt-2 text-sm">{actionSuccess.productCount} product{actionSuccess.productCount === 1 ? '' : 's'} moved from <strong>{actionSuccess.sourceCode}</strong> to <strong>{actionSuccess.destCode}</strong>.</p>
          <p className="mt-3 break-all rounded-lg bg-slate-500/10 p-3 font-mono text-xs">{actionSuccess.docCode}</p>
          <p className="mt-3 text-sm opacity-70">Stock quantities have been updated. The form is reset and ready for your next transfer.</p>
          <button type="button" autoFocus onClick={() => setActionSuccess(null)} className="mt-5 w-full rounded-xl bg-emerald-600 px-4 py-3 font-bold text-white">Done · New transfer</button>
        </div>
      </div>}
      {/* SUCCESS BANNER */}
      {actionSuccess && (
        <div className={`rounded-2xl border p-4 apr-fade-in shadow-md ${
          actionSuccess.type === 'TRANSFER'
            ? (isDark ? 'border-blue-500/40 bg-blue-500/10' : 'border-blue-300 bg-blue-50/90 text-blue-950')
            : actionSuccess.type === 'DEDUCT'
            ? (isDark ? 'border-rose-500/40 bg-rose-500/10' : 'border-rose-300 bg-rose-50/90 text-rose-950')
            : (isDark ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-emerald-300 bg-emerald-50/90 text-emerald-950')
        }`}>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${
                actionSuccess.type === 'TRANSFER'
                  ? (isDark ? 'bg-blue-500/20 text-blue-400' : 'bg-blue-100 text-blue-600')
                  : actionSuccess.type === 'DEDUCT'
                  ? (isDark ? 'bg-rose-500/20 text-rose-400' : 'bg-rose-100 text-rose-600')
                  : (isDark ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-600')
              }`}>
                {actionSuccess.type === 'TRANSFER' ? '⇄' : actionSuccess.type === 'DEDUCT' ? '📤' : '✓'}
              </span>
              <div>
                <h3 className={`text-sm sm:text-base font-black ${
                  actionSuccess.type === 'TRANSFER'
                    ? (isDark ? 'text-blue-400' : 'text-blue-700')
                    : actionSuccess.type === 'DEDUCT'
                    ? (isDark ? 'text-rose-400' : 'text-rose-700')
                    : (isDark ? 'text-emerald-400' : 'text-emerald-700')
                }`}>
                  {actionSuccess.type === 'TRANSFER'
                    ? (isKh ? 'ការផ្ទេរស្តុកតាមកូដទីតាំងបានជោគជ័យ!' : 'Stock Transfer Executed Successfully!')
                    : actionSuccess.type === 'REFILL'
                    ? (actionSuccess.isWarehouse
                      ? (isKh ? 'បានទទួលស្តុកចូលឃ្លាំងធំដោយជោគជ័យ!' : 'Warehouse Inbound Restock Confirmed!')
                      : actionSuccess.isStockRoom
                      ? (isKh ? 'បានទទួលស្តុកចូលឃ្លាំងស្តុកដោយជោគជ័យ!' : 'Stock Room Inbound Restock Confirmed!')
                      : (isKh ? 'បានបំពេញស្តុកលើធ្នើហាងដោយជោគជ័យ!' : 'Store Shelf Refilled Successfully!'))
                    : actionSuccess.type === 'DEDUCT'
                    ? (isKh ? 'បានកាត់ស្តុក / បញ្ចេញទំនិញពីទីតាំងដោយជោគជ័យ!' : 'Product Deducted & Issued Successfully!')
                    : (isKh ? 'បានដាក់ផលិតផលលើកូដទីតាំងដោយជោគជ័យ!' : 'Product Assigned to Location Slot Successfully!')}
                </h3>
                <p className={`text-xs mt-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  {actionSuccess.type === 'TRANSFER' ? (
                    <>
                      Transferred <strong className={isDark ? 'text-blue-400' : 'text-blue-700'}>+{actionSuccess.quantity} {actionSuccess.unit || 'units'}</strong> of <strong>{actionSuccess.productName}</strong> ({actionSuccess.productSku}) from <span className={`font-mono font-bold px-1.5 py-0.5 rounded border ${isDark ? 'text-amber-400 bg-amber-500/10 border-amber-500/20' : 'text-amber-700 bg-amber-50 border-amber-200'}`}>{actionSuccess.sourceCode} ({actionSuccess.fromArea})</span> ➔ into <span className={`font-mono font-bold px-1.5 py-0.5 rounded border ${isDark ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-emerald-700 bg-emerald-50 border-emerald-200'}`}>{actionSuccess.destCode} ({actionSuccess.toArea})</span>. {actionSuccess.docCode && <>Doc: <span className="font-mono">{actionSuccess.docCode}</span></>}
                    </>
                  ) : (
                    <>
                      <strong>{actionSuccess.productName}</strong> ({actionSuccess.productSku}) on location{' '}
                      <span className={`font-mono font-bold px-2 py-0.5 rounded border ${
                        isDark ? 'text-white bg-black/40 border-white/10' : 'text-slate-900 bg-white border-slate-300 shadow-xs'
                      }`}>
                        {actionSuccess.locationCode}
                      </span>{' '}
                      {actionSuccess.type === 'REFILL' && (
                        <>
                          with <strong>+{actionSuccess.quantity}</strong> units refilled (New Total On-Hand:{' '}
                          <strong className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>{actionSuccess.newTotal}</strong>).
                        </>
                      )}
                      {actionSuccess.type === 'DEDUCT' && (
                        <>
                          with <strong className="text-rose-600">-{actionSuccess.quantity}</strong> units deducted / issued (Remaining On-Hand:{' '}
                          <strong className={isDark ? 'text-white' : 'text-slate-900'}>{actionSuccess.newTotal}</strong>). Reason: <span className={`italic ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{actionSuccess.reason}</span>.
                        </>
                      )}
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  if (viewLocationProducts) viewLocationProducts(actionSuccess.locationCode);
                  if (setActiveTab) setActiveTab('locations');
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                  isDark
                    ? 'border-emerald-500/30 text-emerald-300 hover:text-white hover:bg-emerald-500/20'
                    : 'border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                🗺️ {isKh ? 'មើលលើផែនទីធ្នើ' : 'View in Planogram'}
              </button>
              <button
                type="button"
                onClick={() => setActionSuccess(null)}
                className="px-3 py-1.5 rounded-lg bg-[#77BC1F] text-white font-bold text-xs hover:brightness-105 transition shadow-sm"
              >
                + {isKh ? 'ធ្វើលើទីតាំងបន្ទាប់' : 'Process Another Slot'}
              </button>
              <button
                type="button"
                onClick={() => setActionSuccess(null)}
                className={`text-xs px-1.5 ${isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'}`}
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. STEP 1: SMART LOCATION SCANNER & FINDER (Only if in REFILL, DEDUCT, or ADD_PRODUCT mode) */}
      {workflowMode === 'DEDUCT' && (
        <section
          className={`rounded-2xl border p-4 sm:p-5 apr-card ${
            isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between mb-3.5 flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="apr-step-badge bg-[#77BC1F]/20 text-[#77BC1F]">📍</span>
              <div>
                <h2 className={`text-sm sm:text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {isKh ? 'ជ្រើសរើស ឬស្កែនកូដទីតាំង' : 'Select or Scan Location Slot'}
                </h2>
                <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isKh
                    ? 'ស្កែនបារកូដធ្នើ ឬវាយបញ្ចូលកូដទីតាំងដើម្បីបង្ហាញព័ត៌មាន និងផលិតផល'
                    : 'Scan physical barcode or search slot code to inspect placed items and supply routes.'}
                </p>
              </div>
            </div>

            {/* Area & Occupancy Quick Filter Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className={`flex items-center gap-1 p-1 rounded-xl border text-xs ${isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-100 border-slate-200'}`}>
                <button
                  type="button"
                  onClick={() => setLocAreaFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg font-bold text-xs transition ${
                    locAreaFilter === 'ALL' ? 'bg-[#77BC1F] text-white shadow-sm' : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setLocAreaFilter('STORE')}
                  className={`px-2.5 py-1 rounded-lg font-bold text-xs transition ${
                    locAreaFilter === 'STORE' ? 'bg-[#77BC1F] text-white shadow-sm' : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🏬 Store
                </button>
                <button
                  type="button"
                  onClick={() => setLocAreaFilter('STOCK_ROOM')}
                  className={`px-2.5 py-1 rounded-lg font-bold text-xs transition ${
                    locAreaFilter === 'STOCK_ROOM' ? 'bg-[#77BC1F] text-white shadow-sm' : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  📦 Stock Room
                </button>
                <button
                  type="button"
                  onClick={() => setLocAreaFilter('WAREHOUSE')}
                  className={`px-2.5 py-1 rounded-lg font-bold text-xs transition ${
                    locAreaFilter === 'WAREHOUSE' ? 'bg-amber-500 text-white shadow-sm' : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🏭 Warehouse
                </button>
              </div>

              <div className={`flex items-center gap-1 p-1 rounded-xl border text-xs ${isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-100 border-slate-200'}`}>
                <button
                  type="button"
                  onClick={() => setLocOccupancyFilter(locOccupancyFilter === 'OCCUPIED' ? 'ALL' : 'OCCUPIED')}
                  className={`px-2 py-1 rounded-lg font-bold text-[11px] transition ${
                    locOccupancyFilter === 'OCCUPIED' ? 'bg-sky-500 text-white' : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🟢 Placed
                </button>
                <button
                  type="button"
                  onClick={() => setLocOccupancyFilter(locOccupancyFilter === 'EMPTY' ? 'ALL' : 'EMPTY')}
                  className={`px-2 py-1 rounded-lg font-bold text-[11px] transition ${
                    locOccupancyFilter === 'EMPTY' ? 'bg-amber-500 text-white' : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ⚪ Empty
                </button>
              </div>
            </div>
          </div>

          {/* Location Search Bar & Camera Barcode Scanner trigger */}
          <div className="relative mb-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></span>
                <input
                  type="text"
                  value={locSearchText}
                  onFocus={() => setIsLocDropdownOpen(true)}
                  onChange={(e) => {
                    setLocSearchText(e.target.value);
                    setIsLocDropdownOpen(true);
                  }}
                  placeholder={
                    isKh
                      ? 'ស្កែន ឬវាយបញ្ចូលកូដទីតាំង (ឧ: BG01-GRC..., SR-A-01-01-01, WH-A-R1-L1-S1)...'
                      : 'Search location code, zone, rack, bay, shelf (e.g. BG01-GRC..., SR-A-01-01-01, WH-A-R1-L1-S1)...'
                  }
                  className={`w-full rounded-xl border pl-10 pr-9 py-2.5 text-sm font-mono transition focus:outline-none focus:ring-2 focus:ring-[#77BC1F] ${
                    isDark
                      ? 'bg-slate-950/80 border-slate-700/80 text-white placeholder-slate-500'
                      : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 shadow-xs'
                  }`}
                />
                {locSearchText && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocSearchText('');
                      setIsLocDropdownOpen(false);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-400 text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsScannerOpen(true)}
                className={`px-3.5 py-2.5 rounded-xl border transition font-black text-xs flex items-center gap-1.5 shrink-0 shadow-sm ${
                  isDark
                    ? 'border-[#77BC1F]/40 bg-[#77BC1F]/15 text-[#77BC1F] hover:bg-[#77BC1F] hover:text-white'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                }`}
                title="Scan Location Barcode using Device Camera"
              >
                📷 {isKh ? 'ស្កែនកូដ' : 'Scan Barcode'}
              </button>
            </div>

            {/* Autocomplete Dropdown */}
            {isLocDropdownOpen && (
              <div
                className={`absolute z-30 left-0 right-0 mt-2 max-h-72 overflow-y-auto rounded-2xl border shadow-2xl p-1.5 apr-scrollbar ${
                  isDark ? 'bg-slate-900/98 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                <div className={`px-3 py-1.5 text-[11px] font-bold flex items-center justify-between border-b ${
                  isDark ? 'text-slate-400 border-slate-700/60' : 'text-slate-500 border-slate-200'
                }`}>
                  <span>Matching Locations ({filteredLocations.length})</span>
                  <button
                    type="button"
                    onClick={() => setIsLocDropdownOpen(false)}
                    className="text-xs hover:text-rose-400"
                  >
                    ✕ Close
                  </button>
                </div>

                {filteredLocations.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    No location codes match your query. Try clearing filters or scanning a code.
                  </div>
                ) : (
                  filteredLocations.map((loc) => {
                    const code = loc.code || loc.fullCode;
                    const areaUpper = (loc.area || '').toUpperCase();
                    const isStock = areaUpper === 'STOCK_ROOM';
                    const isWh = areaUpper === 'WAREHOUSE';
                    const isOccupied = Boolean(loc.productId || loc.assignedProductSku);

                    return (
                      <div
                        key={loc.id || code}
                        onClick={() => handleSelectLocation(loc)}
                        className={`p-2.5 rounded-xl cursor-pointer transition flex items-center justify-between gap-3 border-b last:border-0 ${
                          isDark ? 'border-slate-800/40 hover:bg-slate-800/70' : 'border-slate-100 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-base shrink-0">{isWh ? '🏭' : isStock ? '📦' : '🏬'}</span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`font-mono font-bold text-sm ${isDark ? 'text-[#77BC1F]' : 'text-emerald-600'}`}>{code}</span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                  isWh
                                    ? (isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-800 border border-amber-200')
                                    : isStock
                                    ? (isDark ? 'bg-purple-500/20 text-purple-300' : 'bg-purple-100 text-purple-800 border border-purple-200')
                                    : (isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-800 border border-emerald-200')
                                }`}
                              >
                                {isWh ? 'Warehouse' : isStock ? 'Stock Room' : 'Store'}
                              </span>
                            </div>
                            <div className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              {isWh || isStock ? (
                                <>
                                  {loc.zoneName || loc.zone || 'Zone'} • Rack {loc.aisle || loc.round || '—'} • Level {String(loc.shelf || loc.bay || loc.block || 'R1').replace(/^G(\d+)/i, 'R$1').replace(/^LVL-?(\d+)/i, 'R$1')} • Slot {loc.cell || loc.position || '—'}
                                </>
                              ) : (
                                <>
                                  {loc.zoneName || loc.zone || 'Zone'} • {loc.aisle || loc.round || 'Aisle'} • {loc.shelf || loc.cell || 'Shelf'}
                                  {loc.categoryDesc && ` (${loc.categoryDesc})`}
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          {isOccupied ? (
                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                              isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-50 text-sky-700 border border-sky-200'
                            }`}>
                              Occupied
                            </span>
                          ) : (
                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                              isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}>
                              Empty
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* ACTIVE SELECTED LOCATION CARD */}
          {selectedLocation ? (
            <div
              className={`apr-insight-card border transition apr-fade-in ${
                isSelectedWarehouse
                  ? (isDark ? 'border-amber-500/40 bg-amber-500/5' : 'border-amber-200 bg-amber-50/70 shadow-xs')
                  : isSelectedStockRoom
                  ? (isDark ? 'border-purple-500/40 bg-purple-500/5 apr-glow-purple' : 'border-purple-200 bg-purple-50/70 shadow-xs')
                  : (isDark ? 'border-[#77BC1F]/40 bg-[#77BC1F]/5 apr-glow-green' : 'border-emerald-200 bg-emerald-50/50 shadow-xs')
              }`}
            >
              <div className={`flex items-start justify-between gap-3 flex-wrap pb-3 border-b ${
                isDark ? 'border-slate-700/40' : 'border-slate-200/80'
              }`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xl">{isSelectedWarehouse ? '🏭' : isSelectedStockRoom ? '📦' : '🏬'}</span>
                    <span className={`font-mono text-base sm:text-lg font-black tracking-wide px-2.5 py-0.5 rounded-lg border ${
                      isDark ? 'text-white bg-black/50 border-white/10' : 'text-slate-900 bg-white border-slate-300 shadow-xs'
                    }`}>
                      {selectedLocation.code || selectedLocation.fullCode}
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                        isSelectedWarehouse
                          ? (isDark ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-amber-100 text-amber-800 border border-amber-200')
                          : isSelectedStockRoom
                          ? (isDark ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40' : 'bg-purple-100 text-purple-800 border border-purple-200')
                          : (isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-emerald-100 text-emerald-800 border border-emerald-200')
                      }`}
                    >
                      {isSelectedWarehouse ? 'Warehouse Bulk Storage Rack' : isSelectedStockRoom ? 'Stock Room Reserve Rack' : 'Main Store Sales Shelf'}
                    </span>
                  </div>

                  {isSelectedWarehouse || isSelectedStockRoom ? (
                    <div className={`text-xs flex items-center gap-2 flex-wrap ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      <span><strong>Zone:</strong> {selectedLocation.zoneName || selectedLocation.zone || '—'}</span>
                      <span>•</span>
                      <span><strong>Rack:</strong> {selectedLocation.aisle || selectedLocation.round || '—'}</span>
                      <span>•</span>
                      <span><strong>Level:</strong> <span className={`font-mono font-bold ${isSelectedWarehouse ? (isDark ? 'text-amber-300' : 'text-amber-700') : (isDark ? 'text-purple-300' : 'text-purple-700')}`}>{String(selectedLocation.shelf || selectedLocation.bay || selectedLocation.block || 'R1').replace(/^G(\d+)/i, 'R$1').replace(/^LVL-?(\d+)/i, 'R$1')}</span></span>
                      <span>•</span>
                      <span><strong>Slot/Bin:</strong> {selectedLocation.cell || selectedLocation.position || '—'}</span>
                    </div>
                  ) : (
                    <div className={`text-xs flex items-center gap-2 flex-wrap ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      <span><strong>Zone:</strong> {selectedLocation.zoneName || selectedLocation.zone || '—'}</span>
                      <span>•</span>
                      <span><strong>Aisle:</strong> {selectedLocation.aisle || selectedLocation.round || '—'}</span>
                      <span>•</span>
                      <span><strong>Bay:</strong> {selectedLocation.bay || selectedLocation.block || '—'}</span>
                      <span>•</span>
                      <span><strong>Shelf:</strong> {selectedLocation.shelf || selectedLocation.cell || '—'}</span>
                      <span>•</span>
                      <span><strong>Pos:</strong> {selectedLocation.position || 'P01'}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedLocation(null)}
                    className={`px-2.5 py-1 rounded-lg border text-xs transition ${
                      isDark ? 'border-slate-700 text-slate-400 hover:text-rose-400' : 'border-slate-300 bg-white text-slate-600 hover:text-rose-600 hover:border-rose-300 shadow-xs'
                    }`}
                  >
                    ✕ Change Slot
                  </button>
                </div>
              </div>

              {/* Middle: Assigned Product & Linked Channel Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 my-3 pt-1">
                {/* Box A: Assigned Product Insight */}
                <div
                  className={`p-3 rounded-xl border ${
                    isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                  }`}
                >
                  <div className={`text-[11px] font-bold uppercase tracking-wider mb-2 flex items-center justify-between ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    <span>🏷️ {isKh ? 'ផលិតផលលើទីតាំងនេះ' : 'Assigned Product'}</span>
                    {selectedProduct ? (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        isDark ? 'bg-emerald-500/10 text-emerald-400' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>
                        🟢 Placed
                      </span>
                    ) : (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        isDark ? 'bg-amber-500/10 text-amber-400' : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        ⚪ Empty Slot
                      </span>
                    )}
                  </div>

                  {selectedProduct ? (
                    <div className="flex items-start gap-3">
                      <img
                        src={selectedProduct.imageUrl || PRESET_SAMPLE_IMAGES[0]}
                        alt=""
                        className={`w-12 h-12 rounded-xl object-cover shrink-0 border ${
                          isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-200'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className={`font-bold text-xs sm:text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {selectedProduct.name || selectedProduct.nameEn || selectedProduct.description}
                        </h4>
                        {selectedProduct.nameKh && (
                          <div className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{selectedProduct.nameKh}</div>
                        )}
                        <div className={`text-[11px] font-mono mt-1 flex items-center gap-2 flex-wrap ${
                          isDark ? 'text-slate-300' : 'text-slate-600'
                        }`}>
                          <span>SKU: <strong>{selectedProduct.code || selectedProduct.sku}</strong></span>
                          <span>Stock: <strong className={isDark ? 'text-emerald-400' : 'text-emerald-600'}>{selectedProduct.onHand || selectedProduct.stockQty || 0}</strong> {selectedProduct.uom || 'units'}</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 py-1.5 flex items-center justify-between flex-wrap gap-2">
                      <span>No product is placed on this slot yet.</span>
                      <button
                        type="button"
                        onClick={() => setWorkflowMode('ADD_PRODUCT')}
                        className={`text-xs font-bold hover:underline ${isDark ? 'text-sky-400' : 'text-sky-600'}`}
                      >
                        + Assign Product
                      </button>
                    </div>
                  )}
                </div>

                {/* Box B: Linked Reserve / Sales Shelf Channel */}
                <div
                  className={`p-3 rounded-xl border ${
                    isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                  }`}
                >
                  <div className={`text-[11px] font-bold uppercase tracking-wider mb-2 flex items-center justify-between ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    <span>
                      {isSelectedWarehouse
                        ? '📦 Linked Stock Room Rack'
                        : isSelectedStockRoom
                        ? '🏬 Linked Store Shelf'
                        : '📦 Linked Reserve Rack'}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        linkedDetails.isLinked
                          ? (isDark ? 'bg-purple-500/20 text-purple-300' : 'bg-purple-100 text-purple-800 border border-purple-200')
                          : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600 border border-slate-200')
                      }`}
                    >
                      {linkedDetails.isLinked ? '✓ Connected' : '⚪ Unlinked'}
                    </span>
                  </div>

                  {isSelectedStockRoom ? (
                    /* Stock Room viewing linked store sales shelves */
                    linkedDetails.linkedCodes.length > 0 ? (
                      <div className="space-y-1">
                        <div className={`text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          Supplies stock to customer sales shelf:
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {linkedDetails.linkedCodes.map((sc) => (
                            <span
                              key={sc}
                              className={`font-mono text-xs font-bold px-2 py-0.5 rounded-lg border ${
                                isDark ? 'bg-sky-500/20 text-sky-300 border-sky-500/30' : 'bg-sky-50 text-sky-800 border-sky-200'
                              }`}
                            >
                              🏬 {sc}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className={`text-xs py-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        This stock room bin is not linked to a store shelf yet. Link it in <strong>Assign Product</strong> mode.
                      </div>
                    )
                  ) : isSelectedWarehouse ? (
                    /* Warehouse viewing linked stock room reserve */
                    linkedDetails.linkedCodes.length > 0 ? (
                      <div className="space-y-1">
                        <div className={`text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          Feeds bulk inventory to stock room reserve rack:
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {linkedDetails.linkedCodes.map((src) => (
                            <span
                              key={src}
                              className={`font-mono text-xs font-bold px-2 py-0.5 rounded-lg border ${
                                isDark ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' : 'bg-purple-50 text-purple-800 border-purple-200'
                              }`}
                            >
                              📦 {src}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className={`text-xs py-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        This warehouse rack is not linked to a stock room bin yet. Link it in <strong>Assign Product</strong> mode.
                      </div>
                    )
                  ) : (
                    /* Main Store viewing linked stock room reserve */
                    linkedDetails.linkedCodes.length > 0 ? (
                      <div className="space-y-1">
                        <div className={`text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          Pick replenishment stock from reserve rack:
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {linkedDetails.linkedCodes.map((src) => (
                            <span
                              key={src}
                              className={`font-mono text-xs font-bold px-2 py-0.5 rounded-lg border ${
                                isDark ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' : 'bg-purple-50 text-purple-800 border-purple-200'
                              }`}
                            >
                              📦 {src}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className={`text-xs py-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        No stock room reserve rack is linked to this shelf yet.
                      </div>
                    )
                  )}
                </div>
              </div>

              {/* Bottom Quick Action Switchers on Active Card */}
              <div className={`flex items-center justify-between gap-2 pt-2.5 border-t flex-wrap ${
                isDark ? 'border-slate-700/40' : 'border-slate-200/80'
              }`}>
                <span className={`text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  Target: <strong className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{selectedLocation.code || selectedLocation.fullCode}</strong>
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWorkflowMode('REFILL')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      workflowMode === 'REFILL'
                        ? 'bg-[#77BC1F] text-white shadow-sm'
                        : isDark
                        ? 'bg-slate-800 text-slate-300 hover:text-white'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 shadow-xs'
                    }`}
                  >
                    🔄 {isKh ? 'បំពេញស្តុក' : 'Refill (+)'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setWorkflowMode('DEDUCT')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      workflowMode === 'DEDUCT'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : isDark
                        ? 'bg-slate-800 text-slate-300 hover:text-white'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 shadow-xs'
                    }`}
                  >
                    📤 {isKh ? 'កាត់ស្តុក / បញ្ចេញ' : 'Deduct / Issue (-)'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setWorkflowMode('TRANSFER')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      workflowMode === 'TRANSFER'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : isDark
                        ? 'bg-slate-800 text-slate-300 hover:text-white'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 shadow-xs'
                    }`}
                  >
                    🔁 {isKh ? 'ផ្ទេរស្តុក' : 'Transfer (⇄)'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setWorkflowMode('ADD_PRODUCT')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      workflowMode === 'ADD_PRODUCT'
                        ? 'bg-sky-600 text-white shadow-sm'
                        : isDark
                        ? 'bg-slate-800 text-slate-300 hover:text-white'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 shadow-xs'
                    }`}
                  >
                    🏷️ {isKh ? 'កំណត់ផលិតផល' : 'Assign Product'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Empty state when no slot selected yet */
            <div
              className={`p-5 rounded-2xl border border-dashed text-center ${
                isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
              }`}
            >
              <div className="text-xl mb-1">📍</div>
              <div className="font-bold text-xs sm:text-sm">
                {isKh ? 'មិនទាន់បានជ្រើសរើសកូដទីតាំងទេ' : 'No location slot selected yet'}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 max-w-sm mx-auto">
                Scan a shelf barcode or choose one of the quick suggestions below:
              </div>

              {/* Quick suggestions pills */}
              {suggestedSlots.length > 0 && (
                <div className="flex items-center justify-center gap-1.5 mt-3 flex-wrap">
                  {suggestedSlots.map((loc) => {
                    const code = loc.code || loc.fullCode;
                    const areaUpper = (loc.area || '').toUpperCase();
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleSelectLocation(loc)}
                        className={`text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg border transition ${
                          isDark
                            ? 'border-slate-700 bg-slate-800/80 text-slate-300 hover:border-[#77BC1F] hover:text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#77BC1F]'
                        }`}
                      >
                        {areaUpper === 'WAREHOUSE' ? '🏭 ' : areaUpper === 'STOCK_ROOM' ? '📦 ' : '🏬 '}
                        {code}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 4. WORKFLOW SECTION BASED ON SELECTED MODE */}
      {false && workflowMode === 'REFILL' && (
        /* =========================================================================
           MODE 1: REFILL WITH LOCATION CODE (FAST & TACTILE)
           ========================================================================= */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 apr-fade-in">
          
          {/* LEFT: SUPPLY ROUTE & PRODUCT SNAPSHOT */}
          <div className="lg:col-span-6 space-y-4">
            <div
              className={`rounded-2xl border p-4 sm:p-5 apr-card ${
                isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className={`apr-step-badge ${isSelectedWarehouse ? 'bg-amber-500/20 text-amber-400' : isSelectedStockRoom ? 'bg-purple-500/20 text-purple-400' : 'bg-[#77BC1F]/20 text-[#77BC1F]'}`}>
                    {isSelectedWarehouse ? '🏭' : isSelectedStockRoom ? '📦' : '🏬'}
                  </span>
                  <div>
                    <h2 className={`text-sm sm:text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {isSelectedWarehouse
                        ? (isKh ? 'ការទទួលស្តុកចូលឃ្លាំងធំ (Warehouse)' : 'Warehouse Inbound Receiving')
                        : isSelectedStockRoom
                        ? (isKh ? 'ការទទួលស្តុកចូលឃ្លាំង' : 'Stock Room Inbound Receiving')
                        : (isKh ? 'ការបំពេញស្តុកលើធ្នើហាង' : 'Store Shelf Replenishment')}
                    </h2>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {isSelectedWarehouse
                        ? 'Receive bulk inbound pallet/carton directly into warehouse storage rack'
                        : isSelectedStockRoom
                        ? 'Receive inbound pallet/carton directly into reserve bin'
                        : 'Transfer replenishment stock from reserve rack to customer shelf'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setWorkflowMode('DEDUCT')}
                  className="px-2.5 py-1 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs font-bold hover:bg-rose-500/20 transition flex items-center gap-1 shrink-0"
                >
                  <span>📤</span>
                  <span className="hidden sm:inline">{isKh ? 'កាត់ស្តុក / បញ្ចេញ (-)' : 'Deduct / Issue (-)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkflowMode('TRANSFER')}
                  className="px-2.5 py-1 rounded-lg border border-blue-500/40 bg-blue-500/10 text-blue-400 text-xs font-bold hover:bg-blue-500/20 transition flex items-center gap-1 shrink-0"
                >
                  <span>🔁</span>
                  <span className="hidden sm:inline">{isKh ? 'ផ្ទេរស្តុក (⇄)' : 'Transfer (⇄)'}</span>
                </button>
              </div>

              {/* Replenishment Route Flow graphic */}
              <div
                className={`p-3 rounded-xl border mb-4 ${
                  isSelectedWarehouse
                    ? (isDark ? 'border-amber-500/30 bg-amber-500/10' : 'border-amber-200 bg-amber-50/70 shadow-xs')
                    : isSelectedStockRoom
                    ? (isDark ? 'border-purple-500/30 bg-purple-500/10' : 'border-purple-200 bg-purple-50/70 shadow-xs')
                    : (isDark ? 'border-[#77BC1F]/30 bg-[#77BC1F]/10' : 'border-emerald-200 bg-emerald-50/70 shadow-xs')
                }`}
              >
                <div className={`text-[10px] font-bold uppercase tracking-wider mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Supply Route Flow
                </div>

                <div className="flex items-center gap-2 flex-wrap text-xs">
                  {isSelectedWarehouse ? (
                    <>
                      <div className={`p-2 rounded-lg border flex items-center gap-1.5 ${
                        isDark ? 'bg-slate-950/60 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800 shadow-xs'
                      }`}>
                        <span>🚚</span>
                        <span className="font-bold">Supplier / PO Delivery</span>
                      </div>
                      <span className="text-amber-500 font-bold">──▶</span>
                      <div className={`p-2 rounded-lg border flex items-center gap-1.5 ${
                        isDark ? 'bg-amber-950/60 border-amber-500/40 text-amber-200' : 'bg-amber-100 border-amber-300 text-amber-900 shadow-xs'
                      }`}>
                        <span>🏭</span>
                        <span className="font-mono font-black">
                          {selectedLocation?.code || selectedLocation?.fullCode || 'Select Warehouse Rack'}
                        </span>
                      </div>
                    </>
                  ) : isSelectedStockRoom ? (
                    <>
                      <div className={`p-2 rounded-lg border flex items-center gap-1.5 ${
                        isDark ? 'bg-slate-950/60 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800 shadow-xs'
                      }`}>
                        <span>🚚</span>
                        <span className="font-bold">Supplier / PO Delivery</span>
                      </div>
                      <span className="text-purple-500 font-bold">──▶</span>
                      <div className={`p-2 rounded-lg border flex items-center gap-1.5 ${
                        isDark ? 'bg-purple-950/60 border-purple-500/40 text-purple-200' : 'bg-purple-100 border-purple-300 text-purple-900 shadow-xs'
                      }`}>
                        <span>📦</span>
                        <span className="font-mono font-black">
                          {selectedLocation?.code || selectedLocation?.fullCode || 'Select Stock Room'}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className={`p-2 rounded-lg border flex items-center gap-1.5 ${
                        isDark ? 'bg-purple-950/60 border-purple-500/40 text-purple-200' : 'bg-purple-100 border-purple-300 text-purple-900 shadow-xs'
                      }`}>
                        <span>📦</span>
                        <span className="font-mono font-black">
                          {linkedDetails.primaryCode || 'Backroom Reserve'}
                        </span>
                      </div>
                      <span className="text-[#77BC1F] font-bold">──▶</span>
                      <div className={`p-2 rounded-lg border flex items-center gap-1.5 ${
                        isDark ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200' : 'bg-emerald-100 border-emerald-300 text-emerald-900 shadow-xs'
                      }`}>
                        <span>🏬</span>
                        <span className="font-mono font-black">
                          {selectedLocation?.code || selectedLocation?.fullCode || 'Select Store Shelf'}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Active Product Preview */}
              {selectedProduct ? (
                <div
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 flex-wrap ${
                    isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={selectedProduct.imageUrl || PRESET_SAMPLE_IMAGES[0]}
                      alt=""
                      className={`w-11 h-11 rounded-lg object-cover shrink-0 border ${
                        isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className={`font-bold text-xs sm:text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {selectedProduct.name || selectedProduct.nameEn || selectedProduct.description}
                      </div>
                      <div className={`text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        SKU: {selectedProduct.code || selectedProduct.sku}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className={`text-[10px] uppercase font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {isKh ? 'ស្តុកតាមទីតាំង' : 'Stock per Location'}
                    </div>
                    <div className={`text-base font-black font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                      {productLocationStock.totalQty || selectedProduct.onHand || selectedProduct.stockQty || 0} {selectedProduct.uom || 'units'}
                    </div>
                    <div className="flex items-center gap-1 mt-0.5 justify-end text-[10px] font-semibold flex-wrap">
                      <span className="rounded px-1.5 py-0.5 font-mono bg-emerald-500/15 text-emerald-500" title="Store Shelf">
                        {isKh ? 'ធ្នើ' : 'Shelf'}: {productLocationStock.shelfQty}
                      </span>
                      <span className="rounded px-1.5 py-0.5 font-mono bg-sky-500/15 text-sky-500" title="Stock Room">
                        {isKh ? 'ឃ្លាំង' : 'Room'}: {productLocationStock.stockRoomQty}
                      </span>
                      <span className="rounded px-1.5 py-0.5 font-mono bg-amber-500/15 text-amber-500" title="Warehouse">
                        {isKh ? 'ឃ្លាំងធំ' : 'WH'}: {productLocationStock.warehouseQty}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className={`p-3.5 rounded-xl border border-dashed text-center text-xs ${
                  isDark ? 'text-amber-400 bg-amber-500/5 border-amber-500/30' : 'text-amber-700 bg-amber-50 border-amber-300'
                }`}>
                  ⚠️ No product assigned to this slot yet. Switch to <strong>"Assign Product"</strong> to place an item first.
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: REFILL QUANTITY & EXECUTION CONTROLLER */}
          <div className="lg:col-span-6 space-y-4">
            <div
              className={`rounded-2xl border p-4 sm:p-5 apr-card ${
                isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center gap-2 mb-3.5">
                <span className="apr-step-badge bg-sky-500/20 text-sky-400">⚡</span>
                <div>
                  <h2 className={`text-sm sm:text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {isKh ? 'បរិមាណបំពេញស្តុក' : 'Refill Execution'}
                  </h2>
                  <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Adjust quantity to refill and review live stock forecast.
                  </p>
                </div>
              </div>

              {/* Quantity Stepper & Calculation */}
              <div className="space-y-3.5">
                <div>
                  <label className={`text-[11px] font-bold block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isSelectedInbound ? 'Inbound Units to Add *' : 'Shelf Units to Refill *'}
                  </label>
                  
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRefillQty((q) => Math.max(1, q - 1))}
                      className={`w-11 h-11 rounded-xl border font-bold text-xl apr-qty-btn flex items-center justify-center shrink-0 transition ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                          : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 active:bg-slate-300'
                      }`}
                    >
                      −
                    </button>
                    
                    <input
                      type="number"
                      min="1"
                      value={refillQty}
                      onChange={(e) => setRefillQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className={`flex-1 rounded-xl border py-2.5 text-center text-xl font-black font-mono ${
                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                      }`}
                    />

                    <button
                      type="button"
                      onClick={() => setRefillQty((q) => q + 1)}
                      className={`w-11 h-11 rounded-xl border font-bold text-xl apr-qty-btn flex items-center justify-center shrink-0 transition ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                          : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 active:bg-slate-300'
                      }`}
                    >
                      +
                    </button>
                  </div>

                  {/* Preset quick chips */}
                  <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                    {(isSelectedInbound ? [12, 24, 48, 100, 200, 500] : [6, 12, 24, 48, 100]).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRefillQty(n)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold font-mono transition ${
                          refillQty === n
                            ? 'border-[#77BC1F] bg-[#77BC1F]/20 text-[#77BC1F]'
                            : isDark
                            ? 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                            : 'border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        +{n}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Stock Calculation Preview */}
                {selectedProduct && (
                  <div className={`p-3 rounded-xl border flex flex-col gap-2 text-xs ${
                    isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className={isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}>
                        {isSelectedWarehouse
                          ? (isKh ? 'ទទួលចូលឃ្លាំងធំ:' : 'Inbound to Warehouse:')
                          : isSelectedStockRoom
                          ? (isKh ? 'ទទួលចូលឃ្លាំង:' : 'Inbound to Stock Room:')
                          : (isKh ? 'បំពេញធ្នើពីឃ្លាំង:' : 'Replenish Shelf from Room:')}
                      </span>
                      <div className="flex items-center gap-2 font-mono font-bold">
                        <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                          {isSelectedWarehouse
                            ? productLocationStock.warehouseQty
                            : isSelectedStockRoom
                            ? productLocationStock.stockRoomQty
                            : productLocationStock.shelfQty}
                        </span>
                        <span className="text-[#77BC1F]">+{refillQty}</span>
                        <span className={isDark ? 'text-slate-400' : 'text-slate-400'}>➔</span>
                        <span className={`text-sm font-black ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                          {(isSelectedWarehouse
                            ? productLocationStock.warehouseQty
                            : isSelectedStockRoom
                            ? productLocationStock.stockRoomQty
                            : productLocationStock.shelfQty) + Number(refillQty)} {selectedProduct.uom || 'units'}
                        </span>
                      </div>
                    </div>
                    {!isSelectedInbound && productLocationStock.stockRoomQty > 0 && (
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/50 dark:border-slate-800/60 font-mono">
                        <span className="text-slate-500 font-sans">{isKh ? 'ស្តុកឃ្លាំងដែលនៅសល់:' : 'Reserve Room Remaining:'}</span>
                        <span className={productLocationStock.stockRoomQty < refillQty ? 'text-rose-500 font-bold' : 'text-slate-400 font-semibold'}>
                          {productLocationStock.stockRoomQty} − {refillQty} = {Math.max(0, productLocationStock.stockRoomQty - refillQty)} units
                        </span>
                      </div>
                    )}
                    {!isSelectedInbound && productLocationStock.stockRoomQty < refillQty && productLocationStock.stockRoomQty > 0 && (
                      <div className="text-[11px] font-semibold text-amber-500 flex items-center gap-1">
                        <span>⚠️</span>
                        <span>{isKh ? `ឃ្លាំងបម្រុងមានតែ ${productLocationStock.stockRoomQty} ឯកតាប៉ុណ្ណោះ` : `Notice: Reserve stock only has ${productLocationStock.stockRoomQty} units available.`}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Photo Proof Upload for Refill (Cannot edit or remove once added) */}
                <div className={`p-3 rounded-xl border ${isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50'}`}>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className={`text-[11px] font-bold flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      <span>📸</span>
                      <span>{isKh ? 'រូបភាពបញ្ជាក់ការបំពេញស្តុក (Proof of Refill)' : 'Proof of Refill Picture'}</span>
                    </label>
                    {photoProof && (
                      <span className="text-[10px] font-bold text-amber-500 flex items-center gap-1">
                        <span>🔒</span>
                        <span>{isKh ? 'បានចាក់សោ (មិនអាចកែប្រែ)' : 'Locked (Cannot be changed)'}</span>
                      </span>
                    )}
                  </div>

                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    ref={fileInputRef}
                    className="hidden"
                    onChange={handlePhotoSelect}
                  />

                  {photoProof ? (
                    <div className={`flex items-center gap-3 p-2.5 rounded-xl border ${
                      isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-200 bg-white'
                    }`}>
                      <img
                        src={photoProof}
                        alt="Refill Proof"
                        className="h-14 w-14 rounded-lg object-cover border border-slate-700 cursor-pointer hover:opacity-90 transition shadow-sm shrink-0"
                        onClick={() => setPreviewPhotoUrl(photoProof)}
                        title="Click to view full image"
                      />
                      <div className="text-xs flex-1 min-w-0">
                        <span className="text-emerald-500 font-bold flex items-center gap-1">
                          <span>✓</span>
                          <span>{isKh ? 'រូបភាពបញ្ជាក់ត្រូវបានភ្ជាប់' : 'Photo Proof Attached'}</span>
                        </span>
                        <span className={`text-[10px] block mt-0.5 truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          {isKh ? '🔒 អាចបន្ថែមតែម្ដងគត់ និងមិនអាចកែប្រែបន្ទាប់ពីផ្ទុកឡើង' : '🔒 Added once — cannot be edited or replaced after upload'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewPhotoUrl(photoProof)}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-bold text-sky-400 hover:bg-sky-500/10 border-sky-500/30 transition shrink-0"
                      >
                        {isKh ? 'មើលរូប' : 'View'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={`w-full py-2.5 px-3 rounded-xl border border-dashed flex items-center justify-center gap-2 text-xs font-bold transition shadow-xs ${
                        isDark
                          ? 'border-emerald-500/40 bg-emerald-500/5 text-emerald-300 hover:bg-emerald-500/15 hover:border-emerald-500/60'
                          : 'border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 hover:border-emerald-500'
                      }`}
                    >
                      <span className="text-sm">📷</span>
                      <span>{isKh ? 'ថតរូបភាព ឬបន្ថែមរូបភាពបញ្ជាក់ការបំពេញស្តុក' : 'Add / Take Refill Proof Picture'}</span>
                    </button>
                  )}
                </div>

                {/* Collapsible Advanced Audit & Batch Details */}
                <div className={`border rounded-xl overflow-hidden ${isDark ? 'border-slate-700/50' : 'border-slate-200'}`}>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedRefill(!showAdvancedRefill)}
                    className={`w-full p-2.5 px-3 flex items-center justify-between text-xs font-bold transition ${
                      isDark ? 'text-slate-300 bg-slate-950/30 hover:bg-slate-950/50' : 'text-slate-700 bg-slate-50 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <span>📋</span>
                      <span>Audit & Batch Details {photoProof ? '📸 (Photo Added)' : '(Optional)'}</span>
                    </span>
                    <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{showAdvancedRefill ? '▲ Hide' : '▼ Expand'}</span>
                  </button>

                  {showAdvancedRefill && (
                    <div className={`p-3 space-y-3 border-t apr-fade-in ${
                      isDark ? 'bg-slate-950/20 border-slate-800' : 'bg-slate-50/50 border-slate-200'
                    }`}>
                      {isSelectedInbound && (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>PO / Delivery #</label>
                            <input
                              type="text"
                              value={poNumber}
                              onChange={(e) => setPoNumber(e.target.value)}
                              className={`w-full rounded-lg border p-1.5 text-xs font-mono ${
                                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                              }`}
                            />
                          </div>
                          <div>
                            <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Supplier</label>
                            <input
                              type="text"
                              value={supplierName}
                              onChange={(e) => setSupplierName(e.target.value)}
                              placeholder="Vendor Name"
                              className={`w-full rounded-lg border p-1.5 text-xs ${
                                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                              }`}
                            />
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Batch / Lot #</label>
                          <input
                            type="text"
                            value={batchLot}
                            onChange={(e) => setBatchLot(e.target.value)}
                            className={`w-full rounded-lg border p-1.5 text-xs font-mono ${
                              isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                            }`}
                          />
                        </div>
                        <div>
                          <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Expiry Date</label>
                          <input
                            type="date"
                            value={expiryDate}
                            onChange={(e) => setExpiryDate(e.target.value)}
                            className={`w-full rounded-lg border p-1.5 text-xs ${
                              isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                            }`}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Remarks / Audit Note</label>
                        <input
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="e.g. Verified FIFO, physical count matched."
                          className={`w-full rounded-lg border p-1.5 text-xs ${
                            isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                          }`}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* CONFIRM BUTTON */}
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={isSubmitting || !selectedLocation || !selectedProduct}
                    onClick={handleConfirmRefill}
                    style={{ backgroundColor: isSelectedWarehouse ? '#f59e0b' : isSelectedStockRoom ? PURPLE : GREEN }}
                    className="w-full py-3 px-4 rounded-xl text-white font-black text-sm tracking-wide shadow-lg hover:opacity-95 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none transition flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="spinner" />
                        <span>Processing Refill...</span>
                      </>
                    ) : (
                      <>
                        <span>✓</span>
                        <span>
                          {isSelectedWarehouse
                            ? (isKh ? `បញ្ជាក់ការទទួលស្តុកចូលឃ្លាំងធំ (+${refillQty})` : `Confirm Warehouse Inbound (+${refillQty} Units)`)
                            : isSelectedStockRoom
                            ? (isKh ? `បញ្ជាក់ការទទួលស្តុកចូល (+${refillQty})` : `Confirm Stock Inbound (+${refillQty} Units)`)
                            : (isKh ? `បញ្ជាក់ការបំពេញស្តុកលើធ្នើ (+${refillQty})` : `Confirm Shelf Refill (+${refillQty} Units)`)}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {workflowMode === 'DEDUCT' && (
        /* =========================================================================
           MODE: DEDUCT / ISSUE PRODUCTS FROM LOCATION CODE
           ========================================================================= */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 apr-fade-in">
          {/* LEFT: CURRENT LOCATION & PRODUCT TO DEDUCT */}
          <div className="lg:col-span-6 space-y-4">
            <div
              className={`rounded-2xl border p-4 sm:p-5 apr-card ${
                isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="apr-step-badge bg-rose-500/20 text-rose-400">
                    📤
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-rose-400">
                      {isKh ? 'ការកាត់ស្តុក / បញ្ចេញទំនិញពីទីតាំង' : 'Deduct & Issue Products'}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      {isKh
                        ? 'ដកហូតទំនិញចេញពីធ្នើ ឬកាត់បន្ថយស្តុកតាមកូដទីតាំងជាក់ស្តែង'
                        : 'Issue stock out from this slot for sales, transfer, damage, or orders'}
                    </p>
                  </div>
                </div>

                {/* Quick Toggles */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setWorkflowMode('TRANSFER')}
                    className="px-2.5 py-1 rounded-lg border border-blue-500/40 bg-blue-500/10 text-blue-400 text-xs font-bold hover:bg-blue-500/20 transition flex items-center gap-1"
                  >
                    <span>🔁</span>
                    <span className="hidden sm:inline">{isKh ? 'ផ្ទេរស្តុក (⇄)' : 'Transfer (⇄)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkflowMode('REFILL')}
                    className="px-2.5 py-1 rounded-lg border border-[#77BC1F]/40 bg-[#77BC1F]/10 text-[#77BC1F] text-xs font-bold hover:bg-[#77BC1F]/20 transition flex items-center gap-1"
                  >
                    <span>🔄</span>
                    <span className="hidden sm:inline">{isKh ? 'ប្តូរទៅបំពេញ (+)' : 'Switch to Refill (+)'}</span>
                  </button>
                </div>
              </div>

              {/* Deduction Route Flow graphic */}
              <div className={`p-3 rounded-xl border mb-4 ${
                isDark ? 'border-rose-500/30 bg-rose-500/10' : 'border-rose-200 bg-rose-50/70 shadow-xs'
              }`}>
                <div className={`text-[10px] font-bold uppercase tracking-wider mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Issue / Deduction Route
                </div>

                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <div className={`p-2 rounded-lg border flex items-center gap-1.5 ${
                    isDark ? 'bg-slate-950/60 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800 shadow-xs'
                  }`}>
                    <span>{isSelectedWarehouse ? '🏭' : isSelectedStockRoom ? '📦' : '📍'}</span>
                    <span className="font-mono font-bold">
                      {selectedLocation?.code || selectedLocation?.fullCode || 'Select Location'}
                    </span>
                  </div>
                  <span className="text-rose-500 font-bold">──▶</span>
                  <div className={`p-2 rounded-lg border flex items-center gap-1.5 ${
                    isDark ? 'bg-rose-950/60 border-rose-500/40 text-rose-200' : 'bg-rose-100 border-rose-300 text-rose-900 shadow-xs'
                  }`}>
                    <span>📤</span>
                    <span className="font-bold">
                      {deductDestination || DEDUCT_REASONS.find((r) => r.id === deductReason)?.labelEn || 'Issued Out'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Active Product Placed on Slot */}
              {selectedProduct ? (
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={selectedProduct.imageUrl || PRESET_SAMPLE_IMAGES[0]}
                        alt=""
                        className={`w-14 h-14 rounded-xl object-cover shrink-0 border ${
                          isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className={`font-bold text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {selectedProduct.name || selectedProduct.nameEn || selectedProduct.description}
                        </div>
                        <div className={`text-xs font-mono mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          SKU: {selectedProduct.code || selectedProduct.sku}
                        </div>
                        <div className="text-[10px] text-sky-500 font-bold mt-0.5">
                          {selectedProduct.category || 'Grocery'} · UOM: {selectedProduct.uom || 'pcs'}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className={`text-[10px] uppercase font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {isKh ? 'ស្តុកតាមទីតាំង' : 'Stock per Location'}
                      </div>
                      <div className={`text-xl font-black font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                        {productLocationStock.totalQty || selectedProduct.onHand || selectedProduct.stockQty || 0} {selectedProduct.uom || 'units'}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5 justify-end text-[10px] font-semibold flex-wrap">
                        <span className="rounded px-1.5 py-0.5 font-mono bg-emerald-500/15 text-emerald-500" title="Store Shelf">
                          {isKh ? 'ធ្នើ' : 'Shelf'}: {productLocationStock.shelfQty}
                        </span>
                        <span className="rounded px-1.5 py-0.5 font-mono bg-sky-500/15 text-sky-500" title="Stock Room">
                          {isKh ? 'ឃ្លាំង' : 'Room'}: {productLocationStock.stockRoomQty}
                        </span>
                        <span className="rounded px-1.5 py-0.5 font-mono bg-amber-500/15 text-amber-500" title="Warehouse">
                          {isKh ? 'ឃ្លាំងធំ' : 'WH'}: {productLocationStock.warehouseQty}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Min Alert: {selectedProduct.minAlert || 5} units
                      </div>
                    </div>
                  </div>

                  {/* Live Remaining Forecast Card */}
                  <div className={`p-3 rounded-xl border flex items-center justify-between flex-wrap gap-2 text-xs font-mono ${
                    isDark ? 'bg-black/40 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                  }`}>
                    <div>
                      <span className={`block text-[10px] font-sans font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>BEFORE</span>
                      <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{selectedProduct.onHand || selectedProduct.stockQty || 0}</strong>
                    </div>
                    <span className="text-rose-500 font-bold font-sans">➔</span>
                    <div>
                      <span className="text-rose-500 block text-[10px] font-sans font-bold">DEDUCTING</span>
                      <strong className="text-rose-500">-{deductQty}</strong>
                    </div>
                    <span className={`font-bold font-sans ${isDark ? 'text-slate-400' : 'text-slate-400'}`}>➔</span>
                    <div>
                      <span className={`block text-[10px] font-sans font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>AFTER ISSUE</span>
                      <strong className={
                        (parseInt(selectedProduct.onHand || selectedProduct.stockQty || 0, 10) - deductQty) <= 0
                          ? 'text-rose-500 font-bold'
                          : (parseInt(selectedProduct.onHand || selectedProduct.stockQty || 0, 10) - deductQty) <= (selectedProduct.minAlert || 5)
                          ? 'text-amber-500 font-bold'
                          : (isDark ? 'text-emerald-400 font-bold' : 'text-emerald-600 font-bold')
                      }>
                        {Math.max(0, parseInt(selectedProduct.onHand || selectedProduct.stockQty || 0, 10) - deductQty)} {selectedProduct.uom || 'units'}
                      </strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div className={`p-4 rounded-xl border border-dashed text-center text-xs ${
                  isDark ? 'text-amber-400 bg-amber-500/5 border-amber-500/30' : 'text-amber-700 bg-amber-50 border-amber-300'
                }`}>
                  ⚠️ No product assigned to this slot yet. Cannot issue or deduct items.
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: DEDUCTION QUANTITY & EXECUTION CONTROLLER */}
          <div className="lg:col-span-6 space-y-4">
            <div
              className={`rounded-2xl border p-4 sm:p-5 apr-card ${
                isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center gap-2 mb-3.5">
                <span className="apr-step-badge bg-rose-500/20 text-rose-400">📋</span>
                <div>
                  <h2 className={`text-sm sm:text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {isKh ? 'កំណត់បរិមាណ និងមូលហេតុនៃការកាត់ស្តុក' : 'Deduction & Issue Parameters'}
                  </h2>
                  <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Specify quantity to issue, operational reason, and optional photo proof.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {/* Quantity Stepper */}
                <div>
                  <label className={`text-[11px] font-bold block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isKh ? 'បរិមាណកាត់ចេញ / បញ្ចេញ (Units to Deduct) *' : 'Units to Deduct / Issue *'}
                  </label>
                  
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDeductQty((q) => Math.max(1, q - 1))}
                      className={`w-11 h-11 rounded-xl border font-bold text-xl apr-qty-btn flex items-center justify-center shrink-0 transition ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                          : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 active:bg-slate-300'
                      }`}
                    >
                      −
                    </button>
                    
                    <input
                      type="number"
                      min="1"
                      value={deductQty}
                      onChange={(e) => setDeductQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className={`flex-1 rounded-xl border py-2.5 text-center text-xl font-black font-mono ${
                        isDark ? 'bg-slate-950 border-slate-700 text-rose-400' : 'bg-slate-50 border-slate-300 text-rose-600'
                      }`}
                    />

                    <button
                      type="button"
                      onClick={() => setDeductQty((q) => q + 1)}
                      className={`w-11 h-11 rounded-xl border font-bold text-xl apr-qty-btn flex items-center justify-center shrink-0 transition ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                          : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 active:bg-slate-300'
                      }`}
                    >
                      +
                    </button>
                  </div>

                  {/* Quick Deduction Presets */}
                  <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                    {[1, 2, 6, 12, 24].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setDeductQty(n)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border transition ${
                          deductQty === n
                            ? 'bg-rose-500 text-white border-rose-500 shadow-sm'
                            : isDark
                            ? 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-rose-400'
                            : 'border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        -{n}
                      </button>
                    ))}
                    {selectedProduct && (
                      <button
                        type="button"
                        onClick={() => setDeductQty(parseInt(selectedProduct.onHand || selectedProduct.stockQty || 1, 10))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border transition ${
                          isDark
                            ? 'border-rose-500/40 text-rose-300 hover:bg-rose-500/20'
                            : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                        }`}
                      >
                        Deduct All ({selectedProduct.onHand || selectedProduct.stockQty || 0})
                      </button>
                    )}
                  </div>
                </div>

                {/* Deduction Reason */}
                <div>
                  <label className={`text-[11px] font-bold block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isKh ? 'មូលហេតុនៃការកាត់ស្តុក / បញ្ចេញ (Reason) *' : 'Reason for Issue / Deduction *'}
                  </label>
                  <select
                    value={deductReason}
                    onChange={(e) => setDeductReason(e.target.value)}
                    className={`w-full rounded-xl border p-2.5 text-xs font-semibold ${
                      isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  >
                    {DEDUCT_REASONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.icon} {isKh ? r.labelKh : r.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Destination / Department */}
                <div>
                  <label className={`text-[11px] font-bold block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isKh ? 'គោលដៅបញ្ជូន / អ្នកទទួល (Destination / Department)' : 'Target Destination / Department (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={deductDestination}
                    onChange={(e) => setDeductDestination(e.target.value)}
                    placeholder={isKh ? 'ឧទាហរណ៍៖ ធ្នើលក់ Chiller A, ធុងកាកសំណល់, ការកុម្ម៉ង់ #12...' : 'e.g. Sales Floor Chiller A1, Scrap Disposal, Order #48...'}
                    className={`w-full rounded-xl border p-2.5 text-xs ${
                      isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  />
                </div>

                {/* Photo Proof Upload for Deduct (Cannot edit or remove once added) */}
                <div className={`p-3 rounded-xl border ${isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50'}`}>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className={`text-[11px] font-bold flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      <span>📸</span>
                      <span>{isKh ? 'រូបភាពបញ្ជាក់ការកាត់ស្តុក (Proof of Deduct / Issue)' : 'Proof of Deduction Picture'}</span>
                    </label>
                    {deductPhotoProof && (
                      <span className="text-[10px] font-bold text-amber-500 flex items-center gap-1">
                        <span>🔒</span>
                        <span>{isKh ? 'បានចាក់សោ (មិនអាចកែប្រែ)' : 'Locked (Cannot be changed)'}</span>
                      </span>
                    )}
                  </div>

                  <input
                    type="file"
                    ref={deductFileInputRef}
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={async (e) => {
                      if (deductPhotoProof) return;
                      const file = e.target.files?.[0];
                      if (e.target) e.target.value = '';
                      if (file) {
                        const compressed = await compressProofImage(file);
                        if (compressed) {
                          setDeductPhotoProof(compressed);
                        }
                      }
                    }}
                  />

                  {deductPhotoProof ? (
                    <div className={`flex items-center gap-3 p-2.5 rounded-xl border ${
                      isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-200 bg-white'
                    }`}>
                      <img
                        src={deductPhotoProof}
                        alt="Deduction Proof"
                        className="h-14 w-14 rounded-lg object-cover border border-slate-700 cursor-pointer hover:opacity-90 transition shadow-sm shrink-0"
                        onClick={() => setPreviewPhotoUrl(deductPhotoProof)}
                        title="Click to view full image"
                      />
                      <div className="text-xs flex-1 min-w-0">
                        <span className="text-emerald-500 font-bold flex items-center gap-1">
                          <span>✓</span>
                          <span>{isKh ? 'រូបភាពបញ្ជាក់ត្រូវបានភ្ជាប់' : 'Photo Evidence Attached'}</span>
                        </span>
                        <span className={`text-[10px] block mt-0.5 truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          {isKh ? '🔒 អាចបន្ថែមតែម្ដងគត់ និងមិនអាចកែប្រែបន្ទាប់ពីផ្ទុកឡើង' : '🔒 Added once — cannot be edited or replaced after upload'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewPhotoUrl(deductPhotoProof)}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-bold text-sky-400 hover:bg-sky-500/10 border-sky-500/30 transition shrink-0"
                      >
                        {isKh ? 'មើលរូប' : 'View'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => deductFileInputRef.current?.click()}
                      className={`w-full py-2.5 px-3 rounded-xl border border-dashed flex items-center justify-center gap-2 text-xs font-bold transition shadow-xs ${
                        isDark
                          ? 'border-rose-500/40 bg-rose-500/5 text-rose-300 hover:bg-rose-500/15 hover:border-rose-500/60'
                          : 'border-rose-400 bg-rose-50 text-rose-800 hover:bg-rose-100 hover:border-rose-500'
                      }`}
                    >
                      <span className="text-sm">📷</span>
                      <span>{isKh ? 'ថតរូបភាព ឬបន្ថែមរូបភាពបញ្ជាក់ការកាត់ស្តុក' : 'Add / Take Deduction Proof Picture'}</span>
                    </button>
                  )}
                </div>

                {/* Remarks & Notes */}
                <div>
                  <label className={`text-[11px] font-bold block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isKh ? 'កំណត់សម្គាល់បន្ថែម (Audit Remarks)' : 'Audit Notes & Remarks (Optional)'}
                  </label>
                  <textarea
                    rows={2}
                    value={deductNotes}
                    onChange={(e) => setDeductNotes(e.target.value)}
                    placeholder="Enter write-off details, supervisor approval note, or invoice number..."
                    className={`w-full rounded-xl border p-2.5 text-xs resize-none ${
                      isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  />
                </div>

                {/* Confirm Deduction Button */}
                <button
                  type="button"
                  disabled={isSubmitting || !selectedLocation || !selectedProduct}
                  onClick={handleOpenDeductConfirm}
                  className={`w-full py-3.5 rounded-xl font-black text-sm text-white transition shadow-lg flex items-center justify-center gap-2 ${
                    isSubmitting || !selectedLocation || !selectedProduct
                      ? 'bg-slate-700 opacity-60 cursor-not-allowed'
                      : 'bg-gradient-to-r from-rose-600 to-rose-700 hover:brightness-110 active:scale-[0.98]'
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <span className="spinner" />
                      <span>Processing Deduction...</span>
                    </>
                  ) : (
                    <>
                      <span>📤</span>
                      <span>
                        {isKh
                          ? `បញ្ជាក់ការកាត់ស្តុក (-${deductQty} ${selectedProduct?.uom || 'Units'})`
                          : `Confirm Deduction & Issue (-${deductQty} ${selectedProduct?.uom || 'Units'})`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
         MODE 3: STOCK TRANSFER (WAREHOUSE ➔ STOCK ROOM ➔ MAIN STORE BY LOCATION CODE)
         ========================================================================= */}
      {['TRANSFER', 'ADD_PRODUCT', 'REFILL'].includes(workflowMode) && (
        <TransferLocationSection
          key={`${workflowMode}-${transferFormVersion}`}
          assignmentMode={workflowMode === 'ADD_PRODUCT'}
          locations={locations}
          products={products}
          selectedLocation={selectedLocation}
          selectedProduct={selectedProduct}
          onSelectLocation={setSelectedLocation}
          onSelectProduct={setSelectedProduct}
          onTransferSuccess={(res) => {
            setActionSuccess({
              type: 'TRANSFER',
              productName: res.productName,
              productSku: res.productSku,
              quantity: res.quantity,
              unit: res.unit,
              sourceCode: res.sourceCode,
              destCode: res.destCode,
              fromArea: res.fromArea,
              toArea: res.toArea,
              docCode: res.docCode,
              locationCode: res.destCode,
              productCount: res.lines?.length || 1,
            });
            setSelectedLocation(null);
            setSelectedProduct(null);
            setTransferFormVersion(version => version + 1);
            loadData();
          }}
          lang={lang}
          isDark={isDark}
          user={user}
          isKh={isKh}
        />
      )}

      {false && workflowMode === 'ADD_PRODUCT' && (
        /* =========================================================================
           MODE 2: ASSIGN PRODUCT TO LOCATION CODE
           ========================================================================= */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 apr-fade-in">
          
          {/* LEFT: SELECT EXISTING OR CREATE NEW */}
          <div className="lg:col-span-7 space-y-4">
            <div
              className={`rounded-2xl border p-4 sm:p-5 apr-card ${
                isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-3.5 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="apr-step-badge bg-sky-500/20 text-sky-400">📦</span>
                  <div>
                    <h2 className="text-sm sm:text-base font-black">
                      {isKh ? 'ជ្រើសរើស ឬបង្កើតផលិតផល' : 'Select Product for this Location'}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Pick existing SKU from catalog or create a new product inline
                    </p>
                  </div>
                </div>

                {/* Sub-mode Switcher */}
                <div className={`flex items-center gap-1 p-1 rounded-xl border text-xs ${
                  isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}>
                  <button
                    type="button"
                    onClick={() => setProductMode('EXISTING')}
                    className={`px-2.5 py-1 rounded-lg font-bold text-xs transition ${
                      productMode === 'EXISTING'
                        ? 'bg-sky-500 text-white shadow-sm'
                        : isDark
                        ? 'text-slate-400 hover:text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    📦 Catalog
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductMode('NEW')}
                    className={`px-2.5 py-1 rounded-lg font-bold text-xs transition ${
                      productMode === 'NEW'
                        ? 'bg-[#77BC1F] text-white shadow-sm'
                        : isDark
                        ? 'text-slate-400 hover:text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ➕ Create New
                  </button>
                </div>
              </div>

              {productMode === 'EXISTING' ? (
                /* OPTION A: SEARCH CATALOG */
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></span>
                      <input
                        type="text"
                        value={prodSearchText}
                        onChange={(e) => setProdSearchText(e.target.value)}
                        placeholder="Search SKU, name, barcode, category..."
                        className={`w-full rounded-xl border pl-10 pr-4 py-2.5 text-xs sm:text-sm transition focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                          isDark
                            ? 'bg-slate-950/80 border-slate-700/80 text-white placeholder-slate-500'
                            : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                        }`}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsProdSearchModalOpen(true)}
                      className="px-4 py-2.5 rounded-xl border border-sky-500/50 bg-gradient-to-r from-sky-500/15 to-blue-500/10 text-sky-400 hover:from-sky-500 hover:to-blue-600 hover:text-white transition font-bold text-xs shrink-0 flex items-center gap-2 shadow-sm active:scale-95 cursor-pointer"
                      title="Open full product catalog search and advanced filter"
                    >
                      <span className="text-sm">🗂️</span>
                      <span>Browse All</span>
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-sky-500/20 text-sky-300">
                        {products.length}
                      </span>
                    </button>
                  </div>

                  {/* Autocomplete list */}
                  {prodSearchText.trim() && (
                    <div className={`max-h-56 overflow-y-auto rounded-xl border p-1.5 space-y-1 apr-scrollbar ${
                      isDark ? 'border-slate-800 bg-slate-950/80 text-slate-200' : 'border-slate-200 bg-white shadow-lg text-slate-800'
                    }`}>
                      {filteredProducts.length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-400">No products found.</div>
                      ) : (
                        filteredProducts.map((p) => {
                          const isSelected = assignProductsList.some((x) => productKey(x) === productKey(p));
                          return (
                            <div
                              key={p.id || p.code}
                              onClick={() => {
                                addProductToAssignList(p);
                                setProdSearchText('');
                              }}
                              className={`p-2 rounded-lg cursor-pointer transition flex items-center justify-between gap-3 ${
                                isSelected
                                  ? 'bg-sky-500/20 border border-sky-500/50 text-white'
                                  : isDark
                                  ? 'hover:bg-slate-800/60'
                                  : 'hover:bg-slate-100'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <img
                                  src={p.imageUrl || PRESET_SAMPLE_IMAGES[0]}
                                  alt=""
                                  className={`w-8 h-8 rounded-lg object-cover shrink-0 ${
                                    isDark ? 'bg-slate-800' : 'bg-slate-100 border border-slate-200'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <div className={`font-bold text-xs truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                    {p.name || p.nameEn || p.description}
                                  </div>
                                  <div className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                    SKU: {p.code || p.sku}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="font-bold text-xs text-[#77BC1F]">
                                  ${Number(p.basePrice || p.price || 0).toFixed(2)}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* Selected Products List (multiple products per location code) */}
                  {assignProductsList.length > 0 ? (
                    <div className="space-y-2 apr-fade-in">
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          {isKh ? `ផលិតផលដែលបានជ្រើស (${assignProductsList.length})` : `Products to place (${assignProductsList.length})`}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setIsProdSearchModalOpen(true)}
                            className="text-[11px] font-bold text-sky-400 hover:underline"
                          >
                            ➕ {isKh ? 'បន្ថែមទៀត' : 'Add more'}
                          </button>
                          {assignProductsList.length > 1 && (
                            <button
                              type="button"
                              onClick={() => { setSelectedProducts([]); setSelectedProduct(null); }}
                              className="text-[11px] font-bold text-rose-400 hover:underline"
                            >
                              {isKh ? 'សម្អាតទាំងអស់' : 'Clear all'}
                            </button>
                          )}
                        </div>
                      </div>
                      {assignProductsList.map((sp) => (
                        <div
                          key={productKey(sp)}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                            isDark ? 'border-sky-500/40 bg-sky-500/5' : 'border-sky-200 bg-sky-50 shadow-xs'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={sp.imageUrl || PRESET_SAMPLE_IMAGES[0]}
                              alt=""
                              className={`w-11 h-11 rounded-xl object-cover shrink-0 border ${
                                isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <h4 className={`font-bold text-xs sm:text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                  {sp.name || sp.nameEn || sp.description}
                                </h4>
                                <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold uppercase shrink-0 ${
                                  isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-100 text-sky-800 border border-sky-200'
                                }`}>
                                  {sp.category || 'Grocery'}
                                </span>
                              </div>
                              {sp.nameKh && (
                                <div className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{sp.nameKh}</div>
                              )}
                              <div className={`text-[11px] font-mono mt-0.5 flex items-center gap-2 flex-wrap ${
                                isDark ? 'text-slate-300' : 'text-slate-600'
                              }`}>
                                <span>SKU: {sp.code || sp.sku}</span>
                                <span>Stock: <strong>{sp.onHand || sp.stockQty || 0}</strong> {sp.uom || 'pcs'}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-sm font-black text-[#77BC1F]">
                              ${Number(sp.basePrice || sp.price || 0).toFixed(2)}
                            </div>
                            <button
                              type="button"
                              onClick={() => removeProductFromAssignList(sp)}
                              className="h-7 w-7 rounded-lg flex items-center justify-center text-xs font-bold text-rose-400 hover:bg-rose-500/15 transition"
                              title={isKh ? 'ដកចេញ' : 'Remove'}
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div
                      onClick={() => setIsProdSearchModalOpen(true)}
                      className={`p-5 rounded-2xl border-2 border-dashed text-center transition cursor-pointer group ${
                        isDark
                          ? 'border-slate-800 bg-slate-950/40 hover:border-sky-500/60 hover:bg-sky-500/5'
                          : 'border-slate-200 bg-slate-50/60 hover:border-sky-500/60 hover:bg-sky-50/50'
                      }`}
                    >
                      <div className="flex flex-col items-center gap-1.5">
                        <span className="text-2xl group-hover:scale-110 transition">🗂️</span>
                        <div className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          No product selected for this slot
                        </div>
                        <p className="text-[11px] text-slate-400 max-w-xs">
                          Type in the search box above or tap <span className="text-sky-400 font-bold underline">Browse All</span> to open the full catalog.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* OPTION B: INLINE CREATE NEW PRODUCT */
                <div className="space-y-3 apr-fade-in">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Product Name (EN) *</label>
                      <input
                        type="text"
                        value={newProdForm.name}
                        onChange={(e) => setNewProdForm({ ...newProdForm, name: e.target.value })}
                        placeholder="e.g. Coca-Cola Original 330ml Can"
                        className={`w-full rounded-xl border p-2 text-xs font-semibold ${
                          isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      />
                    </div>

                    <div>
                      <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Product Name (Khmer)</label>
                      <input
                        type="text"
                        value={newProdForm.nameKh}
                        onChange={(e) => setNewProdForm({ ...newProdForm, nameKh: e.target.value })}
                        placeholder="ឧ. កូកាកូឡា ៣៣០ម.ល"
                        className={`w-full rounded-xl border p-2 text-xs font-semibold ${
                          isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      />
                    </div>

                    <div>
                      <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>SKU / Code *</label>
                      <input
                        type="text"
                        value={newProdForm.sku}
                        onChange={(e) => setNewProdForm({ ...newProdForm, sku: e.target.value })}
                        className={`w-full rounded-xl border p-2 text-xs font-mono font-bold ${
                          isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      />
                    </div>

                    <div>
                      <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Barcode</label>
                      <input
                        type="text"
                        value={newProdForm.barCode}
                        onChange={(e) => setNewProdForm({ ...newProdForm, barCode: e.target.value })}
                        placeholder="e.g. 8851959132014"
                        className={`w-full rounded-xl border p-2 text-xs font-mono ${
                          isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      />
                    </div>

                    <div>
                      <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Category</label>
                      <select
                        value={newProdForm.category}
                        onChange={(e) => setNewProdForm({ ...newProdForm, category: e.target.value })}
                        className={`w-full rounded-xl border p-2 text-xs font-semibold ${
                          isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      >
                        <option value="GROCERY">Grocery</option>
                        <option value="BEVERAGE">Beverage</option>
                        <option value="PERISHABLE">Perishable</option>
                        <option value="DAIRY">Dairy</option>
                        <option value="SNACK">Snacks & Confectionery</option>
                        <option value="NONFOOD">Non-Food</option>
                      </select>
                    </div>

                    <div>
                      <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Selling Price ($)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={newProdForm.basePrice}
                        onChange={(e) => setNewProdForm({ ...newProdForm, basePrice: e.target.value })}
                        placeholder="0.00"
                        className={`w-full rounded-xl border p-2 text-xs font-bold ${
                          isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      />
                    </div>

                    <div>
                      <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Unit</label>
                      <select
                        value={newProdForm.uom}
                        onChange={(e) => setNewProdForm({ ...newProdForm, uom: e.target.value })}
                        className={`w-full rounded-xl border p-2 text-xs font-semibold ${
                          isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      >
                        {UOM_OPTIONS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={`text-[10px] font-bold block mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Initial Stock Qty</label>
                      <input
                        type="number"
                        value={newProdForm.initialStock}
                        onChange={(e) => setNewProdForm({ ...newProdForm, initialStock: e.target.value })}
                        className={`w-full rounded-xl border p-2 text-xs font-bold ${
                          isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCreateNewProduct}
                    className="w-full py-2.5 rounded-xl font-bold text-xs text-white transition flex items-center justify-center gap-1.5 shadow-md"
                    style={{ backgroundColor: GREEN }}
                  >
                    ✓ Save & Select This New Product
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: CONFIRM ASSIGNMENT & LINKAGE */}
          <div className="lg:col-span-5 space-y-4">
            <div
              className={`rounded-2xl border p-4 sm:p-5 apr-card ${
                isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center gap-2 mb-3.5">
                <span className="apr-step-badge bg-sky-500/20 text-sky-400">🔗</span>
                <div>
                  <h2 className={`text-sm sm:text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {isKh ? 'បញ្ជាក់ការកំណត់ទីតាំង' : 'Location Assignment Setup'}
                  </h2>
                  <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Review target location and link store shelf channels
                  </p>
                </div>
              </div>

              <div className="space-y-3.5">
                {/* Location Target Review */}
                <div
                  className={`p-3 rounded-xl border ${
                    isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Target Location Code
                  </div>
                  <div className={`font-mono text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {selectedLocation?.code || selectedLocation?.fullCode || 'Please select a location above'}
                  </div>
                  <div className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Area: <strong>{selectedLocation?.area || 'STORE'}</strong> • Zone: <strong>{selectedLocation?.zone || '—'}</strong>
                  </div>
                </div>

                {/* If Stock Room: Allow selecting which Main Store location this supplies */}
                {isSelectedStockRoom && (
                  <div>
                    <label className={`text-[11px] font-bold block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isKh ? 'ភ្ជាប់ទៅទីតាំងហាងលក់' : 'Link to Main Store Sales Shelf'}
                    </label>
                    <select
                      value={selectedLinkedStoreCode}
                      onChange={(e) => setSelectedLinkedStoreCode(e.target.value)}
                      className={`w-full rounded-xl border p-2 text-xs font-mono font-bold ${
                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`}
                    >
                      <option value="">-- {isKh ? 'ជ្រើសរើសទីតាំងហាង' : 'Select Store Shelf to Feed'} --</option>
                      {locations
                        .filter((l) => (l.area || '').toUpperCase() === 'STORE')
                        .map((loc) => {
                          const code = loc.code || loc.fullCode;
                          return (
                            <option key={code} value={code}>
                              {code} - {loc.zone} ({loc.categoryDesc || loc.categoryEn || 'Shelf'})
                            </option>
                          );
                        })}
                    </select>
                    <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Enables store refilling workers to know which reserve rack to pick from.
                    </p>
                  </div>
                )}

                {/* If Warehouse or Main Store: Allow selecting which Stock Room location this links to */}
                {(isSelectedWarehouse || (!isSelectedStockRoom && selectedLocation)) && (
                  <div>
                    <label className={`text-[11px] font-bold block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isSelectedWarehouse
                        ? (isKh ? 'ភ្ជាប់ទៅឃ្លាំងស្តុកបម្រុង (Stock Room)' : 'Link to Stock Room Reserve Rack')
                        : (isKh ? 'ភ្ជាប់ទៅឃ្លាំងស្តុកបម្រុង (Stock Room)' : 'Link to Stock Room Reserve Rack')}
                    </label>
                    <select
                      value={selectedLinkedStockRoomCode}
                      onChange={(e) => setSelectedLinkedStockRoomCode(e.target.value)}
                      className={`w-full rounded-xl border p-2 text-xs font-mono font-bold ${
                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`}
                    >
                      <option value="">-- {isKh ? 'ជ្រើសរើសកូដឃ្លាំងស្តុក (Stock Room)' : 'Select Stock Room Rack'} --</option>
                      {locations
                        .filter((l) => (l.area || '').toUpperCase() === 'STOCK_ROOM')
                        .map((loc) => {
                          const code = loc.code || loc.fullCode;
                          return (
                            <option key={code} value={code}>
                              📦 {code} - {loc.zone || 'Stock Room'}
                            </option>
                          );
                        })}
                    </select>
                    <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {isSelectedWarehouse
                        ? 'Links this warehouse bulk rack to the stock room bin it replenishes (Warehouse ➔ Stock Room).'
                        : 'Links this store shelf to the stock room reserve bin it picks from (Stock Room ➔ Store).'}
                    </p>
                  </div>
                )}

                {/* Assign Button */}
                <div className="pt-2">
                  <button
                    type="button"
                    disabled={isSubmitting || !selectedLocation || assignProductsList.length === 0}
                    onClick={handleConfirmAssignProduct}
                    style={{ backgroundColor: BLUE }}
                    className="w-full py-3.5 px-4 rounded-xl text-white font-black text-sm tracking-wide shadow-lg hover:opacity-95 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="spinner" />
                        <span>Saving & Assigning Products...</span>
                      </>
                    ) : (
                      <>
                        <span>💾</span>
                        <span>
                          {isKh
                            ? `រក្សាទុកទិន្នន័យ និងដាក់ផលិតផល (${assignProductsList.length}) លើទីតាំង`
                            : `Save Data & Assign (${assignProductsList.length}) Product${assignProductsList.length > 1 ? 's' : ''} to Slot`}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. RECENT ACTIVITY LOG & HISTORY TABLE (Dedicated View in Activity History Tab) */}
      {workflowMode === 'HISTORY' && (
        <section
          className={`rounded-2xl border overflow-hidden shadow-sm transition apr-fade-in ${
            isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
          }`}
        >
          <div className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 flex-wrap ${
            isDark ? 'border-slate-700/60' : 'border-slate-200'
          }`}>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400 text-base">
                📜
              </span>
              <div>
                <h3 className={`text-sm sm:text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {isKh ? 'ប្រវត្តិនៃការបំពេញស្តុក និងដាក់ទំនិញ' : 'Refill Activity & Verification Audit Log'}
                </h3>
                <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isKh
                    ? 'កំណត់ត្រាទាំងអស់នៃការបំពេញស្តុកតាមកូដទីតាំង រួមទាំងរូបភាព និងលេខបាច់'
                    : 'Historical timeline of physical shelf replenishments, inbound deliveries, and slot allocations'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></span>
                <input
                  type="text"
                  value={historySearchQuery}
                  onChange={(e) => setHistorySearchQuery(e.target.value)}
                  placeholder="Search log..."
                  className={`rounded-xl border pl-8 pr-3 py-1.5 text-xs font-mono ${
                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
              </div>

              <div className={`flex items-center gap-1 p-1 rounded-xl border text-xs ${
                isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-100 border-slate-200'
              }`}>
                <button
                  type="button"
                  onClick={() => setHistoryAreaFilter('ALL')}
                  className={`px-2 py-0.5 rounded-lg font-bold text-[10px] transition ${
                    historyAreaFilter === 'ALL'
                      ? 'bg-[#77BC1F] text-white shadow-xs'
                      : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryAreaFilter('STORE')}
                  className={`px-2 py-0.5 rounded-lg font-bold text-[10px] transition ${
                    historyAreaFilter === 'STORE'
                      ? 'bg-[#77BC1F] text-white shadow-xs'
                      : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🏬 Store
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryAreaFilter('STOCK_ROOM')}
                  className={`px-2 py-0.5 rounded-lg font-bold text-[10px] transition ${
                    historyAreaFilter === 'STOCK_ROOM'
                      ? 'bg-[#77BC1F] text-white shadow-xs'
                      : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  📦 Stock Room
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryAreaFilter('WAREHOUSE')}
                  className={`px-2 py-0.5 rounded-lg font-bold text-[10px] transition ${
                    historyAreaFilter === 'WAREHOUSE'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🏭 Warehouse
                </button>
              </div>

              {/* Type Filter: ALL | REFILL | DEDUCT */}
              <div className={`flex items-center gap-1 p-0.5 rounded-xl border ${
                isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-100 border-slate-200'
              }`}>
                <button
                  type="button"
                  onClick={() => setHistoryTypeFilter('ALL')}
                  className={`px-2 py-0.5 rounded-lg font-bold text-[10px] transition ${
                    historyTypeFilter === 'ALL'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Types
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTypeFilter('REFILL')}
                  className={`px-2 py-0.5 rounded-lg font-bold text-[10px] transition ${
                    historyTypeFilter === 'REFILL'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🔄 Refill (+)
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTypeFilter('DEDUCT')}
                  className={`px-2 py-0.5 rounded-lg font-bold text-[10px] transition ${
                    historyTypeFilter === 'DEDUCT'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  📤 Deduct (-)
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTypeFilter('TRANSFER')}
                  className={`px-2 py-0.5 rounded-lg font-bold text-[10px] transition ${
                    historyTypeFilter === 'TRANSFER'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🔁 Transfer (⇄)
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportHistoryToExcel}
                className="px-2.5 py-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 hover:text-white transition font-bold text-xs flex items-center gap-1 shadow-sm"
              >
                📥 {isKh ? 'នាំចេញ Excel' : 'Export Excel'}
              </button>

              <button
                type="button"
                onClick={() => navigate('/admin/products/refill-audit-report')}
                className="px-2.5 py-1.5 rounded-xl border border-purple-500/40 bg-purple-500/10 text-purple-400 hover:bg-purple-500 hover:text-white transition font-bold text-xs flex items-center gap-1 shadow-sm"
                title="Open dedicated Refill Audit Report page with full analytics and print views"
              >
                📊 {isKh ? 'បើករបាយការណ៍សវនកម្ម' : 'Full Audit Report'}
              </button>
            </div>
          </div>

          {/* History Table */}
          <div className="overflow-x-auto apr-scrollbar">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className={`border-b ${isDark ? 'border-slate-800 bg-slate-950/40 text-slate-400' : 'border-slate-200 bg-slate-100/90 text-slate-700'}`}>
                  <th className="p-3 font-bold">Timestamp</th>
                  <th className="p-3 font-bold">Location Code</th>
                  <th className="p-3 font-bold">Area</th>
                  <th className="p-3 font-bold">Product</th>
                  <th className="p-3 font-bold">Channel / Destination</th>
                  <th className="p-3 font-bold text-right">Quantity</th>
                  <th className="p-3 font-bold">Batch / Lot</th>
                  <th className="p-3 font-bold">Operator</th>
                  <th className="p-3 font-bold text-center">{isKh ? '📸 រូបភាពបញ្ជាក់' : '📸 Proof Picture'}</th>
                </tr>
              </thead>
              <tbody>
                {refillHistory.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="p-8 text-center text-xs text-slate-400">
                      No refill or product placement activity recorded yet.
                    </td>
                  </tr>
                ) : (
                  refillHistory
                    .filter((item) => {
                      if (historyAreaFilter !== 'ALL' && item.area !== historyAreaFilter) return false;
                      if (historyTypeFilter === 'REFILL' && (item.operationType === 'DEDUCT' || item.operationType === 'TRANSFER' || item.quantity < 0)) return false;
                      if (historyTypeFilter === 'DEDUCT' && item.operationType !== 'DEDUCT' && item.quantity >= 0) return false;
                      if (historyTypeFilter === 'TRANSFER' && item.operationType !== 'TRANSFER') return false;
                      if (!historySearchQuery.trim()) return true;
                      const q = historySearchQuery.toLowerCase();
                      return (
                        (item.locationCode || '').toLowerCase().includes(q) ||
                        (item.productSku || '').toLowerCase().includes(q) ||
                        (item.productName || '').toLowerCase().includes(q) ||
                        (item.batchLot || '').toLowerCase().includes(q) ||
                        (item.reason || '').toLowerCase().includes(q) ||
                        (item.operator || '').toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 30)
                    .map((row) => (
                      <tr
                        key={row.id}
                        className={`border-b transition ${
                          isDark
                            ? 'border-slate-800/60 hover:bg-slate-800/40'
                            : 'border-slate-100 hover:bg-slate-50'
                        }`}
                      >
                        <td className="p-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {new Date(row.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          <div className={`text-[10px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                            {new Date(row.timestamp).toLocaleDateString()}
                          </div>
                        </td>

                        <td className="p-3 whitespace-nowrap font-mono font-bold text-[#77BC1F]">
                          {row.locationCode}
                        </td>

                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                              row.area === 'WAREHOUSE'
                                ? (isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-800 border border-amber-200')
                                : row.area === 'STOCK_ROOM'
                                ? (isDark ? 'bg-purple-500/20 text-purple-300' : 'bg-purple-100 text-purple-800 border border-purple-200')
                                : (isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-800 border border-emerald-200')
                            }`}
                          >
                            {row.area === 'WAREHOUSE' ? '🏭 Warehouse' : row.area === 'STOCK_ROOM' ? '📦 Stock Room' : '🏬 Store'}
                          </span>
                        </td>

                        <td className="p-3">
                          <div className={`font-bold text-xs truncate max-w-[180px] ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {row.productName}
                          </div>
                          <div className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{row.productSku}</div>
                        </td>

                        <td className={`p-3 text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-700 font-medium'}`}>
                          {row.targetLocation || row.sourceLocation || '—'}
                        </td>

                        <td className="p-3 text-right font-mono font-bold text-sm whitespace-nowrap">
                          {row.operationType === 'TRANSFER' ? (
                            <div>
                              <span className="text-blue-500 font-bold">
                                ⇄ {row.quantity}
                              </span>
                              <span className="block text-[9px] font-bold text-blue-400 uppercase">
                                {row.transferRoute || row.reason || 'Transfer'}
                              </span>
                            </div>
                          ) : row.operationType === 'DEDUCT' || row.quantity < 0 ? (
                            <div>
                              <span className="text-rose-500 font-bold">
                                {row.quantity < 0 ? row.quantity : `-${row.quantity}`}
                              </span>
                              <span className="block text-[9px] font-bold text-rose-500/80 uppercase">
                                {row.reason || 'Deduct / Issue'}
                              </span>
                            </div>
                          ) : row.operationType === 'ASSIGN_PRODUCT' || row.quantity === 0 ? (
                            <div>
                              <span className="text-sky-400 font-bold">ASSIGN</span>
                              <span className="block text-[9px] font-bold text-sky-400/80 uppercase">
                                {row.reason || 'Slot Assigned'}
                              </span>
                            </div>
                          ) : (
                            <div>
                              <span className={isDark ? 'text-emerald-400 font-bold' : 'text-emerald-600 font-bold'}>+{row.quantity}</span>
                              <span className={`block text-[9px] font-bold uppercase ${isDark ? 'text-emerald-300/80' : 'text-emerald-600/80'}`}>
                                Refill
                              </span>
                            </div>
                          )}
                        </td>

                        <td className={`p-3 font-mono text-[11px] whitespace-nowrap ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          {row.batchLot || '—'}
                        </td>

                        <td className={`p-3 text-[11px] whitespace-nowrap ${isDark ? 'text-slate-300' : 'text-slate-700 font-medium'}`}>
                          {row.operator}
                        </td>

                        <td className="p-3 whitespace-nowrap text-center">
                          {(row.photoProof || row.photo) ? (
                            <button
                              type="button"
                              onClick={() => setPreviewPhotoUrl(row.photoProof || row.photo)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold text-xs transition active:scale-95 shadow-sm cursor-pointer ${
                                isDark
                                  ? 'border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-400'
                                  : 'border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-700'
                              }`}
                              title={isKh ? 'ចុចដើម្បីមើលរូបភាពបញ្ជាក់' : 'Click to view proof picture'}
                            >
                              <img
                                src={row.photoProof || row.photo}
                                alt="Proof"
                                className="h-6 w-6 rounded-md object-cover ring-1 ring-sky-500/40"
                              />
                              <span>📸 {isKh ? 'មើលរូបភាព' : 'View Proof Picture'}</span>
                            </button>
                          ) : (
                            <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg border ${
                              isDark ? 'bg-slate-800/40 border-slate-800 text-slate-500' : 'bg-slate-100 border-slate-200 text-slate-500'
                            }`}>
                              <span>📷</span>
                              <span>{isKh ? 'គ្មានរូបភាព' : 'No Picture'}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* CAMERA SCANNER MODAL */}
      {isScannerOpen && (
        <CameraBarcodeScannerModal
          isOpen={isScannerOpen}
          onClose={() => setIsScannerOpen(false)}
          onDetected={handleBarcodeScanned}
        />
      )}

      {/* PRODUCT CATALOG SEARCH MODAL */}
      {isProdSearchModalOpen && (
        <ProductSearchModal
          isOpen={isProdSearchModalOpen}
          onClose={() => setIsProdSearchModalOpen(false)}
          multiple={true}
          selectedProductIds={assignProductsList.map((p) => p.id ?? p.code ?? p.sku)}
          onSelectProduct={(p) => {
            if (p) {
              addProductToAssignList(p);
              setBrowseToast({
                name: p.name || p.description,
                code: p.code || p.sku,
              });
            }
            setIsProdSearchModalOpen(false);
          }}
          onSelectProducts={(prods) => {
            if (prods && prods.length > 0) {
              setSelectedProducts(prods);
              setSelectedProduct(prods[0]);
              setBrowseToast({
                name: prods.length > 1 ? `${prods.length} Products Selected` : (prods[0].name || prods[0].description),
                code: prods.length > 1 ? prods.map((x) => x.code || x.sku).join(', ') : (prods[0].code || prods[0].sku),
              });
            }
            setIsProdSearchModalOpen(false);
          }}
          products={products}
          initialCategory="all"
        />
      )}

      {/* PHOTO PROOF PREVIEW MODAL */}
      {previewPhotoUrl && (
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md apr-fade-in"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div
            className={`relative max-w-xl w-full rounded-3xl p-5 shadow-2xl border transition-colors ${
              isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-base">📸</span>
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  {isKh ? 'រូបភាពបញ្ជាក់ការផ្ទៀងផ្ទាត់លើធ្នើ' : 'Physical Shelf Verification Proof Picture'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewPhotoUrl}
                  target="_blank"
                  rel="noreferrer"
                  download="shelf-refill-proof.jpg"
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
                  onClick={() => setPreviewPhotoUrl(null)}
                  className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-xs transition cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900'
                  }`}
                >
                  ✕
                </button>
              </div>
            </div>
            <div className={`flex items-center justify-center overflow-hidden rounded-2xl border max-h-[70vh] ${
              isDark ? 'bg-black/60 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}>
              <img src={previewPhotoUrl} alt="Audit Proof" className="max-h-[65vh] w-auto object-contain" />
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION POPUP MODAL FOR DEDUCT / ISSUE */}
      {isDeductConfirmModalOpen && selectedProduct && selectedLocation && (
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm apr-fade-in"
          onClick={() => !isSubmitting && setIsDeductConfirmModalOpen(false)}
        >
          <div
            className={`relative max-w-md w-full rounded-3xl p-6 shadow-2xl border transition-colors ${
              isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700/60 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-rose-500/15 text-rose-500 text-xl">📤</span>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {isKh ? 'បញ្ជាក់ការកាត់ស្តុក / បញ្ចេញទំនិញ' : 'Confirm Stock Deduction & Issue'}
                </h3>
              </div>
              {!isSubmitting && (
                <button
                  type="button"
                  onClick={() => setIsDeductConfirmModalOpen(false)}
                  className={`h-8 w-8 rounded-full flex items-center justify-center font-bold transition cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900'
                  }`}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Modal Body / Summary Details */}
            <div className="space-y-3 mb-5">
              {/* Product Preview */}
              <div className={`p-3 rounded-xl border ${isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex items-center gap-3">
                  {(selectedProduct.imageUrl || PRESET_SAMPLE_IMAGES[0]) && (
                    <img
                      src={selectedProduct.imageUrl || PRESET_SAMPLE_IMAGES[0]}
                      alt=""
                      className="h-12 w-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate text-slate-900 dark:text-white">
                      {selectedProduct.name || selectedProduct.nameEn || selectedProduct.description}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      SKU: {selectedProduct.code || selectedProduct.sku}
                    </div>
                    <div className="text-[11px] mt-0.5">
                      <span className="text-slate-500 dark:text-slate-400">{isKh ? 'ស្តុកបច្ចុប្បន្ន' : 'Current Stock'}: </span>
                      <strong className="text-emerald-600 dark:text-emerald-500">
                        {selectedProduct.onHand || selectedProduct.stockQty || 0} {selectedProduct.uom || 'units'}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Deduction Summary Card */}
              <div className={`p-3.5 rounded-xl border ${
                isDark ? 'border-rose-500/30 bg-rose-500/10' : 'border-rose-200 bg-rose-50/70'
              }`}>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[10px]">{isKh ? 'ទីតាំង' : 'Location'}:</span>
                    <strong className="font-mono text-sm text-slate-900 dark:text-white">{selectedLocation.code || selectedLocation.fullCode}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[10px]">{isKh ? 'បរិមាណកាត់' : 'Deduct Qty'}:</span>
                    <strong className="text-rose-600 dark:text-rose-500 font-mono text-base font-black">-{deductQty} {selectedProduct.uom || 'units'}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 dark:text-slate-400 block text-[10px]">{isKh ? 'មូលហេតុ' : 'Reason'}:</span>
                    <strong className="text-slate-800 dark:text-slate-100">
                      {(DEDUCT_REASONS.find((r) => r.id === deductReason) || DEDUCT_REASONS[0]).icon}{' '}
                      {isKh
                        ? (DEDUCT_REASONS.find((r) => r.id === deductReason) || DEDUCT_REASONS[0]).labelKh
                        : (DEDUCT_REASONS.find((r) => r.id === deductReason) || DEDUCT_REASONS[0]).labelEn}
                    </strong>
                  </div>
                  {deductDestination && (
                    <div className="col-span-2">
                      <span className="text-slate-500 dark:text-slate-400 block text-[10px]">{isKh ? 'គោលដៅ' : 'Destination'}:</span>
                      <strong className={isDark ? 'text-slate-300' : 'text-slate-800'}>{deductDestination}</strong>
                    </div>
                  )}
                  <div className="col-span-2 pt-1 border-t border-rose-500/20">
                    <span className="text-slate-500 dark:text-slate-400 block text-[10px]">{isKh ? 'ស្តុកនៅសល់បន្ទាប់ពីកាត់' : 'Remaining After Issue'}:</span>
                    <strong
                      className={`text-base font-mono ${
                        Math.max(0, parseInt(selectedProduct.onHand || selectedProduct.stockQty || 0, 10) - deductQty) === 0
                          ? 'text-rose-600 dark:text-rose-500'
                          : Math.max(0, parseInt(selectedProduct.onHand || selectedProduct.stockQty || 0, 10) - deductQty) <= (selectedProduct.minAlert || 5)
                          ? 'text-amber-600 dark:text-amber-500'
                          : 'text-emerald-600 dark:text-emerald-500'
                      }`}
                    >
                      {Math.max(0, parseInt(selectedProduct.onHand || selectedProduct.stockQty || 0, 10) - deductQty)} {selectedProduct.uom || 'units'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Over-stock warning if deductQty > current onHand */}
              {parseInt(deductQty, 10) > parseInt(selectedProduct.onHand || selectedProduct.stockQty || 0, 10) && (
                <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-500 text-xs font-bold flex items-center gap-2">
                  <span className="text-base">⚠️</span>
                  <span>
                    {isKh
                      ? 'ការព្រមាន៖ បរិមាណកាត់លើសពីស្តុកជាក់ស្តែង។ ស្តុកនឹងត្រូវកំណត់មកត្រឹម ០!'
                      : 'Warning: Deduct qty exceeds current stock. Stock will be reset to 0!'}
                  </span>
                </div>
              )}

              {/* Photo Proof preview thumbnail */}
              {deductPhotoProof && (
                <div className={`flex items-center gap-2.5 p-2 rounded-xl border ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'}`}>
                  <img
                    src={deductPhotoProof}
                    alt="Proof"
                    className="h-10 w-10 rounded-lg object-cover cursor-pointer ring-1 ring-emerald-500/50"
                    onClick={() => setPreviewPhotoUrl(deductPhotoProof)}
                  />
                  <span className="text-xs text-emerald-500 font-bold flex items-center gap-1">
                    <span>✓</span>
                    <span>{isKh ? 'រូបភាពបញ្ជាក់ត្រូវបានភ្ជាប់' : 'Photo evidence attached'}</span>
                  </span>
                </div>
              )}
            </div>

            {/* Modal Actions: Cancel and Confirm buttons */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsDeductConfirmModalOpen(false)}
                className={`flex-1 py-2.5 rounded-xl border font-bold text-sm transition disabled:opacity-50 ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                    : 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900'
                }`}
              >
                {isKh ? '✕ បោះបង់' : '✕ Cancel'}
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={executeConfirmDeduct}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:brightness-110 text-white font-black text-sm transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
              >
                {isSubmitting ? (
                  <>
                    <span className="spinner" />
                    <span>{isKh ? 'កំពុងដំណើរការ...' : 'Processing...'}</span>
                  </>
                ) : (
                  <>
                    <span>📤</span>
                    <span>{isKh ? 'បញ្ជាក់ការកាត់ស្តុក' : 'Confirm Deduction'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          6. SAVE LOADING OVERLAY MODAL (Real-time progress indicator)
          ========================================================================= */}
      {isSubmitting && Boolean(saveLoadingStep) && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md apr-fade-in">
          <div
            className={`relative max-w-sm w-full rounded-3xl p-6 sm:p-7 border shadow-2xl text-center space-y-4 transition-colors ${
              isDark ? 'bg-slate-900 border-sky-500/40 text-white' : 'bg-white border-sky-200 text-slate-900 shadow-2xl'
            }`}
          >
            <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-sky-500/20 border-t-sky-500 animate-spin" />
              <span className="text-2xl animate-pulse">💾</span>
            </div>

            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight">
                {isKh ? 'កំពុងរក្សាទុកទិន្នន័យ...' : 'Saving Data to System...'}
              </h3>
              <p className="text-xs text-sky-500 dark:text-sky-400 font-bold mt-1.5 animate-pulse min-h-[32px] flex items-center justify-center">
                {saveLoadingStep}
              </p>
            </div>

            <div
              className={`p-2.5 rounded-xl border text-[11px] font-mono text-left space-y-1 ${
                isDark ? 'bg-slate-950/70 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {selectedLocation && (
                <div className="truncate">
                  <span className="text-slate-400">Target Slot: </span>
                  <strong className="text-sky-400">{selectedLocation.code || selectedLocation.fullCode}</strong>
                </div>
              )}
              {selectedProduct && (
                <div className="truncate">
                  <span className="text-slate-400">Product: </span>
                  <strong className="text-emerald-500">{selectedProduct.name || selectedProduct.sku}</strong>
                </div>
              )}
            </div>

            <p className={`text-[10px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
              Please wait while your changes are committed to the store planogram and database.
            </p>
          </div>
        </div>
      )}

      {/* =========================================================================
          7. SAVE SUCCESS POPUP MODAL (User Requested!)
          ========================================================================= */}
      {saveSuccessPopup && (
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md apr-fade-in"
          onClick={() => setSaveSuccessPopup(null)}
        >
          <div
            className={`relative max-w-lg w-full rounded-3xl p-6 sm:p-7 border shadow-2xl transition-colors ${
              isDark ? 'bg-slate-900 border-emerald-500/40 text-white' : 'bg-white border-emerald-300 text-slate-900 shadow-2xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Close Button */}
            <button
              type="button"
              onClick={() => setSaveSuccessPopup(null)}
              className={`absolute right-4 top-4 h-8 w-8 rounded-full flex items-center justify-center font-bold text-xs transition cursor-pointer ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900'
              }`}
            >
              ✕
            </button>

            {/* Success Celebration Header */}
            <div className="text-center space-y-2 mb-5">
              <div className="w-16 h-16 rounded-3xl mx-auto flex items-center justify-center bg-emerald-500/15 border-2 border-emerald-500/40 text-emerald-500 text-3xl shadow-lg shadow-emerald-500/25">
                ✓
              </div>
              <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                {saveSuccessPopup.type === 'ASSIGN_PRODUCT'
                  ? (isKh ? 'បានកំណត់ផលិតផលលើទីតាំងដោយជោគជ័យ!' : 'Product Assigned Successfully!')
                  : (isKh ? 'បានបំពេញស្តុកដោយជោគជ័យ!' : 'Refill Saved Successfully!')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {saveSuccessPopup.type === 'ASSIGN_PRODUCT'
                  ? (isKh
                      ? 'ទិន្នន័យត្រូវបានរក្សាទុកក្នុងប្រព័ន្ធ និងបានធ្វើបច្ចុប្បន្នភាពលើ Planogram ហាងរួចរាល់។'
                      : 'Product has been assigned to physical location slot and planogram mapping is live.')
                  : (isKh
                      ? 'ប្រតិបត្តិការបំពេញស្តុកត្រូវបានកត់ត្រា និងធ្វើបច្ចុប្បន្នភាពស្តុកដោយជោគជ័យ។'
                      : 'Physical replenishment has been verified, ledger updated, and audit trail saved.')}
              </p>
            </div>

            {/* Summary Information Card */}
            <div
              className={`p-4 rounded-2xl border space-y-3 mb-5 ${
                isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              {/* Product Info */}
              {saveSuccessPopup.product && (
                <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <img
                    src={saveSuccessPopup.product.imageUrl || PRESET_SAMPLE_IMAGES[0]}
                    alt=""
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm truncate text-slate-900 dark:text-white">
                      {saveSuccessPopup.product.name || saveSuccessPopup.product.description}
                    </div>
                    {saveSuccessPopup.product.nameKh && (
                      <div className="text-[11px] truncate text-slate-500 dark:text-slate-400">
                        {saveSuccessPopup.product.nameKh}
                      </div>
                    )}
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 flex-wrap">
                      <span>
                        SKU: <strong className="text-sky-500">{saveSuccessPopup.product.code || saveSuccessPopup.product.sku}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        Price: <strong className="text-[#77BC1F]">${Number(saveSuccessPopup.product.basePrice || saveSuccessPopup.product.price || 0).toFixed(2)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        Stock: <strong>{saveSuccessPopup.product.onHand || saveSuccessPopup.product.stockQty || 0}</strong> {saveSuccessPopup.product.uom || 'units'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Location Slot Info */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Target Location Code</span>
                  <div className="font-mono text-sm font-black text-slate-900 dark:text-white mt-0.5">
                    {saveSuccessPopup.locationCode}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Area Type</span>
                  <div className="mt-0.5">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        saveSuccessPopup.isWarehouse
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : saveSuccessPopup.isStockRoom
                          ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                          : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      }`}
                    >
                      {saveSuccessPopup.isWarehouse ? '🏭 Warehouse Rack' : saveSuccessPopup.isStockRoom ? '📦 Stock Room Bin' : '🏬 Main Store Shelf'}
                    </span>
                  </div>
                </div>

                {saveSuccessPopup.linkedStoreCode && (
                  <div className="col-span-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      {saveSuccessPopup.isStockRoom ? 'Linked Store Shelf' : 'Linked Stock Room Rack'}
                    </span>
                    <div className="font-mono text-xs font-bold text-sky-400 mt-0.5 flex items-center gap-1">
                      <span>{saveSuccessPopup.isStockRoom ? '🏬 Supplies To:' : '📦 Connected To:'}</span>
                      <strong>{saveSuccessPopup.linkedStoreCode}</strong>
                    </div>
                  </div>
                )}

                {saveSuccessPopup.type === 'REFILL' && (
                  <div className="col-span-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Quantity Restocked</span>
                    <div className="font-mono text-sm font-black text-emerald-500 mt-0.5">
                      +{saveSuccessPopup.quantity} {saveSuccessPopup.product?.uom || 'units'} (New Total: {saveSuccessPopup.stockAfter})
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSaveSuccessPopup(null)}
                className="py-2.5 px-3 rounded-xl bg-[#77BC1F] hover:bg-[#68a61b] text-white font-bold text-xs shadow-md shadow-[#77BC1F]/30 transition active:scale-95 flex items-center justify-center gap-1.5"
              >
                <span>✓</span>
                <span>{isKh ? 'រួចរាល់' : 'Done / OK'}</span>
              </button>

              {saveSuccessPopup.type === 'ASSIGN_PRODUCT' && (
                <button
                  type="button"
                  onClick={() => {
                    setSaveSuccessPopup(null);
                    setWorkflowMode('REFILL');
                  }}
                  className="py-2.5 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md shadow-purple-600/30 transition active:scale-95 flex items-center justify-center gap-1.5"
                >
                  <span>🔄</span>
                  <span>{isKh ? 'បំពេញស្តុកឥឡូវ' : 'Refill Slot Now'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSaveSuccessPopup(null);
                  if (viewLocationProducts) viewLocationProducts(saveSuccessPopup.locationCode);
                  if (setActiveTab) setActiveTab('locations');
                }}
                className={`py-2.5 px-3 rounded-xl border font-bold text-xs transition flex items-center justify-center gap-1.5 ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                    : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700 shadow-xs'
                }`}
              >
                <span>🗺️</span>
                <span>{isKh ? 'មើលលើផែនទី' : 'View Planogram'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          8. BROWSE SELECTION TOAST
          ========================================================================= */}
      {browseToast && (
        <div className="fixed bottom-6 right-6 z-[9999] flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#77BC1F] text-white shadow-2xl font-bold text-xs apr-fade-in animate-bounce">
          <span>✓</span>
          <span>
            Selected <strong>{browseToast.name}</strong> ({browseToast.code})
          </span>
          <button
            type="button"
            onClick={() => setBrowseToast(null)}
            className="ml-2 hover:opacity-75 font-black text-sm"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
