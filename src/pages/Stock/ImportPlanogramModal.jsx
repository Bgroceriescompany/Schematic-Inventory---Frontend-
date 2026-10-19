import { readImportBuffer } from '../../utils/excelImport';
import React, { useState, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { useLanguage } from '../../../context/LanguageContext'
import { useTheme } from '../../../context/ThemeContext'
import { adminLocationCodeAPI, adminCategoryAPI } from '../../../api/api'
import { api as mappingApi } from '../../../mapping/api'
import {
  inspectPlanogramExcelWorkbook,
  buildPlanogramDB,
  parseLocationCode,
  toLocationArray,
} from '../../../utils/planogramData'
import { Modal, PrimaryButton, GhostButton } from './stockUI'

/**
 * ImportPlanogramModal
 *
 * Comprehensive Excel workbook importer for the Stock module:
 * - Planogram & Store Schematics (Zones, Aisles, Shelves, Slots, Visual Map)
 * - Location Codes for Main Store (BG01-...)
 * - Location Codes for Stock Room (SR-..., R1-...)
 * - Product / Merchandise Categories (Khmer & English)
 * - Refill Mappings between Main Store & Stock Room
 */
export const ImportPlanogramModal = ({
  open,
  onClose,
  defaultTarget = 'ALL', // 'ALL' | 'STORE' | 'STOCK_ROOM'
  onSuccess,
}) => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const navigate = useNavigate()
  const isKh = lang === 'kh' || lang === 'km'

  const fileInputRef = useRef(null)
  const [importTarget, setImportTarget] = useState(defaultTarget) // 'ALL' | 'STORE' | 'STOCK_ROOM'
  const [inspection, setInspection] = useState(null)
  const [selectedSheetName, setSelectedSheetName] = useState('')
  const [importing, setImporting] = useState(false)
  const [fileError, setFileError] = useState(null)
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, message: '' })
  const [importResult, setImportResult] = useState(null)

  // Reset state when modal opens or closes
  React.useEffect(() => {
    if (open) {
      setImportTarget(defaultTarget || 'ALL')
      setInspection(null)
      setSelectedSheetName('')
      setFileError(null)
      setImportResult(null)
      setImportProgress({ current: 0, total: 0, message: '' })
    }
  }, [open, defaultTarget])

  // Get currently selected sheet or combined data
  const currentSheet = useMemo(() => {
    if (!inspection) return null
    if (selectedSheetName === '__COMBINED__') {
      return inspection.combined || inspection.sheets[0]
    }
    return inspection.sheets.find((s) => s.name === selectedSheetName) || inspection.sheets[0]
  }, [inspection, selectedSheetName])

  // Filter items in current sheet according to active target scope
  const filteredItems = useMemo(() => {
    if (!currentSheet || !currentSheet.items) return []
    if (importTarget === 'ALL') return currentSheet.items
    if (importTarget === 'STORE') {
      return currentSheet.items.filter(
        (it) => it.area !== 'STOCK_ROOM' && !it.code.startsWith('SR-') && !/^R\d+[-_]/i.test(it.code)
      )
    }
    if (importTarget === 'STOCK_ROOM') {
      return currentSheet.items.filter(
        (it) => it.area === 'STOCK_ROOM' || it.code.startsWith('SR-') || /^R\d+[-_]/i.test(it.code)
      )
    }
    return currentSheet.items
  }, [currentSheet, importTarget])

  // Counts breakdown for current selection
  const counts = useMemo(() => {
    const items = filteredItems
    const storeCount = items.filter(
      (it) => it.area !== 'STOCK_ROOM' && !it.code.startsWith('SR-') && !/^R\d+[-_]/i.test(it.code)
    ).length
    const stockRoomCount = items.filter(
      (it) => it.area === 'STOCK_ROOM' || it.code.startsWith('SR-') || /^R\d+[-_]/i.test(it.code)
    ).length
    const categoriesCount = new Set(
      items.map((i) => i.categoryDesc || i.categoryEn).filter(Boolean)
    ).size
    return {
      total: items.length,
      store: storeCount,
      stockRoom: stockRoomCount,
      categories: categoriesCount,
    }
  }, [filteredItems])

  // Process uploaded Excel file
  const processExcelFile = async (file) => {
    if (!file) return
    setFileError(null)
    setImporting(true)
    setImportProgress({
      current: 0,
      total: 0,
      message: isKh ? 'កំពុងអានឯកសារ Excel...' : 'Reading Excel spreadsheet...',
    })

    try {
      const buffer = await readImportBuffer(file)
      const inspected = inspectPlanogramExcelWorkbook(buffer)

      if (!inspected.sheets || inspected.sheets.length === 0) {
        throw new Error(
          isKh
            ? 'រកមិនឃើញកូដទីតាំងត្រឹមត្រូវក្នុងឯកសារនេះទេ (ត្រូវផ្តើមដោយ BG01-, SR-, ឬ R#-)'
            : 'No valid location codes (starting with BG01-, SR-, or R#-) were found in this Excel file.'
        )
      }

      // Determine default sheet:
      // If workbook has multiple sheets, prefer combined layout or sheet with most slots
      let defaultSheet = inspected.combined ? { name: '__COMBINED__' } : inspected.sheets[0]
      if (importTarget === 'STOCK_ROOM') {
        const srSheet = inspected.sheets.find(
          (s) =>
            /stock|rack|reserve|ឃ្លាំង/i.test(s.name) ||
            s.items.some((it) => it.area === 'STOCK_ROOM')
        )
        if (srSheet) defaultSheet = srSheet
      } else if (!inspected.combined) {
        const sorted = [...inspected.sheets].sort(
          (a, b) => (b.validSlots || 0) - (a.validSlots || 0)
        )
        defaultSheet = sorted[0] || inspected.sheets[0]
      }

      setInspection({
        fileName: file.name,
        fileSize: (file.size / 1024).toFixed(1) + ' KB',
        sheets: inspected.sheets,
        combined: inspected.combined,
      })
      setSelectedSheetName(defaultSheet.name)
    } catch (err) {
      setFileError(
        isKh
          ? `បរាជ័យក្នុងការអានឯកសារ Excel: ${err.message}`
          : `Failed to parse Excel file: ${err.message}`
      )
      setInspection(null)
    } finally {
      setImporting(false)
    }
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      processExcelFile(file)
    }
    e.target.value = ''
  }

  // Execute full import into Stock & Planogram Database
  const handleConfirmImport = async () => {
    if (!filteredItems || filteredItems.length === 0) return
    setImporting(true)

    setImportProgress({
      current: 0,
      total: filteredItems.length,
      message: isKh
        ? `កំពុងរៀបចំ ${filteredItems.length} ទីតាំង...`
        : `Preparing ${filteredItems.length} locations...`,
    })

    try {
      const locationsToUpsert = []
      let storeImportCount = 0
      let stockRoomImportCount = 0

      for (let i = 0; i < filteredItems.length; i++) {
        const item = filteredItems[i]
        const cleanCode = (item.code || '').toUpperCase()
        const parsed = parseLocationCode(cleanCode)
        const isSR =
          item.area === 'STOCK_ROOM' ||
          cleanCode.startsWith('SR-') ||
          /^R\d+[-_]/i.test(cleanCode)

        if (isSR) {
          stockRoomImportCount++
          const codeParts = cleanCode.split('-')
          const rackVal =
            item.round || parsed?.round || (cleanCode.startsWith('R') ? codeParts[0] : 'R1')
          const levelVal =
            item.block ||
            parsed?.block ||
            (cleanCode.startsWith('R') && codeParts.length > 1 ? codeParts[1] : 'R1')
          const slotVal =
            item.cell ||
            parsed?.cell ||
            (cleanCode.startsWith('R') && codeParts.length > 2 ? codeParts[2] : 'S1')
          const linkedStore = item.linkedStoreLocation || ''

          locationsToUpsert.push({
            code: cleanCode,
            linkedStoreLocation: linkedStore,
            linkedStoreLocations: linkedStore
              ? linkedStore.split(',').map((s) => s.trim()).filter(Boolean)
              : [],
            area: 'STOCK_ROOM',
            remark: item.remark || '',
            active: true,
            status: 'ACTIVE',
            store: 'BG01',
            zone: 'SR-WAREHOUSE',
            zoneName: 'Stock Room',
            zoneNameKm: 'ឃ្លាំងស្តុក',
            aisle: rackVal,
            round: rackVal,
            side: (item.side || parsed?.side || 'L').toUpperCase(),
            bay: levelVal,
            block: levelVal,
            shelf: slotVal,
            cell: slotVal,
            position: item.position || parsed?.position || 'P01',
            barcode: item.barcode || cleanCode,
            categoryDesc: item.categoryDesc || 'Stock Room Reserve',
            categoryEn: item.categoryEn || 'Stock Room Reserve',
            categoryKm: item.categoryKm || 'ឃ្លាំងស្តុកបម្រុង',
          })
        } else {
          storeImportCount++
          locationsToUpsert.push({
            code: cleanCode,
            store: item.store || parsed?.store || 'BG01',
            zone: item.zone || parsed?.category || 'GRC',
            zoneName: item.zoneName || parsed?.zoneNameEn || 'General',
            zoneNameKm: item.zoneNameKm || parsed?.zoneNameKm || 'ទូទៅ',
            aisle: item.round || parsed?.round || 'A01',
            round: item.round || parsed?.round || 'A01',
            side: item.side || parsed?.side || 'L',
            bay: item.block || parsed?.block || 'B01',
            block: item.block || parsed?.block || 'B01',
            shelf: item.cell || parsed?.cell || 'S01',
            cell: item.cell || parsed?.cell || 'S01',
            position: item.position || parsed?.position || 'P01',
            categoryDesc: item.categoryDesc || '',
            categoryEn: item.categoryEn || item.categoryDesc || '',
            categoryKm: item.categoryKm || '',
            barcode: item.barcode || cleanCode,
            area: 'STORE',
            linkedStockRoom: item.stockRoomLocation || item.linkedStockRoom || '',
            stockRoomLocation: item.stockRoomLocation || item.linkedStockRoom || '',
            remark: item.remark || '',
            active: true,
            status: 'ACTIVE',
          })
        }
      }

      setImportProgress({
        current: Math.round(locationsToUpsert.length * 0.4),
        total: locationsToUpsert.length,
        message: isKh
          ? `កំពុងរក្សាទុកកូដទីតាំងទៅក្នុងម៉ូឌុលស្តុក (${locationsToUpsert.length} ទីតាំង)...`
          : `Saving location codes to Stock module (${locationsToUpsert.length} locations)...`,
      })

      // 1. Bulk Upsert into Stock Location Codes Collection
      await adminLocationCodeAPI.bulkCreate(locationsToUpsert)

      // 2. Synchronize Categories to Stocks -> Categories
      let categoriesSyncedCount = 0
      if (filteredItems.length > 0) {
        setImportProgress({
          current: Math.round(locationsToUpsert.length * 0.7),
          total: locationsToUpsert.length,
          message: isKh
            ? 'កំពុងធ្វើសមកាលកម្មប្រភេទផលិតផល (Categories)...'
            : 'Synchronizing product categories...',
        })
        const syncedCats = adminCategoryAPI.syncFromPlanogram(filteredItems)
        categoriesSyncedCount = Array.isArray(syncedCats) ? syncedCats.length : counts.categories
      }

      // 3. Build & Sync Complete Planogram & Schematics Database
      setImportProgress({
        current: Math.round(locationsToUpsert.length * 0.9),
        total: locationsToUpsert.length,
        message: isKh
          ? 'កំពុងបង្កើត និងសមកាលកម្មប្លង់ផែនទីធ្នើ (Planogram & Schematics)...'
          : 'Building and synchronizing Planogram & Schematics layout...',
      })

      let planogramDb = null
      try {
        planogramDb = buildPlanogramDB(filteredItems, {
          includeStockRoom: importTarget === 'ALL' || importTarget === 'STOCK_ROOM',
        })

        if (planogramDb) {
          // Read existing DB to intelligently merge if importing single area
          let mergedDb = planogramDb
          const raw =
            localStorage.getItem('store-mapping-db-v2') ||
            localStorage.getItem('store_mapping_db')

          if (raw) {
            try {
              const prev = JSON.parse(raw)
              const isStock = (x) => {
                if (!x) return false
                const a = (x.area || '').toUpperCase()
                if (a === 'STOCK_ROOM' || a === 'WAREHOUSE') return true
                if (a === 'STORE') return false
                const c = String(x.code || x.fullCode || x.locationCode || '').toUpperCase()
                return (
                  c.startsWith('SR-') ||
                  c === 'SR-WAREHOUSE' ||
                  /^R\d+[-_]/i.test(c) ||
                  /^R\d+$/i.test(c)
                )
              }
              const isStore = (x) => !isStock(x)

              if (importTarget === 'STORE') {
                // Preserve previous Stock Room records
                const prevStockZones = (prev.zones || []).filter(isStock)
                const prevStockZoneIds = new Set(prevStockZones.map((z) => z.id))
                const prevStockTables = (prev.tables || []).filter((t) =>
                  prevStockZoneIds.has(t.zoneId)
                )
                const prevStockTableIds = new Set(prevStockTables.map((t) => t.id))
                const prevStockFloors = (prev.floors || []).filter((f) =>
                  prevStockTableIds.has(f.tableId)
                )
                const prevStockFloorIds = new Set(prevStockFloors.map((f) => f.id))
                const prevStockBlocks = (prev.blocks || []).filter(
                  (b) => prevStockFloorIds.has(b.floorId) || isStock(b)
                )
                const prevStockBlockIds = new Set(prevStockBlocks.map((b) => b.id))
                const prevStockLocs = (prev.locationCodes || []).filter(isStock)
                const prevStockMappings = (prev.mappings || []).filter(
                  (m) =>
                    prevStockBlockIds.has(m.blockId) || prevStockBlockIds.has(m.stockBlockId)
                )

                mergedDb = {
                  ...planogramDb,
                  zones: [...(planogramDb.zones || []), ...prevStockZones],
                  tables: [...(planogramDb.tables || []), ...prevStockTables],
                  floors: [...(planogramDb.floors || []), ...prevStockFloors],
                  blocks: [...(planogramDb.blocks || []), ...prevStockBlocks],
                  locationCodes: [...(planogramDb.locationCodes || []), ...prevStockLocs],
                  mappings: [...(planogramDb.mappings || []), ...prevStockMappings],
                }
              } else if (importTarget === 'STOCK_ROOM') {
                // Preserve previous Store records
                const prevStoreZones = (prev.zones || []).filter(isStore)
                const prevStoreZoneIds = new Set(prevStoreZones.map((z) => z.id))
                const prevStoreTables = (prev.tables || []).filter((t) =>
                  prevStoreZoneIds.has(t.zoneId)
                )
                const prevStoreTableIds = new Set(prevStoreTables.map((t) => t.id))
                const prevStoreFloors = (prev.floors || []).filter((f) =>
                  prevStoreTableIds.has(f.tableId)
                )
                const prevStoreFloorIds = new Set(prevStoreFloors.map((f) => f.id))
                const prevStoreBlocks = (prev.blocks || []).filter(
                  (b) => prevStoreFloorIds.has(b.floorId) || isStore(b)
                )
                const prevStoreBlockIds = new Set(prevStoreBlocks.map((b) => b.id))
                const prevStoreLocs = (prev.locationCodes || []).filter(isStore)
                const prevStoreMappings = (prev.mappings || []).filter(
                  (m) =>
                    prevStoreBlockIds.has(m.blockId) || prevStoreBlockIds.has(m.storeBlockId)
                )

                mergedDb = {
                  ...planogramDb,
                  zones: [...prevStoreZones, ...(planogramDb.zones || [])],
                  tables: [...prevStoreTables, ...(planogramDb.tables || [])],
                  floors: [...prevStoreFloors, ...(planogramDb.floors || [])],
                  blocks: [...prevStoreBlocks, ...(planogramDb.blocks || [])],
                  locationCodes: [...prevStoreLocs, ...(planogramDb.locationCodes || [])],
                  mappings: [...prevStoreMappings, ...(planogramDb.mappings || [])],
                }
              }
            } catch (mergeErr) {
              console.warn('Error during planogram DB merge:', mergeErr)
            }
          }

          // Persist to localStorage keys
          localStorage.setItem('store-mapping-db-v2', JSON.stringify(mergedDb))
          localStorage.setItem('store_mapping_db', JSON.stringify(mergedDb))
          window.dispatchEvent(
            new CustomEvent('store_mapping_db_updated', { detail: mergedDb })
          )

          // Sync to backend mapping endpoint asynchronously
          try {
            mappingApi.importState(mergedDb).catch(() => null)
          } catch {}
        }
      } catch (planogramErr) {
        console.warn('Planogram DB generation warning:', planogramErr)
      }

      setImportProgress({
        current: locationsToUpsert.length,
        total: locationsToUpsert.length,
        message: isKh ? 'បញ្ចប់ការនាំចូល!' : 'Import finished!',
      })

      setImportResult({
        success: true,
        sheetName:
          currentSheet.name === '__COMBINED__' ? 'All Sheets Combined' : currentSheet.name,
        totalScanned: currentSheet.totalRows || filteredItems.length,
        imported: locationsToUpsert.length,
        storeImportCount,
        stockRoomImportCount,
        categoriesCount: categoriesCount || counts.categories,
        duplicatesFiltered: currentSheet.duplicatesCount || 0,
        zonesCount: planogramDb?.zones?.length || 0,
        blocksCount: planogramDb?.blocks?.length || locationsToUpsert.length,
      })

      if (onSuccess) {
        onSuccess({
          imported: locationsToUpsert.length,
          storeImportCount,
          stockRoomImportCount,
          categoriesCount: categoriesCount || counts.categories,
        })
      }
    } catch (err) {
      setImportResult({
        success: false,
        error: err.message || 'Import failed',
      })
    } finally {
      setImporting(false)
    }
  }

  // Template Download Utilities
  const downloadStoreTemplate = () => {
    const template = [
      {
        'Location Code': 'BG01-GRC-A01-L-BE01-S01-P01',
        Category: 'PET DRINK ភេសជ្ជៈដបជ័រ',
        'Stock Room Location': 'R1-G1-S1',
        Remark: 'Hero Product Display',
      },
      {
        'Location Code': 'BG01-GRC-A01-L-BE01-S02-P02',
        Category: 'PACKET DRINK ភេសជ្ជៈប្រអប់',
        'Stock Room Location': 'R1-G1-S2',
        Remark: '',
      },
      {
        'Location Code': 'BG01-GRC-A01-R-BE01-S01-P01',
        Category: 'Canned Foods អាហារកំប៉ុង',
        'Stock Room Location': 'R1-G2-S1',
        Remark: '',
      },
      {
        'Location Code': 'BG01-PRO-AW1-L-B01-S01-P01',
        Category: 'Special Promotion ការបញ្ចុះតម្លៃពិសេស',
        'Stock Room Location': 'R2-G1-S1',
        Remark: 'End Cap Promo Island',
      },
    ]
    const ws = XLSX.utils.json_to_sheet(template)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Main Store Locations')
    XLSX.writeFile(wb, 'B_Groceries_Main_Store_Planogram_Template.xlsx')
  }

  const downloadStockRoomTemplate = () => {
    const template = [
      { 'Location Code': 'R1-G1-S1', 'Linked Store Location': 'BG01-GRC-A01-L-BE01-S01-P01', Remark: 'Pallet Rack 1 Top' },
      { 'Location Code': 'R1-G1-S2', 'Linked Store Location': 'BG01-GRC-A01-L-BE01-S02-P02', Remark: 'Pallet Rack 1 Middle' },
      { 'Location Code': 'R1-G2-S1', 'Linked Store Location': 'BG01-GRC-A01-R-BE01-S01-P01', Remark: 'Pallet Rack 1 Reserve' },
      { 'Location Code': 'R2-G1-S1', 'Linked Store Location': 'BG01-PRO-AW1-L-B01-S01-P01', Remark: 'Reserve Warehouse Bay' },
    ]
    const ws = XLSX.utils.json_to_sheet(template)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Stock Room Locations')
    XLSX.writeFile(wb, 'Stock_Room_Locations_Template.xlsx')
  }

  const downloadAllInOneTemplate = () => {
    const wb = XLSX.utils.book_new()
    const storeRows = [
      { 'Location Code': 'BG01-GRC-A01-L-BE01-S01-P01', Category: 'PET DRINK ភេសជ្ជៈដបជ័រ', 'Stock Room Location': 'R1-G1-S1', Remark: 'Shelf Level 1' },
      { 'Location Code': 'BG01-GRC-A01-L-BE01-S02-P02', Category: 'PACKET DRINK ភេសជ្ជៈប្រអប់', 'Stock Room Location': 'R1-G1-S2', Remark: 'Shelf Level 2' },
      { 'Location Code': 'BG01-PRO-AW1-L-B01-S01-P01', Category: 'Special Promotion ការបញ្ចុះតម្លៃពិសេស', 'Stock Room Location': 'R2-G1-S1', Remark: 'Promo End Cap' },
    ]
    const stockRows = [
      { 'Location Code': 'R1-G1-S1', 'Linked Store Location': 'BG01-GRC-A01-L-BE01-S01-P01', Remark: 'Pallet Rack 1 Tier 1' },
      { 'Location Code': 'R1-G1-S2', 'Linked Store Location': 'BG01-GRC-A01-L-BE01-S02-P02', Remark: 'Pallet Rack 1 Tier 2' },
      { 'Location Code': 'R2-G1-S1', 'Linked Store Location': 'BG01-PRO-AW1-L-B01-S01-P01', Remark: 'Warehouse Reserve Rack' },
    ]
    const wsStore = XLSX.utils.json_to_sheet(storeRows)
    const wsStock = XLSX.utils.json_to_sheet(stockRows)
    XLSX.utils.book_append_sheet(wb, wsStore, 'Main Store Floor')
    XLSX.utils.book_append_sheet(wb, wsStock, 'Stock Room Warehouse')
    XLSX.writeFile(wb, 'B_Groceries_Complete_Planogram_Template.xlsx')
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!importing) onClose()
      }}
      title={
        isKh
          ? '📥 នាំចូល Planogram & កូដទីតាំងពី Excel'
          : '📥 Import Planogram, Schematics & Location Codes from Excel'
      }
      wide
    >
      <div className="space-y-4">
        {!importResult ? (
          <>
            {/* Top Scope Target Tabs */}
            <div
              className={`p-1.5 rounded-xl border flex items-center gap-1.5 ${
                isDark ? 'bg-slate-900/90 border-slate-700/60' : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => setImportTarget('ALL')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  importTarget === 'ALL'
                    ? 'bg-[#77BC1F] text-white shadow-md'
                    : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <span>🌟</span>
                <span>{isKh ? 'ទាំងអស់ (All-in-One)' : 'Everything (All-in-One)'}</span>
              </button>

              <button
                type="button"
                onClick={() => setImportTarget('STORE')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  importTarget === 'STORE'
                    ? 'bg-[#77BC1F] text-white shadow-md'
                    : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <span>🏬</span>
                <span>{isKh ? 'ទីតាំងហាងសំខាន់' : 'Main Store Only'}</span>
              </button>

              <button
                type="button"
                onClick={() => setImportTarget('STOCK_ROOM')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  importTarget === 'STOCK_ROOM'
                    ? 'bg-[#FF9900] text-white shadow-md'
                    : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <span>📦</span>
                <span>{isKh ? 'ទីតាំងឃ្លាំងស្តុក' : 'Stock Room Only'}</span>
              </button>
            </div>

            {/* Scope explanation banner */}
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
                isDark
                  ? 'bg-slate-900/60 border-slate-700/60 text-slate-300'
                  : 'bg-emerald-50/60 border-emerald-200 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">
                  {importTarget === 'ALL' ? '🌐' : importTarget === 'STOCK_ROOM' ? '📦' : '🏬'}
                </span>
                <div>
                  <p className="font-bold text-xs" style={{ color: importTarget === 'STOCK_ROOM' ? '#FF9900' : '#77BC1F' }}>
                    {importTarget === 'ALL'
                      ? isKh
                        ? 'នាំចូលទាំងអស់៖ ផែនទីធ្នើ Planogram, ហាងសំខាន់, ឃ្លាំងស្តុក និងប្រភេទ (Categories)'
                        : 'Import Everything: Store Schematics, Main Store Floor, Stock Room Warehouse & Categories'
                      : importTarget === 'STOCK_ROOM'
                      ? isKh
                        ? 'នាំចូលទីតាំងឃ្លាំងស្តុកបម្រុង (Warehouse / Reserve Racks)'
                        : 'Stock Room Reserve (Warehouse Racks, Levels & Refill Links)'
                      : isKh
                      ? 'នាំចូលជាន់ធ្នើហាងសំខាន់ (Main Store Floor & Shelf Slots)'
                      : 'Main Store Customer Display (Aisles, Bays, Shelf Slots & Categories)'}
                  </p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    {isKh
                      ? 'គាំទ្រឯកសារពហុសន្លឹក (B Groceries Planogram.xlsx, Stock_Room_Locations_Template.xlsx) និងបង្កើតប្លង់ផែនទីធ្នើដោយស្វ័យប្រវត្តិ។'
                      : 'Supports multi-sheet workbooks (B Groceries Planogram.xlsx, Stock_Room_Locations_Template.xlsx) with auto schematics generation.'}
                  </p>
                </div>
              </div>

              {/* Template download quick action */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={
                    importTarget === 'STOCK_ROOM'
                      ? downloadStockRoomTemplate
                      : importTarget === 'STORE'
                      ? downloadStoreTemplate
                      : downloadAllInOneTemplate
                  }
                  className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold border-slate-500/40 hover:bg-slate-500/10 transition inline-flex items-center gap-1"
                  title={isKh ? 'ទាញយកគំរូ Excel' : 'Download Sample Excel Template'}
                >
                  <span>📄</span>
                  <span>{isKh ? 'គំរូ Excel' : 'Template'}</span>
                </button>
              </div>
            </div>

            {/* Drag & Drop File Zone */}
            <div
              style={{
                border: '2px dashed var(--border-strong, #cbd5e1)',
                borderRadius: '12px',
                padding: inspection ? '0.75rem 1rem' : '1.75rem 1rem',
                textAlign: 'center',
                background: isDark ? 'rgba(30, 41, 59, 0.4)' : '#f8fafc',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                e.stopPropagation()
              }}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                const droppedFile = e.dataTransfer.files?.[0]
                if (droppedFile) {
                  processExcelFile(droppedFile)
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
                  <span style={{ fontSize: '2.2rem', display: 'block', marginBottom: '0.35rem' }}>
                    📊
                  </span>
                  <strong style={{ fontSize: '0.95rem' }}>
                    {isKh
                      ? 'ចុចដើម្បីជ្រើសរើសឯកសារ Excel ឬទាញទម្លាក់ទីនេះ'
                      : 'Click to choose Excel file or drag & drop here'}
                  </strong>
                  <p className="text-xs opacity-70 mt-1">
                    {isKh
                      ? 'គាំទ្រឯកសារ: B Groceries Planogram.xlsx, Stock_Room_Locations_Template.xlsx (.xlsx, .xls, .xlsm)'
                      : 'Supports: B Groceries Planogram.xlsx, Stock_Room_Locations_Template.xlsx (.xlsx, .xls, .xlsm)'}
                  </p>
                </>
              ) : (
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2.5 text-left">
                    <span className="text-2xl">📁</span>
                    <div>
                      <strong className="text-sm font-bold text-[#77BC1F]">{inspection.fileName}</strong>
                      <span className="text-xs opacity-75 block">
                        Size: {inspection.fileSize} • {inspection.sheets.length}{' '}
                        {isKh ? 'សន្លឹកបានរកឃើញ' : 'worksheets detected'}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-500/40 hover:bg-slate-500/10 transition">
                    🔄 {isKh ? 'ប្តូរឯកសារ' : 'Change File'}
                  </span>
                </div>
              )}
            </div>

            {importing && !inspection && (
              <div className="text-center py-4 text-xs font-semibold text-[#77BC1F] animate-pulse">
                <span className="spinner mr-2" />
                {importProgress.message || (isKh ? 'កំពុងអានឯកសារ Excel...' : 'Parsing spreadsheet...')}
              </div>
            )}

            {fileError && (
              <div className="p-3 rounded-xl border bg-red-950/30 border-red-500/40 text-red-300 text-xs flex items-center gap-2">
                <span>⚠️</span>
                <span>{fileError}</span>
              </div>
            )}

            {/* Sheet Selector & Inspection Breakdown */}
            {inspection && currentSheet && (
              <div
                className={`p-4 rounded-xl border space-y-3.5 ${
                  isDark ? 'bg-slate-900/50 border-slate-700/60' : 'bg-white border-slate-200 shadow-sm'
                }`}
              >
                <div>
                  <label className="block font-bold text-xs mb-1.5 text-slate-300">
                    📑 {isKh ? 'ជ្រើសរើសសន្លឹកដែលត្រូវនាំចូល (Select Sheet to Import):' : 'Select Sheet to Import:'}
                  </label>
                  <select
                    value={selectedSheetName}
                    onChange={(e) => setSelectedSheetName(e.target.value)}
                    className={`w-full p-2.5 rounded-lg border-2 text-xs font-bold transition cursor-pointer ${
                      isDark
                        ? 'bg-slate-950 border-[#77BC1F] text-white'
                        : 'bg-white border-[#77BC1F] text-slate-900'
                    }`}
                  >
                    {inspection.combined && (
                      <option value="__COMBINED__">
                        🌐 {isKh ? 'សន្លឹកទាំងអស់រួមបញ្ចូលគ្នា (All Sheets Combined)' : 'All Sheets Combined Layout'} —{' '}
                        {inspection.combined.validSlots} {isKh ? 'ទីតាំងសរុប' : 'total slots'} (
                        {inspection.combined.categoriesCount} {isKh ? 'ប្រភេទ' : 'categories'})
                      </option>
                    )}
                    {inspection.sheets.map((sh) => (
                      <option key={sh.name} value={sh.name}>
                        Sheet: "{sh.name}" — {sh.totalRows} {isKh ? 'ជួរ' : 'rows'} ({sh.validSlots}{' '}
                        {isKh ? 'កូដទីតាំង' : 'slots'}
                        {sh.duplicatesCount > 0 ? `, ⚠️ ${sh.duplicatesCount} ស្ទួន` : ''},{' '}
                        {sh.categoriesCount} {isKh ? 'ប្រភេទ' : 'categories'})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4 Stat Cards for current selection */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div
                    className={`p-3 rounded-xl border text-center ${
                      isDark ? 'bg-blue-950/20 border-blue-500/30' : 'bg-blue-50 border-blue-200'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-blue-500">
                      {isKh ? 'ជួរ Excel' : 'Excel Rows'}
                    </div>
                    <div className="text-xl font-extrabold font-mono mt-0.5 text-blue-400">
                      {currentSheet.totalRows}
                    </div>
                    <div className="text-[10px] opacity-70">{isKh ? 'ក្នុងសន្លឹកនេះ' : 'Raw in sheet'}</div>
                  </div>

                  <div
                    className={`p-3 rounded-xl border text-center ${
                      isDark ? 'bg-emerald-950/20 border-emerald-500/30' : 'bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                      {isKh ? 'ហាងសំខាន់' : 'Store Floor'}
                    </div>
                    <div className="text-xl font-extrabold font-mono mt-0.5 text-emerald-400">
                      {counts.store}
                    </div>
                    <div className="text-[10px] opacity-70">
                      {isKh ? 'ទីតាំងលើធ្នើ (BG01-)' : 'Shelf slots (BG01)'}
                    </div>
                  </div>

                  <div
                    className={`p-3 rounded-xl border text-center ${
                      isDark ? 'bg-amber-950/20 border-amber-500/30' : 'bg-amber-50 border-amber-200'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-500">
                      {isKh ? 'ឃ្លាំងស្តុក' : 'Stock Room'}
                    </div>
                    <div className="text-xl font-extrabold font-mono mt-0.5 text-amber-400">
                      {counts.stockRoom}
                    </div>
                    <div className="text-[10px] opacity-70">
                      {isKh ? 'ធ្នើឃ្លាំងបម្រុង' : 'Reserve racks / bays'}
                    </div>
                  </div>

                  <div
                    className={`p-3 rounded-xl border text-center ${
                      isDark ? 'bg-purple-950/20 border-purple-500/30' : 'bg-purple-50 border-purple-200'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-purple-500">
                      {isKh ? 'ប្រភេទ' : 'Categories'}
                    </div>
                    <div className="text-xl font-extrabold font-mono mt-0.5 text-purple-400">
                      {counts.categories}
                    </div>
                    <div className="text-[10px] opacity-70">{isKh ? 'អង់គ្លេស & ខ្មែរ' : 'English & Khmer'}</div>
                  </div>
                </div>

                {/* Duplicates Breakdown or Clean Confirmation */}
                {currentSheet.duplicates && currentSheet.duplicates.length > 0 ? (
                  <div
                    className={`p-3 rounded-xl border space-y-2 ${
                      isDark ? 'bg-red-950/20 border-red-500/30' : 'bg-red-50 border-red-200'
                    }`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-1.5 font-bold text-xs text-red-400">
                        <span>⚠️</span>
                        <span>
                          {currentSheet.duplicates.length}{' '}
                          {isKh ? 'ជួរដែលស្ទួនក្នុងសន្លឹកនេះ:' : 'Duplicated Rows Detected in Sheet:'}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/20 text-red-300">
                        {isKh ? 'ច្រោះស្វ័យប្រវត្ត (ចុះឈ្មោះតែ ១)' : 'Auto-deduplicated (Only 1 registered)'}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-80">
                      {isKh
                        ? 'កូដទីតាំងខាងក្រោមលេចឡើងច្រើនជាងម្តងក្នុងសន្លឹក Excel។ ប្រព័ន្ធនឹងរក្សាទុកតែ ១ គត់ដោយស្វ័យប្រវត្តិ៖'
                        : 'The location codes below appear more than once in this sheet. Only the first occurrence will be saved:'}
                    </p>
                    <div
                      className={`max-h-32 overflow-y-auto rounded-lg border text-xs ${
                        isDark ? 'bg-slate-950/80 border-slate-700/60' : 'bg-white border-slate-200'
                      }`}
                    >
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr
                            className={`border-b ${
                              isDark
                                ? 'bg-red-950/30 border-slate-700 text-red-300'
                                : 'bg-red-100 border-slate-200 text-red-700'
                            }`}
                          >
                            <th className="p-2">#</th>
                            <th className="p-2">Row</th>
                            <th className="p-2">{isKh ? 'កូដទីតាំងស្ទួន' : 'Duplicated Code'}</th>
                            <th className="p-2">{isKh ? 'ស្ទួនពីជួរ' : 'Duplicate Of'}</th>
                            <th className="p-2">{isKh ? 'ប្រភេទ' : 'Category'}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {currentSheet.duplicates.slice(0, 10).map((dup, idx) => (
                            <tr
                              key={idx}
                              className={`border-b last:border-0 ${
                                isDark ? 'border-slate-800' : 'border-slate-100'
                              }`}
                            >
                              <td className="p-2 font-bold text-red-400">{idx + 1}</td>
                              <td className="p-2 font-mono font-bold text-red-400">Row {dup.excelRow}</td>
                              <td className="p-2 font-mono font-bold text-emerald-400">{dup.code}</td>
                              <td className="p-2 opacity-75">Row {dup.firstSeenRow}</td>
                              <td className="p-2 truncate max-w-[150px]">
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
                    className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
                      isDark
                        ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    <span className="text-lg">✅</span>
                    <span>
                      <strong>{isKh ? 'គ្មានទិន្នន័យស្ទួនទេ:' : 'Zero Duplications:'}</strong>{' '}
                      {isKh
                        ? `រាល់កូដទីតាំងទាំង ${counts.total} ក្នុងសន្លឹកនេះគឺសុទ្ធតែជាកូដឯកជន និងមានសុពលភាព។`
                        : `All ${counts.total} location codes in this sheet are completely unique and valid.`}
                    </span>
                  </div>
                )}

                {/* Sample Preview Table */}
                {filteredItems && filteredItems.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-300">
                        {isKh
                          ? `ទិន្នន័យគំរូ (${Math.min(filteredItems.length, 6)} ជួរដំបូងនៃ ${filteredItems.length} ទីតាំង):`
                          : `Preview Data (first ${Math.min(filteredItems.length, 6)} of ${filteredItems.length} slots):`}
                      </span>
                      <span className="opacity-70 text-[11px]">
                        Sheet: {currentSheet.name === '__COMBINED__' ? 'Combined Aisles' : currentSheet.name}
                      </span>
                    </div>
                    <div
                      className={`max-h-40 overflow-y-auto rounded-lg border ${
                        isDark ? 'border-slate-700/60 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr
                            className={`border-b ${
                              isDark
                                ? 'border-slate-700 bg-slate-800/60 text-slate-300'
                                : 'border-slate-200 bg-slate-100 text-slate-700'
                            }`}
                          >
                            <th className="p-2">{isKh ? 'កូដទីតាំង' : 'Location Code'}</th>
                            <th className="p-2">{isKh ? 'តំបន់' : 'Area'}</th>
                            <th className="p-2">{isKh ? 'ប្រភេទ (EN)' : 'Category (EN)'}</th>
                            <th className="p-2">{isKh ? 'ប្រភេទ (KM)' : 'Category (KM)'}</th>
                            <th className="p-2">{isKh ? 'ភ្ជាប់ទីតាំង' : 'Linked Location'}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredItems.slice(0, 6).map((s, idx) => {
                            const isSR =
                              s.area === 'STOCK_ROOM' ||
                              s.code?.startsWith('SR-') ||
                              /^R\d+[-_]/i.test(s.code || '')
                            return (
                              <tr
                                key={idx}
                                className={`border-b last:border-0 ${
                                  isDark ? 'border-slate-800' : 'border-slate-100'
                                }`}
                              >
                                <td className="p-2 font-mono font-bold text-[#77BC1F]">{s.code}</td>
                                <td className="p-2">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      isSR
                                        ? 'bg-[#FF9900]/20 text-[#FF9900]'
                                        : 'bg-[#77BC1F]/20 text-[#77BC1F]'
                                    }`}
                                  >
                                    {isSR ? '📦 Stock Room' : '🏬 Store'}
                                  </span>
                                </td>
                                <td className="p-2 font-medium">{s.categoryEn || s.categoryDesc || '—'}</td>
                                <td className="p-2 opacity-75">{s.categoryKm || '—'}</td>
                                <td className="p-2 font-mono text-[11px] opacity-80">
                                  {s.linkedStoreLocation || s.stockRoomLocation || '—'}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Progress bar during import */}
                {importing && (
                  <div className="space-y-1.5 pt-2">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                        {importProgress.message || (isKh ? 'កំពុងរក្សាទុក...' : 'Saving to system...')}
                      </span>
                      <span className="font-mono text-[#77BC1F]">
                        {importProgress.total > 0
                          ? `${Math.round((importProgress.current / importProgress.total) * 100)}% (${
                              importProgress.current
                            }/${importProgress.total})`
                          : ''}
                      </span>
                    </div>
                    <div
                      className={`h-2.5 w-full overflow-hidden rounded-full ${
                        isDark ? 'bg-slate-800' : 'bg-slate-200'
                      }`}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width:
                            importProgress.total > 0
                              ? `${Math.min(
                                  100,
                                  Math.round((importProgress.current / importProgress.total) * 100)
                                )}%`
                              : '50%',
                          backgroundColor: '#77BC1F',
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Modal Footer Buttons */}
            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-700/60">
              <GhostButton onClick={onClose} disabled={importing}>
                {isKh ? 'បោះបង់' : 'Cancel'}
              </GhostButton>
              {currentSheet && (
                <PrimaryButton
                  onClick={handleConfirmImport}
                  disabled={importing || filteredItems.length === 0}
                >
                  {importing
                    ? isKh
                      ? 'កំពុងនាំចូល...'
                      : 'Importing...'
                    : isKh
                    ? `បញ្ជាក់ & នាំចូល ${filteredItems.length} ទីតាំងពី "${
                        currentSheet.name === '__COMBINED__' ? 'Combined Layout' : currentSheet.name
                      }"`
                    : `Confirm & Import ${filteredItems.length} Slots from "${
                        currentSheet.name === '__COMBINED__' ? 'Combined Layout' : currentSheet.name
                      }"`}
                </PrimaryButton>
              )}
            </div>
          </>
        ) : (
          /* Results Summary View */
          <div className="space-y-4">
            {importResult.success ? (
              <>
                <div
                  className={`p-4 rounded-xl border flex items-center gap-3 ${
                    isDark
                      ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  <span className="text-3xl">🎉</span>
                  <div>
                    <h4 className="font-bold text-sm">
                      {isKh
                        ? 'ការនាំចូល Planogram & កូដទីតាំងបានជោគជ័យ!'
                        : 'Planogram & Location Codes Imported Successfully!'}
                    </h4>
                    <p className="text-xs opacity-90 mt-0.5">
                      {isKh
                        ? `បាននាំចូល និងសមកាលកម្ម ${importResult.imported} ទីតាំង, ${importResult.categoriesCount} ប្រភេទ និងប្លង់ផែនទីធ្នើពីសន្លឹក "${importResult.sheetName}"!`
                        : `Successfully imported and synced ${importResult.imported} locations, ${importResult.categoriesCount} categories and complete store schematics from sheet "${importResult.sheetName}"!`}
                    </p>
                  </div>
                </div>

                {/* 4 Stat Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div
                    className={`p-3 rounded-xl border text-center ${
                      isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <span className="text-xs text-slate-400 font-semibold">
                      {isKh ? 'ទីតាំងសរុប' : 'Total Locations'}
                    </span>
                    <p className="text-2xl font-bold font-mono mt-0.5 text-[#77BC1F]">
                      {importResult.imported}
                    </p>
                  </div>

                  <div
                    className={`p-3 rounded-xl border text-center ${
                      isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <span className="text-xs text-slate-400 font-semibold">
                      🏬 {isKh ? 'ហាងសំខាន់' : 'Main Store'}
                    </span>
                    <p className="text-2xl font-bold font-mono mt-0.5 text-blue-400">
                      {importResult.storeImportCount}
                    </p>
                  </div>

                  <div
                    className={`p-3 rounded-xl border text-center ${
                      isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <span className="text-xs text-slate-400 font-semibold">
                      📦 {isKh ? 'ឃ្លាំងស្តុក' : 'Stock Room'}
                    </span>
                    <p className="text-2xl font-bold font-mono mt-0.5 text-[#FF9900]">
                      {importResult.stockRoomImportCount}
                    </p>
                  </div>

                  <div
                    className={`p-3 rounded-xl border text-center ${
                      isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <span className="text-xs text-slate-400 font-semibold">
                      🏷️ {isKh ? 'ប្រភេទ' : 'Categories'}
                    </span>
                    <p className="text-2xl font-bold font-mono mt-0.5 text-purple-400">
                      {importResult.categoriesCount}
                    </p>
                  </div>
                </div>

                {/* Schematics sync details */}
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                    isDark ? 'bg-slate-900/60 border-slate-700/60 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <p className="font-bold flex items-center gap-1.5 text-[#77BC1F]">
                    <span>🗺️</span>
                    <span>
                      {isKh
                        ? 'ប្លង់ផែនទីធ្នើ និង Schematics បានធ្វើសមកាលកម្មដោយជោគជ័យ'
                        : 'Store Planogram Schematics & Layout Synchronized'}
                    </span>
                  </p>
                  <p className="text-[11px] opacity-80 leading-relaxed">
                    {isKh
                      ? 'ប្រព័ន្ធបានបង្កើតតំបន់ (Zones), ផ្លូវដើរ (Aisles/Racks), ជាន់ធ្នើ (Shelves/Levels), និងទីតាំងធ្នើជាក់ស្តែង (Blocks) ដោយស្វ័យប្រវត្តិ។ អ្នកអាចមើលប្លង់ហាង ឬចាប់ផ្តើមការបំពេញស្តុកបានភ្លាមៗ។'
                      : 'The system has automatically structured Zones, Aisles/Racks, Shelves/Levels, and physical Blocks. You can view the floor layout or start refill replenishment immediately.'}
                  </p>
                </div>

                {/* Quick Navigation Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-700/60">
                  <div className="flex flex-wrap items-center gap-2">
                    <GhostButton
                      onClick={() => {
                        onClose()
                        navigate('/admin/products/location-codes/main-store')
                      }}
                    >
                      🏬 {isKh ? 'មើលហាងសំខាន់' : 'View Main Store'}
                    </GhostButton>

                    <GhostButton
                      onClick={() => {
                        onClose()
                        navigate('/admin/products/location-codes/stock-room')
                      }}
                    >
                      📦 {isKh ? 'មើលឃ្លាំងស្តុក' : 'View Stock Room'}
                    </GhostButton>

                    <GhostButton
                      onClick={() => {
                        onClose()
                        navigate('/admin/products/categories')
                      }}
                    >
                      🏷️ {isKh ? 'មើលប្រភេទ' : 'View Categories'}
                    </GhostButton>

                    <GhostButton
                      onClick={() => {
                        onClose()
                        navigate('/refill-mapping')
                      }}
                    >
                      🗺️ {isKh ? 'ផែនទីធ្នើ' : 'Store Floor Map'}
                    </GhostButton>
                  </div>

                  <PrimaryButton onClick={onClose}>
                    {isKh ? 'រួចរាល់' : 'Done'}
                  </PrimaryButton>
                </div>
              </>
            ) : (
              /* Failure state */
              <div
                className={`p-4 rounded-xl border space-y-3 ${
                  isDark
                    ? 'bg-red-950/30 border-red-500/40 text-red-200'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-3xl">⚠️</span>
                  <div>
                    <h4 className="font-bold text-sm">{isKh ? 'ការនាំចូលបរាជ័យ' : 'Import Failed'}</h4>
                    <p className="text-xs opacity-90">{importResult.error}</p>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-red-500/20">
                  <GhostButton onClick={() => setImportResult(null)}>
                    {isKh ? 'ព្យាយាមម្តងទៀត' : 'Try Again'}
                  </GhostButton>
                  <PrimaryButton onClick={onClose}>{isKh ? 'បិទ' : 'Close'}</PrimaryButton>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

export default ImportPlanogramModal
