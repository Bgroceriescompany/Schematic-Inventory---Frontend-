import { requestDeleteConfirmation } from '../utils/confirmDelete';
import { useLocationStock } from '../hooks/useLocationStock';
import LocationConnections, { LocationConnectionSummary } from '../components/LocationConnections';
import { useLocationConnections } from '../hooks/useLocationConnections';
import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Barcode, getBarcodeSvgHtml } from '../utils/barcodeGenerator';
import { parseLocationCode, getCategoryInfo } from '../utils/planogramData';
import { blockArea, blockCode, setBlockProduct } from '../mapping/db';
import { useAuth } from '../mapping/auth';
import { useRoles } from '../mapping/roles';
import { canPrintLabelAreas } from '../utils/labelAreaAccess';
import { useLang } from '../mapping/i18n';
import { useStore } from '../mapping/store';
import { PageHeader, StatCard, StatGrid, SearchBox, EmptyState } from '../components/ui';
import { getAuditAuthor, createAuditPost } from '../services/auditService';
import { getProductImage } from '../utils/productMeta';
import LocationDetailModal from '../components/LocationDetailModal';

export default function LocationProductsPage({
  locationCode,
  onBack,
  onSelectLocation,
}) {
  const {
    db,
    act,
    isBackendConnected,
    assignProductToBlock,
    unassignProductFromBlock,
    fetchLocationCodeEntity,
    refreshFromBackend,
    saveProductEntity,
    viewLocations,
    setActiveTab,
  } = useStore();
  const { t, pick } = useLang();
  const { user } = useAuth();
  const { getRolePermission, isRoleAdmin } = useRoles();
  const { stockedProductsAt, stockError, stockLoading, refreshStock } = useLocationStock(locationCode);

  // Search & Filter State (Default to OCCUPIED: show placed products)
  const [searchQuery, setSearchQuery] = useState('');
  const [slotFilter, setSlotFilter] = useState('OCCUPIED'); // 'OCCUPIED' (All Placed Products) | 'CURRENT' (Target Slot Only)
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedBarcode, setCopiedBarcode] = useState(false);
  const [showLocationDetailModal, setShowLocationDetailModal] = useState(false);

  // Quick Stock-Up Modal State (Allows stocking up a product multiple times)
  const [stockUpProduct, setStockUpProduct] = useState(null);
  const [stockUpSlot, setStockUpSlot] = useState('');
  const [stockUpQty, setStockUpQty] = useState(10);
  const [stockUpLot, setStockUpLot] = useState('');
  const [stockUpNotes, setStockUpNotes] = useState('');
  const [isSubmittingStockUp, setIsSubmittingStockUp] = useState(false);
  const [stockUpSuccessMsg, setStockUpSuccessMsg] = useState('');

  // Add / Stock Up Another Product to Location Modal State
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [addProductId, setAddProductId] = useState('');
  const [addProductQty, setAddProductQty] = useState(10);

  // Refill / Stock-Up History State
  const [refillHistory, setRefillHistory] = useState(() => {
    try {
      const raw = localStorage.getItem('bgs_add_product_refill_history');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const reloadRefillHistory = useCallback(() => {
    try {
      const raw = localStorage.getItem('bgs_add_product_refill_history');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRefillHistory(parsed);
      }
    } catch {}
  }, []);

  useEffect(() => {
    reloadRefillHistory();
    const handleStorageChange = () => reloadRefillHistory();
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('stock_locations_updated', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('stock_locations_updated', handleStorageChange);
    };
  }, [reloadRefillHistory]);

  const handleNavigateToRefill = (code = targetLocCode, mode = 'transfer', product = null) => {
    if (mode === 'refill') mode = 'transfer';
    sessionStorage.setItem('stock_target_route', '/admin/products/add-product-refill-location');
    sessionStorage.setItem('stock_target_location', code);
    sessionStorage.setItem('stock_target_mode', mode);
    if (product) {
      if (product.id) sessionStorage.setItem('stock_target_product_id', String(product.id));
      if (product.sku) sessionStorage.setItem('stock_target_product_sku', String(product.sku));
    }
    if (setActiveTab) setActiveTab('stock');
    window.dispatchEvent(
      new CustomEvent('navigate_to_stock', {
        detail: {
          route: '/admin/products/add-product-refill-location',
          locationCode: code,
          mode,
          productId: product?.id,
          productSku: product?.sku,
        },
      })
    );
  };

  // Quick assign modal state
  const [assignSlotId, setAssignSlotId] = useState(null);
  const [assignProductId, setAssignProductId] = useState('');
  const [assignError, setAssignError] = useState(null);
  const [isAssigning, setIsAssigning] = useState(false);

  // Live Backend Entity state
  const [liveEntity, setLiveEntity] = useState(null);
  const [isSyncingEntity, setIsSyncingEntity] = useState(false);

  // Active target location resolution
  const targetLocCode = locationCode || db.blocks[0]?.code || '';
  const parsed = useMemo(() => parseLocationCode(targetLocCode), [targetLocCode]);
  const cat = useMemo(
    () => parsed?.categoryInfo || getCategoryInfo(parsed?.category),
    [parsed]
  );

  // Locate the target block in db.blocks
  const targetBlock = useMemo(() => {
    return (
      db.blocks.find(
        (b) => String(b.code || b.locationCode || '').trim().toUpperCase() === targetLocCode.trim().toUpperCase()
      ) || null
    );
  }, [db.blocks, targetLocCode]);

  const barcodeVal = parsed?.barcode || targetBlock?.barcode || targetLocCode;

  // Linked Stock Room resolution
  const linkedInfo = useLocationConnections(targetLocCode, targetBlock, db);
  const area = linkedInfo.area;
  const canPrintItems = items => canPrintLabelAreas(items.map(item => blockArea(db, item.block) || item.parsed?.area || area),
    (m, f) => getRolePermission(user?.role, m, f), isRoleAdmin(user?.role));

  // Hierarchy lookup
  const floor = targetBlock ? db.floors.find((f) => f.id === targetBlock.floorId) : null;
  const table = floor ? db.tables.find((t) => t.id === floor.tableId) : null;
  const zone = table ? db.zones.find((z) => z.id === table.zoneId) : null;

  // Refill history specifically for this location
  const locationRefillHistory = useMemo(() => {
    if (!targetLocCode) return [];
    const clean = targetLocCode.trim().toUpperCase();
    return (Array.isArray(refillHistory) ? refillHistory : []).filter((r) => {
      const loc = (r.locationCode || r.targetLocation || '').trim().toUpperCase();
      return loc === clean;
    });
  }, [refillHistory, targetLocCode]);

  // Helper to test if a product has this location code in any assigned location property
  const productMatchesLocation = (product, targetLocCode) => {
    if (!product || !targetLocCode) return false;
    const clean = String(targetLocCode).trim().toUpperCase();
    const candidates = [
      product.locationCode,
      product.location,
      product.mainStoreLocationCode,
      product.mainStoreLocation,
      product.storeLocationCode,
      product.stockRoomLocationCode,
      product.stockRoomLocation,
      product.stockLocationCode,
      product.warehouseLocationCode,
      product.warehouseLocation,
      product.linkedStoreLocation,
      product.linkedStockRoom,
      product.linkedWarehouse,
      ...(Array.isArray(product.locations) ? product.locations : []),
      ...(Array.isArray(product.linkedWarehouseLocations) ? product.linkedWarehouseLocations : []),
      ...(Array.isArray(product.linkedStoreLocations) ? product.linkedStoreLocations : []),
    ];
    return candidates.some((loc) => {
      if (!loc) return false;
      const str = String(loc).trim().toUpperCase();
      if (str === clean) return true;
      if (str.includes(',') || str.includes(';')) {
        return str.split(/[,;]+/).map((s) => s.trim().toUpperCase()).includes(clean);
      }
      return false;
    });
  };

  // Resolve ALL products associated with targetLocCode (Supports multiple products per location code!)
  const productsAtTargetLocation = useMemo(() => stockedProductsAt(targetLocCode), [stockedProductsAt, targetLocCode]);

  // Resolve all slots in this Bay / Fixture
  const baySlots = useMemo(() => {
    if (!targetBlock) {
      if (parsed?.isValid) {
        return [{
          id: `virtual-${targetLocCode}`,
          code: targetLocCode,
          locationCode: targetLocCode,
          cell: parsed.cell,
          position: parsed.position,
          categoryEn: parsed.categoryEn,
          categoryKm: parsed.categoryKm,
          categoryDesc: parsed.categoryDesc,
          productId: null,
        }];
      }
      return [];
    }
    let slots = floor ? db.blocks.filter((b) => b.floorId === floor.id) : [];

    if (slots.length <= 1 && parsed?.isValid) {
      const matched = db.blocks.filter((b) => {
        const p = parseLocationCode(b.code || b.locationCode || '');
        return (
          p &&
          p.round === parsed.round &&
          p.side === parsed.side &&
          p.block === parsed.block
        );
      });
      if (matched.length > 0) slots = matched;
    }

    if (!slots || slots.length === 0) {
      slots = targetBlock ? [targetBlock] : [];
    }

    return [...slots].filter(Boolean).sort((a, b) => {
      const pa = parseLocationCode(a?.code || a?.locationCode || '');
      const pb = parseLocationCode(b?.code || b?.locationCode || '');
      const cellA = parseInt((pa?.cell || a?.cell || '').replace(/\D/g, '') || '0', 10);
      const cellB = parseInt((pb?.cell || b?.cell || '').replace(/\D/g, '') || '0', 10);
      if (cellA !== cellB) return cellA - cellB;
      const posA = parseInt((pa?.position || a?.position || '').replace(/\D/g, '') || '0', 10);
      const posB = parseInt((pb?.position || b?.position || '').replace(/\D/g, '') || '0', 10);
      return posA - posB;
    });
  }, [db.blocks, targetBlock, floor, parsed, targetLocCode]);

  // All Placed Products across this Bay / Fixture (Only items that have real products, multiple per slot supported)
  const allPlacedProducts = useMemo(() => {
    const list = [];
    const seen = new Set();

    // 1. First include all products specifically placed at target location
    productsAtTargetLocation.forEach((p) => {
      const key = `${targetLocCode}__${p.id || p.sku}`;
      if (!seen.has(key)) {
        seen.add(key);
        const mapping = db.mappings.find(
          (m) => m.storeBlockId === targetBlock?.id || m.stockBlockId === targetBlock?.id
        );
        let pairedBlock = null;
        if (mapping) {
          const pairedId = area === 'STORE' ? mapping.stockBlockId : mapping.storeBlockId;
          pairedBlock = db.blocks.find((blk) => blk.id === pairedId);
        }
        const pairedCode = pairedBlock
          ? pairedBlock.code || blockCode(db, pairedBlock)
          : mapping?.code || null;

        list.push({
          id: `target-${p.id || p.sku}`,
          code: targetLocCode,
          parsed,
          product: p,
          isCurrent: true,
          hasProduct: true,
          block: targetBlock || { id: `target-blk-${targetLocCode}`, code: targetLocCode },
          mapping,
          pairedCode,
        });
      }
    });

    // 2. Include products placed on other slots in this bay fixture
    baySlots.forEach((b) => {
      const code = b.code || b.locationCode || blockCode(db, b);
      const isCurrent = (code || '').toUpperCase() === (targetLocCode || '').toUpperCase();
      if (isCurrent && productsAtTargetLocation.length > 0) return; // already handled

      const slotParsed = parseLocationCode(code);
      const slotProds = stockedProductsAt(code);

      slotProds.forEach((p) => {
        const key = `${code}__${p.id || p.sku}`;
        if (!seen.has(key)) {
          seen.add(key);
          const mapping = db.mappings.find(
            (m) => m.storeBlockId === b.id || m.stockBlockId === b.id
          );
          let pairedBlock = null;
          if (mapping) {
            const pairedId = area === 'STORE' ? mapping.stockBlockId : mapping.storeBlockId;
            pairedBlock = db.blocks.find((blk) => blk.id === pairedId);
          }
          const pairedCode = pairedBlock
            ? pairedBlock.code || blockCode(db, pairedBlock)
            : mapping?.code || null;

          list.push({
            id: `bay-${b.id}-${p.id || p.sku}`,
            code,
            parsed: slotParsed,
            product: p,
            isCurrent,
            hasProduct: true,
            block: b,
            mapping,
            pairedCode,
          });
        }
      });
    });

    return list;
  }, [stockedProductsAt, productsAtTargetLocation, baySlots, targetLocCode, targetBlock, parsed, db, area]);

  // Enriched slot items for the visual matrix and label printing
  const enrichedSlots = useMemo(() => {
    return baySlots.map((b) => {
      const code = b.code || b.locationCode || blockCode(db, b);
      const slotParsed = parseLocationCode(code);
      const isCurrent = (code || '').toUpperCase() === (targetLocCode || '').toUpperCase();
      const prodsForSlot = stockedProductsAt(code);
      const prod = prodsForSlot[0] || null;

      const mapping = db.mappings.find(
        (m) => m.storeBlockId === b.id || m.stockBlockId === b.id
      );
      let pairedBlock = null;
      if (mapping) {
        const pairedId = area === 'STORE' ? mapping.stockBlockId : mapping.storeBlockId;
        pairedBlock = db.blocks.find((blk) => blk.id === pairedId);
      }
      const pairedCode = pairedBlock
        ? pairedBlock.code || blockCode(db, pairedBlock)
        : mapping?.code || null;

      return {
        block: b,
        code,
        parsed: slotParsed,
        product: prod,
        allSlotProducts: prodsForSlot,
        mapping,
        pairedCode,
        isCurrent,
        hasProduct: prodsForSlot.length > 0,
      };
    });
  }, [stockedProductsAt, baySlots, db.products, db.mappings, db.blocks, area, targetLocCode, productsAtTargetLocation]);

  // Visual Matrix Slots: All shelf positions in the fixture
  const visualMatrixSlots = enrichedSlots;

  // Filtered placed products for catalog
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = slotFilter === 'CURRENT'
      ? allPlacedProducts.filter((item) => item.isCurrent)
      : allPlacedProducts;

    if (!q) return list;

    return list.filter((item) => {
      const text = `${item.code} ${item.product?.nameEn || ''} ${item.product?.nameKm || ''} ${item.product?.sku || ''} ${item.product?.barcode || ''} ${item.parsed?.cell || ''} ${item.parsed?.position || ''}`.toLowerCase();
      return text.includes(q);
    });
  }, [allPlacedProducts, slotFilter, searchQuery]);

  const totalStockUnits = useMemo(() => {
    return allPlacedProducts.reduce(
      (sum, s) => sum + (Number(s.product?.stock ?? s.product?.onHand ?? 0) || 0),
      0
    );
  }, [allPlacedProducts]);

  const totalEstimatedValue = useMemo(() => {
    return allPlacedProducts.reduce(
      (sum, s) =>
        sum + (Number(s.product?.price || 0) * (Number(s.product?.stock ?? s.product?.onHand ?? 0) || 0)),
      0
    );
  }, [allPlacedProducts]);

  // Handlers
  const handleCopyCode = () => {
    navigator.clipboard?.writeText(targetLocCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyBarcode = () => {
    navigator.clipboard?.writeText(barcodeVal);
    setCopiedBarcode(true);
    setTimeout(() => setCopiedBarcode(false), 2000);
  };

  const handlePrintSingleLabel = (item) => {
    if (!canPrintItems([item])) return;
    const printWindow = window.open('', '_blank', 'width=560,height=440');
    if (!printWindow) {
      alert('Pop-up blocked. Please allow pop-ups to print shelf label.');
      return;
    }

    const bVal = item.parsed?.barcode || item.code;
    const barcodeSvg = getBarcodeSvgHtml(bVal, {
      width: 1.8,
      height: 48,
      displayValue: false,
    });

    const categoryTitle =
      item.parsed?.categoryEn || item.parsed?.categoryDesc || 'General';
    const categoryKm = item.parsed?.categoryKm || '';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Shelf Label - ${item.code}</title>
          <style>
            @page { size: 80mm 50mm; margin: 3mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              margin: 0; padding: 6px; color: #0f172a; background: #ffffff;
            }
            .label-card {
              border: 2px solid #0f172a; border-radius: 6px; padding: 8px 10px;
              box-sizing: border-box; height: 100%; display: flex; flex-direction: column;
              justify-content: space-between;
            }
            .header {
              display: flex; justify-content: space-between; align-items: center;
              border-bottom: 1.5px solid #0f172a; padding-bottom: 4px; margin-bottom: 6px;
            }
            .brand { font-size: 13px; font-weight: 900; letter-spacing: 0.5px; }
            .dept {
              font-size: 11px; font-weight: 700; background: #0f172a; color: #fff;
              padding: 2px 6px; border-radius: 4px;
            }
            .code { font-size: 15px; font-weight: 900; font-family: monospace; letter-spacing: 0.5px; }
            .prod-title { font-size: 12px; font-weight: 800; color: #1e293b; margin: 2px 0; }
            .barcode-wrap { text-align: center; margin: 4px 0; }
            .barcode-text { font-size: 11px; font-family: monospace; font-weight: 700; letter-spacing: 1px; }
            .footer {
              display: flex; justify-content: space-between; font-size: 9px; color: #64748b;
              border-top: 1px dashed #cbd5e1; padding-top: 4px;
            }
          </style>
        </head>
        <body>
          <div class="label-card">
            <div class="header">
              <div class="brand">🏪 B'GROCERIES HYPERSTORE (BG01)</div>
              <div class="dept">${item.parsed?.category || 'PRO'}</div>
            </div>
            <div class="code">${item.code}</div>
            <div class="prod-title">${item.product?.nameEn || categoryTitle} ${categoryKm ? '• ' + categoryKm : ''}</div>
            <div class="barcode-wrap">
              ${barcodeSvg}
              <div class="barcode-text">${bVal}</div>
            </div>
            <div class="footer">
              <span>Tier: ${item.parsed?.cell || '-'} | Pos: ${item.parsed?.position || '-'}</span>
              <span>SKU: ${item.product?.sku || 'N/A'} | Price: $${Number(item.product?.price || 0).toFixed(2)}</span>
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handlePrintAllBayLabels = () => {
    if (!canPrintItems(enrichedSlots)) return;
    const printWindow = window.open('', '_blank', 'width=780,height=600');
    if (!printWindow) {
      alert('Pop-up blocked. Please allow pop-ups to print shelf labels.');
      return;
    }

    const labelsHtml = enrichedSlots
      .map((item) => {
        const bVal = item.parsed?.barcode || item.code;
        const barcodeSvg = getBarcodeSvgHtml(bVal, {
          width: 1.6,
          height: 42,
          displayValue: false,
        });
        const categoryTitle =
          item.parsed?.categoryEn || item.parsed?.categoryDesc || 'General';

        return `
          <div class="label-card">
            <div class="header">
              <div class="brand">🏪 B'GROCERIES (BG01)</div>
              <div class="dept">${item.parsed?.category || 'PRO'}</div>
            </div>
            <div class="code">${item.code}</div>
            <div class="prod-title">${item.product?.nameEn || categoryTitle}</div>
            <div class="barcode-wrap">
              ${barcodeSvg}
              <div class="barcode-text">${bVal}</div>
            </div>
            <div class="footer">
              <span>Tier: ${item.parsed?.cell || '-'} | Pos: ${item.parsed?.position || '-'}</span>
              <span>SKU: ${item.product?.sku || 'N/A'} | Price: $${Number(item.product?.price || 0).toFixed(2)}</span>
            </div>
          </div>
        `;
      })
      .join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Shelf Labels Batch - Bay ${floor?.nameEn || parsed?.block || 'Location'}</title>
          <style>
            @page { size: 80mm 50mm; margin: 3mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              margin: 0; padding: 4px; color: #0f172a; background: #ffffff;
            }
            .label-card {
              page-break-after: always;
              border: 2px solid #0f172a; border-radius: 6px; padding: 8px 10px;
              box-sizing: border-box; height: 100vh; max-height: 46mm; display: flex; flex-direction: column;
              justify-content: space-between; margin-bottom: 6mm;
            }
            .header {
              display: flex; justify-content: space-between; align-items: center;
              border-bottom: 1.5px solid #0f172a; padding-bottom: 4px;
            }
            .brand { font-size: 12px; font-weight: 900; }
            .dept { font-size: 10px; font-weight: 700; background: #0f172a; color: #fff; padding: 2px 5px; border-radius: 3px; }
            .code { font-size: 14px; font-weight: 900; font-family: monospace; margin: 2px 0; }
            .prod-title { font-size: 11px; font-weight: 800; color: #1e293b; }
            .barcode-wrap { text-align: center; }
            .barcode-text { font-size: 10px; font-family: monospace; font-weight: 700; }
            .footer { display: flex; justify-content: space-between; font-size: 9px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 2px; }
          </style>
        </head>
        <body>
          ${labelsHtml}
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 800);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const loadLiveEntity = React.useCallback(async () => {
    if (!targetLocCode || !fetchLocationCodeEntity) return;
    setIsSyncingEntity(true);
    try {
      const ent = await fetchLocationCodeEntity(targetLocCode);
      setLiveEntity(ent);
    } catch (err) {
      console.warn('Could not fetch live location entity:', err);
    } finally {
      setIsSyncingEntity(false);
    }
  }, [targetLocCode, fetchLocationCodeEntity]);

  React.useEffect(() => {
    loadLiveEntity();
  }, [loadLiveEntity]);

  const handleAssignToSlot = async (e) => {
    e.preventDefault();
    if (!assignSlotId || !assignProductId) return;
    setAssignError(null);
    setIsAssigning(true);
    try {
      if (assignProductToBlock) {
        const res = await assignProductToBlock(assignSlotId, assignProductId, { append: true });
        if (res && res.success === false) {
          setAssignError(res.error || t('err.failed'));
        } else {
          setAssignSlotId(null);
          setAssignProductId('');
          await loadLiveEntity();
        }
      } else {
        const err = act((d) => setBlockProduct(d, assignSlotId, assignProductId));
        if (err) {
          setAssignError(t(err));
        } else {
          setAssignSlotId(null);
          setAssignProductId('');
        }
      }
    } catch (err) {
      setAssignError(err.message || 'Failed to assign product');
    } finally {
      setIsAssigning(false);
    }
  };

  // ACTION: CONFIRM QUICK STOCK UP (+REFILL) - Supports stocking up multiple times!
  const handleConfirmStockUp = async (e) => {
    if (e) e.preventDefault();
    if (!stockUpProduct) return;
    const qty = parseInt(stockUpQty, 10);
    if (isNaN(qty) || qty <= 0) {
      alert('Please enter a valid stock-up quantity (greater than 0).');
      return;
    }

    setIsSubmittingStockUp(true);
    try {
      const currentStock = parseInt(stockUpProduct.stock ?? stockUpProduct.onHand ?? 0, 10);
      const newStock = currentStock + qty;
      const targetSlotCode = stockUpSlot || targetLocCode;

      // 1. Update product entity
      const updatedProd = {
        ...stockUpProduct,
        stock: newStock,
        onHand: newStock,
        stockQty: newStock,
        locationCode: targetSlotCode,
      };

      if (saveProductEntity) {
        await saveProductEntity(updatedProd);
      } else {
        act((d) => ({
          ...d,
          products: (d.products || []).map((p) => (p.id === stockUpProduct.id ? updatedProd : p)),
        }));
      }

      // 2. Audit post
      try {
        createAuditPost({
          type: 'REFILL',
          locationCode: targetSlotCode,
          locationName: `${parsed?.categoryEn || parsed?.category || 'Zone'} · Tier ${parsed?.cell || 'R1'} · Pos ${parsed?.position || '01'}`,
          productSku: stockUpProduct.sku,
          productName: stockUpProduct.nameEn || stockUpProduct.name || stockUpProduct.sku,
          productCategory: stockUpProduct.category || parsed?.categoryEn || 'General',
          productImage: getProductImage(stockUpProduct) || stockUpProduct.image || stockUpProduct.imageUrl || '',
          quantityBefore: currentStock,
          quantityAfter: newStock,
          quantityChange: qty,
          unit: stockUpProduct.uom || 'units',
          status: 'VERIFIED',
          proofBadge: '✓ Quick Stock-Up Verified',
          note: stockUpNotes.trim() || `Stocked up +${qty} units to location ${targetSlotCode}. Lot: ${stockUpLot || 'N/A'}. New total on-hand: ${newStock} units.`,
          tags: ['#QuickStockUp', '#Refill', area === 'STOCK_ROOM' ? '#StockRoom' : '#StoreShelf'],
        });
      } catch (err) {
        console.warn('Audit post logging error:', err);
      }

      // 3. Record in refill history
      const historyRecord = {
        id: `REF-${Date.now()}`,
        timestamp: new Date().toISOString(),
        locationCode: targetSlotCode,
        targetLocation: targetSlotCode,
        area,
        productSku: stockUpProduct.sku,
        productName: stockUpProduct.nameEn || stockUpProduct.name || stockUpProduct.sku,
        quantity: qty,
        stockBefore: currentStock,
        stockAfter: newStock,
        batchLot: stockUpLot || 'N/A',
        notes: stockUpNotes.trim(),
        author: getAuditAuthor(), operator: getAuditAuthor().fullName,
      };

      const updatedHistory = [historyRecord, ...(Array.isArray(refillHistory) ? refillHistory : []).slice(0, 99)];
      setRefillHistory(updatedHistory);
      try {
        localStorage.setItem('bgs_add_product_refill_history', JSON.stringify(updatedHistory));
        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: [] }));
      } catch {}

      setStockUpSuccessMsg(`✓ Successfully stocked up +${qty} units of ${stockUpProduct.nameEn || stockUpProduct.sku} at ${targetSlotCode}! New on-hand: ${newStock} units.`);
      setTimeout(() => setStockUpSuccessMsg(''), 6000);

      setStockUpProduct(null);
      setStockUpQty(10);
      setStockUpLot('');
      setStockUpNotes('');
    } catch (err) {
      alert('Error during stock-up: ' + (err.message || 'Unknown error'));
    } finally {
      setIsSubmittingStockUp(false);
    }
  };

  // ACTION: ADD / STOCK UP ANOTHER PRODUCT TO LOCATION CODE
  const handleConfirmAddProductToLocation = async (e) => {
    if (e) e.preventDefault();
    if (!addProductId) return;

    const prodToAssign = (db.products || []).find((p) => p.id === addProductId);
    if (!prodToAssign) return;

    setIsSubmittingStockUp(true);
    try {
      const qty = parseInt(addProductQty, 10) || 0;
      const currentStock = parseInt(prodToAssign.stock ?? prodToAssign.onHand ?? 0, 10);
      const newStock = currentStock + qty;

      const updatedProd = {
        ...prodToAssign,
        locationCode: targetLocCode,
        stock: newStock,
        onHand: newStock,
        stockQty: newStock,
      };

      // 1. Assign to block if block exists
      if (targetBlock && assignProductToBlock) {
        await assignProductToBlock(targetBlock.id, prodToAssign.id, { append: true }).catch(() => null);
      }

      // 2. Save product entity
      if (saveProductEntity) {
        await saveProductEntity(updatedProd);
      }

      // 3. Create Audit Post
      try {
        createAuditPost({
          type: 'MAPPING',
          locationCode: targetLocCode,
          locationName: `${parsed?.categoryEn || parsed?.category || 'Zone'} · Tier ${parsed?.cell || 'R1'} · Pos ${parsed?.position || '01'}`,
          productSku: prodToAssign.sku,
          productName: prodToAssign.nameEn || prodToAssign.name || prodToAssign.sku,
          productCategory: prodToAssign.category || parsed?.categoryEn || 'General',
          productImage: getProductImage(prodToAssign) || prodToAssign.image || prodToAssign.imageUrl || '',
          quantityBefore: currentStock,
          quantityAfter: newStock,
          quantityChange: qty,
          unit: prodToAssign.uom || 'units',
          status: 'VERIFIED',
          proofBadge: '✓ Product Placed at Location Slot',
          note: `Assigned product ${prodToAssign.nameEn} (${prodToAssign.sku}) to location code ${targetLocCode} with initial stock of ${newStock} units.`,
          tags: ['#ProductPlacement', '#LocationAssigned', area === 'STOCK_ROOM' ? '#StockRoom' : '#StoreShelf'],
        });
      } catch (err) {
        console.warn('Audit post logging error:', err);
      }

      // 4. Refill history record if quantity > 0
      if (qty > 0) {
        const historyRecord = {
          id: `REF-${Date.now()}`,
          timestamp: new Date().toISOString(),
          locationCode: targetLocCode,
          targetLocation: targetLocCode,
          area,
          productSku: prodToAssign.sku,
          productName: prodToAssign.nameEn || prodToAssign.name || prodToAssign.sku,
          quantity: qty,
          stockBefore: currentStock,
          stockAfter: newStock,
          batchLot: 'INITIAL-STOCK',
          notes: 'Product assigned and stocked up at location',
          author: getAuditAuthor(), operator: getAuditAuthor().fullName,
        };
        const updatedHistory = [historyRecord, ...(Array.isArray(refillHistory) ? refillHistory : []).slice(0, 99)];
        setRefillHistory(updatedHistory);
        try {
          localStorage.setItem('bgs_add_product_refill_history', JSON.stringify(updatedHistory));
          window.dispatchEvent(new Event('storage'));
          window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: [] }));
        } catch {}
      }

      setStockUpSuccessMsg(`✓ Successfully placed ${prodToAssign.nameEn || prodToAssign.sku} at ${targetLocCode} (Stock: ${newStock} units)!`);
      setTimeout(() => setStockUpSuccessMsg(''), 6000);

      setShowAddProductModal(false);
      setAddProductId('');
      setAddProductQty(10);
    } catch (err) {
      alert('Error placing product: ' + (err.message || 'Unknown error'));
    } finally {
      setIsSubmittingStockUp(false);
    }
  };

  const handleUnassignSlot = async (slotBlockId, productId) => {
    if ((await requestDeleteConfirmation('Remove product from this shelf location?'))) {
      try {
        if (slotBlockId && unassignProductFromBlock) {
          await unassignProductFromBlock(slotBlockId, productId);
          await loadLiveEntity();
        }
        if (productId && saveProductEntity) {
          const prod = (db.products || []).find((p) => p.id === productId);
          if (prod && prod.locationCode === targetLocCode) {
            await saveProductEntity({ ...prod, locationCode: null });
          }
        }
      } catch (err) {
        alert('Failed to remove product: ' + err.message);
      }
    }
  };

  const handleGoBack = () => {
    if (onBack) onBack();
    else if (viewLocations) viewLocations();
  };

  return (
    <div className="page" style={{ maxWidth: '1440px', margin: '0 auto', padding: 'clamp(0.75rem, 2vw, 1.5rem)', paddingBottom: '3rem', width: '100%', boxSizing: 'border-box' }}>
      {stockLoading && <p role="status">Refreshing location stock…</p>}
      {stockError && <p role="alert">{stockError} <button type="button" onClick={refreshStock}>Retry</button></p>}
      {/* Top Navigation & Breadcrumbs Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginBottom: '1rem',
          width: '100%',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', flex: '1 1 auto', minWidth: 0 }}>
          <button
            type="button"
            className="btn small ghost"
            onClick={handleGoBack}
            style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.4rem', whiteSpace: 'nowrap' }}
          >
            ← Back to Store Map
          </button>

          {/* Breadcrumb links */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.82rem',
              color: '#64748b',
              flexWrap: 'wrap',
              minWidth: 0,
            }}
          >
            <span style={{ cursor: 'pointer', color: '#0284c7', whiteSpace: 'nowrap' }} onClick={handleGoBack}>
              Store Locations
            </span>
            <span>›</span>
            <span style={{ whiteSpace: 'nowrap' }}>{zone ? pick(zone) : parsed?.category || 'Zone'}</span>
            <span>›</span>
            <span style={{ whiteSpace: 'nowrap' }}>{table ? pick(table) : parsed?.round || 'Round'}</span>
            <span>›</span>
            <span style={{ fontWeight: 700, color: 'var(--text-heading, #0f172a)', whiteSpace: 'nowrap' }}>
              {area === 'STOCK_ROOM' || parsed?.isStock ? `Level ${String(floor?.nameEn || parsed?.block || 'R1').replace(/^Level\s*/i, '')}` : `Bay ${floor?.nameEn || parsed?.block || 'Fixture'}`}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', width: 'auto' }}>
          <button
            type="button"
            className="btn small"
            onClick={() => handleNavigateToRefill(targetLocCode, 'refill')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: 'var(--primary)',
              color: '#ffffff',
              fontWeight: 800,
              boxShadow: '0 2px 8px rgba(var(--primary-rgb), 0.35)',
              whiteSpace: 'nowrap',
            }}
            title="Refill stock for this location"
          >
            🔄 Refill Location
          </button>

          <button
            type="button"
            className="btn small"
            onClick={() => handleNavigateToRefill(targetLocCode, 'add-product')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              fontWeight: 800,
              whiteSpace: 'nowrap',
            }}
            title="Assign or create product for this location"
          >
            ➕ Add Product
          </button>

          <button
            type="button"
            className="btn small secondary"
            onClick={handlePrintAllBayLabels}
            disabled={!canPrintItems(enrichedSlots)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', whiteSpace: 'nowrap' }}
          >
            🖨️ Bay Labels ({enrichedSlots.length})
          </button>

          <button
            type="button"
            className="btn small ghost"
            onClick={() => setShowLocationDetailModal(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontWeight: 800,
              color: '#9333ea',
              borderColor: '#d8b4fe',
              whiteSpace: 'nowrap',
            }}
            title="View complete location details, sibling bay slots, and stock room link"
          >
            ℹ️ Location Details (Info)
          </button>
        </div>
      </div>

      {/* Main Location Header Card */}
      <div
        className="card"
        style={{
          padding: 'clamp(0.85rem, 2.5vw, 1.35rem)',
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
          color: '#ffffff',
          borderRadius: '16px',
          boxShadow: 'var(--shadow-md, 0 8px 24px -6px rgba(16, 24, 40, 0.12))',
          marginBottom: '1.25rem',
          width: '100%',
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'stretch',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
            width: '100%',
          }}
        >
          {/* Left: Location Identity & Codes */}
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', flex: '1 1 280px', minWidth: 0, width: '100%' }}>
            <div
              style={{
                width: '46px',
                height: '46px',
                minWidth: '46px',
                borderRadius: '12px',
                background: 'rgba(var(--primary-rgb), 0.2)',
                border: '1.5px solid var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.5rem',
                flexShrink: 0,
              }}
            >
              🏪
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '0.72rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  color: '#94a3b8',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  flexWrap: 'wrap',
                }}
              >
                <span>B'Groceries Location Catalog</span>
                <span
                  style={{
                    background: area === 'STORE' ? '#1e3a8a' : '#78350f',
                    color: area === 'STORE' ? '#93c5fd' : '#fde68a',
                    padding: '1px 5px',
                    borderRadius: '4px',
                    fontSize: '0.65rem',
                  }}
                >
                  {area === 'WAREHOUSE' ? '🏭 Warehouse Storage' : area === 'STORE' ? '🏬 Sales Shelf' : '📦 Stock Room Reserve'}
                </span>
              </div>

              <div
                style={{
                  fontSize: 'clamp(1.15rem, 4vw, 1.5rem)',
                  fontWeight: 900,
                  fontFamily: 'monospace',
                  letterSpacing: '0.5px',
                  color: '#ffffff',
                  marginTop: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                  wordBreak: 'break-all',
                }}
              >
                <span>{targetLocCode}</span>
                <button
                  type="button"
                  className="icon-btn tiny"
                  onClick={handleCopyCode}
                  style={{ color: '#ffffff', background: copiedCode ? '#16a34a' : 'rgba(255,255,255,0.15)', flexShrink: 0 }}
                  title="Copy Location Code"
                >
                  {copiedCode ? '✓' : '📋'}
                </button>
              </div>

              {/* Hierarchical breakdown pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                <span
                  style={{
                    background: cat.bg || 'rgba(255,255,255,0.1)',
                    color: cat.color || '#38bdf8',
                    padding: '2px 7px',
                    borderRadius: '5px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    border: '1px solid rgba(255,255,255,0.15)',
                  }}
                >
                  {cat.icon || '🏷️'} {parsed?.category || 'PRO'} • {parsed?.categoryEn || 'Department'}
                </span>

                <span style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 7px', borderRadius: '5px', fontSize: '0.72rem' }}>
                  Aisle: <strong>{parsed?.round || '-'}</strong> ({parsed?.side === 'L' ? 'Left' : 'Right'})
                </span>

                <span style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 7px', borderRadius: '5px', fontSize: '0.72rem' }}>
                  {area === 'STOCK_ROOM' || parsed?.isStock ? 'Level: ' : 'Bay / Fixture: '}<strong>{String(parsed?.block || '-').replace(/^G(\d+)/i, 'R$1')}</strong>
                </span>

                <span style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 7px', borderRadius: '5px', fontSize: '0.72rem' }}>
                  Target Slot: <strong>{parsed?.cell || 'S01'}-{parsed?.position || 'P01'}</strong>
                </span>

                <LocationConnectionSummary info={linkedInfo} />
              </div>

              {/* Live Backend Entity Synchronization Bar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginTop: '0.75rem',
                  padding: '6px 10px',
                  borderRadius: '8px',
                  background: isBackendConnected ? 'rgba(34, 197, 94, 0.15)' : 'rgba(234, 179, 8, 0.15)',
                  border: isBackendConnected ? '1px solid rgba(34, 197, 94, 0.35)' : '1px solid rgba(234, 179, 8, 0.35)',
                  fontSize: '0.72rem',
                  flexWrap: 'wrap',
                  width: '100%',
                }}
              >
                <span
                  style={{
                    display: 'inline-block',
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: isBackendConnected ? '#22c55e' : '#eab308',
                    boxShadow: isBackendConnected ? '0 0 8px #22c55e' : 'none',
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontWeight: 700, color: isBackendConnected ? '#86efac' : '#fde047' }}>
                  {isBackendConnected ? '⚡ Live Backend Entity' : '💾 Local Storage Mode'}
                </span>
                <span style={{ color: '#cbd5e1' }}>•</span>
                <span style={{ color: '#94a3b8' }}>
                  Entity ID: <code style={{ color: '#f1f5f9', fontWeight: 600 }}>{liveEntity?.id || (targetBlock ? `blk-${targetBlock.id}` : 'N/A')}</code>
                </span>
                {liveEntity?.status && (
                  <>
                    <span style={{ color: '#cbd5e1' }}>•</span>
                    <span style={{ color: '#94a3b8' }}>
                      Status: <strong style={{ color: '#38bdf8' }}>{liveEntity.status}</strong>
                    </span>
                  </>
                )}
                {liveEntity?.productId && (
                  <>
                    <span style={{ color: '#cbd5e1' }}>•</span>
                    <span style={{ color: '#94a3b8' }}>
                      Product: <strong style={{ color: '#86efac' }}>{liveEntity.productId}</strong>
                    </span>
                  </>
                )}
                <button
                  type="button"
                  onClick={loadLiveEntity}
                  disabled={isSyncingEntity}
                  style={{
                    marginLeft: 'auto',
                    background: 'rgba(255, 255, 255, 0.15)',
                    border: 'none',
                    color: '#ffffff',
                    padding: '3px 8px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                  }}
                  title="Refresh entity from Spring Boot REST API"
                >
                  {isSyncingEntity ? 'Syncing...' : '🔄 Refresh Entity'}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Scannable Barcode & QR Code Box */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.85rem',
              background: 'rgba(255, 255, 255, 0.08)',
              padding: '0.75rem 0.85rem',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              maxWidth: '100%',
              width: '100%',
              boxSizing: 'border-box',
              flex: '1 1 280px',
              minWidth: 0,
            }}
          >
            <div style={{ background: '#ffffff', padding: '4px', borderRadius: '6px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <QRCodeSVG value={targetLocCode} size={58} level="M" />
            </div>

            <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
              <div style={{ fontSize: '0.68rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 700 }}>
                Scannable Barcode
              </div>
              <div style={{ background: '#ffffff', padding: '3px 6px', borderRadius: '4px', margin: '3px 0', maxWidth: '100%', overflowX: 'auto', display: 'flex', justifyContent: 'center' }}>
                <Barcode value={barcodeVal} width={1.25} height={26} displayValue={false} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                <span style={{ fontFamily: 'monospace', fontSize: '0.72rem', fontWeight: 700, color: '#f8fafc', wordBreak: 'break-all' }}>
                  {barcodeVal}
                </span>
                <button
                  type="button"
                  className="icon-btn tiny"
                  onClick={handleCopyBarcode}
                  style={{ color: '#ffffff', padding: '1px 5px', flexShrink: 0 }}
                  title="Copy Barcode"
                >
                  {copiedBarcode ? '✓' : '📋'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Success Notification Banner */}
      {stockUpSuccessMsg && (
        <div
          style={{
            padding: '0.85rem 1.15rem',
            borderRadius: '12px',
            background: '#dcfce7',
            border: '1.5px solid #86efac',
            color: '#15803d',
            fontWeight: 700,
            fontSize: '0.88rem',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 4px 12px rgba(22, 163, 74, 0.12)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{ fontSize: '1.2rem' }}>✓</span>
            <span>{stockUpSuccessMsg}</span>
          </div>
          <button
            type="button"
            className="icon-btn tiny ghost"
            onClick={() => setStockUpSuccessMsg('')}
            style={{ color: '#15803d', fontWeight: 800 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* KPI Stat Grid (Product & Location Centric, No Empty Slot Pills) */}
      <StatGrid>
        <StatCard
          icon="cube"
          tone="green"
          label={slotFilter === 'CURRENT' ? `Products at ${targetLocCode}` : `Placed Products (Bay ${parsed?.block || ''})`}
          value={`${slotFilter === 'CURRENT' ? productsAtTargetLocation.length : allPlacedProducts.length} SKU${(slotFilter === 'CURRENT' ? productsAtTargetLocation.length : allPlacedProducts.length) !== 1 ? 's' : ''}`}
        />
        <StatCard
          icon="bag"
          tone="blue"
          label="Total On-Hand Inventory"
          value={`${totalStockUnits} units`}
        />
        <StatCard
          icon="target"
          tone="purple"
          label="Stock-Up Activity"
          value={`${locationRefillHistory.length} Stock-Ups`}
        />
        <StatCard
          icon="tick"
          tone="orange"
          label={area === 'WAREHOUSE' ? 'Warehouse Storage Rack' : area === 'STOCK_ROOM' ? 'Stock Room Reserve Rack' : 'Store Shelf Fixture'}
          value={`Shelf ${parsed?.cell || 'R1'} · Pos ${parsed?.position || '01'}`}
        />
      </StatGrid>

      <LocationConnections info={linkedInfo} onOpenLocation={onSelectLocation} />

      {/* Interactive Fixture Rack Visualizer (Shelf Matrix) */}
      <div
        className="card"
        style={{
          padding: 'clamp(0.75rem, 2vw, 1.25rem)',
          background: 'var(--card-bg, #ffffff)',
          color: 'var(--text, #0f172a)',
          borderRadius: '14px',
          border: '1px solid var(--border, #e2e8f0)',
          marginBottom: '1.25rem',
          width: '100%',
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '0.85rem',
            paddingBottom: '0.65rem',
            borderBottom: '1px solid var(--border, #f1f5f9)',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ flex: '1 1 240px', minWidth: 0 }}>
            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-heading, #0f172a)', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span>🏗️</span>
              <span>Shelf Rack Visual Matrix — Fixture {floor?.nameEn || parsed?.block || 'Bay'}</span>
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted, #64748b)', marginTop: '2px' }}>
              Click any shelf slot to view products or perform inventory stock-up
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted, #64748b)', fontWeight: 600 }}>
              {allPlacedProducts.length} Product{allPlacedProducts.length !== 1 ? 's' : ''} Placed Across Fixture
            </span>
            <button
              type="button"
              className="btn tiny ghost"
              onClick={() => handleNavigateToRefill(targetLocCode, 'add-product')}
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#0284c7',
                border: '1px solid #bae6fd',
                borderRadius: '6px',
                padding: '2px 8px',
                whiteSpace: 'nowrap',
              }}
              title="Add & Refill Location"
            >
              ✏️ Add & Refill Location
            </button>
          </div>
        </div>

        {/* Visual Slots Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 180px), 1fr))',
            gap: '0.65rem',
            width: '100%',
          }}
        >
          {visualMatrixSlots.map((item) => {
            const isMatch = item.isCurrent;
            const slotProds = item.allSlotProducts || (item.product ? [item.product] : []);
            const hasProd = slotProds.length > 0;

            return (
              <div
                key={item.block.id}
                onClick={() => {
                  if (onSelectLocation) onSelectLocation(item.code);
                }}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: '10px',
                  border: isMatch ? '2px solid var(--primary)' : '1px solid var(--border, #e2e8f0)',
                  background: isMatch ? 'rgba(var(--primary-rgb), 0.16)' : hasProd ? 'var(--card-bg, #ffffff)' : 'var(--bg, #f8fafc)',
                  boxShadow: isMatch ? '0 0 0 3px rgba(var(--primary-rgb),0.2)' : 'var(--shadow-xs)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  position: 'relative',
                  minWidth: 0,
                  overflow: 'hidden',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span
                    style={{
                      fontFamily: 'monospace',
                      fontWeight: 800,
                      fontSize: '0.72rem',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      background: hasProd ? '#0f172a' : '#94a3b8',
                      color: '#ffffff',
                    }}
                  >
                    {item.parsed?.cell || 'S01'}-{item.parsed?.position || 'P01'}
                  </span>

                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: '4px',
                      background: hasProd ? 'rgba(34, 197, 94, 0.2)' : 'var(--bg, #f1f5f9)',
                      color: hasProd ? '#16a34a' : 'var(--text-muted, #64748b)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {hasProd ? `🟢 ${slotProds.length} Product${slotProds.length > 1 ? 's' : ''}` : '⚪ Empty'}
                  </span>
                </div>

                <div
                  style={{
                    fontFamily: 'monospace',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: 'var(--text-muted, #334155)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    marginBottom: '4px',
                  }}
                  title={item.code}
                >
                  {item.code}
                </div>

                {hasProd ? (
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-heading, #0f172a)', lineHeight: 1.25, wordBreak: 'break-word' }}>
                      {slotProds[0]?.nameEn || slotProds[0]?.sku}
                      {slotProds.length > 1 && (
                        <span style={{ fontSize: '0.7rem', color: '#0284c7', marginLeft: '4px', fontWeight: 700 }}>
                          +{slotProds.length - 1} more
                        </span>
                      )}
                    </div>
                    {slotProds[0]?.nameKm && (
                      <div style={{ fontSize: '0.72rem', color: '#64748b', wordBreak: 'break-word' }}>
                        {slotProds[0]?.nameKm}
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', fontSize: '0.75rem' }}>
                      <span style={{ fontWeight: 800, color: '#16a34a' }}>
                        ${Number(slotProds[0]?.price || 0).toFixed(2)}
                      </span>
                      <span style={{ color: '#64748b', fontSize: '0.7rem' }}>
                        Stock: <strong>{slotProds.reduce((s, p) => s + (p.stock ?? p.onHand ?? 0), 0)}</strong>
                      </span>
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: '8px' }}>
                    <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontStyle: 'italic', marginBottom: '6px' }}>
                      No product placed
                    </div>
                    <button
                      type="button"
                      className="btn tiny primary ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNavigateToRefill(item.code, 'add-product');
                      }}
                      style={{ width: '100%', fontSize: '0.7rem' }}
                      title="Edit and assign product in Add & Refill Location"
                    >
                      ✏️ Edit
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Products Catalog Section */}
      <div
        className="card"
        style={{
          padding: 'clamp(0.75rem, 2vw, 1.25rem)',
          background: 'var(--card-bg, #ffffff)',
          color: 'var(--text, #0f172a)',
          borderRadius: '14px',
          border: '1px solid var(--border, #e2e8f0)',
          width: '100%',
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        {/* Header & Filter Controls Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '0.85rem',
            flexWrap: 'wrap',
            marginBottom: '1rem',
            paddingBottom: '0.85rem',
            borderBottom: '1px solid var(--border, #f1f5f9)',
          }}
        >
          <div style={{ flex: '1 1 240px', minWidth: 0 }}>
            <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-heading, #0f172a)', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span>📦</span>
              <span>Products Placed at Location</span>
              <span
                className="count-pill"
                style={{
                  background: allPlacedProducts.length > 0 ? '#16a34a' : 'var(--text-muted, #94a3b8)',
                  color: '#ffffff',
                }}
              >
                {allPlacedProducts.length}
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted, #64748b)', marginTop: '2px', wordBreak: 'break-word' }}>
              {allPlacedProducts.length > 0
                ? `${allPlacedProducts.length} product${allPlacedProducts.length > 1 ? 's' : ''} placed across fixture (Target code: ${targetLocCode})`
                : `0 products placed yet for location ${targetLocCode}`}
            </div>
          </div>

          {/* Filter Segmented Buttons & Search (NO Empty or All Slot Buttons) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              flexWrap: 'wrap',
              width: '100%',
              maxWidth: '100%',
            }}
          >
            <div className="segmented pill" style={{ height: '34px', maxWidth: '100%', overflowX: 'auto', flex: '1 1 auto' }}>
              <button
                type="button"
                className={slotFilter === 'OCCUPIED' ? 'active' : ''}
                onClick={() => setSlotFilter('OCCUPIED')}
                title="Show all placed products in this shelf fixture"
                style={{ fontSize: '0.74rem', whiteSpace: 'nowrap', padding: '0 10px' }}
              >
                🟢 Placed Products ({allPlacedProducts.length})
              </button>

              <button
                type="button"
                className={slotFilter === 'CURRENT' ? 'active' : ''}
                onClick={() => setSlotFilter('CURRENT')}
                title={`Show products placed specifically on ${targetLocCode}`}
                style={{ fontSize: '0.74rem', whiteSpace: 'nowrap', padding: '0 10px' }}
              >
                🎯 Target Slot ({productsAtTargetLocation.length})
              </button>
            </div>

            <button
              type="button"
              className="btn small"
              onClick={() => handleNavigateToRefill(targetLocCode, 'transfer')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                backgroundColor: '#16a34a',
                color: '#ffffff',
                fontWeight: 800,
                borderRadius: '20px',
                padding: '0 12px',
                height: '34px',
                fontSize: '0.75rem',
                boxShadow: '0 2px 6px rgba(22, 163, 74, 0.25)',
                whiteSpace: 'nowrap',
              }}
              title="Place another product onto this location code"
            >
              ➕ Place Product Here
            </button>

            <button
              type="button"
              className="btn small"
              onClick={() => handleNavigateToRefill(targetLocCode, 'add-product')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                fontWeight: 800,
                borderRadius: '20px',
                padding: '0 12px',
                height: '34px',
                fontSize: '0.75rem',
                boxShadow: '0 2px 6px rgba(2, 132, 199, 0.2)',
                whiteSpace: 'nowrap',
              }}
              title="Add or refill products at this location in Add & Refill Location"
            >
              🔄 Refill Wizard
            </button>

            <div style={{ flex: '1 1 200px', minWidth: 0, maxWidth: '100%' }}>
              <SearchBox
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search product, SKU, barcode..."
              />
            </div>

            <div className="segmented pill" style={{ height: '34px', flexShrink: 0 }}>
              <button
                type="button"
                className={viewMode === 'grid' ? 'active' : ''}
                onClick={() => setViewMode('grid')}
                title="Grid Card View"
                style={{ fontSize: '0.74rem', padding: '0 10px' }}
              >
                ⊞ Cards
              </button>
              <button
                type="button"
                className={viewMode === 'table' ? 'active' : ''}
                onClick={() => setViewMode('table')}
                title="Table View"
                style={{ fontSize: '0.74rem', padding: '0 10px' }}
              >
                ☰ Table
              </button>
            </div>
          </div>
        </div>

        {/* Empty State Banner if no products placed yet */}
        {allPlacedProducts.length === 0 ? (
          <div
            style={{
              padding: '3rem 1.5rem',
              textAlign: 'center',
              borderRadius: '12px',
              background: 'var(--bg, #f8fafc)',
              border: '1.5px dashed var(--border-strong, #cbd5e1)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.75rem',
            }}
          >
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'rgba(148, 163, 184, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2rem',
              }}
            >
              📦
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-heading, #0f172a)' }}>
              No Products Assigned to Location {targetLocCode} Yet (0 Products)
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted, #64748b)', maxWidth: '520px', lineHeight: 1.5 }}>
              This location code can hold multiple products and can be stocked up multiple times. Click below to place and stock up your first product!
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn primary"
                onClick={() => handleNavigateToRefill(targetLocCode, 'add-product')}
                style={{ fontWeight: 800 }}
              >
                ➕ Add & Refill Location
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => handleNavigateToRefill(targetLocCode, 'refill')}
                style={{ fontWeight: 700 }}
              >
                🔄 Refill & Placement Workflow
              </button>
            </div>
          </div>
        ) : filteredProducts.length === 0 ? (
          <EmptyState
            icon="target"
            title="No matching products found"
            desc="Try resetting your search query or switching to all Placed Products."
          />
        ) : viewMode === 'grid' ? (
          /* Cards Grid View - Renders Placed Products Only (Supports Multiple Products per Location Code!) */
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))',
              gap: '0.85rem',
              width: '100%',
            }}
          >
            {filteredProducts.map((item) => {
              const { block: b, code, parsed: sParsed, product: p, mapping, pairedCode, isCurrent } = item;
              const stockCount = p.stock ?? p.onHand ?? 0;

              return (
                <div
                  key={item.id}
                  style={{
                    padding: 'clamp(0.85rem, 2vw, 1.25rem)',
                    borderRadius: '12px',
                    border: isCurrent ? '2px solid var(--primary)' : '1px solid var(--border, #e2e8f0)',
                    background: 'var(--card-bg, #ffffff)',
                    color: 'var(--text, #0f172a)',
                    boxShadow: isCurrent ? '0 4px 16px rgba(var(--primary-rgb), 0.15)' : 'var(--shadow-sm)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.85rem',
                    transition: 'all 0.2s ease',
                    minWidth: 0,
                    overflow: 'hidden',
                  }}
                >
                  {/* Card Top: Slot identifier & Image */}
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: '0.75rem',
                        flexWrap: 'wrap',
                        gap: '0.35rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            fontSize: '0.75rem',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            background: '#0f172a',
                            color: '#ffffff',
                          }}
                        >
                          {sParsed?.cell || 'S01'}-{sParsed?.position || 'P01'}
                        </span>
                        {isCurrent && (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              background: 'var(--primary)',
                              color: '#fff',
                              padding: '1px 5px',
                              borderRadius: '4px',
                            }}
                          >
                            Target Slot
                          </span>
                        )}
                      </div>

                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: '#15803d',
                          background: '#dcfce7',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        🟢 In Stock ({stockCount} units)
                      </span>
                    </div>

                    {/* Product Presentation */}
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', minWidth: 0 }}>
                      <div
                        style={{
                          width: '56px',
                          height: '56px',
                          borderRadius: '10px',
                          background: 'var(--bg, #f8fafc)',
                          border: '1px solid var(--border, #e2e8f0)',
                          overflow: 'hidden',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {(() => {
                          const pImg = getProductImage(p);
                          return pImg ? (
                            <img
                              src={pImg}
                              alt={p.nameEn || p.sku}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                if (e.currentTarget.parentElement) {
                                  e.currentTarget.parentElement.innerText = '📦';
                                }
                              }}
                            />
                          ) : (
                            <span style={{ fontSize: '1.8rem' }}>📦</span>
                          );
                        })()}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 800,
                            fontSize: '0.92rem',
                            color: 'var(--text-heading, #0f172a)',
                            lineHeight: 1.3,
                            marginBottom: '2px',
                            wordBreak: 'break-word',
                          }}
                        >
                          {p.nameEn || p.sku}
                        </div>
                        {p.nameKm && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted, #64748b)', fontWeight: 600, wordBreak: 'break-word' }}>
                            {p.nameKm}
                          </div>
                        )}

                        <div style={{ display: 'flex', gap: '0.35rem', marginTop: '6px', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              background: 'var(--bg, #f1f5f9)',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              fontFamily: 'monospace',
                              fontWeight: 600,
                              color: 'var(--text-muted, #334155)',
                              wordBreak: 'break-all',
                            }}
                          >
                            SKU: {p.sku}
                          </span>
                          {p.barcode && (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                background: 'var(--bg, #f1f5f9)',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                fontFamily: 'monospace',
                                color: 'var(--text-muted, #64748b)',
                                wordBreak: 'break-all',
                              }}
                            >
                              Bar: {p.barcode}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Location & Refill Pairing Metadata */}
                    <div
                      style={{
                        marginTop: '0.75rem',
                        padding: '0.55rem 0.7rem',
                        borderRadius: '8px',
                        background: 'var(--bg, #f8fafc)',
                        border: '1px solid var(--border, #e2e8f0)',
                        fontSize: '0.72rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        overflow: 'hidden',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted, #475569)', gap: '4px', flexWrap: 'wrap' }}>
                        <span>Shelf Location:</span>
                        <code style={{ fontWeight: 800, color: 'var(--text-heading, #0f172a)', wordBreak: 'break-all' }}>{code}</code>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted, #475569)', gap: '4px', flexWrap: 'wrap' }}>
                        <span>Refill Pairing:</span>
                        {mapping ? (
                          <span style={{ fontWeight: 700, color: '#a855f7', wordBreak: 'break-all' }}>
                            🔗 {pairedCode}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-subtle, #94a3b8)', fontStyle: 'italic' }}>
                            ⚪ Not Paired
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Bottom: Price, Stock & Stock-Up Action Buttons */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderTop: '1px solid var(--border, #f1f5f9)',
                      paddingTop: '0.65rem',
                      gap: '0.5rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#16a34a' }}>
                        ${Number(p.price || 0).toFixed(2)}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                        Available: <strong>{stockCount} units</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      {/* EDIT / REFILL BUTTON: Navigates to Add & Refill Location module */}
                      <button
                        type="button"
                        className="btn small"
                        style={{
                          backgroundColor: 'var(--primary)',
                          color: '#ffffff',
                          fontWeight: 800,
                          padding: '4px 9px',
                          fontSize: '0.75rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          boxShadow: '0 2px 6px rgba(var(--primary-rgb), 0.3)',
                          whiteSpace: 'nowrap',
                        }}
                        onClick={() => handleNavigateToRefill(code, 'refill', p)}
                        title={`Edit and refill inventory for ${p.nameEn || p.sku} at ${code} in Add & Refill Location`}
                      >
                        ✏️ Edit
                      </button>

                      <button
                        type="button"
                        className="btn small secondary"
                        onClick={() => handlePrintSingleLabel(item)}
                        disabled={!canPrintItems([item])}
                        style={{ padding: '4px 8px', fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                        title="Print shelf label barcode for this item"
                      >
                        🖨️ Label
                      </button>

                      <button
                        type="button"
                        className="btn small danger ghost"
                        onClick={() => handleUnassignSlot(b?.id, p?.id)}
                        style={{ padding: '4px 7px', fontSize: '0.75rem' }}
                        title="Remove product from this location"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Table View - Placed Products Only */
          <div className="table-wrap" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', maxWidth: '100%' }}>
            <table className="grid" style={{ minWidth: '680px' }}>
              <thead>
                <tr>
                  <th style={{ width: '90px' }}>Slot</th>
                  <th style={{ minWidth: '220px' }}>Product</th>
                  <th style={{ width: '130px' }}>SKU / Barcode</th>
                  <th style={{ width: '90px', textAlign: 'right' }}>Price</th>
                  <th style={{ width: '90px', textAlign: 'right' }}>Stock</th>
                  <th style={{ minWidth: '160px' }}>Refill Pairing</th>
                  <th style={{ width: '150px', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((item) => {
                  const { block: b, code, parsed: sParsed, product: p, mapping, pairedCode, isCurrent } = item;
                  const stockCount = p.stock ?? p.onHand ?? 0;

                  return (
                    <tr key={item.id} className={isCurrent ? 'row-active' : ''}>
                      <td>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            fontSize: '0.75rem',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            background: '#0f172a',
                            color: '#ffffff',
                          }}
                        >
                          {sParsed?.cell || 'S01'}-{sParsed?.position || 'P01'}
                        </span>
                        <div style={{ fontSize: '0.68rem', color: '#64748b', marginTop: '2px', fontFamily: 'monospace' }}>
                          {code}
                        </div>
                      </td>

                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          {(() => {
                            const pImg = getProductImage(p);
                            return pImg ? (
                              <img
                                src={pImg}
                                alt={p.nameEn || p.sku}
                                style={{ width: '32px', height: '32px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0, border: '1px solid #e2e8f0' }}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                  if (e.currentTarget.parentElement) {
                                    e.currentTarget.parentElement.innerText = '📦';
                                  }
                                }}
                              />
                            ) : (
                              <span style={{ fontSize: '1.3rem', flexShrink: 0 }}>📦</span>
                            );
                          })()}
                          <div>
                            <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>{p.nameEn || p.sku}</strong>
                            {p.nameKm && (
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{p.nameKm}</div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>
                        <div>
                          <span className="code" style={{ fontSize: '0.75rem' }}>{p.sku}</span>
                          {p.barcode && (
                            <div style={{ fontSize: '0.7rem', color: '#64748b', fontFamily: 'monospace' }}>
                              {p.barcode}
                            </div>
                          )}
                        </div>
                      </td>

                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#16a34a' }}>
                        ${Number(p.price || 0).toFixed(2)}
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        <strong>{stockCount}</strong>
                      </td>

                      <td>
                        {mapping ? (
                          <span style={{ fontSize: '0.75rem', color: '#7e22ce', fontWeight: 700 }}>
                            🔗 {pairedCode}
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontStyle: 'italic' }}>
                            Not Paired
                          </span>
                        )}
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="btn tiny"
                            style={{
                              backgroundColor: 'var(--primary)',
                              color: '#fff',
                              fontWeight: 800,
                              fontSize: '0.72rem',
                              padding: '2px 7px',
                            }}
                            title="Edit and refill in Add & Refill Location"
                            onClick={() => handleNavigateToRefill(code, 'refill', p)}
                          >
                            ✏️ Edit
                          </button>
                          <button
                            type="button"
                            className="icon-btn tiny"
                            title="Print Label"
                            onClick={() => handlePrintSingleLabel(item)}
                            disabled={!canPrintItems([item])}
                          >
                            🖨️
                          </button>
                          <button
                            type="button"
                            className="icon-btn tiny danger"
                            title="Unassign Product"
                            onClick={() => handleUnassignSlot(b?.id, p?.id)}
                          >
                            ✕
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Location Stock-Up History Section: Logs every time products are stocked up at this location */}
      <div
        className="card"
        style={{
          marginTop: '1.25rem',
          padding: 'clamp(0.75rem, 2vw, 1.25rem)',
          background: 'var(--card-bg, #ffffff)',
          color: 'var(--text, #0f172a)',
          borderRadius: '14px',
          border: '1px solid var(--border, #e2e8f0)',
          width: '100%',
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1rem',
            paddingBottom: '0.65rem',
            borderBottom: '1px solid var(--border, #f1f5f9)',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ flex: '1 1 240px', minWidth: 0 }}>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-heading, #0f172a)', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span>📜</span>
              <span>Stock-Up & Refill Activity for Location <code style={{ color: '#0284c7', wordBreak: 'break-all' }}>{targetLocCode}</code></span>
              <span className="count-pill" style={{ background: 'var(--primary)', color: '#fff' }}>
                {locationRefillHistory.length}
              </span>
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted, #64748b)', marginTop: '2px' }}>
              Every time products are stocked up or replenished at this location code, it is permanently logged here.
            </div>
          </div>

          <button
            type="button"
            className="btn small"
            onClick={() => handleNavigateToRefill(targetLocCode, 'refill')}
            style={{
              backgroundColor: 'var(--primary)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '0.75rem',
              whiteSpace: 'nowrap',
            }}
          >
            🔄 Open Refill Workflow
          </button>
        </div>

        {locationRefillHistory.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#64748b', fontSize: '0.85rem' }}>
            <span style={{ fontSize: '1.8rem', display: 'block', marginBottom: '0.5rem' }}>📋</span>
            No stock-up records logged yet for <strong style={{ wordBreak: 'break-all' }}>{targetLocCode}</strong>.<br />
            Click <strong>"✏️ Edit"</strong> on any product above to record your first restock event in Add & Refill Location!
          </div>
        ) : (
          <div className="table-wrap" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', maxWidth: '100%' }}>
            <table className="grid" style={{ fontSize: '0.8rem', minWidth: '680px' }}>
              <thead>
                <tr>
                  <th style={{ width: '130px' }}>Date & Time</th>
                  <th>Product</th>
                  <th style={{ width: '110px' }}>SKU</th>
                  <th style={{ width: '90px', textAlign: 'right' }}>Stock Added</th>
                  <th style={{ width: '110px', textAlign: 'right' }}>Stock Level</th>
                  <th style={{ width: '110px' }}>Lot / Batch</th>
                  <th style={{ width: '120px' }}>Operator</th>
                </tr>
              </thead>
              <tbody>
                {locationRefillHistory.map((item) => (
                  <tr key={item.id}>
                    <td style={{ color: '#64748b', whiteSpace: 'nowrap' }}>
                      {item.timestamp ? new Date(item.timestamp).toLocaleDateString() + ' ' + new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                    </td>
                    <td>
                      <strong>{item.productName || item.productSku}</strong>
                      {item.notes && (
                        <div style={{ fontSize: '0.7rem', color: '#64748b', fontStyle: 'italic' }}>
                          {item.notes}
                        </div>
                      )}
                    </td>
                    <td>
                      <code style={{ fontSize: '0.75rem' }}>{item.productSku}</code>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 800, color: '#16a34a' }}>
                      +{item.quantity}
                    </td>
                    <td style={{ textAlign: 'right', color: '#475569' }}>
                      {item.stockBefore !== undefined ? `${item.stockBefore} → ${item.stockAfter}` : `${item.stockAfter || item.quantity}`}
                    </td>
                    <td>
                      <span style={{ fontSize: '0.72rem', background: '#f1f5f9', padding: '1px 5px', borderRadius: '4px' }}>
                        {item.batchLot || 'N/A'}
                      </span>
                    </td>
                    <td style={{ color: '#64748b' }}>
                      {item.operator || 'Stock Staff'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* QUICK STOCK UP MODAL (Allows Stocking Up Products Multiple Times) */}
      {stockUpProduct && (
        <div className="modal-backdrop" onClick={() => setStockUpProduct(null)} style={{ zIndex: 1250 }}>
          <div
            className="modal-card"
            style={{ maxWidth: '520px', width: '92%', maxHeight: '90vh', overflowY: 'auto', padding: 'clamp(1rem, 3vw, 1.5rem)', borderRadius: '14px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-heading, #0f172a)' }}>
                  🔄 Stock Up Product
                </h3>
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                  Location: <code style={{ fontWeight: 800, color: '#0284c7' }}>{stockUpSlot || targetLocCode}</code>
                </div>
              </div>
              <button type="button" className="icon-btn ghost" onClick={() => setStockUpProduct(null)}>
                ✕
              </button>
            </div>

            {/* Product summary box */}
            <div
              style={{
                display: 'flex',
                gap: '0.75rem',
                alignItems: 'center',
                padding: '0.75rem',
                background: 'var(--bg, #f8fafc)',
                borderRadius: '8px',
                border: '1px solid var(--border, #e2e8f0)',
                marginBottom: '1rem',
              }}
            >
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '6px',
                  background: '#fff',
                  border: '1px solid #cbd5e1',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {(() => {
                  const sImg = getProductImage(stockUpProduct);
                  return sImg ? (
                    <img
                      src={sImg}
                      alt=""
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        if (e.currentTarget.parentElement) {
                          e.currentTarget.parentElement.innerText = '📦';
                        }
                      }}
                    />
                  ) : (
                    <span style={{ fontSize: '1.4rem' }}>📦</span>
                  );
                })()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--text-heading, #0f172a)' }}>
                  {stockUpProduct.nameEn || stockUpProduct.sku}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  SKU: <code style={{ fontWeight: 700 }}>{stockUpProduct.sku}</code> · Current Stock: <strong style={{ color: '#16a34a' }}>{stockUpProduct.stock ?? stockUpProduct.onHand ?? 0} units</strong>
                </div>
              </div>
            </div>

            <form onSubmit={handleConfirmStockUp}>
              {/* Refill Quantity Controller */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Stock-Up Quantity (+Units to Add):
                </label>
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '8px', flexWrap: 'wrap' }}>
                  {[5, 10, 20, 50, 100].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`chip small ${Number(stockUpQty) === preset ? 'active' : ''}`}
                      onClick={() => setStockUpQty(preset)}
                      style={{
                        padding: '4px 10px',
                        fontWeight: 700,
                        fontSize: '0.78rem',
                        cursor: 'pointer',
                        borderRadius: '6px',
                        background: Number(stockUpQty) === preset ? 'var(--primary)' : 'var(--bg, #f1f5f9)',
                        color: Number(stockUpQty) === preset ? '#fff' : 'var(--text, #0f172a)',
                        border: '1px solid var(--border, #cbd5e1)',
                      }}
                    >
                      +{preset}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min="1"
                  value={stockUpQty}
                  onChange={(e) => setStockUpQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '1rem',
                    fontWeight: 700,
                  }}
                  required
                />
                <div
                  style={{
                    marginTop: '6px',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    fontSize: '0.75rem',
                    color: '#15803d',
                    fontWeight: 700,
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>Calculation:</span>
                  <span>
                    Current ({stockUpProduct.stock ?? stockUpProduct.onHand ?? 0}) + Restock (+{stockUpQty || 0}) = <strong>{Number(stockUpProduct.stock ?? stockUpProduct.onHand ?? 0) + Number(stockUpQty || 0)} units</strong>
                  </span>
                </div>
              </div>

              {/* Lot / Batch */}
              <div style={{ marginBottom: '0.75rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Batch / Lot # (Optional):
                </label>
                <input
                  type="text"
                  placeholder="e.g. LOT-2026-B01"
                  value={stockUpLot}
                  onChange={(e) => setStockUpLot(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                />
              </div>

              {/* Note */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Restock Reason / Note:
                </label>
                <input
                  type="text"
                  placeholder="e.g. Inbound restock, shelf replenishment"
                  value={stockUpNotes}
                  onChange={(e) => setStockUpNotes(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setStockUpProduct(null)}
                  disabled={isSubmittingStockUp}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn"
                  style={{
                    backgroundColor: 'var(--primary)',
                    color: '#ffffff',
                    fontWeight: 800,
                  }}
                  disabled={isSubmittingStockUp}
                >
                  {isSubmittingStockUp ? 'Restocking...' : `✓ Confirm Stock Up (+${stockUpQty || 0} units)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / STOCK UP ANOTHER PRODUCT TO LOCATION MODAL */}
      {showAddProductModal && (
        <div className="modal-backdrop" onClick={() => setShowAddProductModal(false)} style={{ zIndex: 1250 }}>
          <div
            className="modal-card"
            style={{ maxWidth: '520px', width: '92%', maxHeight: '90vh', overflowY: 'auto', padding: 'clamp(1rem, 3vw, 1.5rem)', borderRadius: '14px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  ➕ Stock Up / Add Product to Location
                </h3>
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                  Location: <code style={{ fontWeight: 800, color: '#0284c7' }}>{targetLocCode}</code>
                </div>
              </div>
              <button type="button" className="icon-btn ghost" onClick={() => setShowAddProductModal(false)}>
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '1rem', lineHeight: 1.4 }}>
              Every location code can hold multiple products and can be restocked multiple times. Choose any catalog product to place and stock it up at location <strong>{targetLocCode}</strong>.
            </p>

            <form onSubmit={handleConfirmAddProductToLocation}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Select Catalog Product:
                </label>
                <select
                  value={addProductId}
                  onChange={(e) => setAddProductId(e.target.value)}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  required
                  autoFocus
                >
                  <option value="">— Select product to place on this location —</option>
                  {(db.products || []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} • {p.nameEn} (Stock: {p.stock ?? p.onHand ?? 0} | ${Number(p.price || 0).toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Initial Stock Quantity to Place:
                </label>
                <input
                  type="number"
                  min="0"
                  value={addProductQty}
                  onChange={(e) => setAddProductQty(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.95rem', fontWeight: 700 }}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => {
                    setShowAddProductModal(false);
                    handleNavigateToRefill(targetLocCode, 'add-product');
                  }}
                  style={{ color: '#0284c7' }}
                >
                  Open Advanced Wizard ↗
                </button>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="button" className="btn ghost" onClick={() => setShowAddProductModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn primary" disabled={!addProductId || isSubmittingStockUp}>
                    {isSubmittingStockUp ? 'Saving...' : 'Place Product Here'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Slot Assign Modal */}
      {assignSlotId && (
        <div className="modal-backdrop" onClick={() => setAssignSlotId(null)} style={{ zIndex: 1200 }}>
          <div
            className="modal-card"
            style={{ maxWidth: '480px', width: '92%', maxHeight: '90vh', overflowY: 'auto', padding: 'clamp(1rem, 3vw, 1.5rem)', borderRadius: '14px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                📦 Assign Product to Slot
              </h3>
              <button type="button" className="icon-btn ghost" onClick={() => setAssignSlotId(null)}>
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1rem' }}>
              Select a catalog product to place onto shelf slot{' '}
              <code style={{ fontWeight: 800 }}>
                {db.blocks.find((b) => b.id === assignSlotId)?.code || assignSlotId}
              </code>
            </p>

            {assignError && (
              <div className="notice error" style={{ marginBottom: '1rem' }}>
                {assignError}
              </div>
            )}

            <form onSubmit={handleAssignToSlot}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Select Product:
                </label>
                <select
                  value={assignProductId}
                  onChange={(e) => setAssignProductId(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                  autoFocus
                >
                  <option value="">— Choose product to assign —</option>
                  {(db.products || []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} • {p.nameEn} (${Number(p.price || 0).toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn ghost" onClick={() => setAssignSlotId(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn primary" disabled={!assignProductId}>
                  Assign Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Location Details & Refill Information Modal */}
      {showLocationDetailModal && (
        <LocationDetailModal
          block={targetBlock || { id: `loc-${targetLocCode}`, code: targetLocCode, locationCode: targetLocCode, area }}
          db={db}
          act={act}
          onClose={() => setShowLocationDetailModal(false)}
          onViewMore={(locCode) => {
            setShowLocationDetailModal(false);
            if (onSelectLocation) onSelectLocation(locCode);
          }}
          onSelectBlock={(b) => {
            setShowLocationDetailModal(false);
            if (b && onSelectLocation) onSelectLocation(b.code || b.locationCode);
          }}
        />
      )}
    </div>
  );
}
