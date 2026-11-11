import { requestDeleteConfirmation } from '../utils/confirmDelete';
import { AUDIT_FEED_ENABLED } from '../data/systemFeatures';
import { useLocationStock } from '../hooks/useLocationStock';
import LocationConnections, { LocationConnectionSummary } from './LocationConnections';
import { useLocationConnections } from '../hooks/useLocationConnections';
import React, { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Barcode, getBarcodeSvgHtml } from '../utils/barcodeGenerator';
import { parseLocationCode, getCategoryInfo } from '../utils/planogramData';
import { blockCode, setBlockProduct } from '../mapping/db';
import { useLang } from '../mapping/i18n';
import { useAuth } from '../mapping/auth';
import { useRoles } from '../mapping/roles';
import { labelAreaPermission } from '../utils/labelAreaAccess';
import { useStore } from '../mapping/store';
import { createAuditPost } from '../services/auditService';
import { getProductImage, getStoredProductMetaMap, saveProductExtendedMeta } from '../utils/productMeta';
import { adminProductAPI, adminLocationCodeAPI } from '../api/api';

export default function LocationDetailModal({
  block,
  db,
  act,
  onClose,
  onDelete,
  onViewMore,
  onSelectBlock,
}) {
  const { t, pick } = useLang();
  const { user } = useAuth();
  const { getRolePermission, isRoleAdmin } = useRoles();
  const { isBackendConnected, setActiveTab, assignProductToBlock, unassignProductFromBlock, saveProductEntity } = useStore();
  const [activeBlockId, setActiveBlockId] = useState(block?.id);
  const [slotFilter, setSlotFilter] = useState('OCCUPIED'); // Default to OCCUPIED: show products only
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedBarcode, setCopiedBarcode] = useState(false);
  const [liveProduct, setLiveProduct] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showAddProductDialog, setShowAddProductDialog] = useState(false);
  const [selectedNewProductId, setSelectedNewProductId] = useState('');
  const [newProductQty, setNewProductQty] = useState(10);
  const [isPlacingProduct, setIsPlacingProduct] = useState(false);
  const [placeProductError, setPlaceProductError] = useState(null);
  const [editingPhotoTarget, setEditingPhotoTarget] = useState(null);
  const photoInputRef = useRef(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const handleUpdate = () => setRefreshKey((k) => k + 1);
    window.addEventListener('products_updated', handleUpdate);
    window.addEventListener('stock_locations_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    window.addEventListener('store_mapping_db_updated', handleUpdate);
    return () => {
      window.removeEventListener('products_updated', handleUpdate);
      window.removeEventListener('stock_locations_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
      window.removeEventListener('store_mapping_db_updated', handleUpdate);
    };
  }, []);

  const { stockedProductsAt, stockError, stockLoading, refreshStock } = useLocationStock(activeBlockId || block?.id);

  if (!block) return null;

  const currentBlock = db.blocks.find((b) => b.id === (activeBlockId || block.id)) || block;
  const fullLocCode = currentBlock.code || currentBlock.locationCode || blockCode(db, currentBlock) || '';
  const parsed = parseLocationCode(fullLocCode, currentBlock);
  const barcodeVal = parsed?.barcode || currentBlock.barcode || fullLocCode;
  const cat = parsed?.categoryInfo || getCategoryInfo(parsed?.category);

  // Linked Stock Room resolution
  const linkedInfo = useLocationConnections(fullLocCode, currentBlock, db);
  const area = linkedInfo.area;
  const canPrintLabel = labelAreaPermission(area, (m, f) => getRolePermission(user?.role, m, f), isRoleAdmin(user?.role)) === 'MODIFY';
  const openConnectedLocation = code => {
    const next = db.blocks.find(item => String(item.code || item.locationCode || '').trim().toUpperCase() === code.trim().toUpperCase());
    if (next) {
      setActiveBlockId(next.id);
      onSelectBlock?.(next);
    } else if (onViewMore) {
      onViewMore(code);
      onClose?.();
    }
  };

  // Hierarchy lookup
  const floor = db.floors.find((f) => f.id === currentBlock.floorId);
  const table = floor ? db.tables.find((tb) => tb.id === floor.tableId) : null;
  const zone = table ? db.zones.find((z) => z.id === table.zoneId) : null;

  // Bay / Location sibling slots
  let bayBlocks = floor ? db.blocks.filter((b) => b.floorId === floor.id) : [];
  if (bayBlocks.length <= 1 && parsed?.isValid) {
    const matched = db.blocks.filter((b) => {
      const p = parseLocationCode(b.code || b.locationCode || '');
      return p && p.round === parsed.round && p.side === parsed.side && p.block === parsed.block;
    });
    if (matched.length > 0) bayBlocks = matched;
  }
  if (!bayBlocks || bayBlocks.length === 0) {
    bayBlocks = [currentBlock];
  }

  // Sort slots by cell (shelf tier) and position
  const sortedBaySlots = [...bayBlocks].sort((a, b) => {
    const pa = parseLocationCode(a.code || a.locationCode || '');
    const pb = parseLocationCode(b.code || b.locationCode || '');
    const cellA = parseInt((pa?.cell || a.cell || '').replace(/\D/g, '') || '0', 10);
    const cellB = parseInt((pb?.cell || b.cell || '').replace(/\D/g, '') || '0', 10);
    if (cellA !== cellB) return cellA - cellB;
    const posA = parseInt((pa?.position || a.position || '').replace(/\D/g, '') || '0', 10);
    const posB = parseInt((pb?.position || b.position || '').replace(/\D/g, '') || '0', 10);
    return posA - posB;
  });

  const isBlockOccupied = b => stockedProductsAt(b?.code || b?.locationCode || '').length > 0;

  const slotsWithProducts = sortedBaySlots.filter(isBlockOccupied);
  const emptySlots = sortedBaySlots.filter((b) => !isBlockOccupied(b));

  const displayedSlots =
    slotFilter === 'OCCUPIED'
      ? slotsWithProducts
      : slotFilter === 'EMPTY'
      ? emptySlots
      : sortedBaySlots;

  useEffect(() => {
    if (slotsWithProducts.length > 0 && slotFilter === 'ALL') {
      setSlotFilter('OCCUPIED');
    }
  }, [fullLocCode, slotsWithProducts.length]);

  // Live product refresh from local collection or backend API
  useEffect(() => {
    let isMounted = true;
    const targetSku = currentBlock?.assignedProductSku;
    const targetId = currentBlock?.productId;
    const targetBarcode = currentBlock?.barcode;

    if (!targetSku && !targetId && !targetBarcode) {
      setLiveProduct(null);
      return;
    }

    // Check localStorage stock collection first
    try {
      const raw = localStorage.getItem('bgs-stock-products');
      if (raw) {
        const stockList = JSON.parse(raw);
        if (Array.isArray(stockList)) {
          const match = stockList.find((p) =>
            (targetId && String(p.id) === String(targetId)) ||
            (targetSku && (
              String(p.sku || p.code || '').trim().toUpperCase() === String(targetSku).trim().toUpperCase() ||
              String(p.barcode || p.barCode || '').trim().toUpperCase() === String(targetSku).trim().toUpperCase()
            )) ||
            (targetBarcode && String(p.barcode || p.barCode || '').trim().toUpperCase() === String(targetBarcode).trim().toUpperCase())
          );
          if (match && isMounted) {
            setLiveProduct(match);
          }
        }
      }
    } catch {}

    // Fetch from backend API
    if (adminProductAPI?.getAll) {
      adminProductAPI.getAll()
        .then((res) => {
          if (!isMounted) return;
          const list = Array.isArray(res?.data) ? res.data : (res?.data?.content || []);
          const match = list.find((p) =>
            (targetId && String(p.id) === String(targetId)) ||
            (targetSku && (
              String(p.sku || p.code || '').trim().toUpperCase() === String(targetSku).trim().toUpperCase() ||
              String(p.barcode || p.barCode || '').trim().toUpperCase() === String(targetSku).trim().toUpperCase()
            )) ||
            (targetBarcode && String(p.barcode || p.barCode || '').trim().toUpperCase() === String(targetBarcode).trim().toUpperCase())
          );
          if (match && isMounted) {
            setLiveProduct((prev) => ({ ...(prev || {}), ...match }));
          }
        })
        .catch(() => {});
    }

    return () => { isMounted = false; };
  }, [currentBlock?.assignedProductSku, currentBlock?.productId, currentBlock?.barcode]);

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

  // Multi-Product placement resolution for current location slot
  const assignedProducts = stockedProductsAt(fullLocCode);

  const assignedProd = assignedProducts[0] || null;
  const effectiveProd = assignedProd;
  const assignedProdImage = getProductImage(effectiveProd);

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setUploadingPhoto(true);
    const targetProd = editingPhotoTarget || effectiveProd;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          const canvas = document.createElement('canvas');
          let scale = Math.min(1, 640 / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          if (dataUrl.length > 60000) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.6);
          }

          const targetKey = targetProd?.id || targetProd?.sku || currentBlock.assignedProductSku;
          if (targetKey) {
            saveProductExtendedMeta(targetKey, {
              ...targetProd,
              id: targetProd?.id || targetKey,
              sku: targetProd?.sku || currentBlock.assignedProductSku,
              image: dataUrl,
              imageUrl: dataUrl,
            });
          }

          setLiveProduct((prev) => ({
            ...(prev || targetProd || {}),
            image: dataUrl,
            imageUrl: dataUrl,
          }));

          if (targetProd?.id) {
            try {
              await adminProductAPI.update(targetProd.id, {
                ...targetProd,
                image: dataUrl,
                imageUrl: dataUrl,
              });
            } catch {}
          }

          window.dispatchEvent(new Event('storage'));
          window.dispatchEvent(new CustomEvent('products_updated'));
        } finally {
          setUploadingPhoto(false);
          setEditingPhotoTarget(null);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmPlaceProduct = async (e) => {
    if (e) e.preventDefault();
    if (!selectedNewProductId) return;
    setIsPlacingProduct(true);
    setPlaceProductError(null);
    try {
      let prodToPlace = (db.products || []).find((p) => String(p.id) === String(selectedNewProductId) || String(p.sku) === String(selectedNewProductId));
      if (!prodToPlace && typeof localStorage !== 'undefined') {
        try {
          const rawStockProds = localStorage.getItem('bgs-stock-products');
          if (rawStockProds) {
            const list = JSON.parse(rawStockProds);
            prodToPlace = (list || []).find((p) => String(p.id) === String(selectedNewProductId) || String(p.sku) === String(selectedNewProductId));
          }
        } catch {}
      }
      if (!prodToPlace) throw new Error('Selected product not found in catalog');

      const qty = parseInt(newProductQty, 10) || 0;
      const currentStock = parseInt(prodToPlace.stock ?? prodToPlace.onHand ?? 0, 10);
      const newStock = currentStock + qty;
      const locArea = (currentBlock?.area || parsed?.area || area || 'STORE').toUpperCase();

      // 1. Assign to block / location code with append: true
      const slotBlockId = currentBlock?.id || fullLocCode;
      if (assignProductToBlock) {
        await assignProductToBlock(slotBlockId, prodToPlace.id, { append: true });
      } else if (currentBlock?.id) {
        act?.((d) => setBlockProduct(d, currentBlock.id, prodToPlace.id));
      }

      // 2. Save product entity with this location code (bidirectional link)
      const existingLocs = Array.isArray(prodToPlace.locations) ? [...prodToPlace.locations] : (prodToPlace.locationCode ? [prodToPlace.locationCode] : []);
      if (!existingLocs.includes(fullLocCode)) existingLocs.push(fullLocCode);

      const updatedProdData = {
        ...prodToPlace,
        locationCode: fullLocCode,
        location: fullLocCode,
        locations: existingLocs,
        stock: newStock,
        onHand: newStock,
        stockQty: newStock,
        ...(locArea === 'WAREHOUSE' ? { warehouseLocationCode: fullLocCode, warehouseLocation: fullLocCode } : {}),
        ...(locArea === 'STOCK_ROOM' ? { stockRoomLocationCode: fullLocCode, stockRoomLocation: fullLocCode } : {}),
        ...(locArea === 'STORE' ? { mainStoreLocationCode: fullLocCode, mainStoreLocation: fullLocCode } : {}),
      };

      if (saveProductEntity) {
        await saveProductEntity(updatedProdData);
      }
      if (prodToPlace.id && adminProductAPI?.update) {
        await adminProductAPI.update(prodToPlace.id, updatedProdData).catch(() => null);
      }

      // 3. Create Audit Post
      try {
        createAuditPost({
          type: 'MAPPING',
          locationCode: fullLocCode,
          locationName: `${parsed?.categoryEn || parsed?.category || 'Zone'} · Tier ${parsed?.cell || 'R1'} · Pos ${parsed?.position || '01'}`,
          productSku: prodToPlace.sku,
          productName: prodToPlace.nameEn || prodToPlace.name || prodToPlace.sku,
          productCategory: prodToPlace.category || parsed?.categoryEn || 'General',
          productImage: getProductImage(prodToPlace) || prodToPlace.image || prodToPlace.imageUrl || '',
          quantityBefore: currentStock,
          quantityAfter: newStock,
          quantityChange: qty,
          unit: prodToPlace.uom || 'units',
          status: 'VERIFIED',
          proofBadge: '✓ Multi-Product Placed at Location',
          note: `Placed product ${prodToPlace.nameEn || prodToPlace.sku} onto location code ${fullLocCode}. New stock: ${newStock} units.`,
          tags: ['#MultiProductPlacement', '#LocationSlot', area === 'STOCK_ROOM' ? '#StockRoom' : '#StoreShelf'],
        });
      } catch (err) {
        console.warn('Audit error:', err);
      }

      // 4. Update location entity in backend and cache
      const locEntity = (db.locationCodes || []).find((l) => {
        const lCode = String(l.code || l.fullCode || '').trim().toUpperCase();
        return lCode === fullLocCode.trim().toUpperCase() || l.id === currentBlock?.id;
      });
      if (locEntity && locEntity.id && adminLocationCodeAPI?.update) {
        const curIds = Array.isArray(locEntity.productIds) ? [...locEntity.productIds] : (locEntity.productId ? [locEntity.productId] : []);
        const curSkus = Array.isArray(locEntity.assignedProducts) ? [...locEntity.assignedProducts] : (Array.isArray(locEntity.assignedProductSkus) ? [...locEntity.assignedProductSkus] : (locEntity.assignedProductSku ? [locEntity.assignedProductSku] : []));
        if (!curIds.includes(prodToPlace.id)) curIds.push(prodToPlace.id);
        if (prodToPlace.sku && !curSkus.includes(prodToPlace.sku)) curSkus.push(prodToPlace.sku);
        await adminLocationCodeAPI.update(locEntity.id, {
          ...locEntity,
          productId: curIds[0] || prodToPlace.id,
          assignedProductSku: curSkus[0] || prodToPlace.sku,
          productIds: curIds,
          assignedProducts: curSkus,
          assignedProductSkus: curSkus,
        }).catch(() => null);
      }

      // 5. Update local storage bgs-stock-location-codes and bgs-stock-products
      try {
        const rawLocs = localStorage.getItem('bgs-stock-location-codes');
        if (rawLocs) {
          const locList = JSON.parse(rawLocs);
          if (Array.isArray(locList)) {
            const updated = locList.map((l) => {
              if (l.code === fullLocCode || l.fullCode === fullLocCode || l.blockId === currentBlock.id) {
                const curIds = Array.isArray(l.productIds) ? l.productIds : (l.productId ? [l.productId] : []);
                const curSkus = Array.isArray(l.assignedProducts) ? l.assignedProducts : (Array.isArray(l.assignedProductSkus) ? l.assignedProductSkus : (l.assignedProductSku ? [l.assignedProductSku] : []));
                const nextIds = curIds.includes(prodToPlace.id) ? curIds : [...curIds, prodToPlace.id];
                const nextSkus = prodToPlace.sku && !curSkus.includes(prodToPlace.sku) ? [...curSkus, prodToPlace.sku] : curSkus;
                return {
                  ...l,
                  productId: nextIds[0] || prodToPlace.id,
                  assignedProductSku: nextSkus[0] || prodToPlace.sku,
                  productIds: nextIds,
                  assignedProducts: nextSkus,
                  assignedProductSkus: nextSkus,
                };
              }
              return l;
            });
            localStorage.setItem('bgs-stock-location-codes', JSON.stringify(updated));
          }
        }
      } catch {}

      setShowAddProductDialog(false);
      setSelectedNewProductId('');
      setNewProductQty(10);
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('products_updated'));
      window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: [] }));
    } catch (err) {
      setPlaceProductError(err.message || 'Failed to place product');
    } finally {
      setIsPlacingProduct(false);
    }
  };

  const handleRemoveProductFromSlot = async (productIdToRemove, productSkuToRemove) => {
    if (!(await requestDeleteConfirmation(`Remove ${productSkuToRemove || 'product'} from location ${fullLocCode}? Other products at this location will remain.`))) {
      return;
    }
    try {
      const slotBlockId = currentBlock?.id || fullLocCode;
      if (unassignProductFromBlock) {
        await unassignProductFromBlock(slotBlockId, productIdToRemove);
      }
      if (productIdToRemove) {
        let prod = (db.products || []).find((p) => String(p.id) === String(productIdToRemove));
        if (!prod && typeof localStorage !== 'undefined') {
          try {
            const rawStockProds = localStorage.getItem('bgs-stock-products');
            if (rawStockProds) {
              const list = JSON.parse(rawStockProds);
              prod = (list || []).find((p) => String(p.id) === String(productIdToRemove));
            }
          } catch {}
        }
        if (prod) {
          const curLocs = Array.isArray(prod.locations) ? prod.locations.filter((l) => l !== fullLocCode) : [];
          const updatedProd = {
            ...prod,
            locationCode: prod.locationCode === fullLocCode ? (curLocs[0] || null) : prod.locationCode,
            locations: curLocs,
            ...(prod.warehouseLocationCode === fullLocCode ? { warehouseLocationCode: null, warehouseLocation: null } : {}),
            ...(prod.stockRoomLocationCode === fullLocCode ? { stockRoomLocationCode: null, stockRoomLocation: null } : {}),
            ...(prod.mainStoreLocationCode === fullLocCode ? { mainStoreLocationCode: null, mainStoreLocation: null } : {}),
          };
          if (saveProductEntity) await saveProductEntity(updatedProd);
          if (adminProductAPI?.update) await adminProductAPI.update(prod.id, updatedProd).catch(() => null);
        }
      }

      // Also update location entity in backend
      const locEntity = (db.locationCodes || []).find((l) => {
        const lCode = String(l.code || l.fullCode || '').trim().toUpperCase();
        return lCode === fullLocCode.trim().toUpperCase() || l.id === currentBlock?.id;
      });
      if (locEntity && locEntity.id && adminLocationCodeAPI?.update) {
        const curIds = (Array.isArray(locEntity.productIds) ? locEntity.productIds : (locEntity.productId ? [locEntity.productId] : [])).filter((id) => String(id) !== String(productIdToRemove));
        const curSkus = (Array.isArray(locEntity.assignedProducts) ? locEntity.assignedProducts : (locEntity.assignedProductSku ? [locEntity.assignedProductSku] : [])).filter((sku) => !productSkuToRemove || String(sku) !== String(productSkuToRemove));
        await adminLocationCodeAPI.update(locEntity.id, {
          ...locEntity,
          productId: curIds[0] || null,
          assignedProductSku: curSkus[0] || null,
          productIds: curIds,
          assignedProducts: curSkus,
          assignedProductSkus: curSkus,
        }).catch(() => null);
      }

      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('products_updated'));
      window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: [] }));
    } catch (err) {
      alert('Failed to remove product: ' + err.message);
    }
  };

  // Refill mapping
  const mapping = linkedInfo.mappings[0] || null;
  let pairedBlock = null;
  if (mapping) {
    const pairedId = area === 'STORE' ? mapping.stockBlockId : mapping.storeBlockId;
    pairedBlock = db.blocks.find((b) => b.id === pairedId);
  }
  const pairedCode = pairedBlock
    ? (pairedBlock.code || blockCode(db, pairedBlock))
    : (linkedInfo.primaryStockRoom || linkedInfo.primaryStoreCode || null);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(fullLocCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyBarcode = () => {
    navigator.clipboard?.writeText(barcodeVal);
    setCopiedBarcode(true);
    setTimeout(() => setCopiedBarcode(false), 2000);
  };

  const handleNavigateToRefill = (mode = 'transfer') => {
    if (mode === 'refill') mode = 'transfer';
    sessionStorage.setItem('stock_target_route', '/admin/products/add-product-refill-location');
    sessionStorage.setItem('stock_target_location', fullLocCode);
    sessionStorage.setItem('stock_target_mode', mode);
    if (setActiveTab) setActiveTab('stock');
    window.dispatchEvent(
      new CustomEvent('navigate_to_stock', {
        detail: {
          route: '/admin/products/add-product-refill-location',
          locationCode: fullLocCode,
          mode,
        },
      })
    );
    if (onClose) onClose();
  };

  const handlePrintLabel = () => {
    if (!canPrintLabel) return;
    const printWindow = window.open('', '_blank', 'width=560,height=440');
    if (!printWindow) {
      alert('Pop-up blocked. Please allow pop-ups to print shelf label.');
      return;
    }

    const barcodeSvg = getBarcodeSvgHtml(barcodeVal, {
      width: 1.8,
      height: 48,
      displayValue: false,
    });

    const categoryTitle = parsed?.categoryEn || block.categoryEn || parsed?.categoryDesc || 'General';
    const categoryKm = parsed?.categoryKm || block.categoryKm || '';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Shelf Label - ${fullLocCode}</title>
          <style>
            @page {
              size: 80mm 50mm;
              margin: 3mm;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              margin: 0;
              padding: 6px;
              color: #0f172a;
              background: #ffffff;
            }
            .label-card {
              border: 2px solid #0f172a;
              border-radius: 6px;
              padding: 8px 10px;
              box-sizing: border-box;
              height: 100%;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
            }
            .header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 1.5px solid #0f172a;
              padding-bottom: 4px;
              margin-bottom: 6px;
            }
            .brand {
              font-size: 13px;
              font-weight: 900;
              letter-spacing: 0.5px;
            }
            .dept {
              font-size: 11px;
              font-weight: 700;
              background: #0f172a;
              color: #fff;
              padding: 2px 6px;
              border-radius: 4px;
            }
            .code {
              font-size: 15px;
              font-weight: 900;
              font-family: monospace;
              letter-spacing: 0.5px;
              margin-bottom: 4px;
            }
            .cat-line {
              font-size: 11px;
              font-weight: 700;
              color: #1e293b;
              margin-bottom: 6px;
            }
            .barcode-wrap {
              text-align: center;
              margin: 4px 0;
            }
            .barcode-text {
              font-size: 11px;
              font-family: monospace;
              font-weight: 700;
              letter-spacing: 1px;
              margin-top: 2px;
            }
            .footer {
              display: flex;
              justify-content: space-between;
              font-size: 9px;
              color: #64748b;
              border-top: 1px dashed #cbd5e1;
              padding-top: 4px;
              margin-top: 4px;
            }
          </style>
        </head>
        <body>
          <div class="label-card">
            <div class="header">
              <div class="brand">🏪 B'GROCERIES HYPERSTORE (BG01)</div>
              <div class="dept">${parsed?.category || 'PRO'}</div>
            </div>
            <div class="code">${fullLocCode}</div>
            <div class="cat-line">🏷️ ${categoryTitle} ${categoryKm ? '• ' + categoryKm : ''}</div>
            <div class="barcode-wrap">
              ${barcodeSvg}
              <div class="barcode-text">${barcodeVal}</div>
            </div>
            <div class="footer">
              <span>Rnd: ${parsed?.round || '-'} | Side: ${parsed?.side === 'L' ? 'Left' : 'Right'} | Bay: ${parsed?.block || '-'}</span>
              <span>Cell: ${parsed?.cell || '-'} | Pos: ${parsed?.position || '-'}</span>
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

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="modal-card"
        style={{
          maxWidth: '780px',
          width: '94%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
          borderRadius: '16px',
          boxShadow: 'var(--shadow-xl, 0 25px 50px -12px rgba(0, 0, 0, 0.25))',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {stockLoading && <p role="status" style={{padding:12}}>Refreshing location stock…</p>}
        {stockError && <p role="alert" style={{padding:12}}>{stockError} <button type="button" onClick={refreshStock}>Retry</button></p>}
        {/* Modal Header */}
        <div
          style={{
            padding: 'clamp(0.85rem, 2.5vw, 1.25rem)',
            background: 'linear-gradient(135deg, var(--navy) 0%, #162232 100%)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: '1 1 auto', minWidth: 0 }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(var(--primary-rgb), 0.2)',
                border: '1px solid var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.25rem',
                flexShrink: 0,
              }}
            >
              🏪
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#94a3b8', fontWeight: 700 }}>
                B'Groceries Location Details
              </div>
              <div style={{ fontSize: 'clamp(1rem, 3.5vw, 1.25rem)', fontWeight: 900, fontFamily: 'var(--mono)', letterSpacing: '0.5px', color: '#f8fafc', wordBreak: 'break-all' }}>
                {fullLocCode}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {onViewMore && (
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  onViewMore(fullLocCode);
                  onClose();
                }}
                style={{
                  background: 'var(--primary)',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                  transition: 'all 0.2s',
                }}
                title="Go to dedicated page showing products of this location code"
              >
                <span>👁️ View Products ({assignedProducts.length})</span>
                <span>→</span>
              </button>
            )}
            <button
              type="button"
              className="btn small"
              onClick={handleCopyCode}
              style={{
                background: copiedCode ? '#16a34a' : 'rgba(255, 255, 255, 0.15)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                fontWeight: 600,
                transition: 'all 0.2s',
              }}
            >
              {copiedCode ? '✓ Copied!' : '📋 Copy Code'}
            </button>
            <button
              type="button"
              className="icon-btn ghost"
              onClick={onClose}
              style={{ color: '#ffffff', fontSize: '1.2rem', padding: '6px 10px' }}
              title="Close modal"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div
          style={{
            padding: 'clamp(0.85rem, 2.5vw, 1.25rem)',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            background: 'var(--bg)',
            color: 'var(--text)',
          }}
        >
          {/* Top Badges Bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span
                className={`filter-pill-badge ${area === 'STORE' ? 'pill-blue' : 'pill-amber'}`}
                style={{ fontSize: '0.78rem', padding: '4px 10px', borderRadius: '6px' }}
              >
                {area === 'WAREHOUSE' ? '🏭 Warehouse (ឃ្លាំង)' : area === 'STORE' ? '🏬 Store Area (ហាងលក់)' : '📦 Stock Room (ឃ្លាំងស្តុក)'}
              </span>

              <span
                className={`filter-pill-badge ${assignedProd ? 'pill-green' : 'pill-slate'}`}
                style={{ fontSize: '0.78rem', padding: '4px 10px', borderRadius: '6px' }}
              >
                {assignedProd ? '🟢 Product Assigned' : '⚪ Empty / Unassigned'}
              </span>

              <LocationConnectionSummary info={linkedInfo} />

              {mapping && (
                <span
                  className="filter-pill-badge pill-teal"
                  style={{ fontSize: '0.78rem', padding: '4px 10px', borderRadius: '6px' }}
                >
                  ⚡ Refill Route Active
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn small"
                onClick={() => handleNavigateToRefill('refill')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  backgroundColor: 'var(--primary)',
                  color: '#ffffff',
                  fontWeight: 800,
                  boxShadow: '0 2px 8px rgba(var(--primary-rgb), 0.35)',
                }}
                title="Go to Add Product & Refill with this Location Code"
              >
                🔄 Refill Location
              </button>

              <button
                type="button"
                className="btn small"
                onClick={() => handleNavigateToRefill('transfer')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  fontWeight: 800,
                }}
                title="Place / Add Product to this Location Code"
              >
                ➕ Add Product
              </button>

              <button
                type="button"
                className="btn small secondary"
                onClick={handlePrintLabel}
                disabled={!canPrintLabel}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
              >
                🖨️ Print Label
              </button>
            </div>
          </div>

          {/* Scannable Barcode & QR Code Section */}
          <div
            className="card"
            style={{
              padding: 'clamp(0.75rem, 2vw, 1rem)',
              background: 'var(--card-bg)',
              borderRadius: '12px',
              border: '1px solid var(--border)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
              gap: '0.85rem',
              alignItems: 'stretch',
              width: '100%',
              boxSizing: 'border-box',
              overflow: 'hidden',
            }}
          >
            {/* Linear Barcode Box */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0.75rem',
                borderRadius: '8px',
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                minWidth: 0,
                overflow: 'hidden',
              }}
            >
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
                Linear Barcode (Code 128)
              </div>
              <div style={{ background: '#ffffff', padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border)', width: '100%', maxWidth: '100%', display: 'flex', justifyContent: 'center', overflowX: 'auto' }}>
                <Barcode value={barcodeVal} width={1.4} height={36} displayValue={false} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', marginTop: '6px', maxWidth: '100%', flexWrap: 'wrap' }}>
                <span style={{ fontFamily: 'var(--mono)', fontWeight: 800, fontSize: '0.82rem', color: 'var(--text)', wordBreak: 'break-all' }}>
                  {barcodeVal}
                </span>
                <button
                  type="button"
                  className="icon-btn tiny"
                  onClick={handleCopyBarcode}
                  title="Copy Barcode"
                >
                  {copiedBarcode ? '✓' : '📋'}
                </button>
              </div>
            </div>

            {/* QR Code Box */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.75rem',
                borderRadius: '8px',
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                minWidth: 0,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ background: '#ffffff', padding: '5px', borderRadius: '8px', border: '1px solid var(--border)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <QRCodeSVG value={fullLocCode} size={72} level="M" />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '2px' }}>
                  2D QR Code
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text)', marginBottom: '4px' }}>
                  Mobile & Handheld Scanner
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                  Scan to immediately locate shelf tier, count inventory, or trigger refill request.
                </div>
              </div>
            </div>
          </div>

          {/* Merchandise Category Information */}
          <div
            className="card"
            style={{
              padding: '1rem',
              background: 'var(--card-bg)',
              borderRadius: '12px',
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.6rem' }}>
              🏷️ Merchandise Category & Department
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  background: cat.bg || 'rgba(var(--primary-rgb), 0.14)',
                  color: cat.color || 'var(--primary)',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  border: '1px solid var(--border)',
                }}
              >
                <span>{cat.icon || '🏷️'}</span>
                <span>{parsed?.category || block.category || 'PRO'}</span>
              </div>
              <div style={{ flex: 1, minWidth: '200px' }}>
                <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-heading)' }}>
                  {parsed?.categoryEn || block.categoryEn || parsed?.categoryDesc || block.categoryDesc || 'Special Promotion'}
                </div>
                {(parsed?.categoryKm || block.categoryKm) && (
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                    {parsed?.categoryKm || block.categoryKm}
                  </div>
                )}
              </div>
              {parsed?.categoryDesc && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text)', background: 'var(--bg)', padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--border)' }}>
                  Planogram Desc: <strong>{parsed.categoryDesc}</strong>
                </div>
              )}
            </div>
          </div>

          {/* Legacy reserve/warehouse details are unchanged. */}
          {area !== 'STORE' && <div
            className="card"
            style={{
              padding: '1rem',
              background: 'var(--card-bg)',
              borderRadius: '12px',
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                📐 7-Part Location Code Breakdown ({fullLocCode})
              </div>
              <span style={{ fontSize: '0.72rem', color: 'var(--primary)', fontWeight: 700 }}>
                Standard B'Groceries Specification
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: '0.5rem',
              }}
            >
              {/* Part 1: Store */}
              <div style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ color: 'var(--primary)', fontWeight: 900, fontSize: '1rem' }}>{parsed?.store || 'BG01'}</div>
                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text)' }}>1. Store</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>B'Groceries Store (សាខាទី១)</div>
              </div>

              {/* Part 2: Category */}
              <div style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ color: '#0284c7', fontWeight: 900, fontSize: '1rem' }}>{parsed?.category || 'PRO'}</div>
                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text)' }}>2. Category</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{parsed?.categoryEn || 'Department'}</div>
              </div>

              {/* Part 3: Round */}
              <div style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ color: 'var(--accent)', fontWeight: 900, fontSize: '1rem' }}>{parsed?.round || 'AW1'}</div>
                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text)' }}>3. Round / Aisle</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Walkway round (ជួរដើរ)</div>
              </div>

              {/* Part 4: Side */}
              <div style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ color: '#8b5cf6', fontWeight: 900, fontSize: '1rem' }}>
                  {parsed?.side || 'L'} ({parsed?.side === 'L' ? 'Left' : 'Right'})
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text)' }}>4. Side</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{parsed?.side === 'L' ? 'ឆ្វេង (Left hand)' : 'ស្តាំ (Right hand)'}</div>
              </div>

              {/* Part 5: Gondola / Table Bay / Level */}
              <div style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ color: '#ec4899', fontWeight: 900, fontSize: '1rem' }}>
                  {area === 'STOCK_ROOM' || parsed?.isStock
                    ? String(parsed?.block || 'R1').replace(/^G(\d+)/i, 'R$1').replace(/^LVL-?(\d+)/i, 'R$1')
                    : parsed?.block || 'B01'}
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text)' }}>
                  {area === 'STOCK_ROOM' || parsed?.isStock ? '5. Level (Rack Level)' : '5. Gondola / Table Bay'}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {area === 'STOCK_ROOM' || parsed?.isStock
                    ? `Level ${String(parsed?.block || 'R1').replace(/^G(\d+)/i, 'R$1').replace(/^LVL-?(\d+)/i, 'R$1')} (ជាន់ធ្នើរ)`
                    : 'Gondola Bay / Table Bay (ក្បាលកោះ/តុ)'}
                </div>
              </div>

              {/* Part 6: Cell */}
              <div style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ color: '#3b82f6', fontWeight: 900, fontSize: '1rem' }}>{parsed?.cell || 'S01'}</div>
                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text)' }}>
                  {area === 'STOCK_ROOM' || parsed?.isStock ? '6. Slot / Bin' : '6. Cell (Shelf)'}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {area === 'STOCK_ROOM' || parsed?.isStock
                    ? `Bin slot ${parsed?.cell || 'S01'} (ក្រឡា)`
                    : `Shelf level (ជាន់ទី ${parsed?.cell?.replace(/^S0?/, '') || '1'})`}
                </div>
              </div>

              {/* Part 7: Position */}
              <div style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ color: '#10b981', fontWeight: 900, fontSize: '1rem' }}>{parsed?.position || 'P01'}</div>
                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text)' }}>7. Position</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Slot {parsed?.position?.replace(/^P0?/, '') || '1'} from left</div>
              </div>
            </div>
          </div>}

          <LocationConnections info={linkedInfo} onOpenLocation={openConnectedLocation} />

          {/* Dedicated Assigned Products Section for Current Location (Multiple Products Supported) */}
          <div
            className="card"
            style={{
              padding: '1.15rem',
              background: assignedProducts.length > 0 ? 'var(--card-bg)' : 'var(--bg)',
              borderRadius: '12px',
              border: assignedProducts.length > 0 ? '2px solid #16a34a' : '1.5px dashed var(--border-strong, #cbd5e1)',
              boxShadow: assignedProducts.length > 0 ? '0 4px 14px rgba(22, 163, 74, 0.12)' : 'none',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem',
                marginBottom: '0.85rem',
                paddingBottom: '0.65rem',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '1.1rem' }}>📦</span>
                <div>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-heading)' }}>
                    Products Placed at this Location ({fullLocCode})
                  </span>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '1px' }}>
                    Multiple products can be placed simultaneously at this physical shelf slot.
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span
                  className={`filter-pill-badge ${assignedProducts.length > 0 ? 'pill-green' : 'pill-slate'}`}
                  style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '4px', fontWeight: 700 }}
                >
                  {assignedProducts.length > 0
                    ? `🟢 ${assignedProducts.length} Product${assignedProducts.length > 1 ? 's' : ''} Placed`
                    : '⚪ Empty Shelf Slot'}
                </span>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => handleNavigateToRefill('transfer')}
                  style={{
                    backgroundColor: '#16a34a',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '0.74rem',
                    padding: '3px 9px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    borderRadius: '6px',
                  }}
                  title="Place another product at this shelf position"
                >
                  ➕ Place Product
                </button>
              </div>
            </div>

            {assignedProducts.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {assignedProducts.map((pItem, idx) => {
                  const pImg = getProductImage(pItem);
                  return (
                    <div
                      key={pItem.id || pItem.sku || idx}
                      style={{
                        padding: '0.85rem',
                        borderRadius: '10px',
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      {/* Left: Product avatar and details */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: '240px', flex: '1 1 auto' }}>
                        <div
                          style={{
                            width: '54px',
                            height: '54px',
                            borderRadius: '10px',
                            background: 'rgba(22, 163, 74, 0.12)',
                            border: '1.5px solid rgba(22, 163, 74, 0.3)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            overflow: 'hidden',
                            flexShrink: 0,
                            position: 'relative',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.05)',
                          }}
                        >
                          {pImg ? (
                            <img
                              src={pImg}
                              alt={pItem.nameEn || pItem.sku}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                const fb = e.currentTarget.parentElement?.querySelector('.prod-slot-fallback');
                                if (fb) fb.style.display = 'inline';
                              }}
                            />
                          ) : null}
                          <span
                            className="prod-slot-fallback"
                            style={{
                              fontSize: '1.5rem',
                              display: pImg ? 'none' : 'inline',
                            }}
                          >
                            📦
                          </span>
                        </div>

                        <div>
                          <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-heading)' }}>
                            {pItem.nameEn || pItem.sku}
                          </div>
                          {pItem.nameKm && (
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                              {pItem.nameKm}
                            </div>
                          )}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: '4px', flexWrap: 'wrap' }}>
                            <span style={{ fontFamily: 'var(--mono)', fontSize: '0.7rem', padding: '1px 5px', borderRadius: '4px', background: 'var(--card-bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                              SKU: {pItem.sku}
                            </span>
                            {pItem.barcode && (
                              <span style={{ fontFamily: 'var(--mono)', fontSize: '0.7rem', padding: '1px 5px', borderRadius: '4px', background: 'var(--card-bg)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                                Bar: {pItem.barcode}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPhotoTarget(pItem);
                                photoInputRef.current?.click();
                              }}
                              style={{
                                fontSize: '0.68rem',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                background: 'rgba(var(--primary-rgb), 0.12)',
                                border: '1px solid var(--primary)',
                                color: 'var(--primary)',
                                cursor: 'pointer',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                              }}
                              title="Upload or change photo for this product"
                            >
                              📷 {pImg ? 'Change Photo' : 'Add Photo'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Right: Pricing, Stock & Actions */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Price</div>
                          <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#16a34a' }}>
                            ${Number(pItem.price || pItem.basePrice || 0).toFixed(2)}
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Stock</div>
                          <div style={{ fontSize: '1.05rem', fontWeight: 900, color: 'var(--text-heading)' }}>
                            {pItem.stock ?? pItem.onHand ?? pItem.stockQty ?? 0} <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>units</span>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn small"
                            style={{ backgroundColor: 'var(--primary)', color: '#ffffff', fontWeight: 800, fontSize: '0.74rem', padding: '4px 8px' }}
                            onClick={() => handleNavigateToRefill('refill')}
                            title="Refill stock for this location"
                          >
                            🔄 Refill
                          </button>
                          <button
                            type="button"
                            className="btn small secondary"
                            onClick={handlePrintLabel}
                            style={{ fontSize: '0.74rem', padding: '4px 8px' }}
                            title="Print Shelf Label"
                          >
                            🖨️ Label
                          </button>
                          <button
                            type="button"
                            className="btn small danger ghost"
                            onClick={() => handleRemoveProductFromSlot(pItem.id, pItem.sku)}
                            style={{ fontSize: '0.74rem', padding: '4px 8px' }}
                            title="Remove this product from this location slot"
                          >
                            ✕ Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handlePhotoUpload}
                />
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  No products placed at slot <strong>{fullLocCode}</strong> yet. This physical shelf position can hold multiple products.
                </div>
                <button
                  type="button"
                  className="btn small primary"
                  onClick={() => handleNavigateToRefill('transfer')}
                  style={{ fontWeight: 800 }}
                >
                  ➕ Place Product at this Location
                </button>
              </div>
            )}
          </div>

          {/* Shelf Slots in this Location / Bay (Showing Slots with Products) */}
          <div
            className="card"
            style={{
              padding: '1.15rem',
              background: 'var(--card-bg)',
              borderRadius: '12px',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
                marginBottom: '0.75rem',
                paddingBottom: '0.65rem',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    color: 'var(--text-heading)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <span>🎯</span>
                  <span>
                    Shelf Slots in this Bay ({floor?.nameEn || parsed?.block || 'Location Bay'})
                  </span>
                </div>
                <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Showing all physical shelf tiers and product assignments in this location fixture
                </div>
              </div>

              {onViewMore && (
                <button
                  type="button"
                  className="btn small primary"
                  onClick={() => {
                    onViewMore(fullLocCode);
                    onClose();
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    padding: '4px 10px',
                  }}
                  title="Open full products page for this location"
                >
                  <span>📦 View Products ({assignedProducts.length})</span>
                  <span>→</span>
                </button>
              )}
            </div>

            {/* Slot counts and filter pills */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem',
                marginBottom: '0.85rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`chip ${slotFilter === 'OCCUPIED' ? 'active' : ''}`}
                  onClick={() => setSlotFilter('OCCUPIED')}
                  style={{
                    padding: '3px 8px',
                    fontSize: '0.73rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: slotFilter === 'OCCUPIED' ? 700 : 500,
                    background: slotFilter === 'OCCUPIED' ? 'var(--primary-light)' : 'var(--bg)',
                    color: slotFilter === 'OCCUPIED' ? 'var(--primary)' : 'var(--text-muted)',
                    border: `1px solid ${slotFilter === 'OCCUPIED' ? 'var(--primary)' : 'var(--border)'}`,
                  }}
                >
                  🟢 With Products ({slotsWithProducts.length})
                </button>

                <button
                  type="button"
                  className={`chip ${slotFilter === 'EMPTY' ? 'active' : ''}`}
                  onClick={() => setSlotFilter('EMPTY')}
                  style={{
                    padding: '3px 8px',
                    fontSize: '0.73rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: slotFilter === 'EMPTY' ? 700 : 500,
                    background: slotFilter === 'EMPTY' ? 'var(--border-subtle)' : 'var(--bg)',
                    color: slotFilter === 'EMPTY' ? 'var(--text)' : 'var(--text-muted)',
                    border: `1px solid ${slotFilter === 'EMPTY' ? 'var(--border-strong)' : 'var(--border)'}`,
                  }}
                >
                  ⚪ Empty Slots ({emptySlots.length})
                </button>

                <button
                  type="button"
                  className={`chip ${slotFilter === 'ALL' ? 'active' : ''}`}
                  onClick={() => setSlotFilter('ALL')}
                  style={{
                    padding: '3px 8px',
                    fontSize: '0.73rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: slotFilter === 'ALL' ? 700 : 500,
                    background: slotFilter === 'ALL' ? 'rgba(14, 165, 233, 0.16)' : 'var(--bg)',
                    color: slotFilter === 'ALL' ? '#0284c7' : 'var(--text-muted)',
                    border: `1px solid ${slotFilter === 'ALL' ? '#38bdf8' : 'var(--border)'}`,
                  }}
                >
                  All Slots ({sortedBaySlots.length})
                </button>
              </div>

              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Occupancy: <strong>{Math.round((slotsWithProducts.length / Math.max(1, sortedBaySlots.length)) * 100)}%</strong>
              </span>
            </div>

            {slotsWithProducts.length === 0 && (
              <div
                style={{
                  padding: '0.65rem 0.85rem',
                  marginBottom: '0.65rem',
                  borderRadius: '8px',
                  background: 'rgba(148, 163, 184, 0.08)',
                  border: '1px dashed var(--border)',
                  fontSize: '0.76rem',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <span>ℹ️</span>
                <span>No products placed at this fixture yet (0 / {sortedBaySlots.length} slots occupied). All positions are available for product assignment.</span>
              </div>
            )}

            {/* Slots List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxHeight: '320px', overflowY: 'auto', paddingRight: '2px' }}>
              {displayedSlots.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem', fontStyle: 'italic' }}>
                  No slots match the selected filter.
                </div>
              ) : (
                displayedSlots.map((s) => {
                  const sCode = s.code || s.locationCode || blockCode(db, s);
                  const sParsed = parseLocationCode(sCode);
                  const sCodeClean = (sCode || '').trim().toUpperCase();

                  // Resolve all products placed at this slot
                  const slotProdsMap = new Map();
                  (db.products || []).forEach((p) => {
                    if (!p) return;
                    const pLoc = (p.locationCode || p.location || '').trim().toUpperCase();
                    if (pLoc === sCodeClean) slotProdsMap.set(p.id || p.sku, p);
                  });
                  if (s.productId) {
                    const p = (db.products || []).find((x) => String(x.id) === String(s.productId));
                    if (p) slotProdsMap.set(p.id || p.sku, p);
                  }
                  if (s.assignedProductSku) {
                    const p = (db.products || []).find((x) => String(x.sku || x.barcode || '').trim().toUpperCase() === String(s.assignedProductSku).trim().toUpperCase());
                    if (p) slotProdsMap.set(p.id || p.sku, p);
                  }
                  if (Array.isArray(s.productIds)) {
                    s.productIds.forEach((pid) => {
                      const p = (db.products || []).find((x) => String(x.id) === String(pid));
                      if (p) slotProdsMap.set(p.id || p.sku, p);
                    });
                  }
                  if (Array.isArray(s.assignedProductSkus)) {
                    s.assignedProductSkus.forEach((sku) => {
                      const p = (db.products || []).find((x) => String(x.sku || x.barcode || '').trim().toUpperCase() === String(sku).trim().toUpperCase());
                      if (p) slotProdsMap.set(p.id || p.sku, p);
                    });
                  }

                  const isCurrent = s.id === currentBlock.id;
                  const effectiveSlotProds = isCurrent && assignedProducts.length > 0 ? assignedProducts : Array.from(slotProdsMap.values());
                  const hasProd = effectiveSlotProds.length > 0;
                  const primarySlotProd = effectiveSlotProds[0] || (s.assignedProductSku ? { sku: s.assignedProductSku, nameEn: s.assignedProductSku } : null);
                  const sProdImage = hasProd ? getProductImage(primarySlotProd) : '';

                  return (
                    <div
                      key={s.id}
                      style={{
                        padding: '0.65rem 0.85rem',
                        borderRadius: '8px',
                        border: isCurrent ? '2px solid var(--primary)' : '1px solid var(--border)',
                        background: isCurrent ? 'var(--primary-light)' : hasProd ? 'var(--card-bg)' : 'var(--bg)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        flexWrap: 'wrap',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {/* Left: Slot info */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: '220px', flex: '1 1 auto' }}>
                        <div
                          style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '8px',
                            background: hasProd ? 'var(--primary-light)' : 'var(--border-subtle)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '1.1rem',
                            flexShrink: 0,
                            overflow: 'hidden',
                          }}
                        >
                          {hasProd ? (
                            sProdImage ? (
                              <img
                                src={sProdImage}
                                alt={primarySlotProd?.nameEn || primarySlotProd?.sku || 'Product'}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                  if (e.currentTarget.parentElement) {
                                    e.currentTarget.parentElement.innerText = '📦';
                                  }
                                }}
                              />
                            ) : (
                              '📦'
                            )
                          ) : (
                            '🔲'
                          )}
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                padding: '2px 5px',
                                borderRadius: '4px',
                                background: 'var(--navy)',
                                color: '#ffffff',
                                fontFamily: 'var(--mono)',
                              }}
                            >
                              {sParsed?.cell || s.cell || 'S01'}-{sParsed?.position || s.position || 'P01'}
                            </span>
                            <span style={{ fontFamily: 'var(--mono)', fontSize: '0.8rem', fontWeight: 800, color: 'var(--text)' }}>
                              {sCode}
                            </span>
                            {isCurrent && (
                              <span
                                style={{
                                  fontSize: '0.65rem',
                                  fontWeight: 700,
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  background: 'var(--primary)',
                                  color: '#ffffff',
                                }}
                              >
                                Current Slot
                              </span>
                            )}
                            <span
                              className={`filter-pill-badge ${hasProd ? 'pill-green' : 'pill-slate'}`}
                              style={{
                                fontSize: '0.65rem',
                                padding: '1px 6px',
                                borderRadius: '4px',
                              }}
                            >
                              {hasProd
                                ? (effectiveSlotProds.length > 1 ? `🟢 ${effectiveSlotProds.length} Products` : '🟢 1 Product')
                                : '⚪ Empty'}
                            </span>
                          </div>

                          {/* Product info or empty indicator */}
                          {hasProd ? (
                            <div style={{ marginTop: '3px', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-heading)' }}>
                                {primarySlotProd?.nameEn || primarySlotProd?.sku}
                              </span>
                              {primarySlotProd?.nameKm && (
                                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                  ({primarySlotProd.nameKm})
                                </span>
                              )}
                              {effectiveSlotProds.length > 1 && (
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                    background: 'rgba(2, 132, 199, 0.15)',
                                    color: '#0284c7',
                                    border: '1px solid rgba(2, 132, 199, 0.3)',
                                  }}
                                >
                                  +{effectiveSlotProds.length - 1} more
                                </span>
                              )}
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  background: 'var(--bg)',
                                  border: '1px solid var(--border)',
                                  padding: '1px 5px',
                                  borderRadius: '3px',
                                  fontFamily: 'var(--mono)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                SKU: {primarySlotProd?.sku || 'N/A'}
                              </span>
                              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--primary)' }}>
                                ${(Number(primarySlotProd?.price || primarySlotProd?.basePrice || 0)).toFixed(2)}
                              </span>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                Total Stock: <strong>{effectiveSlotProds.reduce((sum, p) => sum + (p.stock ?? p.onHand ?? p.stockQty ?? 0), 0)} units</strong>
                              </span>
                            </div>
                          ) : (
                            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '2px' }}>
                              ⚪ Empty Slot — Available for product placement
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                        {!isCurrent && (
                          <button
                            type="button"
                            className="btn small ghost"
                            onClick={() => {
                              setActiveBlockId(s.id);
                              if (onSelectBlock) onSelectBlock(s);
                            }}
                            style={{ fontSize: '0.72rem', padding: '3px 7px' }}
                            title="Inspect this slot in modal"
                          >
                            👁️ Inspect
                          </button>
                        )}

                        {onViewMore && (
                          <button
                            type="button"
                            className="btn small"
                            onClick={() => {
                              onViewMore(sCode);
                              onClose();
                            }}
                            style={{
                              fontSize: '0.72rem',
                              padding: '3px 8px',
                              background: 'var(--primary-light)',
                              color: 'var(--primary)',
                              border: '1px solid var(--primary)',
                              fontWeight: 600,
                            }}
                            title="View products page for this location"
                          >
                            View More →
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* View More Products Bottom Banner */}
            <div
              style={{
                marginTop: '0.85rem',
                padding: '0.75rem 0.9rem',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, rgba(var(--primary-rgb), 0.12) 0%, rgba(var(--navy-rgb), 0.12) 100%)',
                border: '1px solid rgba(var(--primary-rgb), 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--primary)' }}>
                  📦 View Complete Products Catalog for {fullLocCode}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  See all products placed on shelf slots for this location on the dedicated page.
                </div>
              </div>

              {onViewMore && (
                <button
                  type="button"
                  className="btn small primary"
                  onClick={() => {
                    onViewMore(fullLocCode);
                    onClose();
                  }}
                  style={{ fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <span>View More Products</span>
                  <span>→</span>
                </button>
              )}
            </div>
          </div>

          {/* Refill Mapping & Pairing Section */}
          <div
            className="card"
            style={{
              padding: '1rem',
              background: 'var(--card-bg)',
              borderRadius: '12px',
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.6rem' }}>
              🔄 Warehouse Refill & Mapping Status
            </div>

            {mapping ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-heading)' }}>
                    Linked to {area === 'STORE' ? 'Stock Room Reserve Rack' : 'Store Sales Shelf'}:
                  </div>
                  <div style={{ fontFamily: 'var(--mono)', fontWeight: 800, color: '#a855f7', fontSize: '0.95rem', marginTop: '2px' }}>
                    🔗 {pairedCode || mapping.code}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8rem' }}>
                  <div style={{ background: 'var(--bg)', padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--border)', color: 'var(--text)' }}>
                    Min Threshold: <strong>{mapping.minThreshold ?? 5}</strong>
                  </div>
                  <div style={{ background: 'var(--bg)', padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--border)', color: 'var(--text)' }}>
                    Refill Batch: <strong>{mapping.batchSize ?? 10}</strong>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {linkedInfo.isLinked
                    ? 'Linked location codes are shown above. Open a linked code to follow its Main Store, Stock Room and Warehouse connections.'
                    : 'No location codes are linked yet. Set up links in Stock → Location Codes.'}
              </div>
            )}

            {/* Quick Refill & Audit Logging Button */}
            {AUDIT_FEED_ENABLED && (<div
              style={{
                marginTop: '0.85rem',
                paddingTop: '0.85rem',
                borderTop: '1px dashed var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Refilled this slot? Post a verified log to company audit timeline:
              </div>
              <button
                type="button"
                className="btn small primary"
                style={{ fontWeight: 800, fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                onClick={() => {
                  if (!assignedProd) {
                    alert('Cannot log refill: No product is assigned to this shelf slot yet.');
                    return;
                  }
                  createAuditPost(
                    {
                      type: 'REFILL',
                      locationCode: fullLocCode,
                      locationName: `${cat?.nameEn || 'Section'} (${fullLocCode})`,
                      productSku: assignedProd.sku,
                      productName: assignedProd.nameEn || assignedProd.name,
                      productCategory: cat?.nameEn || 'Grocery',
                      productImage: assignedProd.image || assignedProd.imageUrl || '',
                      quantityBefore: 4,
                      quantityAfter: 24,
                      unit: 'units',
                      status: 'VERIFIED',
                      proofBadge: '📸 Shelf Facing Photo Verified',
                      note: `Refilled shelf slot ${fullLocCode}. Front facings organized FIFO.`,
                      tags: ['#Refill', `#${cat?.code || 'Slot'}`, '#ShelfAudit'],
                    },
                    user
                  );
                  alert(`Refill log published to Company Audit Social Feed for ${fullLocCode}!`);
                }}
              >
                <span>⚡ Log Refill to Audit Feed</span>
              </button>
            </div>)}
          </div>

          {/* Hierarchy & System Breadcrumbs */}
          <div
            style={{
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              fontSize: '0.75rem',
              color: 'var(--text-muted)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.5rem',
              alignItems: 'center',
            }}
          >
            <span><strong>Zone:</strong> {zone ? pick(zone) : parsed?.category || '—'}</span>
            <span>•</span>
            <span><strong>Table/Round:</strong> {table ? pick(table) : parsed?.round || '—'}</span>
            <span>•</span>
            <span><strong>Floor/Bay:</strong> {floor ? (floor.nameEn || `Block ${floor.code || ''}`) : parsed?.block || '—'}</span>
            <span>•</span>
            <span><strong>Slot ID:</strong> <code style={{ fontSize: '0.72rem' }}>{block.id}</code></span>
          </div>
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '0.85rem 1.5rem',
            background: 'var(--card-bg)',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          {onDelete && (
            <button
              type="button"
              className="btn small danger ghost"
              onClick={() => {
                onDelete(block.id, fullLocCode);
              }}
            >
              🗑️ Delete Slot
            </button>
          )}

          <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {onViewMore && (
              <button
                type="button"
                className="btn small primary"
                onClick={() => {
                  onViewMore(fullLocCode);
                  onClose();
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontWeight: 800,
                  boxShadow: '0 2px 8px rgba(var(--primary-rgb), 0.35)',
                }}
                title="View full products page for this location code"
              >
                <span>📦 View Products ({assignedProducts.length})</span>
                <span>→</span>
              </button>
            )}
            <button type="button" className="btn small" onClick={handlePrintLabel}>
              🖨️ Print Label
            </button>
            <button type="button" className="btn small ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Place Product Dialog (Supports Multiple Products per Location Code) */}
      {showAddProductDialog && (
        <div
          className="modal-backdrop"
          onClick={() => setShowAddProductDialog(false)}
          style={{ zIndex: 1300, background: 'rgba(15, 23, 42, 0.75)' }}
        >
          <div
            className="modal-card"
            style={{
              maxWidth: '500px',
              width: '92%',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: 'clamp(1rem, 3vw, 1.5rem)',
              borderRadius: '14px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  ➕ Place Product at Location
                </h3>
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                  Target Slot: <code style={{ fontWeight: 800, color: '#16a34a' }}>{fullLocCode}</code>
                </div>
              </div>
              <button type="button" className="icon-btn ghost" onClick={() => setShowAddProductDialog(false)}>
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1rem', lineHeight: 1.45 }}>
              Each location code can hold multiple products. Select any catalog product below to place and stock it up at this position. Existing placed products will remain active.
            </p>

            {placeProductError && (
              <div className="notice error" style={{ marginBottom: '1rem' }}>
                {placeProductError}
              </div>
            )}

            <form onSubmit={handleConfirmPlaceProduct}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '5px' }}>
                  Select Catalog Product:
                </label>
                <select
                  value={selectedNewProductId}
                  onChange={(e) => setSelectedNewProductId(e.target.value)}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  required
                  autoFocus
                >
                  <option value="">— Choose product to place on this slot —</option>
                  {(db.products || []).map((p) => {
                    const isAlreadyPlaced = assignedProducts.some((ap) => String(ap.id) === String(p.id) || String(ap.sku) === String(p.sku));
                    return (
                      <option key={p.id} value={p.id} disabled={isAlreadyPlaced}>
                        {p.sku} • {p.nameEn} (${Number(p.price || 0).toFixed(2)}) {isAlreadyPlaced ? '(Already Placed Here)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '5px' }}>
                  Initial Stock Quantity to Place (+Units):
                </label>
                <input
                  type="number"
                  min="0"
                  value={newProductQty}
                  onChange={(e) => setNewProductQty(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.95rem', fontWeight: 700 }}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setShowAddProductDialog(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn primary"
                  disabled={!selectedNewProductId || isPlacingProduct}
                  style={{ fontWeight: 800, backgroundColor: '#16a34a', borderColor: '#16a34a' }}
                >
                  {isPlacingProduct ? 'Placing Product...' : 'Place Product on Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
