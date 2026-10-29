import { useStockAccess } from '../mapping/useStockAccess';
import { useEffect, useMemo, useRef, useState } from 'react';
import AdvanceFilterBar from '../components/AdvanceFilterBar';
import { EmptyState, PageHeader, StatCard, StatGrid } from '../components/ui';
import {
  addBlock,
  addFloor,
  addTable,
  addZone,
  blockCode,
  blocksOfArea,
  deleteBlock,
  deleteFloor,
  deleteTable,
  deleteZone,
  floorCode,
  renameTable,
  renameZone,
  tableCode,
  zoneCode,
} from '../mapping/db';
import { useLang } from '../mapping/i18n';
import { useStore } from '../mapping/store';
import { useRoles } from '../mapping/roles';
import { useAuth } from '../mapping/auth';
import { adminCategoryAPI, adminLocationCodeAPI } from '../api/api';
import {
  buildPlanogramDB,
  extractPlanogramFacets,
  findLinkedStockRoomInfo,
  getCategoryInfo,
  inspectPlanogramExcelWorkbook,
  parseLocationCode,
  parsePlanogramExcelFile,
} from '../utils/planogramData';
import LocationDetailModal from '../components/LocationDetailModal';

function NameEditor({ nameEn, nameKm, onSave }) {
  const { t } = useLang();
  const [editing, setEditing] = useState(false);
  const [en, setEn] = useState(nameEn);
  const [km, setKm] = useState(nameKm);

  const handleKeyDown = (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      onSave(en, km);
      setEditing(false);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setEditing(false);
    }
  };

  if (!editing) {
    return (
      <button
        type="button"
        className="icon-btn"
        title={t('common.edit')}
        onClick={(e) => {
          e.stopPropagation();
          setEn(nameEn);
          setKm(nameKm);
          setEditing(true);
        }}
      >
        ✏️
      </button>
    );
  }
  return (
    <span
      className="inline-edit"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <input
        value={en}
        onChange={(e) => setEn(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={t('common.nameEn')}
        autoFocus
      />
      <input
        value={km}
        onChange={(e) => setKm(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={t('common.nameKm')}
      />
      <button
        type="button"
        className="btn small primary"
        onClick={(e) => {
          e.stopPropagation();
          onSave(en, km);
          setEditing(false);
        }}
      >
        {t('common.save')}
      </button>
      <button
        type="button"
        className="btn small ghost"
        onClick={(e) => {
          e.stopPropagation();
          setEditing(false);
        }}
      >
        {t('common.cancel')}
      </button>
    </span>
  );
}

export default function LocationsPage() {
  const { canArea, canImportAll } = useStockAccess();
  const {
    db,
    act,
    deleteHierarchyEntity,
    reset: resetStore,
    importPlanogram,
    viewLocationProducts,
    setActiveTab,
    globalSearchQuery,
    setGlobalSearchQuery,
  } = useStore();
  const { t, pick, lang } = useLang();
  const isKh = lang === 'km' || lang === 'kh';
  const { user } = useAuth();
  const { canModifyModule, isRoleAdmin } = useRoles();
  const [area, setArea] = useState(() => ['STORE', 'STOCK_ROOM', 'WAREHOUSE'].find(a => canArea(a, 'view')) || 'STORE');
  const canModifyLocation = (isRoleAdmin(user?.role) || canModifyModule(user?.role, 'location')) && ['create', 'edit', 'delete'].every(action => canArea(area, action));
  const reset = (target) => {
    if (!['STORE', 'STOCK_ROOM', 'WAREHOUSE'].every(a => canArea(a, 'delete') && canArea(a, 'link'))) return;
    resetStore(target);
  };
  const [msg, setMsg] = useState(null);
  const [expanded, setExpanded] = useState(true);
  const [treeKey, setTreeKey] = useState(0);

  const handleAddCategoryZone = () => {
    if (!canArea(area, 'create')) return;
    const route = area === 'WAREHOUSE' ? '/admin/products/location-codes/warehouse' : area === 'STOCK_ROOM' ? '/admin/products/location-codes/stock-room' : '/admin/products/location-codes/main-store';
    sessionStorage.setItem('stock_target_route', route);
    sessionStorage.setItem('stock_target_action', 'create');
    sessionStorage.setItem('stock_target_area', area || 'STORE');
    window.dispatchEvent(
      new CustomEvent('navigate_to_stock', {
        detail: {
          route,
          action: 'create',
          area: area || 'STORE',
        },
      })
    );
    if (setActiveTab) {
      setActiveTab('stock');
    }
  };

  // Search & Advance Filter State
  const [searchQuery, setSearchQuery] = useState('');

  // Auto-populate search when arriving from ScannerPage or scan actions
  useEffect(() => {
    if (globalSearchQuery) {
      setSearchQuery(globalSearchQuery);
      if (setGlobalSearchQuery) {
        setGlobalSearchQuery('');
      }
    }
  }, [globalSearchQuery, setGlobalSearchQuery]);
  const [filters, setFilters] = useState({
    category: 'ALL',
    merchCategory: 'ALL',
    round: 'ALL',
    side: 'ALL',
    block: 'ALL',
    cell: 'ALL',
    position: 'ALL',
    status: 'ALL',
  });
  const [viewMode, setViewMode] = useState('tree'); // 'tree' | 'table'
  const [tablePage, setTablePage] = useState(1);
  const [selectedBlock, setSelectedBlock] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const pageSize = 10;

  const handleFilterChange = (key, val) => {
    setFilters((prev) => ({ ...prev, [key]: val }));
    setTablePage(1);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilters({
      category: 'ALL',
      merchCategory: 'ALL',
      round: 'ALL',
      side: 'ALL',
      block: 'ALL',
      cell: 'ALL',
      position: 'ALL',
      status: 'ALL',
    });
    setTablePage(1);
  };

  // Reset Data Modal
  const [showResetModal, setShowResetModal] = useState(false);

  // Import Excel Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [inspection, setInspection] = useState(null);
  const [selectedSheetName, setSelectedSheetName] = useState('');
  const [includeStockRoom, setIncludeStockRoom] = useState(false);
  const [fileError, setFileError] = useState(null);
  const fileInputRef = useRef(null);

  const currentSheet = useMemo(() => {
    if (!inspection) return null;
    if (selectedSheetName === '__COMBINED__' && inspection.combined) {
      return inspection.combined;
    }
    return inspection.sheets.find((s) => s.name === selectedSheetName) || inspection.sheets[0];
  }, [inspection, selectedSheetName]);

  const run = (fn, success) => {
    if (!canModifyLocation) { setMsg({ kind: 'error', text: 'Your role cannot modify this location area.' }); return; }
    const err = act(fn);
    setMsg(err ? { kind: 'error', text: t(err) } : success ? { kind: 'success', text: success } : null);
  };

  const confirmDelete = (name, fn) => {
    if (!canModifyLocation || deleting) return;
    if (!['STORE', 'STOCK_ROOM', 'WAREHOUSE'].every(a => canArea(a, 'link') && canArea(a, 'edit'))) { setMsg({ kind: 'error', text: 'Deleting hierarchy records requires access to linked location areas.' }); return; }
    setPendingDelete({ name, fn });
    setDeleteError('');
  };

  const performDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteHierarchyEntity(pendingDelete.fn);
      setSelectedBlock(null);
      setPendingDelete(null);
      setMsg({ kind: 'success', text: isKh ? 'បានលុបទីតាំង។' : 'Location deleted.' });
    } catch (error) {
      setDeleteError(error.message || 'Could not delete location. Please try again.');
      setMsg({ kind: 'error', text: error.message || 'Could not delete location. Please try again.' });
    } finally {
      setDeleting(false);
    }
  };

  const zones = useMemo(
    () => (db?.zones || []).filter((z) => z && z.area === area && canArea(area, 'view')).sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0)),
    [db?.zones, area, canArea],
  );
  const zoneIds = useMemo(() => new Set(zones.map((z) => z.id)), [zones]);
  const tableCount = useMemo(() => (db?.tables || []).filter((x) => x && zoneIds.has(x.zoneId)).length, [db?.tables, zoneIds]);
  const tableIds = useMemo(
    () => new Set((db?.tables || []).filter((x) => x && zoneIds.has(x.zoneId)).map((x) => x.id)),
    [db?.tables, zoneIds],
  );
  const floorCount = useMemo(() => (db?.floors || []).filter((x) => x && tableIds.has(x.tableId)).length, [db?.floors, tableIds]);
  const floorIds = useMemo(
    () => new Set((db?.floors || []).filter((x) => x && tableIds.has(x.tableId)).map((x) => x.id)),
    [db?.floors, tableIds],
  );
  const blockCount = useMemo(() => (db?.blocks || []).filter((x) => x && floorIds.has(x.floorId)).length, [db?.blocks, floorIds]);
  const assignedCount = useMemo(
    () => (db?.blocks || []).filter((x) => x && floorIds.has(x.floorId) && x.productId).length,
    [db?.blocks, floorIds],
  );

  const excelRawLocationCount = useMemo(() => {
    if (area === 'STORE') {
      if (db?.rawExcelRows) return db.rawExcelRows;
      if (db?.rawCodeCount) return db.rawCodeCount;
      if (db?.locationCodes && db.locationCodes.length > 0) return db.locationCodes.length;
      return blockCount;
    }
    return blockCount;
  }, [db?.rawExcelRows, db?.rawCodeCount, db?.locationCodes, blockCount, area]);

  const rawLocationHint = useMemo(() => {
    if (db?.rawExcelRows && db.rawExcelRows !== blockCount) {
      return `${blockCount} unique active slots`;
    }
    if (assignedCount > 0) {
      return t('loc.assignedHint', { n: assignedCount });
    }
    return `${blockCount} active slots`;
  }, [db?.rawExcelRows, blockCount, assignedCount, t]);

  const stockRoomBlocks = useMemo(() => blocksOfArea(db, 'STOCK_ROOM'), [db]);
  const storeLocationCount = useMemo(() => blocksOfArea(db, 'STORE').length, [db]);
  const stockRoomCount = stockRoomBlocks.length;
  const stockRoomMappedCount = useMemo(() => {
    const srIds = new Set(stockRoomBlocks.map((b) => b.id));
    return (db?.mappings || []).filter((m) => m && srIds.has(m.stockBlockId)).length;
  }, [stockRoomBlocks, db?.mappings]);

  const stockRoomHint = useMemo(() => {
    if (stockRoomMappedCount > 0) {
      return `${stockRoomMappedCount} mapped to store`;
    }
    return `${stockRoomCount} reserve rack slots`;
  }, [stockRoomMappedCount, stockRoomCount]);

  /** Collect blocks belonging to a zone (for per-zone progress). */
  const zoneBlocks = (zoneId) => {
    const tIds = new Set((db?.tables || []).filter((x) => x && x.zoneId === zoneId).map((x) => x.id));
    const fIds = new Set((db?.floors || []).filter((x) => x && tIds.has(x.tableId)).map((x) => x.id));
    return (db?.blocks || []).filter((x) => x && fIds.has(x.floorId));
  };

  const toggleAll = (open) => {
    setExpanded(open);
    setTreeKey((k) => k + 1);
  };

  // Handle uploaded Excel file
  const processExcelFile = async (file) => {
    if (!file) return;
    setFileError(null);
    setImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const inspected = inspectPlanogramExcelWorkbook(buffer);
      if (!inspected.sheets || inspected.sheets.length === 0) {
        throw new Error('No valid location codes (starting with BG01-, SR-, or R#-) were found in this Excel file.');
      }

      // Default sheet: prioritize a sheet that has the highest number of valid slots, or first sheet
      const sortedBySlots = [...inspected.sheets].sort((a, b) => (b.validSlots || 0) - (a.validSlots || 0));
      const defaultSheet = sortedBySlots[0] || inspected.sheets[0];

      setInspection({
        fileName: file.name,
        fileSize: (file.size / 1024).toFixed(1) + ' KB',
        sheets: inspected.sheets,
        combined: inspected.combined,
      });
      setSelectedSheetName(defaultSheet.name);
    } catch (err) {
      setFileError('Failed to parse Excel file: ' + err.message);
      setInspection(null);
    } finally {
      setImporting(false);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      processExcelFile(file);
    }
    e.target.value = '';
  };

  // Apply previewed or default Planogram
  const applyImport = async (targetDb, sheetLabel = '') => {
    if (!canImportAll || !canArea('WAREHOUSE', 'edit') || !canArea('WAREHOUSE', 'delete')) return;
    setImporting(true);
    setMsg(null);

    try {
      // Validate input
      if (!targetDb) {
        throw new Error('No database to import. Please select a valid Excel file.');
      }

      console.log('🔄 Starting import...', {
        zones: targetDb.zones?.length || 0,
        tables: targetDb.tables?.length || 0,
        floors: targetDb.floors?.length || 0,
        blocks: targetDb.blocks?.length || 0,
        locationCodes: targetDb.locationCodes?.length || 0,
        products: targetDb.products?.length || 0,
      });

      const toImport = targetDb;

      // Attach metadata from current sheet
      if (currentSheet) {
        toImport.rawExcelRows = currentSheet.totalRows;
        toImport.rawCodeCount = (currentSheet.validSlots || 0) + (currentSheet.duplicatesCount || 0);
        toImport.rawSheetName = currentSheet.name;
      }

      // Validate required data
      if (!toImport.zones || toImport.zones.length === 0) {
        throw new Error('No zones found in import data. The Excel file might be empty or incorrectly formatted.');
      }
      if (!toImport.blocks || toImport.blocks.length === 0) {
        throw new Error('No location blocks found in import data. Please check the Excel file format.');
      }

      console.log('✅ Validation passed. Importing to database...');

      // Import to main database
      await importPlanogram(toImport);

      console.log('✅ Import to main database completed.');

      // Synchronize imported location codes directly to Stock module (Location Codes)
      if (toImport?.locationCodes && toImport.locationCodes.length > 0) {
        console.log('🔄 Syncing location codes to Stock module...', toImport.locationCodes.length);
        adminLocationCodeAPI.syncFromPlanogram(toImport);
        console.log('✅ Location codes synced.');
      }

      // Synchronize imported categories directly to Stock module (Categories)
      if (toImport?.products && toImport.products.length > 0) {
        console.log('🔄 Syncing categories to Stock module...', toImport.products.length);
        adminCategoryAPI.syncFromPlanogram(toImport.products);
        console.log('✅ Categories synced.');
      }

      // Close modal and clear inspection
      setShowImportModal(false);
      setInspection(null);
      setFileError(null);

      // Calculate statistics
      const storeSlotCount = toImport.blocks.filter((b) => b.code?.startsWith('BG01-')).length;
      const stockSlotCount = toImport.blocks.filter((b) => b.code?.startsWith('SR-')).length;
      const locCount = toImport.locationCodes?.length || toImport.rawCodeCount || toImport.blocks.length;
      const catCount = toImport.products?.length || (currentSheet ? currentSheet.categoriesCount : 0);

      console.log('✅ Import completed successfully!', {
        storeSlots: storeSlotCount,
        stockSlots: stockSlotCount,
        totalLocationCodes: locCount,
        categories: catCount,
      });

      // Show success message
      setMsg({
        kind: 'success',
        text: sheetLabel
          ? `✅ Successfully imported ${storeSlotCount} store slots${stockSlotCount > 0 ? ` + ${stockSlotCount} stock room slots` : ''} from sheet "${sheetLabel}"! (${locCount} location codes and ${catCount} categories synced to Stock module)`
          : `✅ Successfully imported planogram! (${locCount} location codes and ${catCount} categories synced to Stock module)`,
      });

      // Reset file input for next import
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Force refresh of the page after a short delay to show updated data
      setTimeout(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        // Trigger a re-render by updating the tree key
        setTreeKey((k) => k + 1);
      }, 100);

    } catch (err) {
      console.error('❌ Import failed:', err);
      setFileError(null);
      setMsg({
        kind: 'error',
        text: 'Import failed: ' + (err.message || 'Unknown error occurred. Please check the Excel file format and try again.')
      });
    } finally {
      setImporting(false);
    }
  };

  const allAreaBlocks = useMemo(() => canArea(area, 'view') ? blocksOfArea(db, area) : [], [db, area, canArea]);
  const facets = useMemo(() => extractPlanogramFacets(allAreaBlocks), [allAreaBlocks]);

  const isFilterActive = Boolean(
    searchQuery.trim() || Object.values(filters).some((v) => v && v !== 'ALL'),
  );

  const filteredBlocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const searchTerms = q ? q.split(/\s+/).filter(Boolean) : [];

    return allAreaBlocks.filter((b) => {
      const code = b.code || blockCode(db, b) || '';
      const parsed = parseLocationCode(code);
      const prod = db.products.find((p) => p.id === b.productId);
      const mapping = db.mappings.find((m) => m.storeBlockId === b.id || m.stockBlockId === b.id);

      // 1. Department / Zone Filter
      if (filters.category && filters.category !== 'ALL') {
        const bCat = (parsed?.category || '').toUpperCase();
        const floor = db.floors.find((f) => f.id === b.floorId);
        const table = floor && db.tables.find((t) => t.id === floor.tableId);
        const zone = table && db.zones.find((z) => z.id === table.zoneId);
        const zCode = (zone?.code || '').toUpperCase();

        const filterCatUpper = filters.category.toUpperCase();
        if (bCat !== filterCatUpper && zCode !== filterCatUpper) {
          return false;
        }
      }

      // 2. Merchandise Category Filter (English and Khmer)
      if (filters.merchCategory && filters.merchCategory !== 'ALL') {
        const filterM = filters.merchCategory.toLowerCase();
        const bMEn = (parsed?.categoryEn || b.categoryEn || '').toLowerCase();
        const bMKm = (parsed?.categoryKm || b.categoryKm || '').toLowerCase();
        const bMDesc = (parsed?.categoryDesc || b.categoryDesc || '').toLowerCase();
        if (bMEn !== filterM && !bMDesc.includes(filterM) && !bMKm.includes(filterM)) {
          return false;
        }
      }

      // 3. Round / Aisle Filter
      if (filters.round && filters.round !== 'ALL') {
        const bRound = (parsed?.round || '').toUpperCase();
        const floor = db.floors.find((f) => f.id === b.floorId);
        const table = floor && db.tables.find((t) => t.id === floor.tableId);
        const tCode = (table?.code || table?.nameEn || '').toUpperCase();
        if (bRound !== filters.round.toUpperCase() && !tCode.includes(filters.round.toUpperCase())) {
          return false;
        }
      }

      // 4. Side Filter
      if (filters.side && filters.side !== 'ALL') {
        const bSide = (parsed?.side || '').toUpperCase();
        if (bSide !== filters.side.toUpperCase()) return false;
      }

      // 5. Block Bay Filter
      if (filters.block && filters.block !== 'ALL') {
        const bBlock = (parsed?.block || '').toUpperCase();
        const floor = db.floors.find((f) => f.id === b.floorId);
        const fCode = (floor?.code || floor?.nameEn || '').toUpperCase();
        if (bBlock !== filters.block.toUpperCase() && !fCode.includes(filters.block.toUpperCase())) {
          return false;
        }
      }

      // 6. Cell (Tier) Filter
      if (filters.cell && filters.cell !== 'ALL') {
        const bCell = (parsed?.cell || '').toUpperCase();
        if (bCell !== filters.cell.toUpperCase()) return false;
      }

      // 7. Position Filter
      if (filters.position && filters.position !== 'ALL') {
        const bPos = (parsed?.position || '').toUpperCase();
        if (bPos !== filters.position.toUpperCase()) return false;
      }

      // 8. Status Filter
      if (filters.status && filters.status !== 'ALL') {
        if (filters.status === 'assigned' && !b.productId) return false;
        if (filters.status === 'empty' && b.productId) return false;
        if (filters.status === 'mapped' && !mapping) return false;
      }

      // 9. Search query terms (Full-text bilingual search)
      if (searchTerms.length > 0) {
        const textToSearch = [
          code,
          parsed?.category || '',
          parsed?.categoryEn || '',
          parsed?.categoryKm || '',
          parsed?.categoryDesc || '',
          parsed?.zoneNameEn || '',
          parsed?.zoneNameKm || '',
          b.categoryEn || '',
          b.categoryKm || '',
          b.categoryDesc || '',
          parsed?.round || '',
          parsed?.side || '',
          parsed?.sideNameEn || '',
          parsed?.sideNameKm || '',
          parsed?.block || '',
          parsed?.cell || '',
          parsed?.position || '',
          prod?.sku || '',
          prod?.nameEn || '',
          prod?.nameKm || '',
          mapping?.code || '',
        ]
          .join(' ')
          .toLowerCase();

        const allMatch = searchTerms.every((term) => textToSearch.includes(term));
        if (!allMatch) return false;
      }

      return true;
    });
  }, [allAreaBlocks, filters, searchQuery, db]);

  const matchingBlockIdSet = useMemo(
    () => new Set(filteredBlocks.map((b) => b.id)),
    [filteredBlocks],
  );

  const filteredZones = useMemo(() => {
    if (!isFilterActive) return zones;
    return zones.filter((z) => {
      const tbs = db.tables.filter((t) => t.zoneId === z.id);
      return tbs.some((tb) => {
        const flrs = db.floors.filter((f) => f.tableId === tb.id);
        return flrs.some((f) => {
          return db.blocks.some((b) => b.floorId === f.id && matchingBlockIdSet.has(b.id));
        });
      });
    });
  }, [zones, isFilterActive, matchingBlockIdSet, db]);

  const paginatedBlocks = useMemo(() => {
    return filteredBlocks.slice((tablePage - 1) * pageSize, tablePage * pageSize);
  }, [filteredBlocks, tablePage, pageSize]);

  const totalPages = Math.ceil(filteredBlocks.length / pageSize) || 1;

  return (
    <div className="page">
      <PageHeader
        icon="location"
        eyebrow="B'Groceries Hyperstore • Planogram"
        title={t('nav.locations')}
        desc="Real store location planogram mapping, aisle walkways, gondola blocks, shelf cells, and refill management."
        actions={
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {canModifyLocation ? (
              <>
                <button
                  className="btn primary"
                  onClick={() => setShowImportModal(true)}
                  title="Import Excel Planogram File"
                >
                  📥 {t('loc.importExcel')}
                </button>
                <button
                  className="btn ghost"
                  onClick={() => {
                    if (window.confirm("Restore real B'Groceries Planogram (852 location slots & 168 categories)?")) {
                      applyImport(buildPlanogramDB());
                    }
                  }}
                  title="Reload pre-configured Planogram from Excel"
                >
                  🔄 {t('loc.syncReal')}
                </button>
                <button
                  className="btn danger"
                  onClick={() => setShowResetModal(true)}
                  title={isKh ? 'កំណត់ឡើងវិញទិន្នន័យហាង ឬឃ្លាំង' : 'Reset Main Store, Stock Room, or All Data'}
                >
                  🗑️ {t('common.reset')} ▾
                </button>
              </>
            ) : (
              <span className="badge info" style={{ padding: '6px 12px', fontSize: 13 }}>
                👁️ View Only Mode
              </span>
            )}
          </div>
        }
      />

      {/* Visual B'Groceries Location Code Convention Banner */}
      <div
        className="card"
        style={{
          marginBottom: '1.25rem',
          padding: '1.25rem',
          borderLeft: '4px solid var(--primary)',
          background: 'var(--card-bg, #ffffff)',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{ fontSize: '1.35rem' }}>🏪</span>
            <div>
              <strong style={{ fontSize: '1rem', color: 'var(--text)' }}>
                B'Groceries Location Code Format:
              </strong>
              <code
                style={{
                  marginLeft: '0.6rem',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background: 'rgba(var(--primary-rgb), 0.15)',
                  color: 'var(--primary-700)',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  letterSpacing: '0.5px',
                }}
              >
                BG01-PRO-AW1-L-B01-S01-P01
              </code>
            </div>
          </div>
          <span className="count-pill light" style={{ fontSize: '0.75rem' }}>
            Store • Category • Round • Side • Block • Cell • Position
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
            gap: '0.5rem',
          }}
        >
          <div style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', background: 'var(--bg, #f8fafc)', border: '1px solid var(--border)' }}>
            <div style={{ color: '#16a34a', fontWeight: 800, fontSize: '0.95rem' }}>BG01</div>
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Store</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>B'Groceries (សាខាទី១)</div>
          </div>
          <div style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', background: 'var(--bg, #f8fafc)', border: '1px solid var(--border)' }}>
            <div style={{ color: '#0284c7', fontWeight: 800, fontSize: '0.95rem' }}>PRO / GRC</div>
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Category</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Department / Zone</div>
          </div>
          <div style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', background: 'var(--bg, #f8fafc)', border: '1px solid var(--border)' }}>
            <div style={{ color: '#d97706', fontWeight: 800, fontSize: '0.95rem' }}>AW1 / A01</div>
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Round / Aisle</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Walkway round in store</div>
          </div>
          <div style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', background: 'var(--bg, #f8fafc)', border: '1px solid var(--border)' }}>
            <div style={{ color: '#7c3aed', fontWeight: 800, fontSize: '0.95rem' }}>L / R</div>
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Side</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Left (ឆ្វេង) / Right (ស្តាំ)</div>
          </div>
          <div style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', background: 'var(--bg, #f8fafc)', border: '1px solid var(--border)' }}>
            <div style={{ color: '#db2777', fontWeight: 800, fontSize: '0.95rem' }}>B01 / BE01</div>
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Gondola / Table Bay</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Gondola / Table Bay</div>
          </div>
          <div style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', background: 'var(--bg, #f8fafc)', border: '1px solid var(--border)' }}>
            <div style={{ color: '#2563eb', fontWeight: 800, fontSize: '0.95rem' }}>S01 - S07</div>
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Cell (Shelf)</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Tier floor level (1, 2, 3...)</div>
          </div>
          <div style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', background: 'var(--bg, #f8fafc)', border: '1px solid var(--border)' }}>
            <div style={{ color: '#059669', fontWeight: 800, fontSize: '0.95rem' }}>P01 - P07</div>
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Position</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Count left to right</div>
          </div>
        </div>
      </div>

      <div
        className="toolbar"
        style={{
          marginBottom: '0.85rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          padding: '0.65rem 1rem',
          background: 'var(--card-bg, #ffffff)',
          border: '1px solid var(--border, #e2e8f0)',
          borderRadius: '14px',
        }}
      >
        <div className="segmented pill" style={{ height: '38px', borderRadius: '12px' }}>
          {canArea('STORE', 'view') && (<button
            type="button"
            hidden={!canArea('STORE', 'view')}
            className={area === 'STORE' ? 'active' : ''}
            onClick={() => {
              setArea('STORE');
              handleResetFilters();
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700 }}
          >
            <span>🏬</span>
            <span>{t('area.STORE')}</span>
            <span
              style={{
                fontSize: '0.72rem',
                padding: '1px 6px',
                borderRadius: '10px',
                background: area === 'STORE' ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.06)',
              }}
            >
              {storeLocationCount}
            </span>
          </button>)}
          {canArea('STOCK_ROOM', 'view') && (<button
            type="button"
            hidden={!canArea('STOCK_ROOM', 'view')}
            className={area === 'STOCK_ROOM' ? 'active' : ''}
            onClick={() => {
              setArea('STOCK_ROOM');
              handleResetFilters();
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700 }}
          >
            <span>📦</span>
            <span>{t('area.STOCK_ROOM')}</span>
            <span
              style={{
                fontSize: '0.72rem',
                padding: '1px 6px',
                borderRadius: '10px',
                background: area === 'STOCK_ROOM' ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.06)',
              }}
            >
              {stockRoomCount}
            </span>
          </button>)}
          {canArea('WAREHOUSE', 'view') && (<button
            type="button"
            hidden={!canArea('WAREHOUSE', 'view')}
            className={area === 'WAREHOUSE' ? 'active' : ''}
            onClick={() => {
              setArea('WAREHOUSE');
              handleResetFilters();
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700 }}
          >
            <span>🏭</span>
            <span>{t('area.WAREHOUSE')}</span>
            <span
              style={{
                fontSize: '0.72rem',
                padding: '1px 6px',
                borderRadius: '10px',
                background: area === 'WAREHOUSE' ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.06)',
              }}
            >
              {blocksOfArea(db, 'WAREHOUSE').length}
            </span>
          </button>)}
        </div>

        <div className="legend" style={{ display: 'flex', alignItems: 'center', gap: '1rem', fontSize: '0.8rem', fontWeight: 600 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="dot empty" /> {t('loc.legendEmpty')}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="dot assigned" /> {t('loc.legendAssigned')}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="dot mapped" /> {t('loc.legendMapped')}
          </span>
        </div>
      </div>

      {/* Advance Filter & Search Bar with Category Quick Chips */}
      <AdvanceFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        filters={filters}
        onFilterChange={handleFilterChange}
        onResetFilters={handleResetFilters}
        facets={facets}
        totalCount={allAreaBlocks.length}
        filteredCount={filteredBlocks.length}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        showViewMode={true}
      />

      <StatGrid>
        <StatCard icon="folder" tone="green" label={t('loc.statZones')} value={zones.length} />
        <StatCard
          icon="location"
          tone="orange"
          label={t('loc.statLocationCodes')}
          value={excelRawLocationCount}
          hint={rawLocationHint}
        />
        <StatCard
          icon="cube"
          tone="purple"
          label={t('loc.statStockRoomCodes')}
          value={stockRoomCount}
          hint={stockRoomHint}
        />
        <StatCard icon="chart" tone="blue" label={t('loc.statFloors')} value={floorCount} />
      </StatGrid>

      {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}

      <div className="toolbar">
        <h3 className="section-title">
          🗺️ {t(`area.${area}`)} <span className="count-pill">{filteredZones.length}</span>
        </h3>
        <span className="spacer" />
        {filteredZones.length > 0 && (
          <>
            <button className="btn small ghost" onClick={() => toggleAll(true)}>
              ⤵ {t('loc.expandAll')}
            </button>
            <button className="btn small ghost" onClick={() => toggleAll(false)}>
              ⤴ {t('loc.collapseAll')}
            </button>
          </>
        )}
        {canModifyLocation && (
          <button
            className="btn primary"
            onClick={handleAddCategoryZone}
            title={lang === 'km' ? 'ទៅកាន់ម៉ូឌុលស្តុកដើម្បីបង្កើតកូដទីតាំង/តំបន់' : 'Go to Stock to create Location Code / Zone'}
          >
            + {t('loc.addZone')}
          </button>
        )}
      </div>

      {filteredZones.length === 0 && (
        <EmptyState
          icon="folder"
          title={zones.length === 0 ? t('common.empty') : t('ui.noResults')}
          desc={zones.length === 0 ? "No locations in this area yet. You can click 'Sync Real Planogram' above to load the real Excel layout." : t('ui.tryAgain')}
          action={
            zones.length === 0 ? (
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="btn primary" onClick={() => applyImport(buildPlanogramDB())}>
                  🔄 {t('loc.syncReal')}
                </button>
                <button className="btn secondary" onClick={handleAddCategoryZone}>
                  + {t('loc.addZone')}
                </button>
              </div>
            ) : null
          }
        />
      )}

      {viewMode === 'table' ? (
        <div className="card" style={{ padding: 0, overflow: 'hidden', marginTop: '1rem' }}>
          <div className="table-wrap">
            <table className="grid" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ width: '45px', textAlign: 'center' }}>#</th>
                  <th style={{ minWidth: '320px' }}>Location Code</th>
                  <th style={{ minWidth: '220px' }}>Barcode</th>
                  <th style={{ minWidth: '260px' }}>Category</th>
                  <th style={{ width: '60px', textAlign: 'center' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {paginatedBlocks.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '2.5rem' }}>
                      <div className="muted" style={{ fontSize: '0.95rem' }}>
                        {t('ui.noResults')}
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedBlocks.map((b, idx) => {
                    const fullLocCode = b.code || b.locationCode || blockCode(db, b);
                    const parsed = parseLocationCode(fullLocCode || '');
                    const cat = parsed?.categoryInfo || getCategoryInfo(parsed?.category);
                    const barcodeVal = parsed?.barcode || b.barcode || fullLocCode;
                    const rowNum = (tablePage - 1) * pageSize + idx + 1;
                    const rowLinkedInfo = findLinkedStockRoomInfo(fullLocCode, b, db);

                    return (
                      <tr key={b.id}>
                        <td className="muted" style={{ fontSize: '0.8rem', textAlign: 'center' }}>
                          {rowNum}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <code
                              onClick={() => setSelectedBlock(b)}
                              className="location-code-badge"
                              title="Click to view full location details"
                            >
                              {fullLocCode}
                            </code>
                            <button
                              type="button"
                              className="icon-btn tiny"
                              title="View Details"
                              onClick={() => setSelectedBlock(b)}
                            >
                              👁️
                            </button>
                            <button
                              type="button"
                              className="icon-btn tiny"
                              title="View Products at this Location"
                              style={{ color: 'var(--primary)' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (viewLocationProducts) viewLocationProducts(fullLocCode);
                              }}
                            >
                              📦
                            </button>
                            <button
                              type="button"
                              className="icon-btn tiny"
                              title="Copy Location Code"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigator.clipboard?.writeText(fullLocCode);
                                setMsg({ kind: 'success', text: `Copied ${fullLocCode}!` });
                              }}
                            >
                              📋
                            </button>
                          </div>
                          {parsed?.isValid && (
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px', lineHeight: 1.35 }}>
                              {parsed.isStock ? (
                                <>
                                  <span style={{ fontWeight: 600, color: '#a855f7' }}>Stock Room</span> •{' '}
                                  <span style={{ fontWeight: 600 }}>{parsed.round}</span> (Rack) •{' '}
                                  <span style={{ fontWeight: 600 }}>{String(parsed.block || '').replace(/^G(\d+)/i, 'R$1').replace(/^LVL-?(\d+)/i, 'R$1')}</span> (Level) •{' '}
                                  <span style={{ fontWeight: 600 }}>{parsed.cell}</span> (Slot)
                                  {rowLinkedInfo.linkedStoreCodes.length > 0 && (
                                    <div style={{ marginTop: '2px', color: '#0284c7', fontWeight: 600 }}>
                                      🏬 Linked Store: {rowLinkedInfo.linkedStoreCodes.join(', ')}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <>
                                  <span style={{ fontWeight: 600 }}>{parsed.store}</span> (Store) •{' '}
                                  <span style={{ fontWeight: 600, color: '#0284c7' }}>{parsed.category}</span> (Category) •{' '}
                                  <span style={{ fontWeight: 600 }}>{parsed.round}</span> (Round) •{' '}
                                  <span style={{ fontWeight: 600 }}>{parsed.side === 'L' ? 'Left' : 'Right'}</span> •{' '}
                                  <span style={{ fontWeight: 600 }}>{parsed.block}</span> (Gondola / Table Bay) •{' '}
                                  <span style={{ fontWeight: 600 }}>{parsed.cell}</span> (Cell) •{' '}
                                  <span style={{ fontWeight: 600 }}>{parsed.position}</span> (From Left)
                                  {rowLinkedInfo.stockRoomCodes.length > 0 && (
                                    <div style={{ marginTop: '2px', color: '#7e22ce', fontWeight: 600 }}>
                                      🔗 Linked Stock Room: {rowLinkedInfo.stockRoomCodes.join(', ')}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span className="barcode-pill-badge">
                              <span style={{ fontSize: '0.9rem', opacity: 0.7 }}>❙▌❙❙▌</span>
                              <span>{barcodeVal}</span>
                            </span>
                            <button
                              type="button"
                              className="icon-btn tiny"
                              title="Copy Barcode"
                              onClick={() => {
                                navigator.clipboard?.writeText(barcodeVal);
                                setMsg({ kind: 'success', text: `Copied barcode ${barcodeVal}!` });
                              }}
                            >
                              📋
                            </button>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                              <span
                                className="badge"
                                style={{
                                  background: cat.bg || 'rgba(0,0,0,0.06)',
                                  color: cat.color || 'var(--text)',
                                  fontWeight: 700,
                                  fontSize: '0.72rem',
                                  padding: '1px 6px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                }}
                                title={`${parsed?.category}: ${parsed?.zoneNameEn || ''}`}
                              >
                                <span>{cat.icon || '🏷️'}</span>
                                <span>{parsed?.category || '—'}</span>
                              </span>
                              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text)' }}>
                                {parsed?.categoryEn || b.categoryEn || parsed?.categoryDesc || b.categoryDesc || '—'}
                              </span>
                            </div>
                            {(parsed?.categoryKm || b.categoryKm) && (parsed?.categoryKm !== (parsed?.categoryEn || b.categoryEn)) && (
                              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted, #64748b)', paddingLeft: '2px' }}>
                                {parsed?.categoryKm || b.categoryKm}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="actions center">
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                            <button
                              type="button"
                              className="icon-btn tiny"
                              title="View Details"
                              onClick={() => setSelectedBlock(b)}
                            >
                              👁️
                            </button>
                            <button
                              className="icon-btn danger tiny"
                              title={`${t('common.delete')} ${fullLocCode}`}
                              onClick={() => confirmDelete(fullLocCode, (d) => deleteBlock(d, b.id))}
                            >
                              🗑️
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.75rem 1rem',
                borderTop: '1px solid var(--border)',
                background: 'var(--bg, #f8fafc)',
              }}
            >
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Showing {(tablePage - 1) * pageSize + 1} – {Math.min(tablePage * pageSize, filteredBlocks.length)} of {filteredBlocks.length}
              </span>
              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn small ghost"
                  disabled={tablePage <= 1}
                  onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                >
                  ◀ Previous
                </button>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, padding: '0 0.5rem' }}>
                  Page {tablePage} / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn small ghost"
                  disabled={tablePage >= totalPages}
                  onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}
                >
                  Next ▶
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div key={`${area}-${treeKey}`} className="tree">
          {filteredZones.map((z) => {
            const tables = db.tables.filter((x) => x.zoneId === z.id).sort((a, b) => a.number - b.number);
            const matchingTables = tables.filter((tb) => {
              if (!isFilterActive) return true;
              const flrs = db.floors.filter((f) => f.tableId === tb.id);
              return flrs.some((f) => db.blocks.some((b) => b.floorId === f.id && matchingBlockIdSet.has(b.id)));
            });
            const zb = zoneBlocks(z.id);
            const zAssigned = zb.filter((b) => b.productId).length;
            const pct = zb.length ? Math.round((zAssigned / zb.length) * 100) : 0;
            return (
              <details key={z.id} className="node zone" open={isFilterActive ? true : expanded}>
                <summary>
                  <span className="node-chevron" />
                  <span className="code">{z.code || zoneCode(z)}</span>
                  <strong className="node-name">{pick(z)}</strong>
                  <span className="node-meta">
                    {matchingTables.length} {t('loc.statTables')} · {zb.length} {t('loc.statBlocks')}
                  </span>
                  <span className="mini-progress" title={`${pct}%`}>
                    <span style={{ width: `${pct}%` }} />
                  </span>
                  <span className="spacer" />
                  <span className="actions" onClick={(e) => e.preventDefault()}>
                    <NameEditor
                      nameEn={z.nameEn}
                      nameKm={z.nameKm}
                      onSave={(en, km) => run((d) => renameZone(d, z.id, en, km))}
                    />
                    <button className="btn small" onClick={() => run((d) => addTable(d, z.id))}>
                      + {t('loc.addTable')}
                    </button>
                    <button
                      className="icon-btn danger"
                      title={t('common.delete')}
                      onClick={() => confirmDelete(zoneCode(z), (d) => deleteZone(d, z.id))}
                    >
                      🗑️
                    </button>
                  </span>
                </summary>

                <div className="node-children">
                  {matchingTables.map((tb) => {
                    const floors = db.floors.filter((x) => x.tableId === tb.id).sort((a, b) => a.number - b.number);
                    const matchingFloors = floors.filter((f) => {
                      if (!isFilterActive) return true;
                      return db.blocks.some((b) => b.floorId === f.id && matchingBlockIdSet.has(b.id));
                    });
                    return (
                      <details key={tb.id} className="node table" open={isFilterActive ? true : expanded}>
                        <summary>
                          <span className="node-chevron" />
                          <span className="code">{tb.code || tableCode(db, tb)}</span>
                          <strong className="node-name">{pick(tb)}</strong>
                          <span className="node-meta">
                            {matchingFloors.length} {t('loc.statFloors')}
                          </span>
                          <span className="spacer" />
                          <span className="actions" onClick={(e) => e.preventDefault()}>
                            <NameEditor
                              nameEn={tb.nameEn}
                              nameKm={tb.nameKm}
                              onSave={(en, km) => run((d) => renameTable(d, tb.id, en, km))}
                            />
                            <button className="btn small" onClick={() => run((d) => addFloor(d, tb.id))}>
                              + {t('loc.addFloor')}
                            </button>
                            <button
                              className="icon-btn danger"
                              title={t('common.delete')}
                              onClick={() => confirmDelete(tableCode(db, tb), (d) => deleteTable(d, tb.id))}
                            >
                              🗑️
                            </button>
                          </span>
                        </summary>

                        <div className="node-children">
                          {matchingFloors.map((f) => {
                            const blocks = db.blocks
                              .filter((x) => x.floorId === f.id)
                              .sort((a, b) => a.number - b.number);
                            const matchingBlocks = blocks.filter((b) => {
                              if (!isFilterActive) return true;
                              return matchingBlockIdSet.has(b.id);
                            });
                            return (
                              <div key={f.id} className="floor-row">
                                <div className="floor-head">
                                  <span className="floor-badge">
                                    {f.nameEn || `${t('level.floor')} ${f.number}`}
                                  </span>
                                  <span className="code subtle">{f.code || floorCode(db, f)}</span>
                                  <span className="spacer" />
                                  <button className="btn small" onClick={() => run((d) => addBlock(d, f.id))}>
                                    + {t('loc.addBlock')}
                                  </button>
                                  <button
                                    className="icon-btn danger"
                                    title={t('common.delete')}
                                    onClick={() => confirmDelete(floorCode(db, f), (d) => deleteFloor(d, f.id))}
                                  >
                                    🗑️
                                  </button>
                                </div>

                                <div className="block-grid">
                                  {matchingBlocks.map((b) => {
                                    const fullLocCode = b.code || b.locationCode || blockCode(db, b);
                                    const parsed = parseLocationCode(fullLocCode || '');
                                    const barcodeVal = parsed?.barcode || b.barcode || fullLocCode;
                                    const bAssignedProd = db.products.find(
                                      (p) => p.id === b.productId || (b.assignedProductSku && p.sku === b.assignedProductSku)
                                    );
                                    const bLinkedInfo = findLinkedStockRoomInfo(fullLocCode, b, db);

                                    return (
                                      <div
                                        key={b.id}
                                        className="block-tile"
                                        onClick={() => setSelectedBlock(b)}
                                        style={{
                                          cursor: 'pointer',
                                          position: 'relative',
                                          transition: 'all 0.15s ease',
                                        }}
                                        title="Click to view full location details & specifications"
                                      >
                                        <div className="block-tile-head">
                                          <i className="dot" style={{ background: '#16a34a' }} />
                                          <span
                                            className="block-code"
                                            style={{
                                              fontSize: '0.84rem',
                                              fontWeight: 800,
                                              letterSpacing: '0.2px',
                                              fontFamily: 'var(--mono)',
                                              color: 'var(--text-heading)',
                                            }}
                                            title={fullLocCode}
                                          >
                                            {fullLocCode}
                                          </span>
                                          <span className="spacer" />
                                          <button
                                            type="button"
                                            className="icon-btn tiny"
                                            title="Copy Location Code"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              navigator.clipboard?.writeText(fullLocCode);
                                              setMsg({ kind: 'success', text: `Copied ${fullLocCode}!` });
                                            }}
                                          >
                                            📋
                                          </button>
                                          <button
                                            className="icon-btn danger tiny"
                                            title={`${t('common.delete')} ${fullLocCode}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              confirmDelete(fullLocCode, (d) => deleteBlock(d, b.id));
                                            }}
                                          >
                                            ×
                                          </button>
                                        </div>

                                        {/* Barcode display */}
                                        <div
                                          className="barcode-pill-badge"
                                          style={{
                                            fontSize: '0.72rem',
                                            padding: '2px 6px',
                                            marginBottom: '4px',
                                            width: '100%',
                                            boxSizing: 'border-box',
                                          }}
                                          title={`Barcode: ${barcodeVal}`}
                                        >
                                          <span style={{ opacity: 0.7 }}>❙▌❙❙▌</span>
                                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {barcodeVal}
                                          </span>
                                        </div>

                                        {/* Category Badge from Excel Planogram */}
                                        {(parsed?.categoryDesc || b.categoryDesc || parsed?.categoryEn || b.categoryEn) ? (
                                          <div
                                            className="filter-pill-badge pill-teal"
                                            style={{
                                              fontSize: '0.74rem',
                                              padding: '3px 6px',
                                              borderRadius: '5px',
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: '4px',
                                              overflow: 'hidden',
                                              textOverflow: 'ellipsis',
                                              whiteSpace: 'nowrap',
                                              marginBottom: '4px',
                                              width: '100%',
                                              boxSizing: 'border-box',
                                            }}
                                            title={`${parsed?.categoryEn || b.categoryEn || parsed?.categoryDesc || b.categoryDesc} • ${parsed?.categoryKm || b.categoryKm || ''}`}
                                          >
                                            <span style={{ flexShrink: 0, fontSize: '0.8rem' }}>🏷️</span>
                                            <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                              {parsed?.categoryEn || b.categoryEn || parsed?.categoryDesc || b.categoryDesc}
                                            </span>
                                            {(parsed?.categoryKm || b.categoryKm) && (parsed?.categoryKm !== (parsed?.categoryEn || b.categoryEn)) && (
                                              <span style={{ opacity: 0.82, fontSize: '0.7rem', flexShrink: 0 }}>
                                                • {parsed?.categoryKm || b.categoryKm}
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted, #94a3b8)', fontStyle: 'italic', padding: '2px 0', marginBottom: '4px' }}>
                                            {t('common.empty')}
                                          </div>
                                        )}

                                        {/* Location Code Explanatory Breakdown */}
                                        {parsed?.isValid && (
                                          <div
                                            style={{
                                              fontSize: '0.67rem',
                                              color: 'var(--text-muted, #64748b)',
                                              lineHeight: 1.3,
                                              borderTop: '1px dashed var(--border-light, #e2e8f0)',
                                              paddingTop: '3px',
                                            }}
                                          >
                                            {parsed.isStock ? (
                                              <>
                                                <span style={{ fontWeight: 600, color: '#a855f7' }}>Stock Room</span> •{' '}
                                                <span>{parsed.round}</span> (Rack) •{' '}
                                                <span>{String(parsed.block || '').replace(/^G(\d+)/i, 'R$1').replace(/^LVL-?(\d+)/i, 'R$1')}</span> (Level) •{' '}
                                                <span>{parsed.cell}</span> (Slot)
                                              </>
                                            ) : (
                                              <>
                                                <span>{parsed.store}</span> (Store) •{' '}
                                                <span style={{ color: '#0284c7', fontWeight: 600 }}>{parsed.category}</span> •{' '}
                                                <span>{parsed.round}</span> ({parsed.side === 'L' ? 'Left' : 'Right'}) •{' '}
                                                <span>{parsed.block}</span> (Gondola / Table Bay) •{' '}
                                                <span>{parsed.cell}</span> (Cell) •{' '}
                                                <span>{parsed.position}</span> (From Left)
                                              </>
                                            )}
                                          </div>
                                        )}

                                        {/* Slot position & Product Placement Pill */}
                                        <div
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '4px',
                                            padding: '2px 6px',
                                            borderRadius: '4px',
                                            background: bAssignedProd ? 'var(--primary-light)' : 'var(--bg)',
                                            border: `1px solid ${bAssignedProd ? 'var(--primary)' : 'var(--border)'}`,
                                            fontSize: '0.68rem',
                                            marginTop: '3px',
                                            marginBottom: '3px',
                                          }}
                                        >
                                          <span style={{ fontWeight: 700, color: 'var(--text)', fontFamily: 'var(--mono)' }}>
                                            {parsed?.cell || b.cell || 'S01'}-{parsed?.position || b.position || 'P01'}
                                          </span>
                                          <span
                                            style={{
                                              fontWeight: 700,
                                              color: bAssignedProd ? 'var(--primary)' : 'var(--text-muted)',
                                              overflow: 'hidden',
                                              textOverflow: 'ellipsis',
                                              whiteSpace: 'nowrap',
                                            }}
                                          >
                                            {bAssignedProd ? `🟢 ${bAssignedProd.nameEn || bAssignedProd.sku}` : '⚪ Empty'}
                                          </span>
                                        </div>

                                        {/* Linked Stock Room / Store Badge */}
                                        {bLinkedInfo.stockRoomCodes.length > 0 && (
                                          <div
                                            style={{
                                              fontSize: '0.64rem',
                                              color: '#7e22ce',
                                              background: 'rgba(168, 85, 247, 0.1)',
                                              border: '1px solid rgba(168, 85, 247, 0.25)',
                                              borderRadius: '4px',
                                              padding: '1px 5px',
                                              marginBottom: '3px',
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: '3px',
                                              overflow: 'hidden',
                                              textOverflow: 'ellipsis',
                                              whiteSpace: 'nowrap',
                                            }}
                                            title={`Linked Stock Room: ${bLinkedInfo.stockRoomCodes.join(', ')}`}
                                          >
                                            <span>🔗 SR:</span>
                                            <span style={{ fontWeight: 700, fontFamily: 'var(--mono)' }}>{bLinkedInfo.stockRoomCodes[0]}</span>
                                            {bLinkedInfo.stockRoomCodes.length > 1 && <span>+{bLinkedInfo.stockRoomCodes.length - 1}</span>}
                                          </div>
                                        )}
                                        {bLinkedInfo.linkedStoreCodes.length > 0 && (
                                          <div
                                            style={{
                                              fontSize: '0.64rem',
                                              color: '#0284c7',
                                              background: 'rgba(2, 132, 199, 0.1)',
                                              border: '1px solid rgba(2, 132, 199, 0.25)',
                                              borderRadius: '4px',
                                              padding: '1px 5px',
                                              marginBottom: '3px',
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: '3px',
                                              overflow: 'hidden',
                                              textOverflow: 'ellipsis',
                                              whiteSpace: 'nowrap',
                                            }}
                                            title={`Linked Store: ${bLinkedInfo.linkedStoreCodes.join(', ')}`}
                                          >
                                            <span>🏬 Store:</span>
                                            <span style={{ fontWeight: 700, fontFamily: 'var(--mono)' }}>{bLinkedInfo.linkedStoreCodes[0]}</span>
                                            {bLinkedInfo.linkedStoreCodes.length > 1 && <span>+{bLinkedInfo.linkedStoreCodes.length - 1}</span>}
                                          </div>
                                        )}

                                        {/* Click to view more details / view products hint */}
                                        <div
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            marginTop: '3px',
                                            paddingTop: '3px',
                                            borderTop: '1px dashed var(--border-light, #e2e8f0)',
                                            fontSize: '0.67rem',
                                            fontWeight: 600,
                                          }}
                                        >
                                          <span style={{ color: '#0284c7' }}> Details</span>
                                          <span
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (viewLocationProducts) viewLocationProducts(fullLocCode);
                                            }}
                                            style={{
                                              background: '#ecfdf5',
                                              color: '#15803d',
                                              border: '1px solid #a7f3d0',
                                              borderRadius: '4px',
                                              padding: '1px 6px',
                                              fontSize: '0.67rem',
                                              fontWeight: 700,
                                              cursor: 'pointer',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '2px',
                                            }}
                                            title="View products page for this location code"
                                          >
                                            View Products →
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </details>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </div>
      )}

      {/* Reset Data Modal - Main Store vs Stock Room vs All */}
      {pendingDelete && (
        <div className="modal-backdrop" style={{ zIndex: 1400 }}
          onClick={() => { if (!deleting) setPendingDelete(null); }}
          onKeyDown={(event) => { if (event.key === 'Escape' && !deleting) setPendingDelete(null); }}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="location-delete-title"
            aria-describedby="location-delete-message" style={{ maxWidth: 480, width: '92%' }}
            onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h4 id="location-delete-title">{isKh ? 'លុបទីតាំង?' : 'Delete location?'}</h4>
            </div>
            <div className="modal-body">
              <p id="location-delete-message">{t('common.confirmDelete', { name: pendingDelete.name })}</p>
              <p className="muted">{isKh ? 'ទីតាំងរងនឹងត្រូវលុបផងដែរ។' : 'Any locations inside it will also be deleted.'}</p>
              {deleteError && <p role="alert" style={{ color: 'var(--danger, #dc2626)' }}>{deleteError}</p>}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn ghost" autoFocus disabled={deleting} onClick={() => setPendingDelete(null)}>{t('common.cancel')}</button>
              <button type="button" className="btn danger" disabled={deleting} onClick={performDelete}>
                {deleting ? (isKh ? 'កំពុងលុប…' : 'Deleting…') : (isKh ? 'បញ្ជាក់ការលុប' : 'Confirm Delete')}
              </button>
            </div>
          </div>
        </div>
      )}
      {showResetModal && (
        <div className="modal-backdrop" onClick={() => setShowResetModal(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: '620px', width: '92%', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <span style={{ fontSize: '1.4rem' }}>🗑️</span>
                <div>
                  <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                    {isKh ? 'កំណត់ទិន្នន័យឡើងវិញ' : 'Reset Store / Stock Room Data'}
                  </h4>
                  <span className="muted" style={{ fontSize: '0.8rem' }}>
                    {isKh
                      ? 'ជ្រើសរើសទិន្នន័យដែលអ្នកចង់លុប ឬកំណត់ឡើងវិញ'
                      : 'Choose which location data to clear or reset'}
                  </span>
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowResetModal(false)}>
                ✕
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                {isKh
                  ? 'អ្នកអាចជ្រើសរើសកំណត់ទិន្នន័យឡើងវិញដាច់ដោយឡែករវាង "ហាងសំខាន់ (Main Store)" និង "ឃ្លាំងស្តុក (Stock Room)" ឬកំណត់ឡើងវិញទាំងអស់។'
                  : 'You can reset Main Store and Stock Room data separately, or reset everything back to an empty state.'}
              </p>

              {/* Option 1: Main Store Floor Data */}
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  padding: '1rem',
                  background: 'var(--card-bg, #fff)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', flex: 1 }}>
                  <span style={{ fontSize: '1.8rem', lineHeight: 1 }}>🏬</span>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.95rem' }}>
                        {isKh ? 'ទិន្នន័យហាងសំខាន់ (Main Store)' : 'Main Store Floor Data'}
                      </strong>
                      <span className="count-pill light" style={{ fontSize: '0.7rem', color: '#16a34a' }}>
                        {blockCount} {isKh ? 'ទីតាំងលើធ្នើ' : 'slots'}
                      </span>
                    </div>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {isKh
                        ? 'លុបតំបន់ ផ្លូវដើរ ធ្នើ និងការភ្ជាប់ទំនិញលើហាង។ ធ្នើឃ្លាំងស្តុកនឹងត្រូវរក្សាទុក។'
                        : 'Clears customer floor shelves, aisles, and store product mappings. Stock room reserve racks remain untouched.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn danger ghost"
                  style={{ whiteSpace: 'nowrap', fontWeight: 700 }}
                  onClick={() => {
                    if (window.confirm(t('common.confirmResetStore'))) {
                      reset('STORE');
                      setShowResetModal(false);
                      setMsg({
                        kind: 'success',
                        text: isKh ? 'បានកំណត់ទិន្នន័យហាងសំខាន់ឡើងវិញជោគជ័យ' : 'Main Store data has been reset successfully.',
                      });
                    }
                  }}
                >
                  🗑️ {isKh ? 'កំណត់ហាងឡើងវិញ' : 'Reset Store'}
                </button>
              </div>

              {/* Option 2: Stock Room Warehouse Data */}
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  padding: '1rem',
                  background: 'var(--card-bg, #fff)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', flex: 1 }}>
                  <span style={{ fontSize: '1.8rem', lineHeight: 1 }}>📦</span>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.95rem' }}>
                        {isKh ? 'ទិន្នន័យឃ្លាំងស្តុក (Stock Room)' : 'Stock Room Warehouse Data'}
                      </strong>
                      <span className="count-pill light" style={{ fontSize: '0.7rem', color: '#a855f7' }}>
                        {stockRoomCount} {isKh ? 'ទីតាំងឃ្លាំង' : 'reserve slots'}
                      </span>
                    </div>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {isKh
                        ? 'លុបធ្នើឃ្លាំងស្តុក (Racks) និងកូដទីតាំងឃ្លាំង។ ធ្នើហាងសំខាន់នឹងត្រូវរក្សាទុក។'
                        : 'Clears warehouse reserve racks and stock room location codes. Retail store shelves remain untouched.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn secondary ghost"
                  style={{ whiteSpace: 'nowrap', fontWeight: 700, borderColor: '#a855f7', color: '#a855f7' }}
                  onClick={() => {
                    if (window.confirm(t('common.confirmResetStockRoom'))) {
                      reset('STOCK_ROOM');
                      setShowResetModal(false);
                      setMsg({
                        kind: 'success',
                        text: isKh ? 'បានកំណត់ទិន្នន័យឃ្លាំងស្តុកឡើងវិញជោគជ័យ' : 'Stock Room data has been reset successfully.',
                      });
                    }
                  }}
                >
                  🗑️ {isKh ? 'កំណត់ឃ្លាំងឡើងវិញ' : 'Reset Stock Room'}
                </button>
              </div>

              {/* Option 3: Reset Everything */}
              <div
                style={{
                  border: '1px dashed var(--danger, #ef4444)',
                  borderRadius: '12px',
                  padding: '1rem',
                  background: 'rgba(239, 68, 68, 0.04)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', flex: 1 }}>
                  <span style={{ fontSize: '1.8rem', lineHeight: 1 }}>⚠️</span>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.95rem', color: 'var(--danger, #ef4444)' }}>
                        {isKh ? 'កំណត់ទិន្នន័យទាំងអស់ឡើងវិញ (ទាំងពីរ)' : 'Reset All Data (Both)'}
                      </strong>
                    </div>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {isKh
                        ? 'លុបទាំងទិន្នន័យហាងសំខាន់ និងឃ្លាំងស្តុកទាំងមូលត្រឡប់ទៅទម្រង់ទទេរ។'
                        : 'Erases all data across both Main Store and Stock Room to a clean blank state.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn danger"
                  style={{ whiteSpace: 'nowrap', fontWeight: 700 }}
                  onClick={() => {
                    if (window.confirm(t('common.confirmResetAll'))) {
                      reset('ALL');
                      setShowResetModal(false);
                      setMsg({
                        kind: 'success',
                        text: isKh ? 'បានកំណត់ទិន្នន័យទាំងអស់ឡើងវិញជោគជ័យ' : 'All data has been reset successfully.',
                      });
                    }
                  }}
                >
                  🗑️ {isKh ? 'លុបទាំងអស់' : 'Reset All'}
                </button>
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'flex-end', borderTop: '1px solid var(--border)', paddingTop: '0.75rem' }}>
              <button type="button" className="btn ghost" onClick={() => setShowResetModal(false)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel Planogram Import Modal */}
      {showImportModal && (
        <div className="modal-backdrop" onClick={() => setShowImportModal(false)}>
          <div className="modal-card" style={{ maxWidth: '820px', width: '92%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h4 style={{ margin: 0 }}>📥 Import B'Groceries Planogram Excel</h4>
                <span className="muted" style={{ fontSize: '0.8rem' }}>
                  Select specific sheet or import all unique aisles
                </span>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowImportModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ overflowY: 'auto' }}>
              <p style={{ color: 'var(--text-muted)', marginBottom: '0.85rem', fontSize: '0.85rem' }}>
                Upload your retail planogram spreadsheet (<code>.xlsx</code>). You can inspect and choose which sheet to import (e.g. <strong>AWith Code Scan (2)</strong> with its 304 Excel rows, or the full merged aisles).
              </p>

              {/* File upload zone */}
              <div
                style={{
                  border: '2px dashed var(--border-strong, #cbd5e1)',
                  borderRadius: '10px',
                  padding: inspection ? '0.75rem 1rem' : '1.75rem 1rem',
                  textAlign: 'center',
                  background: 'var(--bg, #f8fafc)',
                  cursor: 'pointer',
                  marginBottom: '1rem',
                  transition: 'all 0.2s ease',
                }}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const droppedFile = e.dataTransfer.files?.[0];
                  if (droppedFile) {
                    processExcelFile(droppedFile);
                  }
                }}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  accept=".xlsx, .xls, .xlsm"
                  onChange={handleFileSelect}
                />
                {!inspection ? (
                  <>
                    <span style={{ fontSize: '2.2rem', display: 'block', marginBottom: '0.35rem' }}>📄</span>
                    <strong style={{ fontSize: '0.95rem' }}>Click to choose Excel file or drag & drop</strong>
                    <p className="muted" style={{ fontSize: '0.8rem', marginTop: '0.2rem' }}>
                      Supports: B Groceries Planogram.xlsx
                    </p>
                  </>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '1.4rem' }}>📁</span>
                      <div style={{ textAlign: 'left' }}>
                        <strong style={{ fontSize: '0.9rem', color: '#16a34a' }}>{inspection.fileName}</strong>
                        <span className="muted" style={{ fontSize: '0.75rem', display: 'block' }}>
                          Size: {inspection.fileSize} • {inspection.sheets.length} sheets detected
                        </span>
                      </div>
                    </div>
                    <span className="btn ghost small" style={{ pointerEvents: 'none' }}>
                      Change File
                    </span>
                  </div>
                )}
              </div>

              {importing && (
                <div style={{ textAlign: 'center', padding: '1rem' }}>
                  <span className="spinner" /> Parsing spreadsheet...
                </div>
              )}

              {fileError && <div className="notice error">{fileError}</div>}

              {/* Sheet Selector & Inspection Breakdown */}
              {inspection && currentSheet && (
                <div
                  style={{
                    padding: '1rem',
                    borderRadius: '10px',
                    background: 'var(--card-bg, #ffffff)',
                    border: '1px solid var(--border)',
                    boxShadow: 'var(--shadow-sm)',
                    marginBottom: '1rem',
                  }}
                >
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.4rem' }}>
                    📑 Select Sheet to Import:
                  </label>
                  <select
                    value={selectedSheetName}
                    onChange={(e) => setSelectedSheetName(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.75rem',
                      borderRadius: '8px',
                      border: '2px solid var(--primary)',
                      background: 'var(--bg, #fff)',
                      fontSize: '0.9rem',
                      fontWeight: 600,
                      marginBottom: '0.85rem',
                      cursor: 'pointer',
                    }}
                  >
                    {inspection.sheets.map((sh) => (
                      <option key={sh.name} value={sh.name}>
                        Sheet: "{sh.name}" — {sh.totalRows} Excel rows ({sh.validSlots} location slots{sh.duplicatesCount > 0 ? `, ⚠️ ${sh.duplicatesCount} duplicates` : ''}, {sh.categoriesCount} categories)
                      </option>
                    ))}
                    {inspection.combined && (
                      <option value="__COMBINED__">
                        🌐 All Unique Store Aisles Combined — {inspection.combined.validSlots} slots{inspection.combined.duplicatesCount > 0 ? ` (${inspection.combined.duplicatesCount} duplicates filtered)` : ''} ({inspection.combined.categoriesCount} categories)
                      </option>
                    )}
                  </select>

                  {/* 4 Stat Cards for current selection */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                      gap: '0.6rem',
                      marginBottom: '0.85rem',
                    }}
                  >
                    <div style={{ padding: '0.6rem', borderRadius: '8px', background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.7rem', color: '#1e40af', fontWeight: 600, textTransform: 'uppercase' }}>Excel Rows</div>
                      <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#1d4ed8' }}>{currentSheet.totalRows}</div>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Raw in sheet</div>
                    </div>
                    <div style={{ padding: '0.6rem', borderRadius: '8px', background: 'rgba(var(--primary-rgb), 0.1)', border: '1px solid rgba(var(--primary-rgb), 0.25)', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.7rem', color: '#15803d', fontWeight: 600, textTransform: 'uppercase' }}>Location Slots</div>
                      <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#16a34a' }}>{currentSheet.validSlots}</div>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Store slots (BG01)</div>
                    </div>
                    <div style={{ padding: '0.6rem', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.7rem', color: '#b45309', fontWeight: 600, textTransform: 'uppercase' }}>Categories</div>
                      <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#d97706' }}>{currentSheet.categoriesCount}</div>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>English & Khmer</div>
                    </div>
                    {/* Card 4: Duplication */}
                    <div
                      style={{
                        padding: '0.6rem',
                        borderRadius: '8px',
                        background:
                          (currentSheet.duplicatesCount || 0) > 0
                            ? 'rgba(239, 68, 68, 0.1)'
                            : 'rgba(16, 185, 129, 0.08)',
                        border:
                          (currentSheet.duplicatesCount || 0) > 0
                            ? '1px solid rgba(239, 68, 68, 0.35)'
                            : '1px solid rgba(16, 185, 129, 0.25)',
                        textAlign: 'center',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '0.7rem',
                          color: (currentSheet.duplicatesCount || 0) > 0 ? '#b91c1c' : '#059669',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                        }}
                      >
                        Duplication
                      </div>
                      <div
                        style={{
                          fontSize: '1.35rem',
                          fontWeight: 800,
                          color: (currentSheet.duplicatesCount || 0) > 0 ? '#dc2626' : '#16a34a',
                        }}
                      >
                        {currentSheet.duplicatesCount || 0}
                      </div>
                      <div
                        style={{
                          fontSize: '0.7rem',
                          color: (currentSheet.duplicatesCount || 0) > 0 ? '#b91c1c' : '#64748b',
                          fontWeight: (currentSheet.duplicatesCount || 0) > 0 ? 600 : 400,
                        }}
                      >
                        {(currentSheet.duplicatesCount || 0) > 0
                          ? `${currentSheet.duplicatesCount} duplicate rows`
                          : 'Zero duplicates'}
                      </div>
                    </div>
                  </div>

                  {/* Duplicates Breakdown Box showing exact Excel Row (raw) and duplicate code */}
                  {currentSheet.duplicates && currentSheet.duplicates.length > 0 ? (
                    <div
                      style={{
                        padding: '0.75rem 1rem',
                        borderRadius: '8px',
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1.5px solid rgba(239, 68, 68, 0.35)',
                        marginBottom: '0.85rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span style={{ fontSize: '1.15rem' }}>⚠️</span>
                          <strong style={{ color: '#ef4444', fontSize: '0.85rem' }}>
                            {currentSheet.duplicates.length} Duplicated Rows in Sheet:
                          </strong>
                        </div>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#ef4444', background: 'rgba(239, 68, 68, 0.15)', padding: '2px 8px', borderRadius: '4px' }}>
                          Auto-deduplicated (Only 1 registered)
                        </span>
                      </div>
                      <p style={{ fontSize: '0.76rem', color: 'var(--text-muted, #7f1d1d)', margin: '0 0 0.45rem 0' }}>
                        The location codes below appear more than once in the Excel spreadsheet. Review the exact Excel Row (raw) and duplicate code:
                      </p>
                      <div style={{ maxHeight: '160px', overflowY: 'auto', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '6px', background: 'var(--card-bg, #ffffff)' }}>
                        <table style={{ width: '100%', fontSize: '0.75rem', borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ background: 'rgba(239, 68, 68, 0.12)', textAlign: 'left', borderBottom: '1px solid rgba(239, 68, 68, 0.25)', color: '#ef4444' }}>
                              <th style={{ padding: '5px 8px' }}>#</th>
                              <th style={{ padding: '5px 8px' }}>Excel Row (Raw)</th>
                              <th style={{ padding: '5px 8px' }}>Duplicated Location Code</th>
                              <th style={{ padding: '5px 8px' }}>Duplicate Of</th>
                              <th style={{ padding: '5px 8px' }}>Category in Sheet</th>
                            </tr>
                          </thead>
                          <tbody>
                            {currentSheet.duplicates.map((dup, idx) => (
                              <tr key={idx} style={{ borderBottom: '1px solid var(--border-color, rgba(239, 68, 68, 0.15))' }}>
                                <td style={{ padding: '4px 8px', fontWeight: 700, color: '#ef4444' }}>{idx + 1}</td>
                                <td style={{ padding: '4px 8px', fontWeight: 700, color: '#ef4444' }}>
                                  Row {dup.excelRow}
                                </td>
                                <td style={{ padding: '4px 8px', fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--primary)' }}>
                                  {dup.code}
                                </td>
                                <td style={{ padding: '4px 8px', color: 'var(--text-muted)' }}>
                                  First seen at <strong style={{ color: 'var(--text-heading)' }}>Row {dup.firstSeenRow}</strong>
                                  {dup.firstSeenSheet && dup.firstSeenSheet !== dup.sheetName ? ` (${dup.firstSeenSheet})` : ''}
                                </td>
                                <td style={{ padding: '4px 8px', color: 'var(--text)' }}>
                                  {dup.categoryDesc || dup.categoryEn || '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        padding: '0.5rem 0.85rem',
                        borderRadius: '6px',
                        background: 'var(--primary-light)',
                        border: '1px solid var(--primary)',
                        marginBottom: '0.85rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        fontSize: '0.8rem',
                        color: 'var(--primary-dark)',
                      }}
                    >
                      <span>✅</span>
                      <span><strong>Zero Duplications:</strong> All {currentSheet.validSlots} location codes in this sheet are completely unique.</span>
                    </div>
                  )}

                  {/* Stock room toggle */}
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.6rem',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      background: 'var(--bg-subtle, #f8fafc)',
                      border: '1px solid var(--border)',
                      marginBottom: '0.85rem',
                      cursor: 'pointer',
                      fontSize: '0.82rem',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={includeStockRoom}
                      onChange={(e) => setIncludeStockRoom(e.target.checked)}
                      style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
                    />
                    <div>
                      <strong>Include Warehouse Reserve Storage Racks</strong>
                      <span className="muted" style={{ display: 'block', fontSize: '0.75rem' }}>
                        Adds 160 stock room refill slots (SR-01 to SR-08) for replenishment mapping.
                      </span>
                    </div>
                  </label>

                  {/* Sheet Preview Table */}
                  {currentSheet.sample && currentSheet.sample.length > 0 && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text)' }}>
                          Preview Data (first {currentSheet.sample.length} of {currentSheet.validSlots} slots):
                        </span>
                        <span className="muted" style={{ fontSize: '0.75rem' }}>
                          Sheet: {currentSheet.name === '__COMBINED__' ? 'Combined' : currentSheet.name}
                        </span>
                      </div>
                      <div style={{ maxHeight: '160px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '6px' }}>
                        <table style={{ width: '100%', fontSize: '0.75rem', borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ background: 'var(--bg-subtle, #f1f5f9)', textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                              <th style={{ padding: '5px 8px' }}>Location Code</th>
                              <th style={{ padding: '5px 8px' }}>Barcode</th>
                              <th style={{ padding: '5px 8px' }}>Category</th>
                              <th style={{ padding: '5px 8px' }}>Category (Khmer)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {currentSheet.sample.map((s, idx) => (
                              <tr key={idx} style={{ borderBottom: '1px solid var(--border-light, #f1f5f9)' }}>
                                <td style={{ padding: '4px 8px', fontFamily: 'monospace', fontWeight: 600, color: '#16a34a' }}>{s.code}</td>
                                <td style={{ padding: '4px 8px', fontFamily: 'monospace', color: '#475569' }}>{s.barcode || s.code}</td>
                                <td style={{ padding: '4px 8px', fontWeight: 600 }}>{s.categoryEn || s.categoryDesc}</td>
                                <td style={{ padding: '4px 8px', color: 'var(--text-muted)' }}>{s.categoryKm}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

            </div>

            <div className="modal-footer" style={{ gap: '0.5rem' }}>
              <button type="button" className="btn ghost" onClick={() => setShowImportModal(false)}>
                Cancel
              </button>
              {currentSheet && (
                <button
                  type="button"
                  className="btn primary"
                  disabled={importing}
                  onClick={() => {
                    try {
                      // Validate that we have items to import
                      if (!currentSheet.items || currentSheet.items.length === 0) {
                        setFileError('No valid location data found in the selected sheet. Please check the Excel file.');
                        return;
                      }

                      console.log('📋 Building planogram database from sheet:', currentSheet.name);
                      console.log('📊 Raw items count:', currentSheet.items.length);
                      console.log('📦 Include stock room:', includeStockRoom);

                      // Build the database from the sheet items
                      const dbToImport = buildPlanogramDB(currentSheet.items, { includeStockRoom });

                      // Validate the built database
                      if (!dbToImport) {
                        throw new Error('Failed to build planogram database from Excel data.');
                      }

                      console.log('✅ Database built successfully:', {
                        zones: dbToImport.zones?.length || 0,
                        blocks: dbToImport.blocks?.length || 0,
                        locationCodes: dbToImport.locationCodes?.length || 0,
                      });

                      // Start the import process
                      const sheetLabel = currentSheet.name === '__COMBINED__' ? 'Combined Aisles' : currentSheet.name;
                      applyImport(dbToImport, sheetLabel);
                    } catch (error) {
                      console.error('❌ Error preparing import:', error);
                      setFileError('Failed to prepare import: ' + error.message);
                      setImporting(false);
                    }
                  }}
                >
                  {importing ? (
                    <>
                      <span className="spinner" style={{ width: '14px', height: '14px', marginRight: '0.5rem' }} />
                      Importing...
                    </>
                  ) : (
                    <>
                      Confirm & Import {currentSheet.validSlots} Slots from "{currentSheet.name === '__COMBINED__' ? 'Combined Aisles' : currentSheet.name}"
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Location Slot Details Modal */}
      {selectedBlock && (
        <LocationDetailModal
          block={selectedBlock}
          db={db}
          act={act}
          onClose={() => setSelectedBlock(null)}
          onDelete={(blockId, code) => confirmDelete(code, (d) => deleteBlock(d, blockId))}
          onViewMore={(locCode) => {
            if (viewLocationProducts) {
              viewLocationProducts(locCode);
            }
          }}
          onSelectBlock={(b) => setSelectedBlock(b)}
        />
      )}
    </div>
  );
}
