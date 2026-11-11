import { requestDeleteConfirmation } from '../utils/confirmDelete';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SearchBox } from './ui';
import {
  blockCode,
  blocksOfArea,
  createMapping,
  deleteMapping,
  clearAllMappings,
  zoneCode,
} from '../mapping/db';
import { useLang } from '../mapping/i18n';
import {
  loadFloorPlan,
  loadScopes,
  saveFloorPlan,
  saveScopes,
} from '../mapping/planStorage';
import { SAMPLE_FLOOR_PLAN_SVG } from '../mapping/sampleFloorPlan';
import { useStore } from '../mapping/store';
import {
  inspectExcelWorkbookForSchematics,
  generateFloorPlanSvgFromExcel,
} from '../utils/excelSchematicToSvg.js';
import { buildPlanogramDB } from '../utils/planogramData.js';

const COLOR_PALETTE = [
  '#22c55e', // Green
  '#3b82f6', // Blue
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#8b5cf6', // Purple
  '#06b6d4', // Cyan
  '#ef4444', // Red
];

export default function FloorPlanScoping() {
  const { db, act } = useStore();
  const { t, pick } = useLang();

  // Floor plan & scopes state
  const [plan, setPlan] = useState(null);
  const [pins, setPins] = useState([]);
  const [areas, setAreas] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // Viewport / canvas navigation
  const [mode, setMode] = useState('pin');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0 });

  // Filtering
  const [filter, setFilter] = useState('all');
  const [showAreas, setShowAreas] = useState(true);
  const [showPins, setShowPins] = useState(true);

  // Drawing area drag state
  const [drawingArea, setDrawingArea] = useState(null);

  // Pin dragging state
  const [draggingPinId, setDraggingPinId] = useState(null);

  // Modals & Inspection
  const [activePinId, setActivePinId] = useState(null);
  const [hoveredPinId, setHoveredPinId] = useState(null);
  const [pendingPinCoords, setPendingPinCoords] = useState(null);
  const [pendingAreaRect, setPendingAreaRect] = useState(null);

  // Visual Map Search Filter
  const [searchQuery, setSearchQuery] = useState('');

  // Controlled form states for modals
  const [newPinBlockId, setNewPinBlockId] = useState('');
  const [newPinCustomLabel, setNewPinCustomLabel] = useState('');
  const [newAreaZoneId, setNewAreaZoneId] = useState('');
  const [newAreaLabel, setNewAreaLabel] = useState('New Zone Scope');
  const [newAreaColor, setNewAreaColor] = useState('#3b82f6');
  const [directStockId, setDirectStockId] = useState('');

  // Feedback message
  const [feedback, setFeedback] = useState(null);

  // Excel multi-sheet inspection & page selection modal
  const [excelWorkbookData, setExcelWorkbookData] = useState(null);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [isSheetModalOpen, setIsSheetModalOpen] = useState(false);
  const [isProcessingExcel, setIsProcessingExcel] = useState(false);
  const [combineAllSheets, setCombineAllSheets] = useState(false);

  // Remove Plan / Mapping confirmation modal state
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);
  const [alsoRemoveBlueprint, setAlsoRemoveBlueprint] = useState(false);

  // Refs
  const viewportRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  // -------------------------------------------------------------
  // Load initial data from IndexedDB
  // -------------------------------------------------------------
  useEffect(() => {
    let mounted = true;
    async function init() {
      const savedPlan = await loadFloorPlan();
      const savedScopes = await loadScopes();
      if (mounted) {
        if (savedPlan) {
          setPlan(savedPlan);
        } else {
          // If no plan is stored, load the high-fidelity sample store floor plan
          const samplePlan = {
            imageData: `data:image/svg+xml;utf8,${encodeURIComponent(SAMPLE_FLOOR_PLAN_SVG)}`,
            fileName: 'sample-store-blueprint.svg',
            fileType: 'svg',
            uploadedAt: Date.now(),
          };
          setPlan(samplePlan);
        }
        setPins(savedScopes.pins || []);
        setAreas(savedScopes.areas || []);
        setIsLoaded(true);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, []);

  // Save scopes on change
  useEffect(() => {
    if (isLoaded) {
      saveScopes(pins, areas);
    }
  }, [pins, areas, isLoaded]);

  // -------------------------------------------------------------
  // File Upload Handlers (Excel, Images, SVG, Adobe Illustrator .ai / .pdf)
  // -------------------------------------------------------------
  const processUploadedFile = (file) => {
    if (!file) return;
    const fileNameLower = file.name.toLowerCase();
    const isSvg = file.type === 'image/svg+xml' || fileNameLower.endsWith('.svg');
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(fileNameLower);
    const isIllustrator = /\.ai$/i.test(fileNameLower) || /\.eps$/i.test(fileNameLower);
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(fileNameLower);
    const isExcel =
      /\.(xlsx|xls|csv)$/i.test(fileNameLower) ||
      file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.type === 'application/vnd.ms-excel' ||
      file.type === 'text/csv';

    if (isExcel) {
      setIsProcessingExcel(true);
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const buffer = e.target?.result;
          const inspected = inspectExcelWorkbookForSchematics(buffer);
          if (!inspected.sheets || inspected.sheets.length === 0) {
            setFeedback({
              kind: 'error',
              text: `No readable worksheets or pages were found in "${file.name}".`,
            });
            setIsProcessingExcel(false);
            return;
          }

          setExcelWorkbookData({
            file,
            fileName: file.name,
            fileSize: (file.size / 1024).toFixed(1) + ' KB',
            inspected,
          });
          setSelectedSheetIndex(inspected.defaultSheetIndex >= 0 ? inspected.defaultSheetIndex : 0);
          setCombineAllSheets(false);
          setIsSheetModalOpen(true);
          setFeedback(null);
        } catch (err) {
          setFeedback({
            kind: 'error',
            text: `Failed to read Excel file: ${err.message}`,
          });
        } finally {
          setIsProcessingExcel(false);
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    if (isSvg) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const text = e.target?.result;
        const dataUri = text.startsWith('data:')
          ? text
          : `data:image/svg+xml;utf8,${encodeURIComponent(text)}`;
        const newPlan = {
          imageData: dataUri,
          fileName: file.name,
          fileType: 'svg',
          uploadedAt: Date.now(),
        };
        setPlan(newPlan);
        saveFloorPlan(newPlan);
        setFeedback({ kind: 'success', text: `Loaded SVG blueprint "${file.name}"` });
      };
      reader.readAsText(file);
    } else if (isImage) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUri = e.target?.result;
        const newPlan = {
          imageData: dataUri,
          fileName: file.name,
          fileType: 'image',
          uploadedAt: Date.now(),
        };
        setPlan(newPlan);
        saveFloorPlan(newPlan);
        setFeedback({ kind: 'success', text: `Loaded image "${file.name}"` });
      };
      reader.readAsDataURL(file);
    } else if (isIllustrator || isPdf) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const buffer = e.target?.result;
        const uint = new Uint8Array(buffer);
        const header = String.fromCharCode(...uint.slice(0, 5));

        // If Illustrator file was saved with PDF compatibility (standard default)
        if (header.startsWith('%PDF')) {
          const blob = new Blob([buffer], { type: 'application/pdf' });
          const objectUrl = URL.createObjectURL(blob);
          const newPlan = {
            imageData: objectUrl,
            fileName: file.name,
            fileType: 'pdf',
            uploadedAt: Date.now(),
          };
          setPlan(newPlan);
          saveFloorPlan(newPlan);
          setFeedback({
            kind: 'success',
            text: `Loaded Illustrator PDF-stream from "${file.name}". (For vector sharpness, SVG export also supported!)`,
          });
        } else {
          // Attempt raw data URI fallback
          const dataReader = new FileReader();
          dataReader.onload = (ev) => {
            const dataUri = ev.target?.result;
            const newPlan = {
              imageData: dataUri,
              fileName: file.name,
              fileType: 'ai',
              uploadedAt: Date.now(),
            };
            setPlan(newPlan);
            saveFloorPlan(newPlan);
            setFeedback({
              kind: 'success',
              text: `Loaded file "${file.name}". Tip: Export as SVG from Illustrator for crisp vector rendering.`,
            });
          };
          dataReader.readAsDataURL(file);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      setFeedback({
        kind: 'error',
        text: 'Unsupported file format. Please upload Excel (.xlsx, .xls, .csv), SVG, PNG, JPG, or Adobe Illustrator (.ai / .pdf).',
      });
    }
  };

  // Apply chosen Excel sheet / page to the visual canvas & mapping database
  const handleApplySelectedExcelSheet = () => {
    if (!excelWorkbookData) return;
    const { fileName, inspected } = excelWorkbookData;
    setIsProcessingExcel(true);

    try {
      let targetItems = [];
      let targetRawGrid = [];
      let labelSheet = '';

      if (combineAllSheets) {
        labelSheet = 'Combined All Sheets';
        const seenCodes = new Set();
        inspected.sheets.forEach((s) => {
          if (Array.isArray(s.items)) {
            s.items.forEach((it) => {
              if (!seenCodes.has(it.code)) {
                seenCodes.add(it.code);
                targetItems.push(it);
              }
            });
          }
        });
        targetRawGrid = inspected.sheets[0]?.rawGrid || [];
      } else {
        const sheet = inspected.sheets[selectedSheetIndex] || inspected.sheets[0];
        if (!sheet) throw new Error('No sheet selected');
        labelSheet = sheet.name;
        targetItems = sheet.items || [];
        targetRawGrid = sheet.rawGrid || [];
      }

      // Generate SVG Blueprint
      const { svgDataUri, pinPlacements, zonePlacements } = generateFloorPlanSvgFromExcel(
        targetItems,
        targetRawGrid,
        labelSheet,
        fileName
      );

      const newPlan = {
        imageData: svgDataUri,
        fileName: `${fileName} [${labelSheet}]`,
        fileType: 'svg',
        sheetName: labelSheet,
        uploadedAt: Date.now(),
        totalLocations: targetItems.length,
      };

      setPlan(newPlan);
      saveFloorPlan(newPlan);

      // Auto-place pins and zone areas on the floor plan
      if (pinPlacements.length > 0) {
        setPins(pinPlacements);
      }
      if (zonePlacements.length > 0) {
        setAreas(zonePlacements);
      }
      saveScopes(pinPlacements, zonePlacements);

      // Synchronize database with the imported sheet locations
      if (targetItems.length > 0) {
        try {
          const planogramDb = buildPlanogramDB(targetItems, { includeStockRoom: true });
          if (planogramDb) {
            localStorage.setItem('store-mapping-db-v2', JSON.stringify(planogramDb));
            localStorage.setItem('store_mapping_db', JSON.stringify(planogramDb));
            window.dispatchEvent(
              new CustomEvent('store_mapping_db_updated', { detail: planogramDb })
            );
          }
        } catch (dbErr) {
          console.warn('Planogram DB build warning:', dbErr);
        }
      }

      setFeedback({
        kind: 'success',
        text: `Loaded schematic from page "${labelSheet}" (${targetItems.length} locations, ${zonePlacements.length} zones mapped)!`,
      });
      setIsSheetModalOpen(false);
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: `Error loading sheet: ${err.message}`,
      });
    } finally {
      setIsProcessingExcel(false);
    }
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      processUploadedFile(file);
    }
    // reset input
    if (e.target) e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processUploadedFile(file);
    }
  };

  const loadSampleBlueprint = () => {
    const samplePlan = {
      imageData: `data:image/svg+xml;utf8,${encodeURIComponent(SAMPLE_FLOOR_PLAN_SVG)}`,
      fileName: 'sample-store-blueprint.svg',
      fileType: 'svg',
      uploadedAt: Date.now(),
    };
    setPlan(samplePlan);
    saveFloorPlan(samplePlan);
    setFeedback({ kind: 'success', text: 'Sample store floor plan blueprint loaded.' });
  };

  const clearFloorPlan = () => {
    setIsRemoveModalOpen(true);
    setAlsoRemoveBlueprint(false);
  };

  const handleConfirmRemovePlan = async () => {
    // 1. Clear all visual scopes & pins
    setPins([]);
    setAreas([]);
    setActivePinId(null);
    setHoveredPinId(null);
    setPendingPinCoords(null);
    setPendingAreaRect(null);
    await saveScopes([], []);

    // 2. Clear shelf-to-stock mappings in the store database
    try {
      if (clearAllMappings) {
        act(clearAllMappings);
      } else {
        act((prevDb) => ({
          ...prevDb,
          mappings: [],
        }));
      }

      // Sync localStorage and notify other components
      if (typeof localStorage !== 'undefined') {
        const currentStoredRaw = localStorage.getItem('store-mapping-db-v2');
        if (currentStoredRaw) {
          try {
            const parsed = JSON.parse(currentStoredRaw);
            parsed.mappings = [];
            localStorage.setItem('store-mapping-db-v2', JSON.stringify(parsed));
            localStorage.setItem('store_mapping_db', JSON.stringify(parsed));
            window.dispatchEvent(new CustomEvent('store_mapping_db_updated', { detail: parsed }));
          } catch {
            /* ignore */
          }
        }
      }
    } catch (mErr) {
      console.warn('Could not clear mappings:', mErr);
    }

    // 3. Remove blueprint image if explicitly requested
    if (alsoRemoveBlueprint) {
      setPlan(null);
      await saveFloorPlan(null);
      setExcelWorkbookData(null);
      setFeedback({
        kind: 'success',
        text: 'Floor plan blueprint and all visual mappings have been removed.',
      });
    } else {
      setFeedback({
        kind: 'success',
        text: 'All visual pins, zone scopes, and shelf mappings removed. Floor plan blueprint preserved.',
      });
    }

    setIsRemoveModalOpen(false);
    setAlsoRemoveBlueprint(false);
  };

  // -------------------------------------------------------------
  // Helpers for mapping & locations
  // -------------------------------------------------------------
  const storeBlocks = useMemo(() => blocksOfArea(db, 'STORE'), [db]);
  const stockBlocks = useMemo(() => blocksOfArea(db, 'STOCK_ROOM'), [db]);
  const mappedStockBlockIds = useMemo(
    () => new Set(db.mappings.map((m) => m.stockBlockId)),
    [db.mappings],
  );

  const getBlockInfo = useCallback(
    (blockId) => {
      if (!blockId) return null;
      const block = db.blocks.find((b) => b.id === blockId);
      if (!block) return null;
      const code = blockCode(db, block);
      const product = block.productId ? db.products.find((p) => p.id === block.productId) : null;
      const mapping = db.mappings.find((m) => m.storeBlockId === block.id);
      const stockBlock = mapping ? db.blocks.find((b) => b.id === mapping.stockBlockId) : null;
      const stockCode = stockBlock ? blockCode(db, stockBlock) : null;

      return {
        block,
        code,
        product,
        mapping,
        stockBlock,
        stockCode,
        isMapped: !!mapping,
        hasProduct: !!product,
      };
    },
    [db],
  );

  // -------------------------------------------------------------
  // Canvas coordinate calculations (Percentages: 0 to 100%)
  // -------------------------------------------------------------
  const getCanvasCoords = (e) => {
    if (!canvasRef.current) return null;
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = e.clientX;
    const clientY = e.clientY;

    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));

    return {
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
    };
  };

  // -------------------------------------------------------------
  // Viewport Mouse Events (Pan, Pin Drop, Area Draw)
  // -------------------------------------------------------------
  const handleMouseDown = (e) => {
    // Middle click or Space/Alt key triggers pan mode immediately
    if (e.button === 1 || mode === 'pan') {
      setIsPanning(true);
      panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
      return;
    }

    if (e.button !== 0) return; // Only primary button

    if (mode === 'area') {
      const coords = getCanvasCoords(e);
      if (coords) {
        setDrawingArea({
          startX: coords.x,
          startY: coords.y,
          currentX: coords.x,
          currentY: coords.y,
        });
      }
    }
  };

  // Global window drag and pan handlers for smooth tracking even when cursor leaves canvas
  useEffect(() => {
    if (!draggingPinId && !isPanning) return;

    const handleWindowMouseMove = (e) => {
      if (isPanning) {
        setPan({
          x: e.clientX - panStartRef.current.x,
          y: e.clientY - panStartRef.current.y,
        });
      } else if (draggingPinId && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
        const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
        setPins((prev) =>
          prev.map((p) =>
            p.id === draggingPinId ? { ...p, x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) } : p,
          ),
        );
      }
    };

    const handleWindowMouseUp = () => {
      if (isPanning) setIsPanning(false);
      if (draggingPinId) setDraggingPinId(null);
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [draggingPinId, isPanning]);

  // Smooth mouse wheel zoom
  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((z) => Math.max(0.4, Math.min(3.5, Number((z + delta).toFixed(2)))));
  };

  // Reset/sync controlled form states when modals open
  useEffect(() => {
    if (pendingPinCoords) {
      setNewPinBlockId('');
      setNewPinCustomLabel('');
    }
  }, [pendingPinCoords]);

  useEffect(() => {
    if (pendingAreaRect) {
      setNewAreaZoneId('');
      setNewAreaLabel('New Zone Scope');
      setNewAreaColor('#3b82f6');
    }
  }, [pendingAreaRect]);

  useEffect(() => {
    if (activePinId) {
      setDirectStockId('');
    }
  }, [activePinId]);

  const handleMouseMove = (e) => {
    if (mode === 'area' && drawingArea) {
      const coords = getCanvasCoords(e);
      if (coords) {
        setDrawingArea((prev) => (prev ? { ...prev, currentX: coords.x, currentY: coords.y } : null));
      }
      return;
    }
  };

  const handleMouseUp = () => {
    if (mode === 'area' && drawingArea) {
      const x = Math.min(drawingArea.startX, drawingArea.currentX);
      const y = Math.min(drawingArea.startY, drawingArea.currentY);
      const width = Math.abs(drawingArea.currentX - drawingArea.startX);
      const height = Math.abs(drawingArea.currentY - drawingArea.startY);

      setDrawingArea(null);

      // Only register if box has minimum size (> 2% x 2%)
      if (width > 2 && height > 2) {
        setPendingAreaRect({
          x: Number(x.toFixed(2)),
          y: Number(y.toFixed(2)),
          width: Number(width.toFixed(2)),
          height: Number(height.toFixed(2)),
        });
      }
    }
  };

  const handleCanvasClick = (e) => {
    // If was panning or dragging, do not drop pin
    if (isPanning || draggingPinId || drawingArea) return;

    if (mode === 'pin') {
      const coords = getCanvasCoords(e);
      if (coords) {
        setPendingPinCoords(coords);
      }
    }
  };

  // Auto-place remaining unscoped store blocks
  const handleAutoPlaceBlocks = () => {
    const existingBlockIds = new Set(pins.map((p) => p.storeBlockId).filter(Boolean));
    const unscoped = storeBlocks.filter((b) => !existingBlockIds.has(b.id));

    if (unscoped.length === 0) {
      setFeedback({ kind: 'success', text: 'All store blocks are already scoped on the floor plan!' });
      return;
    }

    const newPins = [];
    const cols = 5;
    const startX = 15;
    const startY = 20;
    const stepX = 14;
    const stepY = 12;

    unscoped.forEach((block, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = Math.min(92, startX + col * stepX);
      const y = Math.min(88, startY + row * stepY);

      newPins.push({
        id: `pin-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        x,
        y,
        storeBlockId: block.id,
        label: blockCode(db, block),
      });
    });

    setPins((prev) => [...prev, ...newPins]);
    setFeedback({
      kind: 'success',
      text: `Added ${newPins.length} pins. You can drag and position them on your aisles.`,
    });
  };

  // -------------------------------------------------------------
  // Filtered Pins
  // -------------------------------------------------------------
  const visiblePins = useMemo(() => {
    if (!showPins) return [];
    return pins.filter((pin) => {
      const info = getBlockInfo(pin.storeBlockId);
      if (filter === 'mapped') return info?.isMapped;
      if (filter === 'unmapped') return !info?.isMapped;
      return true;
    });
  }, [pins, showPins, filter, getBlockInfo]);

  // Stats summary
  const stats = useMemo(() => {
    let mapped = 0;
    let unmapped = 0;
    pins.forEach((pin) => {
      const info = getBlockInfo(pin.storeBlockId);
      if (info?.isMapped) mapped++;
      else unmapped++;
    });
    return {
      total: pins.length,
      mapped,
      unmapped,
      areas: areas.length,
    };
  }, [pins, areas, getBlockInfo]);

  // Visual search matching
  const q = searchQuery.trim().toLowerCase();
  const isPinMatched = useCallback(
    (pin) => {
      if (!q) return true;
      const info = getBlockInfo(pin.storeBlockId);
      return (
        (pin.label && pin.label.toLowerCase().includes(q)) ||
        (info?.code && info.code.toLowerCase().includes(q)) ||
        (info?.mapping && info.mapping.code.toLowerCase().includes(q)) ||
        (info?.stockCode && info.stockCode.toLowerCase().includes(q)) ||
        (info?.product &&
          (info.product.sku.toLowerCase().includes(q) ||
            info.product.nameEn.toLowerCase().includes(q) ||
            info.product.nameKm.toLowerCase().includes(q)))
      );
    },
    [q, getBlockInfo],
  );

  const matchedPinsCount = useMemo(() => {
    if (!q) return 0;
    return pins.filter(isPinMatched).length;
  }, [pins, q, isPinMatched]);

  // Active pin under inspection
  const activePin = useMemo(() => pins.find((p) => p.id === activePinId), [pins, activePinId]);
  const activePinInfo = useMemo(
    () => (activePin ? getBlockInfo(activePin.storeBlockId) : null),
    [activePin, getBlockInfo],
  );

  return (
    <div className="floor-plan-scoping">
      {/* ----------------- TOP TOOLBAR ----------------- */}
      <div className="card scoping-toolbar-card no-print">
        <div className="scoping-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 className="scoping-title" style={{ margin: 0 }}>
                <span>🗺️</span> {t('scope.title')}
              </h3>
              {plan?.sheetName && (
                <span className="count-pill light" style={{ background: 'var(--primary)', color: '#fff', fontWeight: 800 }}>
                  📄 Sheet: {plan.sheetName}
                </span>
              )}
            </div>
            <p className="muted scoping-subtitle">{t('scope.subtitle')}</p>
          </div>

          <div className="scoping-upload-actions">
            {/* Hidden file input supporting images, SVG, Illustrator, and Excel workbooks */}
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: 'none' }}
              accept=".png,.jpg,.jpeg,.svg,.ai,.eps,.pdf,.webp,.xlsx,.xls,.csv"
              onChange={handleFileInputChange}
            />

            {/* Primary Upload Button */}
            <button
              className="btn primary upload-plan-btn"
              onClick={() => fileInputRef.current?.click()}
              title={t('scope.uploadHint')}
            >
              <span>📁</span> {t('scope.uploadBtn')}
            </button>

            {excelWorkbookData && excelWorkbookData.inspected?.sheets?.length > 0 && (
              <button
                type="button"
                className="btn"
                onClick={() => setIsSheetModalOpen(true)}
                title="Select another worksheet / page from your uploaded Excel file"
                style={{ fontWeight: 700, borderColor: 'var(--primary)', color: 'var(--primary)' }}
              >
                <span>📑</span> {t('scope.selectSheet')}
              </button>
            )}

            <button
              className="btn ghost"
              onClick={loadSampleBlueprint}
              title="Switch to supermarket vector blueprint"
            >
              <span>🏬</span> {t('scope.loadSample')}
            </button>

            {(plan || pins.length > 0 || areas.length > 0) && (
              <button
                className="btn small danger ghost"
                onClick={clearFloorPlan}
                title="Remove scoped pins, zones, and mappings from floor plan"
              >
                <span>✕</span> {t('scope.clearPlan')}
              </button>
            )}
          </div>
        </div>

        {/* Status notification */}
        {feedback && (
          <div className={`notice ${feedback.kind}`} style={{ marginTop: 10, marginBottom: 0 }}>
            {feedback.text}
            <button className="btn-link" style={{ marginLeft: 12 }} onClick={() => setFeedback(null)}>
              ✕
            </button>
          </div>
        )}

        {/* Interactive Controls Bar */}
        <div className="scoping-controls-bar">
          {/* Tool Modes */}
          <div className="scoping-mode-group">
            <span className="control-label">Tool:</span>
            <div className="segmented">
              <button
                className={mode === 'pin' ? 'active' : ''}
                onClick={() => setMode('pin')}
                title="Click anywhere on the store layout to drop a shelf scope pin"
              >
                📍 {t('scope.modePin')}
              </button>
              <button
                className={mode === 'area' ? 'active' : ''}
                onClick={() => setMode('area')}
                title="Click & drag to define a zone or table region"
              >
                🔲 {t('scope.modeArea')}
              </button>
              <button
                className={mode === 'pan' ? 'active' : ''}
                onClick={() => setMode('pan')}
                title="Drag to navigate the map canvas"
              >
                ✋ {t('scope.modePan')}
              </button>
            </div>
          </div>

          {/* Quick Filters */}
          <div className="scoping-filter-group">
            <span className="control-label">Filter:</span>
            <div className="segmented light">
              <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
                {t('scope.filterAll')} ({stats.total})
              </button>
              <button
                className={filter === 'mapped' ? 'active mapped-btn' : ''}
                onClick={() => setFilter('mapped')}
              >
                🟢 {t('scope.filterMapped')} ({stats.mapped})
              </button>
              <button
                className={filter === 'unmapped' ? 'active unmapped-btn' : ''}
                onClick={() => setFilter('unmapped')}
              >
                🟠 {t('scope.filterUnmapped')} ({stats.unmapped})
              </button>
            </div>
          </div>

          {/* Layer toggles */}
          <div className="scoping-layer-toggles">
            <label className="checkbox-label" title="Show or hide pin markers">
              <input type="checkbox" checked={showPins} onChange={(e) => setShowPins(e.target.checked)} />
              <span>{t('scope.showPins')}</span>
            </label>
            <label className="checkbox-label" title="Show or hide zone bounding areas">
              <input type="checkbox" checked={showAreas} onChange={(e) => setShowAreas(e.target.checked)} />
              <span>{t('scope.showAreas')}</span>
            </label>
          </div>

          <span className="spacer" />

          {/* Search Pins */}
          <div className="scoping-search-box-wrap">
            <SearchBox
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder={t('scope.searchPlaceholder')}
            />
            {q && (
              <span className="scoping-match-badge">
                {t('scope.searchMatched', { count: matchedPinsCount })}
              </span>
            )}
          </div>

          {/* Auto place unscoped */}
          <button
            className="btn small"
            onClick={handleAutoPlaceBlocks}
            title="Automatically place store blocks that don't have a pin yet"
          >
            ⚡ {t('scope.autoPlace')}
          </button>

          {/* Zoom controls */}
          <div className="scoping-zoom-controls">
            <button
              className="btn small ghost"
              onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.2).toFixed(1))))}
              title={t('scope.zoomOut')}
            >
              -
            </button>
            <span className="zoom-text">{Math.round(zoom * 100)}%</span>
            <button
              className="btn small ghost"
              onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.2).toFixed(1))))}
              title={t('scope.zoomIn')}
            >
              +
            </button>
            <button
              className="btn small ghost"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              title={t('scope.resetZoom')}
            >
              🔄
            </button>
          </div>
        </div>

        {/* Legend bar */}
        <div className="scoping-legend-bar">
          <div className="legend-item">
            <span className="legend-dot mapped" />
            <span>{t('scope.statMapped')} (MS Code)</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot unmapped" />
            <span>{t('scope.statUnmapped')} (Product assigned, unlinked)</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot empty" />
            <span>{t('scope.empty')}</span>
          </div>
          <span className="spacer" />
          <span className="muted legend-hint">💡 {t('scope.zoomTip')}</span>
        </div>
      </div>

      {/* ----------------- CANVAS VIEWPORT ----------------- */}
      <div
        className={`scoping-viewport-container ${isPanning ? 'is-panning' : ''} mode-${mode}`}
        ref={viewportRef}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <div
          className="scoping-canvas-wrapper"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
        >
          <div
            className="scoping-canvas"
            ref={canvasRef}
            onClick={handleCanvasClick}
          >
            {/* Background Floor Plan */}
            {plan ? (
              plan.fileType === 'pdf' ? (
                <object
                  data={plan.imageData}
                  type="application/pdf"
                  className="floor-plan-media"
                  style={{ width: 1200, height: 800, pointerEvents: 'none' }}
                >
                  <p>Floor Plan PDF stream</p>
                </object>
              ) : (
                <img
                  src={plan.imageData}
                  alt={plan.fileName || 'Store Floor Plan'}
                  className="floor-plan-media"
                  draggable={false}
                  style={{ width: '100%', display: 'block', userSelect: 'none' }}
                />
              )
            ) : (
              /* Empty dropzone state */
              <div className="scoping-empty-state">
                <div className="empty-state-icon">🏪</div>
                <h4>{t('scope.noPlanPrompt')}</h4>
                <p className="muted">{t('scope.uploadHint')}</p>
                <div className="empty-state-actions">
                  <button className="btn primary" onClick={() => fileInputRef.current?.click()}>
                    <span>📁</span> {t('scope.uploadBtn')}
                  </button>
                  <button className="btn ghost" onClick={loadSampleBlueprint}>
                    <span>🏬</span> {t('scope.loadSample')}
                  </button>
                </div>
              </div>
            )}

            {/* ----------------- AREA SCOPES ----------------- */}
            {showAreas &&
              areas.map((area) => (
                <div
                  key={area.id}
                  className="scope-area-box"
                  style={{
                    left: `${area.x}%`,
                    top: `${area.y}%`,
                    width: `${area.width}%`,
                    height: `${area.height}%`,
                    borderColor: area.color || '#3b82f6',
                    backgroundColor: `color-mix(in srgb, ${area.color || '#3b82f6'} 10%, transparent)`,
                  }}
                  title={area.label}
                >
                  <div className="scope-area-tag" style={{ backgroundColor: area.color || '#3b82f6' }}>
                    <span className="scope-area-label">{area.label}</span>
                    <button
                      className="scope-area-del"
                      title={t('scope.removeArea')}
                      onClick={async (e) => {
                        e.stopPropagation();
                        if ((await requestDeleteConfirmation(`Delete scope area "${area.label}"?`))) {
                          setAreas((prev) => prev.filter((a) => a.id !== area.id));
                        }
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}

            {/* In-progress drawing area rectangle */}
            {drawingArea && (
              <div
                className="scope-area-drawing"
                style={{
                  left: `${Math.min(drawingArea.startX, drawingArea.currentX)}%`,
                  top: `${Math.min(drawingArea.startY, drawingArea.currentY)}%`,
                  width: `${Math.abs(drawingArea.currentX - drawingArea.startX)}%`,
                  height: `${Math.abs(drawingArea.currentY - drawingArea.startY)}%`,
                }}
              />
            )}

            {/* ----------------- PIN MARKERS ----------------- */}
            {visiblePins.map((pin) => {
              const info = getBlockInfo(pin.storeBlockId);
              const isMapped = info?.isMapped;
              const hasProduct = info?.hasProduct;
              const statusClass = isMapped ? 'status-mapped' : hasProduct ? 'status-unmapped' : 'status-empty';
              const isHovered = hoveredPinId === pin.id;
              const isActive = activePinId === pin.id;
              const isMatched = isPinMatched(pin);
              const searchClass = q ? (isMatched ? 'is-search-matched' : 'is-search-dimmed') : '';

              return (
                <div
                  key={pin.id}
                  className={`scope-pin-marker ${statusClass} ${isActive ? 'is-active' : ''} ${searchClass}`}
                  style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setDraggingPinId(pin.id);
                  }}
                  onMouseEnter={() => setHoveredPinId(pin.id)}
                  onMouseLeave={() => setHoveredPinId(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActivePinId(pin.id);
                  }}
                >
                  {/* Pin icon with badge */}
                  <div className="pin-head">
                    <span className="pin-dot" />
                    {info?.mapping ? (
                      <span className="pin-badge mapped">{info.mapping.code}</span>
                    ) : info?.product ? (
                      <span className="pin-badge unmapped">⚠️</span>
                    ) : (
                      <span className="pin-label-short">{pin.label || info?.code || '•'}</span>
                    )}
                  </div>

                  {/* Hover tooltip card */}
                  {isHovered && !activePinId && (
                    <div className="pin-hover-card no-print">
                      <div className="pin-hover-header">
                        <strong className="pin-hover-title">{info?.code || pin.label || 'Shelf Slot'}</strong>
                        {info?.mapping && <span className="badge strong success">{info.mapping.code}</span>}
                        {!info?.mapping && info?.product && (
                          <span className="badge warning">Needs Refill</span>
                        )}
                      </div>

                      {info?.product ? (
                        <div className="pin-hover-body">
                          <div className="product-sku">{info.product.sku}</div>
                          <div className="product-name">{pick(info.product)}</div>
                        </div>
                      ) : (
                        <div className="muted small">{t('common.empty')}</div>
                      )}

                      {info?.mapping && (
                        <div className="pin-hover-stock">
                          <span className="muted">Stock Slot:</span>{' '}
                          <code>{info.stockCode || 'Assigned'}</code>
                        </div>
                      )}

                      <div className="pin-hover-action">Click to view & map details</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ----------------- MODAL: CONFIGURE NEW PIN ----------------- */}
      {pendingPinCoords && (
        <div className="modal-backdrop" onClick={() => setPendingPinCoords(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h4>📍 {t('scope.pinConfig')}</h4>
              <button className="btn-close" onClick={() => setPendingPinCoords(null)}>
                ✕
              </button>
            </div>

            <div className="modal-body">
              <p className="muted small">
                Coordinates: ({pendingPinCoords.x}%, {pendingPinCoords.y}%)
              </p>

              <label className="field wide" style={{ marginTop: 12 }}>
                <span>{t('scope.selectBlock')}</span>
                <select
                  value={newPinBlockId}
                  onChange={(e) => {
                    const bId = e.target.value;
                    setNewPinBlockId(bId);
                    if (bId) {
                      const info = getBlockInfo(bId);
                      if (info?.code) setNewPinCustomLabel(info.code);
                    }
                  }}
                >
                  <option value="">— Create custom unlinked shelf pin —</option>
                  {storeBlocks.map((b) => {
                    const info = getBlockInfo(b.id);
                    return (
                      <option key={b.id} value={b.id}>
                        {info?.code} {info?.product ? `(${info.product.sku} - ${pick(info.product)})` : ''}{' '}
                        {info?.isMapped ? `[${info.mapping?.code}]` : ''}
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="field wide" style={{ marginTop: 12 }}>
                <span>Custom Label (Optional)</span>
                <input
                  value={newPinCustomLabel}
                  onChange={(e) => setNewPinCustomLabel(e.target.value)}
                  placeholder="e.g. Front Endcap / Display A"
                />
              </label>
            </div>

            <div className="modal-footer">
              <button className="btn ghost" onClick={() => setPendingPinCoords(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  const newPin = {
                    id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    x: pendingPinCoords.x,
                    y: pendingPinCoords.y,
                    storeBlockId: newPinBlockId || undefined,
                    label: newPinCustomLabel.trim() || (newPinBlockId ? getBlockInfo(newPinBlockId)?.code : 'Shelf'),
                  };

                  setPins((prev) => [...prev, newPin]);
                  setPendingPinCoords(null);
                  setActivePinId(newPin.id); // Open drawer to configure mapping immediately
                  setFeedback({ kind: 'success', text: 'Placed scope pin on floor plan.' });
                }}
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ----------------- MODAL: CONFIGURE NEW AREA SCOPE ----------------- */}
      {pendingAreaRect && (
        <div className="modal-backdrop" onClick={() => setPendingAreaRect(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h4>🔲 {t('scope.areaConfig')}</h4>
              <button className="btn-close" onClick={() => setPendingAreaRect(null)}>
                ✕
              </button>
            </div>

            <div className="modal-body">
              <label className="field wide">
                <span>{t('scope.selectZone')}</span>
                <select
                  value={newAreaZoneId}
                  onChange={(e) => {
                    const zId = e.target.value;
                    setNewAreaZoneId(zId);
                    const zone = db.zones.find((z) => z.id === zId);
                    if (zone) {
                      setNewAreaLabel(`${zoneCode(zone)}: ${pick(zone)}`);
                    }
                  }}
                >
                  <option value="">— Custom Area (No Zone Link) —</option>
                  {db.zones
                    .filter((z) => z.area === 'STORE')
                    .map((z) => (
                      <option key={z.id} value={z.id}>
                        {zoneCode(z)} — {pick(z)}
                      </option>
                    ))}
                </select>
              </label>

              <label className="field wide" style={{ marginTop: 12 }}>
                <span>{t('scope.areaName')}</span>
                <input
                  value={newAreaLabel}
                  onChange={(e) => setNewAreaLabel(e.target.value)}
                  placeholder="e.g. Zone 1: Fresh Produce"
                />
              </label>

              <div style={{ marginTop: 14 }}>
                <span className="control-label" style={{ display: 'block', marginBottom: 6 }}>
                  {t('scope.pickColor')}
                </span>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  {COLOR_PALETTE.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className={`color-swatch-btn ${newAreaColor === color ? 'selected' : ''}`}
                      style={{ backgroundColor: color }}
                      onClick={() => setNewAreaColor(color)}
                      title={color}
                    />
                  ))}
                  <input
                    type="color"
                    value={newAreaColor}
                    onChange={(e) => setNewAreaColor(e.target.value)}
                    style={{ width: 36, height: 28, cursor: 'pointer', padding: 0 }}
                  />
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn ghost" onClick={() => setPendingAreaRect(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  const newArea = {
                    id: `area-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    x: pendingAreaRect.x,
                    y: pendingAreaRect.y,
                    width: pendingAreaRect.width,
                    height: pendingAreaRect.height,
                    zoneId: newAreaZoneId || undefined,
                    label: newAreaLabel.trim() || 'Store Scope',
                    color: newAreaColor,
                  };

                  setAreas((prev) => [...prev, newArea]);
                  setPendingAreaRect(null);
                  setFeedback({ kind: 'success', text: `Created scope area "${newArea.label}".` });
                }}
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ----------------- DRAWER / MODAL: PIN INSPECTOR & REFILL MAPPING ----------------- */}
      {activePin && (
        <div className="modal-backdrop" onClick={() => setActivePinId(null)}>
          <div className="modal-card scoping-inspector-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 20 }}>📍</span>
                <div>
                  <h4 style={{ margin: 0 }}>{t('scope.detailsTitle')}</h4>
                  <span className="muted small">
                    Position: {activePin.x}%, {activePin.y}%
                  </span>
                </div>
              </div>
              <button className="btn-close" onClick={() => setActivePinId(null)}>
                ✕
              </button>
            </div>

            <div className="modal-body">
              {/* Linked Store Block */}
              <div className="inspector-section">
                <label className="field wide">
                  <span>{t('scope.selectBlock')}</span>
                  <select
                    value={activePin.storeBlockId || ''}
                    onChange={(e) => {
                      const newBlockId = e.target.value || undefined;
                      setPins((prev) =>
                        prev.map((p) =>
                          p.id === activePin.id
                            ? {
                                ...p,
                                storeBlockId: newBlockId,
                                label: newBlockId ? getBlockInfo(newBlockId)?.code : p.label,
                              }
                            : p,
                        ),
                      );
                    }}
                  >
                    <option value="">— Unlinked Pin —</option>
                    {storeBlocks.map((b) => {
                      const info = getBlockInfo(b.id);
                      return (
                        <option key={b.id} value={b.id}>
                          {info?.code} {info?.product ? `(${info.product.sku} - ${pick(info.product)})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>

              {/* Product Info */}
              {activePinInfo?.product ? (
                <div className="inspector-card product-card">
                  <div className="product-card-badge">Assigned Shelf Product</div>
                  <div className="product-card-title">{pick(activePinInfo.product)}</div>
                  <div className="product-card-sku">SKU: {activePinInfo.product.sku}</div>
                </div>
              ) : activePinInfo?.block ? (
                <div className="notice" style={{ marginTop: 12 }}>
                  This block has no product assigned. Assign a product in the Locations tab first.
                </div>
              ) : null}

              {/* Refill Mapping Section */}
              <div className="inspector-section" style={{ marginTop: 16 }}>
                <h5 className="inspector-subtitle">
                  Stock Room Refill Mapping
                </h5>

                {activePinInfo?.isMapped ? (
                  <div className="mapping-active-box">
                    <div className="mapping-active-header">
                      <span className="badge strong success">{activePinInfo.mapping?.code}</span>
                      <strong className="mapping-status-text">Currently Mapped to Stock Room</strong>
                    </div>
                    <div style={{ marginTop: 8, fontSize: 13 }}>
                      <strong>Stock Slot:</strong> <code>{activePinInfo.stockCode}</code>
                    </div>
                    <button
                      className="btn small danger ghost"
                      style={{ marginTop: 12 }}
                      onClick={async () => {
                        if (activePinInfo.mapping) {
                          if (!(await requestDeleteConfirmation(`Delete mapping "${activePinInfo.mapping.code}"?`))) return;
                          act((d) => deleteMapping(d, activePinInfo.mapping.id));
                          setFeedback({
                            kind: 'success',
                            text: `Mapping ${activePinInfo.mapping.code} deleted.`,
                          });
                        }
                      }}
                    >
                      {t('scope.unmap')}
                    </button>
                  </div>
                ) : activePinInfo?.hasProduct ? (
                  /* Form to create refill mapping immediately right on the visual map! */
                  <div className="mapping-create-box">
                    <p className="muted small" style={{ margin: '0 0 10px 0' }}>
                      Link this retail shelf to an available stock room slot holding this product.
                    </p>
                    <div className="form-row" style={{ display: 'flex', gap: 8 }}>
                      <select
                        value={directStockId}
                        onChange={(e) => setDirectStockId(e.target.value)}
                        style={{ flex: 1 }}
                      >
                        <option value="">— Select Stock Slot —</option>
                        {stockBlocks
                          .filter(
                            (b) =>
                              !mappedStockBlockIds.has(b.id) &&
                              (!b.productId || b.productId === activePinInfo.product?.id),
                          )
                          .map((sb) => (
                            <option key={sb.id} value={sb.id}>
                              {blockCode(db, sb)}
                            </option>
                          ))}
                      </select>
                      <button
                        className="btn primary"
                        disabled={!directStockId}
                        onClick={() => {
                          if (!directStockId || !activePin.storeBlockId) {
                            alert('Please choose a stock room slot.');
                            return;
                          }

                          let code = '';
                          const err = act((d) => {
                            const res = createMapping(d, activePin.storeBlockId, directStockId);
                            if (!res.error) {
                              code = res.db.mappings[res.db.mappings.length - 1].code;
                            }
                            return res;
                          });

                          if (err) {
                            setFeedback({ kind: 'error', text: t(err) });
                          } else {
                            setFeedback({
                              kind: 'success',
                              text: `Refill Mapping ${code} linked successfully!`,
                            });
                            setDirectStockId('');
                          }
                        }}
                      >
                        {t('scope.mapNow')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="muted small">Link to a store block with a product to enable stock mapping.</p>
                )}
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
              <button
                className="btn small danger"
                onClick={async () => {
                  if ((await requestDeleteConfirmation('Remove this scope pin from the floor plan?'))) {
                    setPins((prev) => prev.filter((p) => p.id !== activePin.id));
                    setActivePinId(null);
                  }
                }}
              >
                {t('scope.removePin')}
              </button>

              <button className="btn" onClick={() => setActivePinId(null)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ----------------- EXCEL SHEET / PAGE SELECTION MODAL ----------------- */}
      {isSheetModalOpen && excelWorkbookData && (
        <div className="modal-backdrop" onClick={() => setIsSheetModalOpen(false)} style={{ zIndex: 9999 }}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 760, width: '95%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
          >
            {/* Modal Header */}
            <div className="modal-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border, #e2e8f0)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 24 }}>📑</span>
                <div>
                  <h4 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
                    Select Excel Sheet / Page for Schematic Mapping
                  </h4>
                  <span className="muted small" style={{ fontSize: 11 }}>
                    {excelWorkbookData.fileName} • {excelWorkbookData.fileSize} • {excelWorkbookData.inspected.sheets.length} sheets found
                  </span>
                </div>
              </div>
              <button className="btn-close" onClick={() => setIsSheetModalOpen(false)}>
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="modal-body" style={{ padding: 20, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted, #64748b)', fontWeight: 500 }}>
                  This Excel file contains multiple sheets / pages. Please choose which worksheet represents your store layout or retail schematic:
                </p>
              </div>

              {/* Combined Sheets Card (if > 1 sheet) */}
              {excelWorkbookData.inspected.sheets.length > 1 && (
                <div
                  onClick={() => setCombineAllSheets(true)}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    border: combineAllSheets ? '2px solid var(--primary)' : '1px solid var(--border, #e2e8f0)',
                    backgroundColor: combineAllSheets ? 'rgba(var(--primary-rgb), 0.08)' : 'var(--card-bg, #ffffff)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <input
                      type="radio"
                      name="sheetSelect"
                      checked={combineAllSheets}
                      onChange={() => setCombineAllSheets(true)}
                      style={{ cursor: 'pointer', accentColor: 'var(--primary)' }}
                    />
                    <div>
                      <strong style={{ fontSize: 13, color: combineAllSheets ? 'var(--primary)' : 'inherit' }}>
                        🌐 Combine All Sheets ({excelWorkbookData.inspected.sheets.length} Pages)
                      </strong>
                      <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted, #64748b)' }}>
                        Merge layout locations across all sheets into a single unified floor plan schematic
                      </p>
                    </div>
                  </div>
                  <span className="count-pill" style={{ background: 'var(--primary)', color: '#fff', fontWeight: 800 }}>
                    {excelWorkbookData.inspected.totalLocations} Total Locations
                  </span>
                </div>
              )}

              {/* Sheet List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted, #64748b)' }}>
                  Worksheet Pages ({excelWorkbookData.inspected.sheets.length}):
                </span>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                  {excelWorkbookData.inspected.sheets.map((sheet, sIdx) => {
                    const isSelected = !combineAllSheets && selectedSheetIndex === sIdx;
                    return (
                      <div
                        key={sheet.name}
                        onClick={() => {
                          setCombineAllSheets(false);
                          setSelectedSheetIndex(sIdx);
                        }}
                        style={{
                          padding: '10px 14px',
                          borderRadius: 12,
                          border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border, #e2e8f0)',
                          backgroundColor: isSelected ? 'rgba(var(--primary-rgb), 0.08)' : 'var(--card-bg, #ffffff)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          transition: 'all 0.2s',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <input
                            type="radio"
                            name="sheetSelect"
                            checked={isSelected}
                            onChange={() => {
                              setCombineAllSheets(false);
                              setSelectedSheetIndex(sIdx);
                            }}
                            style={{ cursor: 'pointer', accentColor: 'var(--primary)' }}
                          />
                          <div>
                            <strong style={{ fontSize: 13, fontFamily: 'monospace', color: isSelected ? 'var(--primary)' : 'inherit' }}>
                              📄 {sheet.name}
                            </strong>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 10, color: 'var(--text-muted, #64748b)' }}>
                                {sheet.rowCount} rows × {sheet.colCount} cols
                              </span>
                              {sheet.categoriesCount > 0 && (
                                <span style={{ fontSize: 10, color: '#3b82f6', fontWeight: 600 }}>
                                  🏷️ {sheet.categoriesCount} categories
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {sheet.validLocations > 0 ? (
                            <span
                              className="count-pill light"
                              style={{
                                background: isSelected ? 'var(--primary)' : 'rgba(var(--primary-rgb), 0.15)',
                                color: isSelected ? '#ffffff' : 'var(--primary)',
                                fontWeight: 700,
                                fontSize: 11,
                              }}
                            >
                              ✓ {sheet.validLocations} Locations ({sheet.storeCount} Store{sheet.stockRoomCount > 0 ? ` • ${sheet.stockRoomCount} Stock` : ''})
                            </span>
                          ) : (
                            <span style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic' }}>
                              Grid / Table View
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Data Preview Box for Selected Sheet */}
              {(() => {
                const curSheet = excelWorkbookData.inspected.sheets[selectedSheetIndex];
                if (!curSheet || !curSheet.previewRows || curSheet.previewRows.length === 0) return null;
                return (
                  <div style={{ borderRadius: 12, border: '1px solid var(--border, #e2e8f0)', padding: 10, background: 'var(--card-bg, #ffffff)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted, #64748b)' }}>
                        Preview of "{curSheet.name}" (First {curSheet.previewRows.length} rows):
                      </span>
                      <span style={{ fontSize: 10, color: '#94a3b8' }}>
                        {curSheet.validLocations > 0 ? `🟢 ${curSheet.validLocations} location slots detected` : 'Raw grid preview'}
                      </span>
                    </div>
                    <div style={{ overflowX: 'auto', maxHeight: 130 }}>
                      <table style={{ width: '100%', fontSize: 10, borderCollapse: 'collapse', textAlign: 'left' }}>
                        <tbody>
                          {curSheet.previewRows.map((row, rIdx) => (
                            <tr key={rIdx} style={{ borderBottom: '1px solid #f1f5f9', background: rIdx === 0 ? 'rgba(0,0,0,0.03)' : 'transparent' }}>
                              <td style={{ padding: '3px 6px', fontWeight: 700, color: '#94a3b8', width: 24 }}>
                                {rIdx + 1}
                              </td>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} style={{ padding: '3px 8px', whiteSpace: 'nowrap', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="modal-footer" style={{ padding: '12px 20px', borderTop: '1px solid var(--border, #e2e8f0)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                className="btn ghost"
                onClick={() => setIsSheetModalOpen(false)}
              >
                {t('common.cancel')}
              </button>

              <button
                type="button"
                className="btn primary"
                disabled={isProcessingExcel}
                onClick={handleApplySelectedExcelSheet}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800 }}
              >
                {isProcessingExcel ? (
                  <>
                    <span className="spinner" />
                    <span>Processing Sheet...</span>
                  </>
                ) : (
                  <>
                    <span>⚡</span>
                    <span>
                      Use Selected Page ({combineAllSheets ? 'All Sheets' : excelWorkbookData.inspected.sheets[selectedSheetIndex]?.name})
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* Remove Plan & Mapping Confirmation Modal                      */}
      {/* ------------------------------------------------------------- */}
      {isRemoveModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setIsRemoveModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.75)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backdropFilter: 'blur(3px)',
            padding: 16,
          }}
        >
          <div
            className="modal-dialog"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--card-bg, #ffffff)',
              borderRadius: 14,
              width: '100%',
              maxWidth: 520,
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              border: '1px solid var(--border, #e2e8f0)',
              overflow: 'hidden',
            }}
          >
            {/* Modal Header */}
            <div
              className="modal-header"
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid var(--border, #e2e8f0)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'rgba(239, 68, 68, 0.06)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 24 }}>🗑️</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#dc2626' }}>
                    {t('scope.clearPlanTitle')}
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted, #64748b)' }}>
                    {t('scope.clearPlanDesc')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => setIsRemoveModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: 18,
                  cursor: 'pointer',
                  color: '#94a3b8',
                }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="modal-body" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Scope summary card */}
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.04)',
                  border: '1px solid rgba(239, 68, 68, 0.2)',
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 13,
                  lineHeight: 1.5,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 8, color: '#b91c1c' }}>
                  {t('scope.removeOnlyMappingDesc')}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
                  <div style={{ background: '#ffffff', padding: '8px 10px', borderRadius: 6, border: '1px solid #f1f5f9' }}>
                    <div style={{ color: '#ef4444', fontWeight: 700 }}>📍 {pins.length} Scoped Pins</div>
                    <div style={{ color: '#94a3b8', fontSize: 11 }}>Will be cleared</div>
                  </div>
                  <div style={{ background: '#ffffff', padding: '8px 10px', borderRadius: 6, border: '1px solid #f1f5f9' }}>
                    <div style={{ color: '#ef4444', fontWeight: 700 }}>📐 {areas.length} Zone Scopes</div>
                    <div style={{ color: '#94a3b8', fontSize: 11 }}>Will be cleared</div>
                  </div>
                  <div style={{ background: '#ffffff', padding: '8px 10px', borderRadius: 6, border: '1px solid #f1f5f9' }}>
                    <div style={{ color: '#ef4444', fontWeight: 700 }}>🔗 {db.mappings.length} Shelf Links</div>
                    <div style={{ color: '#94a3b8', fontSize: 11 }}>Will be unlinked</div>
                  </div>
                  <div style={{ background: '#ffffff', padding: '8px 10px', borderRadius: 6, border: '1px solid #dcfce7' }}>
                    <div style={{ color: '#16a34a', fontWeight: 700 }}>📦 Products & Stock</div>
                    <div style={{ color: '#16a34a', fontSize: 11 }}>100% Safe (Untouched)</div>
                  </div>
                </div>
              </div>

              {/* Optional Blueprint Checkbox */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  background: alsoRemoveBlueprint ? 'rgba(239, 68, 68, 0.08)' : 'rgba(0,0,0,0.02)',
                  border: `1px solid ${alsoRemoveBlueprint ? '#fca5a5' : '#e2e8f0'}`,
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: alsoRemoveBlueprint ? 600 : 400,
                  transition: 'all 0.2s',
                }}
              >
                <input
                  type="checkbox"
                  checked={alsoRemoveBlueprint}
                  onChange={(e) => setAlsoRemoveBlueprint(e.target.checked)}
                  style={{ width: 16, height: 16, cursor: 'pointer' }}
                />
                <span>{t('scope.removeAlsoBlueprint')}</span>
              </label>
            </div>

            {/* Modal Footer */}
            <div
              className="modal-footer"
              style={{
                padding: '12px 20px',
                borderTop: '1px solid var(--border, #e2e8f0)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <button
                type="button"
                className="btn ghost"
                onClick={() => setIsRemoveModalOpen(false)}
              >
                {t('common.cancel')}
              </button>

              <button
                type="button"
                className="btn danger"
                onClick={handleConfirmRemovePlan}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 700,
                  background: '#dc2626',
                  color: '#ffffff',
                }}
              >
                {alsoRemoveBlueprint
                  ? t('scope.confirmRemoveAll')
                  : t('scope.confirmRemoveOnlyMapping')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
