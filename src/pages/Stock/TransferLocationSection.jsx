import ProductBrowser from './ProductBrowser';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { CameraBarcodeScannerModal } from '../../components/CameraBarcodeScannerModal';
import { loadAllLocationStock, stockFlowArea } from '../../utils/productLocationStock';
import { stockAPI } from '../../api/api';
import { getAuditAuthor, compressProofImage, createAuditPost, safeSaveRefillHistory } from '../../services/auditService';

// Default sample fallback image
const DEFAULT_FALLBACK_IMG = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&h=200&fit=crop';

// Transfer reason presets
const TRANSFER_REASONS = [
  { id: 'SCHEDULED_REPLENISHMENT', en: 'Scheduled Floor Shelf Replenishment', kh: 'ការបំពេញធ្នើហាងតាមកាលវិភាគ' },
  { id: 'MORNING_RESTOCK', en: 'Morning Stock Room Inbound Restock', kh: 'ការបញ្ចូលស្តុកឃ្លាំងពេលព្រឹក' },
  { id: 'HIGH_VELOCITY', en: 'High Sales Velocity Top-Up', kh: 'ការបំពេញបន្ថែមសម្រាប់ទំនិញលក់ដាច់ខ្លាំង' },
  { id: 'BULK_RESERVE_TRANSFER', en: 'Warehouse Bulk to Reserve Rack Transfer', kh: 'ការផ្ទេរស្តុកដុំពីឃ្លាំងធំទៅធ្នើស្តុកបម្រុង' },
  { id: 'OVERSTOCK_REDISTRIBUTION', en: 'Overstock Redistribution / Rebalance', kh: 'ការបែងចែកស្តុកលើសឡើងវិញ' },
  { id: 'CUSTOMER_BULK_ORDER', en: 'Customer Bulk Order Preparation', kh: 'ការរៀបចំទំនិញតាមការកុម្ម៉ង់ដុំរបស់អតិថិជន' },
  { id: 'OTHER', en: 'Other Operational Movement', kh: 'ចលនាប្រតិបត្តិការផ្សេងៗ' },
];

export default function TransferLocationSection({
  locations: inputLocations = [],
  assignmentMode = false,
  products = [],
  selectedLocation = null,
  selectedProduct = null,
  onSelectLocation,
  onSelectProduct,
  onTransferSuccess,
  lang = 'en',
  isDark = false,
  user = null,
  isKh = false,
}) {
  // Transfer route preset ('WH_TO_SR' | 'SR_TO_STORE' | 'CUSTOM')
  const locations = inputLocations.some(l => stockFlowArea(l) === 'RECEIVING') ? inputLocations :
    [...inputLocations, { id: 'loc-staging-rcv', code: 'RECEIVING-STAGE', area: 'RECEIVING', status: 'ACTIVE' }];
  const [routeType, setRouteType] = useState(assignmentMode || selectedLocation ? 'WH_TO_SR' : 'RCV_TO_WH');
  const sourceArea = routeType === 'RCV_TO_WH' ? 'RECEIVING' : routeType === 'WH_TO_SR' ? 'WAREHOUSE' : 'STOCK_ROOM';
  const destinationArea = routeType === 'RCV_TO_WH' ? 'WAREHOUSE' : routeType === 'WH_TO_SR' ? 'STOCK_ROOM' : 'STORE';

  // Selected source & destination location objects
  const [sourceLoc, setSourceLoc] = useState(() => {
    if (selectedLocation && (selectedLocation.area || '').toUpperCase() === 'WAREHOUSE') return selectedLocation;
    return !assignmentMode && !selectedLocation ? locations.find(l => stockFlowArea(l) === 'RECEIVING') || null : null;
  });
  const [destLoc, setDestLoc] = useState(null);

  // Search input queries
  const [sourceSearch, setSourceSearch] = useState('');
  const [destSearch, setDestSearch] = useState('');
  const [isSourceDropdownOpen, setIsSourceDropdownOpen] = useState(false);
  const [isDestDropdownOpen, setIsDestDropdownOpen] = useState(false);

  // Transfer parameters
  const [transferQty, setTransferQty] = useState(1);
  const batchLot = null; // Transfer original received batches, never invent a new lot.
  const [transferProductId, setTransferProductId] = useState('');
  const [selectedItems, setSelectedItems] = useState([]);
  const [batchStock, setBatchStock] = useState({ key: '', source: new Map(), destination: new Map(), error: '' });
  const [batchMessage, setBatchMessage] = useState('');
  const isBatch = selectedItems.length > 0;
  const selectedProducts = selectedItems.map(item => products.find(p => String(p.id || p.code || p.sku) === item.id)).filter(Boolean);
  const toggleProduct = product => {
    setTransferProductId('__browser__');
    const id = String(product.id || product.code || product.sku);
    setSelectedItems(previous => previous.some(item => item.id === id) ? previous.filter(item => item.id !== id) : [...previous, { id, qty: 1 }]);
    setBatchMessage('');
  };
  const submittingRef = useRef(false);
  const [balanceError, setBalanceError] = useState('');
  const [balanceKey, setBalanceKey] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [docCode, setDocCode] = useState(() => `TRF-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomUUID().slice(0, 8)}`);
  const [reasonId, setReasonId] = useState('SCHEDULED_REPLENISHMENT');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [assignmentProof, setAssignmentProof] = useState(null);
  const [proofError, setProofError] = useState('');
  const [proofLoading, setProofLoading] = useState(false);
  const [proofPreviewOpen, setProofPreviewOpen] = useState(false);
  const proofInputRef = useRef(null);
  const proofLoadingRef = useRef(false);

  const handleAssignmentProofSelect = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || assignmentProof || proofLoadingRef.current) return;
    if (!file.type.startsWith('image/')) {
      setProofError('Please choose a picture file.');
      return;
    }
    proofLoadingRef.current = true;
    setProofLoading(true);
    setProofError('');
    try {
      const compressed = await compressProofImage(file);
      if (compressed) setAssignmentProof(compressed);
      else setProofError('The picture could not be opened. Please choose another file.');
    } catch {
      setProofError('The picture could not be opened. Please choose another file.');
    } finally {
      proofLoadingRef.current = false;
      setProofLoading(false);
    }
  };

  // Scanner modal state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerTarget, setScannerTarget] = useState('source'); // 'source' | 'dest'

  // Per-location live stock lookup
  const [sourceBalance, setSourceBalance] = useState(0);
  const [destBalance, setDestBalance] = useState(0);
  const [loadingBalance, setLoadingBalance] = useState(false);

  // When selectedLocation from parent changes and source isn't set, initialize source
  useEffect(() => {
    if (selectedLocation && !sourceLoc &&
        stockFlowArea(selectedLocation) === sourceArea) setSourceLoc(selectedLocation);
  }, [selectedLocation, routeType]);

  const handleSelectRouteType = (type) => {
    setRouteType(type);
    setSourceLoc(type === 'RCV_TO_WH' ? locations.find(l => stockFlowArea(l) === 'RECEIVING') || null : null);
    setDestLoc(null);
    setSourceSearch('');
    setDestSearch('');
    setBatchMessage('');
  };

  const batchKey = [sourceLoc?.id || sourceLoc?.code, destLoc?.id || destLoc?.code, refreshVersion].join('|');
  useEffect(() => {
    let active = true;
    if (!sourceLoc || !isBatch) return;
    const load = location => location ? loadAllLocationStock(params => stockAPI.getOnHand({ ...params, locationId: String(location.id || location.code || location.fullCode) })) : Promise.resolve([]);
    const sum = rows => { const map = new Map(); for (const row of rows) { const qty = Number(row.qty); if (!Number.isSafeInteger(qty) || qty < 0) throw new Error('Invalid stock quantity'); map.set(String(row.productId), (map.get(String(row.productId)) || 0) + qty); } return map; };
    Promise.all([load(sourceLoc), load(destLoc)]).then(([source, destination]) => {
      if (active) setBatchStock({ key: batchKey, source: sum(source), destination: sum(destination), error: '' });
    }).catch(() => { if (active) setBatchStock({ key: batchKey, source: new Map(), destination: new Map(), error: 'Cannot verify selected product quantities. Retry before transferring.' }); });
    return () => { active = false; };
  }, [batchKey, isBatch]);
  const batchReady = batchStock.key === batchKey && !batchStock.error && !!sourceLoc;
  const batchValid = batchReady && selectedItems.length <= 200 && selectedProducts.length === selectedItems.length && selectedItems.every(item => Number.isSafeInteger(Number(item.qty)) && Number(item.qty) > 0 && Number(item.qty) <= (batchStock.source.get(item.id) || 0));

  // Find product placed at source location
  const placedProduct = useMemo(() => {
    if (selectedItems.length) return products.find(p => String(p.id || p.code || p.sku) === selectedItems[0].id) || null;
    const explicit = products.find(p => String(p.id || p.code || p.sku) === transferProductId);
    if (explicit) return explicit;
    if (transferProductId === '__browser__') return null;
    return selectedProduct || null;
  }, [sourceLoc, selectedProduct, products, transferProductId, selectedItems]);

  const currentBalanceKey = [placedProduct?.id || placedProduct?.code || placedProduct?.sku,
    sourceLoc?.id || sourceLoc?.code, destLoc?.id || destLoc?.code, refreshVersion].join('|');
  const balancesReady = balanceKey === currentBalanceKey && !loadingBalance && !balanceError;
  const fetchLocationBalance = async (productId, location) => {
    if (!location) return 0;
    const rows = await loadAllLocationStock(params => stockAPI.getOnHand({ ...params,
      productId: String(productId), locationId: String(location.id || location.code || location.fullCode) }));
    return rows.reduce((sum, row) => {
      const qty = Number(row.qty);
      if (!Number.isSafeInteger(qty) || qty < 0) throw new Error('Invalid location stock quantity');
      return sum + qty;
    }, 0);
  };
  useEffect(() => {
    let active = true;
    setSourceBalance(0);
    setDestBalance(0);
    setBalanceKey('');
    setBalanceError('');
    if (!placedProduct || !sourceLoc) { setLoadingBalance(false); return; }
    setLoadingBalance(true);
    const productId = placedProduct.id || placedProduct.code || placedProduct.sku;
    Promise.all([fetchLocationBalance(productId, sourceLoc), fetchLocationBalance(productId, destLoc)])
      .then(([source, dest]) => {
        if (!active) return;
        setSourceBalance(source);
        setDestBalance(dest);
        setBalanceKey(currentBalanceKey);
      }).catch(err => {
        if (active) setBalanceError(err.message || 'Cannot verify location stock. Retry before transferring.');
      }).finally(() => { if (active) setLoadingBalance(false); });
    return () => { active = false; };
  }, [currentBalanceKey]);

  // Auto-detect linked location from source
  const linkedTargetCode = useMemo(() => {
    if (!sourceLoc) return null;
    const locArea = (sourceLoc.area || 'STORE').toUpperCase();
    const locCode = (sourceLoc.code || sourceLoc.fullCode || '').toUpperCase();

    if (locArea === 'WAREHOUSE') {
      // Look for linked Stock Room
      const direct = sourceLoc.linkedStockRoom || sourceLoc.stockRoomLocation || sourceLoc.stockRoomLocationCode;
      if (direct) return Array.isArray(direct) ? direct[0] : direct;
      const reverse = locations.find((l) => {
        if ((l.area || '').toUpperCase() !== 'STOCK_ROOM') return false;
        const whs = (l.linkedWarehouseLocations || l.linkedWarehouse || []);
        const list = Array.isArray(whs) ? whs : [whs];
        return list.map((c) => String(c).toUpperCase()).includes(locCode);
      });
      return reverse ? reverse.code || reverse.fullCode : null;
    }

    if (locArea === 'STOCK_ROOM') {
      // Look for linked Main Store shelf
      const direct = sourceLoc.linkedStoreLocations || sourceLoc.linkedStoreLocation;
      if (direct) return Array.isArray(direct) ? direct[0] : direct;
      const reverse = locations.find((l) => {
        if ((l.area || '').toUpperCase() !== 'STORE') return false;
        const srs = (l.stockRoomLocation || l.linkedStockRoom || []);
        const list = Array.isArray(srs) ? srs : [srs];
        return list.map((c) => String(c).toUpperCase()).includes(locCode);
      });
      return reverse ? reverse.code || reverse.fullCode : null;
    }

    return null;
  }, [sourceLoc, locations]);

  // Handle 1-click Auto-Fill Linked Location
  const handleAutoFillLinked = () => {
    if (!linkedTargetCode) return;
    const found = filteredDestLocations.find(
      (l) => (l.code || l.fullCode || '').toUpperCase() === linkedTargetCode.toUpperCase()
    );
    if (found) {
      setDestLoc(found);
      setDestSearch(found.code || found.fullCode);
    }
  };

  // Filtered source locations list
  const filteredSourceLocations = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    return locations.filter((loc) => {
      if (loc.status && String(loc.status).toUpperCase() !== 'ACTIVE') return false;
      const area = (loc.area || 'STORE').toUpperCase();
      if (stockFlowArea(loc) !== sourceArea) return false;

      if (!q) return true;
      const code = (loc.code || loc.fullCode || '').toLowerCase();
      const zone = (loc.zone || loc.zoneName || '').toLowerCase();
      const prod = (loc.assignedProductName || loc.assignedProductSku || '').toLowerCase();
      return code.includes(q) || zone.includes(q) || prod.includes(q);
    });
  }, [locations, sourceSearch, routeType]);

  // Filtered destination locations list
  const filteredDestLocations = useMemo(() => {
    const q = destSearch.trim().toLowerCase();
    return locations.filter((loc) => {
      const area = (loc.area || 'STORE').toUpperCase();
      if (stockFlowArea(loc) !== destinationArea) return false;
      if (loc.status && loc.status.toUpperCase() !== 'ACTIVE') return false;

      // Cannot be identical to source location
      if (sourceLoc && (loc.code || loc.fullCode) === (sourceLoc.code || sourceLoc.fullCode)) return false;

      if (!q) return true;
      const code = (loc.code || loc.fullCode || '').toLowerCase();
      const zone = (loc.zone || loc.zoneName || '').toLowerCase();
      return code.includes(q) || zone.includes(q);
    });
  }, [locations, destSearch, routeType, sourceLoc]);

  // Handle Barcode Scanner detection
  const handleScannerDetected = (scannedCode) => {
    setScannerOpen(false);
    if (!scannedCode) return;
    const clean = scannedCode.trim().toUpperCase();
    // Scan against the route, independent of any typed search filter.
    setSourceSearch('');
    setDestSearch('');
    const candidates = locations.filter(l => (!l.status || l.status.toUpperCase() === 'ACTIVE') &&
      stockFlowArea(l) === (scannerTarget === 'source' ? sourceArea : destinationArea));
    const matched = candidates.find(
      (l) =>
        (l.code || l.fullCode || '').toUpperCase() === clean ||
        (l.barcode && String(l.barcode).toUpperCase() === clean)
    );

    if (scannerTarget === 'source') {
      if (matched) {
        setSourceLoc(matched);
        setSourceSearch(matched.code || matched.fullCode);
      } else {
        setSourceLoc(null);
        setSourceSearch(clean);
      }
    } else {
      if (matched) {
        setDestLoc(matched);
        setDestSearch(matched.code || matched.fullCode);
      } else {
        setDestLoc(null);
        setDestSearch(clean);
      }
    }
  };

  const executeBatch = async () => {
    if (submittingRef.current || !batchValid || !sourceLoc || !destLoc || !docCode.trim()) return;
    if (stockFlowArea(sourceLoc) !== sourceArea || stockFlowArea(destLoc) !== destinationArea) { setBatchMessage('Select source and destination locations for the chosen route.'); return; }
    submittingRef.current = true; setIsSubmitting(true); setBatchMessage('');
    const reference = docCode.trim();
    try {
      const requests = selectedItems.map(item => ({ productId: item.id, qty: Number(item.qty), fromLocationId: sourceLoc.id || sourceLoc.code,
        toLocationId: destLoc.id || destLoc.code, type: 'TRANSFER', batchNo: null, refDoc: reference, reason: notes.trim() || reasonId, userId: user?.id || null,
        photoProofUrl: assignmentProof || null }));
      const response = await stockAPI.transferBatch(requests);
      if (response?.success === false || !Array.isArray(response?.data) || response.data.length !== requests.length) throw new Error(response?.message || 'The batch transfer was not confirmed. Retry using the same reference.');
      const total = requests.reduce((sum, item) => sum + item.qty, 0);
      try {
        const history = JSON.parse(localStorage.getItem('bgs_add_product_refill_history') || '[]');
        const entries = requests.map(req => {
          const p = selectedProducts.find(p => String(p.id || p.code || p.sku) === req.productId);
          return { id: reference + '-' + req.productId, timestamp: new Date().toISOString(), operationType: 'TRANSFER', docCode: reference,
            productSku: p?.sku || p?.code, productName: p?.nameEn || (typeof p?.name === 'string' ? p.name : p?.name?.en),
            quantity: req.qty, fromLocationCode: sourceLoc.code, toLocationCode: destLoc.code, locationCode: sourceLoc.code + ' → ' + destLoc.code,
            fromArea: sourceArea, toArea: destinationArea, stockBefore: batchStock.source.get(req.productId) || 0,
            stockAfter: (batchStock.source.get(req.productId) || 0) - req.qty, destStockBefore: batchStock.destination.get(req.productId) || 0,
            destStockAfter: (batchStock.destination.get(req.productId) || 0) + req.qty, productImage: p?.imageUrl || DEFAULT_FALLBACK_IMG,
            photoProof: assignmentProof, author: getAuditAuthor(user), operator: getAuditAuthor(user).fullName };
        });
        safeSaveRefillHistory([...entries, ...history.filter(row => !entries.some(entry => entry.id === row.id))]);
        entries.forEach(entry => createAuditPost({
          type: assignmentMode ? 'MAPPING' : 'TRANSFER', area: destinationArea, locationCode: destLoc.code || destLoc.fullCode,
          sourceLocation: sourceLoc.code || sourceLoc.fullCode, targetDestination: destLoc.code || destLoc.fullCode,
          productSku: entry.productSku, productName: entry.productName, productImage: entry.productImage,
          photoProof: entry.photoProof, proofBadge: entry.photoProof ? '📸 Photo Proof Attached' : undefined,
          quantityChange: entry.quantity, quantityBefore: entry.stockBefore, quantityAfter: entry.stockAfter,
          unit: 'units', reason: notes.trim() || reasonId, note: `${assignmentMode ? 'Assigned' : 'Transferred'} ${entry.quantity} units of ${entry.productName} from ${sourceLoc.code} to ${destLoc.code}. Ref: ${reference}.`,
          tags: assignmentMode ? ['#ProductAssignment', '#LocationCodeAssigned'] : ['#StockTransfer', `#${sourceArea}`, `#${destinationArea}`],
          author: { id: user?.id || 1, username: user?.username || 'operator', fullName: user?.fullName || 'Stock Controller', role: user?.role || 'STOCK_CONTROLLER' },
        }));
      } catch (error) { console.warn('Transfer posted; local activity history could not be saved', error); }
      setBatchMessage(requests.length + ' products transferred successfully.');
      for (const event of ['products_updated', 'stock_locations_updated', 'refill_history_updated']) window.dispatchEvent(new CustomEvent(event));
      onTransferSuccess?.({ productName: requests.length + ' products', productSku: selectedProducts.map(p => p.sku || p.code).join(', '), quantity: total, unit: 'base units', sourceCode: sourceLoc.code, destCode: destLoc.code, fromArea: sourceArea, toArea: destinationArea, docCode: reference, lines: requests });
      setSelectedItems([]); setTransferProductId('__browser__'); setRefreshVersion(v => v + 1);
      setDocCode('TRF-' + crypto.randomUUID());
    } catch (error) { setBatchMessage(error.message?.includes('No static resource') ? 'Restart the backend to enable multi-product transfers, then retry. No stock was moved by this request.' : error.message || 'Batch failed. No success was confirmed.'); }
    finally { submittingRef.current = false; setIsSubmitting(false); }
  };

  // Execute Transfer Action
  const handleExecuteTransfer = async () => {
    if (submittingRef.current) return;
    if (!balancesReady) { alert('Verify live location balances before transferring.'); return; }
    if (!sourceLoc) {
      alert(isKh ? 'សូមជ្រើសរើសកូដទីតាំងប្រភព (Source Location)!' : 'Please select a source location code!');
      return;
    }
    if (!destLoc) {
      alert(isKh ? 'សូមជ្រើសរើសកូដទីតាំងគោលដៅ (Destination Location)!' : 'Please select a destination location code!');
      return;
    }

    const srcCode = (sourceLoc.code || sourceLoc.fullCode || '').toUpperCase().trim();
    const dstCode = (destLoc.code || destLoc.fullCode || '').toUpperCase().trim();
    if (srcCode === dstCode) {
      alert(isKh ? 'ទីតាំងប្រភព និងគោលដៅមិនអាចដូចគ្នាបានទេ!' : 'Source and destination location codes cannot be identical!');
      return;
    }

    if (!placedProduct) {
      alert(isKh ? 'ទីតាំងប្រភពគ្មានផលិតផលត្រូវផ្ទេរទេ!' : 'No product placed at the source location to transfer!');
      return;
    }

    if (stockFlowArea(sourceLoc) !== sourceArea || stockFlowArea(destLoc) !== destinationArea) {
      alert('Follow Receive Stage → Warehouse → Stock Room → Main Store.');
      return;
    }
    const parsedQty = Number(transferQty);
    if (!Number.isSafeInteger(parsedQty) || parsedQty <= 0) {
      alert(isKh ? 'សូមបញ្ចូលចំនួនផ្ទេរធំជាង ០!' : 'Please enter a transfer quantity greater than 0!');
      return;
    }

    if (parsedQty > sourceBalance) {
      alert(
        isKh
          ? `ចំនួនផ្ទេរ (${parsedQty}) លើសពីស្តុកដែលមាននៅទីតាំងប្រភព (${sourceBalance})!`
          : `Transfer quantity (${parsedQty}) exceeds available stock at source location (${sourceBalance})!`
      );
      return;
    }

    if (!docCode.trim()) { alert('A transfer reference is required.'); return; }
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const prodId = placedProduct.id || placedProduct.code || placedProduct.sku;
      const prodSku = placedProduct.code || placedProduct.sku || String(placedProduct.id);
      const prodName = placedProduct.name || placedProduct.nameEn || placedProduct.description || prodSku;
      const fromLocId = String(sourceLoc.id || srcCode);
      const toLocId = String(destLoc.id || dstCode);
      const fromArea = stockFlowArea(sourceLoc);
      const toArea = (destLoc.area || 'STOCK_ROOM').toUpperCase();

      const reasonObj = TRANSFER_REASONS.find((r) => r.id === reasonId);
      const reasonLabel = isKh ? reasonObj?.kh : reasonObj?.en || reasonId;

      const resp = await stockAPI.transfer({
        productId: String(prodId), fromLocationId: fromLocId, toLocationId: toLocId,
        qty: parsedQty, batchNo: null, refDoc: docCode.trim(),
        reason: notes.trim() ? reasonLabel + ' — ' + notes.trim() : reasonLabel,
        userId: user?.username || user?.fullName || 'Stock Operator', type: 'TRANSFER',
        photoProofUrl: assignmentProof || null,
      });
      if (resp?.success === false || !resp?.data?.id) throw new Error(resp?.message || 'Transfer was not confirmed');
      const movementId = resp.data.id;

      // 3. Record in Local Refill History
      const historyItem = {
        id: `TRF-${Date.now()}`,
        movementId,
        timestamp: new Date().toISOString(),
        locationCode: `${srcCode} ➔ ${dstCode}`,
        fromLocationCode: srcCode,
        toLocationCode: dstCode,
        fromArea,
        toArea,
        operationType: 'TRANSFER',
        transferRoute: `${fromArea} ➔ ${toArea}`,
        productSku: prodSku,
        productName: prodName,
        productImage: placedProduct.imageUrl || DEFAULT_FALLBACK_IMG,
        quantity: parsedQty,
        stockBefore: sourceBalance,
        stockAfter: Math.max(0, sourceBalance - parsedQty),
        destStockBefore: destBalance,
        destStockAfter: destBalance + parsedQty,
        batchLot,
        docCode,
        reason: reasonLabel,
        notes: notes.trim(),
        photoProof: assignmentProof,
        author: getAuditAuthor(user), operator: getAuditAuthor(user).fullName,
      };

      try {
        const rawHistory = localStorage.getItem('bgs_add_product_refill_history');
        const list = rawHistory ? JSON.parse(rawHistory) : [];
        const nextList = [historyItem, ...(Array.isArray(list) ? list.slice(0, 99) : [])];
        safeSaveRefillHistory(nextList);
      } catch {}

      // 4. Create Social Audit Post
      try {
        createAuditPost({
          type: assignmentMode ? 'MAPPING' : 'TRANSFER',
          movementId,
          area: toArea,
          locationCode: dstCode,
          sourceLocation: `${srcCode} (${fromArea})`,
          targetDestination: `${dstCode} (${toArea})`,
          productSku: prodSku,
          productName: prodName,
          productCategory: placedProduct.category || 'Grocery',
          productImage: placedProduct.imageUrl || DEFAULT_FALLBACK_IMG,
          photoProof: assignmentProof,
          proofBadge: assignmentProof ? '📸 Photo Proof Attached' : undefined,
          batchLot,
          quantityChange: parsedQty,
          quantityBefore: sourceBalance,
          quantityAfter: sourceBalance - parsedQty,
          unit: placedProduct.uom || placedProduct.unit || 'units',
          reason: `${reasonLabel} (${srcCode} ➔ ${dstCode})`,
          note: `Transferred ${parsedQty} ${placedProduct.uom || placedProduct.unit || 'UNIT'} from ${srcCode} (${fromArea}) to ${dstCode} (${toArea}). Ref Doc: ${docCode}. Batch: ${batchLot}. Operator: ${user?.fullName || 'Stock Operator'}.`,
          tags: ['#StockTransfer', `#${fromArea}`, `#${toArea}`, '#LocationCodeTransfer'],
          author: {
            id: user?.id || 1,
            username: user?.username || 'operator',
            fullName: user?.fullName || 'Stock Controller',
            role: user?.role || 'STOCK_CONTROLLER',
          },
        });
      } catch (e) {
        console.warn('Audit post logging warning:', e);
      }

      // 5. Update local balances in state
      setSourceBalance((prev) => Math.max(0, prev - parsedQty));
      setDestBalance((prev) => prev + parsedQty);

      // 6. Reset document code for next operation
      setDocCode(`TRF-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomUUID().slice(0, 8)}`);

      // 7. Dispatch sync events across UI
      window.dispatchEvent(new CustomEvent('products_updated'));
      window.dispatchEvent(new CustomEvent('refill_history_updated'));
      window.dispatchEvent(new CustomEvent('stock_locations_updated'));
      window.dispatchEvent(new CustomEvent('store_audit_updated'));

      // 8. Trigger success callback in parent
      if (onTransferSuccess) {
        onTransferSuccess({
          type: 'TRANSFER',
          movementId,
          sourceCode: srcCode,
          destCode: dstCode,
          fromArea,
          toArea,
          productName: prodName,
          productSku: prodSku,
          quantity: parsedQty,
          unit: placedProduct.uom || placedProduct.unit || 'UNIT',
          docCode,
        });
      }
    } catch (err) {
      console.error('Transfer execution error:', err);
      alert(isKh ? `កំហុសក្នុងការផ្ទេរស្តុក៖ ${err.message || err}` : `Failed to execute stock transfer: ${err.message || err}`);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      setRefreshVersion(v => v + 1);
    }
  };

  return (
    <fieldset disabled={isSubmitting} className="space-y-4 min-w-0">
      <p className="text-sm text-slate-500">Add products to the catalog first. Receive or import quantities, then transfer from the location holding the stock. Transfers keep the product barcode and original batches.</p>
      <ProductBrowser products={products} selectedProduct={placedProduct} selectedProducts={selectedProducts} sourceLocation={sourceLoc}
        refreshVersion={refreshVersion} isDark={isDark} assignmentMode={assignmentMode}
        onSelect={toggleProduct} />
      {isBatch && <section className={`rounded-2xl border p-4 ${isDark ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white'}`} aria-label="Selected products">
        <div className="flex justify-between items-center mb-3"><h3 className="font-bold">Selected products ({selectedItems.length})</h3><button type="button" onClick={() => { setSelectedItems([]); setTransferProductId('__browser__'); }}>Clear selection</button></div>
        <p className="text-xs mb-3">Enter each product’s quantity in its base unit. Select up to 200 products. All lines move together, or none move.</p>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left"><th>Product</th><th>At source</th><th>Transfer quantity</th><th>Source after</th><th>Destination after</th><th></th></tr></thead><tbody>{selectedItems.map(item => {
          const p = products.find(p => String(p.id || p.sku || p.code) === item.id); const available = batchStock.source.get(item.id) || 0;
          const qty = Number(item.qty); const invalid = !Number.isSafeInteger(qty) || qty <= 0 || batchReady && qty > available;
          return <tr key={item.id} className="border-t border-slate-500/20"><td className="py-3 pr-3">{p?.nameEn || (typeof p?.name === 'string' ? p.name : p?.name?.en) || item.id}<small className="block opacity-60">{p?.sku || p?.code} · {p?.uom || p?.unit || 'UNIT'}</small></td><td>{batchReady ? available : '—'}</td><td><input type="number" min="1" step="1" aria-label={'Transfer quantity for ' + (p?.nameEn || p?.sku || item.id)} aria-invalid={invalid} value={item.qty} onChange={e => setSelectedItems(items => items.map(row => row.id === item.id ? { ...row, qty: e.target.value } : row))} className="w-24 rounded-lg border bg-transparent p-2"/>{invalid && <small className="block text-red-500">{qty > available && batchReady ? 'Insufficient stock' : 'Enter a positive whole quantity'}</small>}</td><td>{batchReady && !invalid ? available - qty : '—'}</td><td>{batchReady && destLoc && !invalid ? (batchStock.destination.get(item.id) || 0) + qty : '—'}</td><td><button type="button" aria-label={'Remove ' + (p?.nameEn || p?.sku || item.id)} onClick={() => setSelectedItems(items => items.filter(row => row.id !== item.id))}>Remove</button></td></tr>;
        })}</tbody></table></div>
        {batchStock.error && <p role="alert">{batchStock.error} <button type="button" onClick={() => setRefreshVersion(v => v + 1)}>Retry</button></p>}
      </section>}
      {batchMessage && <p role="status">{batchMessage}</p>}
      {loadingBalance && <p role="status">Checking live stock…</p>}
      {balanceError && <p role="alert" className="text-red-500">{balanceError} <button type="button" onClick={() => setRefreshVersion(v => v + 1)}>Retry</button></p>}
      {balancesReady && sourceBalance === 0 && <p role="status">No received stock at this source. Receive stock or choose a location with available quantity.</p>}
      <p className="text-sm">Receive Stage → Warehouse → Stock Room → Main Store. Each transfer deducts the source and adds the same quantity to the destination.</p>
      {/* 1. ROUTE PRESET SELECTOR BUTTONS */}
      <div className="flex flex-wrap items-center gap-2">
        {!assignmentMode && <button type="button" onClick={() => handleSelectRouteType('RCV_TO_WH')}
          className={`rounded-xl border px-4 py-2.5 font-bold ${routeType === 'RCV_TO_WH' ? 'bg-amber-500 text-white' : ''}`}>
          Receive Stage → Warehouse
        </button>}
        <button
          type="button"
          onClick={() => handleSelectRouteType('WH_TO_SR')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold border transition shadow-xs active:scale-95 ${
            routeType === 'WH_TO_SR'
              ? 'bg-amber-500 text-white border-amber-600 shadow-amber-500/20 ring-2 ring-amber-400/40'
              : isDark
              ? 'border-slate-800 bg-slate-900/60 text-slate-300 hover:text-white hover:border-slate-700'
              : 'border-slate-200 bg-white text-slate-700 hover:text-slate-950 hover:bg-slate-50'
          }`}
        >
          <span className="text-base">🏭 ➔ 📦</span>
          <span>{isKh ? 'ឃ្លាំងធំ ➔ ឃ្លាំងស្តុក (Warehouse to Stock Room)' : 'Warehouse ➔ Stock Room'}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectRouteType('SR_TO_STORE')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold border transition shadow-xs active:scale-95 ${
            routeType === 'SR_TO_STORE'
              ? 'bg-sky-500 text-white border-sky-600 shadow-sky-500/20 ring-2 ring-sky-400/40'
              : isDark
              ? 'border-slate-800 bg-slate-900/60 text-slate-300 hover:text-white hover:border-slate-700'
              : 'border-slate-200 bg-white text-slate-700 hover:text-slate-950 hover:bg-slate-50'
          }`}
        >
          <span className="text-base">📦 ➔ 🏬</span>
          <span>{isKh ? 'ឃ្លាំងស្តុក ➔ ធ្នើហាង (Stock Room to Main Store)' : 'Stock Room ➔ Main Store'}</span>
        </button>


      </div>

      {/* 2. SIDE-BY-SIDE SOURCE & DESTINATION LOCATION CONTROLLERS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* SOURCE LOCATION (FROM) */}
        <div className="lg:col-span-6 space-y-3">
          <div
            className={`rounded-2xl border p-4 sm:p-5 apr-card h-full flex flex-col justify-between ${
              isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white shadow-xs'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="apr-step-badge bg-amber-500/20 text-amber-500">1</span>
                  <div>
                    <h3 className={`text-sm sm:text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {isKh ? 'ទីតាំងប្រភព (Source Location)' : 'Source Location (Deduct From)'}
                    </h3>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {routeType === 'WH_TO_SR'
                        ? (isKh ? 'ជ្រើសរើសកូដទីតាំងក្នុងឃ្លាំងធំ (Warehouse)' : 'Select Warehouse racking slot')
                        : routeType === 'SR_TO_STORE'
                        ? (isKh ? 'ជ្រើសរើសកូដធ្នើក្នុងឃ្លាំងស្តុក (Stock Room)' : 'Select Stock Room reserve rack')
                        : (isKh ? 'ជ្រើសរើស ឬស្កែនកូដទីតាំងប្រភព' : 'Scan or pick source slot')}
                    </p>
                  </div>
                </div>
                {sourceLoc && (
                  <span className="rounded-full px-2.5 py-1 text-[11px] font-black uppercase font-mono bg-amber-500/15 text-amber-500 border border-amber-500/30">
                    {stockFlowArea(sourceLoc)}
                  </span>
                )}
              </div>

              {/* Source Search & Scan Input */}
              <div className="relative mb-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></span>
                    <input
                      type="text"
                      value={sourceSearch}
                      onFocus={() => setIsSourceDropdownOpen(true)}
                      onChange={(e) => {
                        setSourceLoc(null);
                        setSourceSearch(e.target.value);
                        setIsSourceDropdownOpen(true);
                      }}
                      placeholder={
                        routeType === 'WH_TO_SR'
                          ? 'Search Warehouse code (e.g. WH-A-R1-L1-S1)...'
                          : routeType === 'SR_TO_STORE'
                          ? 'Search Stock Room code (e.g. SR-A-01-01-01, R1-G3-S2)...'
                          : 'Search source location code...'
                      }
                      className={`w-full rounded-xl border pl-10 pr-9 py-2 text-xs sm:text-sm font-mono transition focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                        isDark
                          ? 'bg-slate-950 border-slate-700 text-white placeholder-slate-500'
                          : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                    {sourceSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setSourceLoc(null);
                          setSourceSearch('');
                          setIsSourceDropdownOpen(false);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setScannerTarget('source');
                      setScannerOpen(true);
                    }}
                    className={`px-3 py-2 rounded-xl border transition font-bold text-xs flex items-center gap-1.5 shrink-0 ${
                      isDark
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-400 hover:bg-amber-500 hover:text-white'
                        : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white'
                    }`}
                    title="Scan Source Barcode"
                  >
                    <span>📷</span>
                    <span className="hidden sm:inline">{isKh ? 'ស្កេន' : 'Scan'}</span>
                  </button>
                </div>

                {/* Autocomplete Dropdown */}
                {isSourceDropdownOpen && (
                  <div
                    className={`absolute z-30 left-0 right-0 top-full mt-1 max-h-56 overflow-y-auto rounded-xl border shadow-xl ${
                      isDark ? 'bg-slate-950 border-slate-700 divide-y divide-slate-800' : 'bg-white border-slate-200 divide-y divide-slate-100'
                    }`}
                  >
                    {filteredSourceLocations.slice(0, 8).map((loc) => {
                      const code = loc.code || loc.fullCode;
                      return (
                        <div
                          key={code}
                          onClick={() => {
                            setSourceLoc(loc);
                            setSourceSearch(code);
                            setIsSourceDropdownOpen(false);
                          }}
                          className={`p-2.5 text-xs cursor-pointer flex items-center justify-between transition ${
                            isDark ? 'hover:bg-slate-800/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <span className="font-mono font-bold text-amber-500">{code}</span>
                            <span className="ml-2 text-[11px] opacity-75">
                              {loc.zoneName || loc.zone || loc.area}
                            </span>
                          </div>
                          {loc.assignedProductSku && (
                            <span className="text-[10px] rounded px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500 font-bold">
                              {loc.assignedProductSku}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Source Slot Active Card */}
              {sourceLoc ? (
                <div
                  className={`p-3.5 rounded-xl border space-y-2.5 ${
                    isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black font-mono text-amber-500">
                      📍 {sourceLoc.code || sourceLoc.fullCode}
                    </span>
                    <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Zone: <strong>{sourceLoc.zoneName || sourceLoc.zone || '—'}</strong> · Rack:{' '}
                      <strong>{sourceLoc.rack || sourceLoc.aisle || '—'}</strong>
                    </span>
                  </div>

                  {placedProduct ? (
                    <div className="flex items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <img
                        src={placedProduct.imageUrl || placedProduct.image || DEFAULT_FALLBACK_IMG}
                        alt=""
                        className="w-12 h-12 rounded-lg object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className={`font-bold text-xs sm:text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {placedProduct.name || placedProduct.nameEn || placedProduct.description}
                        </div>
                        <div className="text-[11px] font-mono opacity-75 flex items-center gap-2 mt-0.5">
                          <span>SKU: {placedProduct.code || placedProduct.sku}</span>
                          <span>UOM: {placedProduct.uom || placedProduct.unit || 'UNIT'}</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-amber-500 py-1">
                      Select a product above to check its received quantity at this source.
                    </div>
                  )}

                  {/* Available Stock Indicator */}
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      {isKh ? 'ស្តុកដែលមាននៅទីតាំងនេះ:' : 'Available at Source Location:'}
                    </span>
                    <span className="text-base font-black font-mono text-amber-500">
                      {loadingBalance ? '…' : sourceBalance} {placedProduct?.uom || placedProduct?.unit || 'units'}
                    </span>
                  </div>
                </div>
              ) : (
                <div
                  className={`p-4 rounded-xl border border-dashed text-center text-xs ${
                    isDark ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-400'
                  }`}
                >
                  {isKh ? 'សូមស្កេន ឬជ្រើសរើសកូដទីតាំងប្រភពខាងលើ' : 'Select or scan a source location code above'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* DESTINATION LOCATION (TO) */}
        <div className="lg:col-span-6 space-y-3">
          <div
            className={`rounded-2xl border p-4 sm:p-5 apr-card h-full flex flex-col justify-between ${
              isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white shadow-xs'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="apr-step-badge bg-sky-500/20 text-sky-500">2</span>
                  <div>
                    <h3 className={`text-sm sm:text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {isKh ? 'ទីតាំងគោលដៅ (Destination Location)' : 'Destination Location (Add To)'}
                    </h3>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {routeType === 'WH_TO_SR'
                        ? (isKh ? 'ជ្រើសរើសធ្នើឃ្លាំងស្តុក (Stock Room Reserve)' : 'Stock Room Reserve Rack target')
                        : routeType === 'SR_TO_STORE'
                        ? (isKh ? 'ជ្រើសរើសធ្នើហាងលក់ (Main Store Sales Shelf)' : 'Customer Sales Shelf target')
                        : (isKh ? 'ជ្រើសរើស ឬស្កែនកូដទីតាំងគោលដៅ' : 'Scan or pick target slot')}
                    </p>
                  </div>
                </div>
                {destLoc && (
                  <span className="rounded-full px-2.5 py-1 text-[11px] font-black uppercase font-mono bg-sky-500/15 text-sky-500 border border-sky-500/30">
                    {destLoc.area || 'DST'}
                  </span>
                )}
              </div>

              {/* 1-Click Auto-Fill Linked Location Suggestion */}
              {linkedTargetCode && (!destLoc || (destLoc.code || destLoc.fullCode) !== linkedTargetCode) && (
                <div
                  className={`mb-2.5 p-2 px-3 rounded-xl border flex items-center justify-between gap-2 text-xs transition ${
                    isDark
                      ? 'border-purple-500/30 bg-purple-500/10 text-purple-300'
                      : 'border-purple-200 bg-purple-50 text-purple-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span>⚡</span>
                    <span className="truncate">
                      {isKh ? 'រកឃើញទីតាំងតភ្ជាប់:' : 'Linked Route:'} <strong className="font-mono">{linkedTargetCode}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoFillLinked}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-purple-600 text-white font-bold text-[11px] hover:bg-purple-700 transition shadow-xs"
                  >
                    {isKh ? 'ជ្រើសយកភ្លាម' : 'Auto-Fill'}
                  </button>
                </div>
              )}

              {/* Destination Search & Scan Input */}
              <div className="relative mb-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></span>
                    <input
                      type="text"
                      value={destSearch}
                      onFocus={() => setIsDestDropdownOpen(true)}
                      onChange={(e) => {
                        setDestLoc(null);
                        setDestSearch(e.target.value);
                        setIsDestDropdownOpen(true);
                      }}
                      placeholder={
                        routeType === 'WH_TO_SR'
                          ? 'Search Stock Room code (e.g. SR-A-01-01-01, R1-G3-S2)...'
                          : routeType === 'SR_TO_STORE'
                          ? 'Search Store Shelf code (e.g. BG01-GRC-D01-S01)...'
                          : 'Search destination location code...'
                      }
                      className={`w-full rounded-xl border pl-10 pr-9 py-2 text-xs sm:text-sm font-mono transition focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                        isDark
                          ? 'bg-slate-950 border-slate-700 text-white placeholder-slate-500'
                          : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                    {destSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setDestLoc(null);
                          setDestSearch('');
                          setIsDestDropdownOpen(false);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setScannerTarget('dest');
                      setScannerOpen(true);
                    }}
                    className={`px-3 py-2 rounded-xl border transition font-bold text-xs flex items-center gap-1.5 shrink-0 ${
                      isDark
                        ? 'border-sky-500/40 bg-sky-500/15 text-sky-400 hover:bg-sky-500 hover:text-white'
                        : 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-600 hover:text-white'
                    }`}
                    title="Scan Destination Barcode"
                  >
                    <span>📷</span>
                    <span className="hidden sm:inline">{isKh ? 'ស្កេន' : 'Scan'}</span>
                  </button>
                </div>

                {/* Autocomplete Dropdown */}
                {isDestDropdownOpen && (
                  <div
                    className={`absolute z-30 left-0 right-0 top-full mt-1 max-h-56 overflow-y-auto rounded-xl border shadow-xl ${
                      isDark ? 'bg-slate-950 border-slate-700 divide-y divide-slate-800' : 'bg-white border-slate-200 divide-y divide-slate-100'
                    }`}
                  >
                    {filteredDestLocations.slice(0, 8).map((loc) => {
                      const code = loc.code || loc.fullCode;
                      return (
                        <div
                          key={code}
                          onClick={() => {
                            setDestLoc(loc);
                            setDestSearch(code);
                            setIsDestDropdownOpen(false);
                          }}
                          className={`p-2.5 text-xs cursor-pointer flex items-center justify-between transition ${
                            isDark ? 'hover:bg-slate-800/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <span className="font-mono font-bold text-sky-500">{code}</span>
                            <span className="ml-2 text-[11px] opacity-75">
                              {loc.zoneName || loc.zone || loc.area}
                            </span>
                          </div>
                          <span className="text-[10px] rounded px-1.5 py-0.5 bg-sky-500/10 text-sky-500 font-bold">
                            {loc.area}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Destination Slot Active Card */}
              {destLoc ? (
                <div
                  className={`p-3.5 rounded-xl border space-y-2.5 ${
                    isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black font-mono text-sky-500">
                      📍 {destLoc.code || destLoc.fullCode}
                    </span>
                    <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Zone: <strong>{destLoc.zoneName || destLoc.zone || '—'}</strong> · Shelf:{' '}
                      <strong>{destLoc.shelf || destLoc.cell || '—'}</strong>
                    </span>
                  </div>

                  {/* Live Forecast after transfer */}
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      {isKh ? 'ស្តុកបច្ចុប្បន្នលើទីតាំងនេះ:' : 'Current on Destination:'}
                    </span>
                    <span className="text-sm font-bold font-mono">
                      {destBalance} {placedProduct?.uom || placedProduct?.unit || 'units'}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className={`text-xs font-bold text-emerald-600 dark:text-emerald-400`}>
                      {isKh ? 'ស្តុកដែលរំពឹងទុកក្រោយផ្ទេរ:' : 'Forecasted after Transfer:'}
                    </span>
                    <span className="text-base font-black font-mono text-emerald-500">
                      {destBalance + (parseInt(transferQty, 10) || 0)} {placedProduct?.uom || placedProduct?.unit || 'units'}
                    </span>
                  </div>
                </div>
              ) : (
                <div
                  className={`p-4 rounded-xl border border-dashed text-center text-xs ${
                    isDark ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-400'
                  }`}
                >
                  {isKh ? 'សូមស្កេន ឬជ្រើសរើសកូដទីតាំងគោលដៅខាងលើ' : 'Select or scan a destination location code above'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. TRANSFER QUANTITY STEPPER & EXECUTION CONTROLLER */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 apr-card ${
          isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white shadow-xs'
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Quantity Stepper */}
          {!isBatch && <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <label className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                {isKh ? 'បរិមាណត្រូវផ្ទេរ (Transfer Quantity) *' : 'Quantity to Transfer *'}
              </label>
              <span className="text-[11px] font-mono text-amber-500 font-bold">
                Max Available: {sourceBalance}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTransferQty((q) => Math.max(1, q - 1))}
                className={`w-11 h-11 rounded-xl border font-bold text-xl flex items-center justify-center shrink-0 transition active:scale-95 ${
                  isDark ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700' : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                −
              </button>

              <input
                type="number"
                min="1"
                max={sourceBalance}
                value={transferQty}
                onChange={(e) => {
                  setTransferQty(e.target.value);
                }}
                className={`flex-1 rounded-xl border py-2.5 text-center text-xl font-black font-mono transition focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                  isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              />

              <button
                type="button"
                onClick={() => setTransferQty((q) => Math.min(sourceBalance, Number(q) + 1))}
                className={`w-11 h-11 rounded-xl border font-bold text-xl flex items-center justify-center shrink-0 transition active:scale-95 ${
                  isDark ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700' : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                +
              </button>
            </div>

            {balancesReady && Number.isSafeInteger(Number(transferQty)) && Number(transferQty) > 0 && Number(transferQty) <= sourceBalance && (
              <p className="text-xs text-emerald-500">After transfer: source {sourceBalance - Number(transferQty)} · destination {destBalance + Number(transferQty)} · total stock unchanged.</p>
            )}
            {/* Quick Chips */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[6, 12, 24, 48, 100].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setTransferQty(Math.min(sourceBalance, n))}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold font-mono transition ${
                    transferQty === n
                      ? 'border-sky-500 bg-sky-500/20 text-sky-400'
                      : isDark
                      ? 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                      : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setTransferQty(Math.max(1, sourceBalance))}
                className="px-2.5 py-1 rounded-lg border text-[11px] font-black font-mono transition border-amber-500/40 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20"
              >
                MAX ({sourceBalance})
              </button>
            </div>
          </div>

          }
          {/* Right: Transfer Document & Reason Setup */}
          <div className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`text-xs font-bold block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {isKh ? 'កូដឯកសារផ្ទេរ (Transfer Ref Doc)' : 'Transfer Reference Code'}
                </label>
                <input
                  type="text"
                  value={docCode}
                  onChange={(e) => setDocCode(e.target.value)}
                  className={`w-full rounded-xl border px-3 py-2 text-xs font-mono font-bold ${
                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>

              <div>
                <label className={`text-xs font-bold block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {isKh ? 'មូលហេតុនៃការផ្ទេរ' : 'Transfer Reason'}
                </label>
                <select
                  value={reasonId}
                  onChange={(e) => setReasonId(e.target.value)}
                  className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold ${
                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                  }`}
                >
                  {TRANSFER_REASONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {isKh ? r.kh : r.en}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={`text-xs font-bold block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {isKh ? 'កំណត់ចំណាំប្រតិបត្តិការ' : 'Operational Notes (Optional)'}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isKh ? 'បញ្ចូលកំណត់ចំណាំបន្ថែម...' : 'e.g. Afternoon replenishment for peak evening hours...'}
                className={`w-full rounded-xl border px-3 py-2 text-xs ${
                  isDark ? 'bg-slate-950 border-slate-700 text-white placeholder-slate-500' : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400'
                }`}
              />
            </div>

            <section className={`rounded-xl border p-4 ${isDark ? 'border-sky-700 bg-slate-900' : 'border-sky-200 bg-sky-50'}`} aria-label="Proof picture upload">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">📸 {isKh ? 'រូបភាពភស្តុតាង' : 'Proof Picture'}</h3>
                  <p className="text-xs text-slate-500">{isKh ? 'បន្ថែមរូបភាពមួយសម្រាប់កំណត់ត្រាផ្ទេរ' : 'Attach one picture to this transfer or assignment. Once attached, it cannot be changed.'}</p>
                </div>
                {assignmentProof && <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-700">Attached · locked</span>}
              </div>
              <input ref={proofInputRef} className="hidden" type="file" accept="image/*" aria-label="Choose proof picture" onChange={handleAssignmentProofSelect} />
              {assignmentProof ? (
                <div className="flex flex-wrap items-center gap-3">
                  <img src={assignmentProof} alt="Attached proof picture" className="h-20 w-20 rounded-lg border object-cover" />
                  <button type="button" className={`rounded-lg border px-4 py-2 text-sm font-bold ${isDark ? 'border-slate-600 text-white' : 'border-sky-300 text-sky-800'}`} onClick={() => setProofPreviewOpen(true)}>View Proof Picture</button>
                </div>
              ) : (
                <button type="button" disabled={proofLoading} onClick={() => proofInputRef.current?.click()} className="w-full rounded-xl bg-sky-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-sky-700 disabled:opacity-60">
                  {proofLoading ? 'Preparing picture…' : '📤 Upload Proof Picture'}
                </button>
              )}
              {proofError && <p role="alert" className="mt-2 text-xs font-semibold text-red-500">{proofError}</p>}
            </section>

            {proofPreviewOpen && assignmentProof && <div role="dialog" aria-modal="true" aria-label="Proof picture" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" onClick={() => setProofPreviewOpen(false)}>
              <button type="button" className="absolute right-5 top-5 rounded-lg bg-white px-3 py-2 font-bold text-slate-900" onClick={() => setProofPreviewOpen(false)}>Close</button>
              <img src={assignmentProof} alt="Proof picture" className="max-h-[90vh] max-w-[95vw] rounded-xl object-contain" onClick={event => event.stopPropagation()} />
            </div>}

            {/* Execute Button */}
            <div className="pt-2">
              <button
                type="button"
                disabled={isBatch ? isSubmitting || proofLoading || !batchValid || !destLoc || !docCode.trim() : isSubmitting || proofLoading || !balancesReady || !placedProduct || !sourceLoc || !destLoc || (sourceLoc.id && destLoc.id ? sourceLoc.id === destLoc.id : String(sourceLoc.code || sourceLoc.fullCode).toUpperCase() === String(destLoc.code || destLoc.fullCode).toUpperCase()) || !Number.isSafeInteger(Number(transferQty)) || Number(transferQty) <= 0 || Number(transferQty) > sourceBalance || !docCode.trim()}
                onClick={isBatch ? executeBatch : handleExecuteTransfer}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-black text-sm shadow-lg shadow-sky-500/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>{isKh ? 'កំពុងផ្ទេរស្តុក...' : 'Processing Location Transfer...'}</span>
                  </>
                ) : (
                  <>
                    <span className="text-base">🚀</span>
                    <span>
                      {isBatch ? `Confirm Transfer: ${selectedItems.length} products from ${sourceLoc?.code || 'Source'} → ${destLoc?.code || 'Destination'}` : isKh
                        ? `បញ្ជាក់ការផ្ទេរ ${transferQty} ${placedProduct?.uom || placedProduct?.unit || 'units'} ពី ${sourceLoc?.code || 'Source'} ➔ ${destLoc?.code || 'Destination'}`
                        : `Confirm Transfer: ${transferQty} ${placedProduct?.uom || placedProduct?.unit || 'units'} from ${sourceLoc?.code || 'Source'} ➔ ${destLoc?.code || 'Destination'}`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. CAMERA BARCODE SCANNER MODAL */}
      {scannerOpen && (
        <CameraBarcodeScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onDetected={handleScannerDetected}
          title={
            scannerTarget === 'source'
              ? (isKh ? 'ស្កេនបារកូដទីតាំងប្រភព (Source Slot)' : 'Scan Source Location Barcode')
              : (isKh ? 'ស្កេនបារកូដទីតាំងគោលដៅ (Destination Slot)' : 'Scan Destination Location Barcode')
          }
        />
      )}
    </fieldset>
  );
}
