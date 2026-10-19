import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../../context/LanguageContext'
import { useTheme } from '../../../context/ThemeContext'
import {
  adminProductAPI,
  adminProductGroupAPI,
  adminBrandAPI,
  adminCategoryAPI,
  adminUnitAPI,
  outletAPI,
  priceBookAPI,
} from '../../../api/api'
import { Barcode, getBarcodeSvgHtml } from '../../../utils/barcodeGenerator'
import copyIcon from '../../../assets/icon/3dicons-copy-dynamic-color.png'
import { GhostButton, Modal, ConfirmModal } from './stockUI'

const pName = (p) => (typeof p?.name === 'object' ? p.name?.en : p?.name) || `#${p?.id}`
const pNameKh = (p) => (typeof p?.name === 'object' ? p.name?.kh : p?.nameKh || p?.name_kh || p?.secondLanguage || '—')

const FALLBACK_OUTLETS = [
  { code: 'MAIN-OUTLET', description: 'MAIN-OUTLET (Warehouse Hyperstore)', name: 'MAIN-OUTLET' },
  { code: 'BKK1-BRANCH', description: 'BKK1 BRANCH (Boeng Keng Kang)', name: 'BKK1 BRANCH' },
  { code: 'TOUL-KORK-BRANCH', description: 'TOUL KORK BRANCH', name: 'TOUL KORK BRANCH' },
  { code: 'CHBAR-AMPOV-BRANCH', description: 'CHBAR AMPOV BRANCH', name: 'CHBAR AMPOV BRANCH' },
  { code: 'SEN-SOK-BRANCH', description: 'SEN SOK BRANCH', name: 'SEN SOK BRANCH' },
]

const FALLBACK_PRICEBOOKS = [
  { code: 'BASEPRICE', description: 'BASEPRICE (Standard Retail Price)', name: 'BASEPRICE' },
  { code: 'RETAIL-DEFAULT', description: 'RETAIL-DEFAULT', name: 'RETAIL-DEFAULT' },
  { code: 'MEMBER-PROMO', description: 'MEMBER-PROMO (Discount Book)', name: 'MEMBER-PROMO' },
  { code: 'VIP-WHOLESALE', description: 'VIP-WHOLESALE', name: 'VIP-WHOLESALE' },
]

export const PrintLabelSection = () => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const t = (en, kh) => (lang === 'en' ? en : kh)

  // Master Data (Live from Backend)
  const [catalogProducts, setCatalogProducts] = useState([])
  const [groups, setGroups] = useState([])
  const [brands, setBrands] = useState([])
  const [categories, setCategories] = useState([])
  const [units, setUnits] = useState([])
  const [outlets, setOutlets] = useState([])
  const [priceBooks, setPriceBooks] = useState([])

  // Configuration Panel States
  const [layout, setLayout] = useState('1col') // '1col' | '2col' | 'a4'
  const [printSize, setPrintSize] = useState('1.55x0.98')
  const [outlet, setOutlet] = useState('')
  const [priceBook, setPriceBook] = useState('BASEPRICE')
  const [selectedGroup, setSelectedGroup] = useState('')
  const [selectedBrand, setSelectedBrand] = useState('')
  const [printPriceBy, setPrintPriceBy] = useState('Product')
  const [forceOneCopy, setForceOneCopy] = useState(false)

  // Product Print Queue
  const [printQueue, setPrintQueue] = useState([])
  const [previewProductIdx, setPreviewProductIdx] = useState(0)

  // Add Product Modal State
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [searchModalQuery, setSearchModalQuery] = useState('')
  const [modalGroupFilter, setModalGroupFilter] = useState('')
  const [modalBrandFilter, setModalBrandFilter] = useState('')

  // Layout View Mode (table vs card grid)
  const [viewMode, setViewMode] = useState('table') // 'table' | 'grid'
  const [toast, setToast] = useState(null)
  const [confirmAction, setConfirmAction] = useState(null)

  const getGroupLabel = (g) => (lang === 'kh' && g?.nameKh) ? g.nameKh : (g?.description || g?.name || g?.code || '')
  const getGroupVal = (g) => g?.description || g?.name || g?.code || String(g?.id || '')
  const getBrandLabel = (b) => (lang === 'kh' && b?.nameKh) ? b.nameKh : (b?.description || b?.name || b?.code || '')
  const getBrandVal = (b) => b?.description || b?.name || b?.code || String(b?.id || '')

  useEffect(() => {
    Promise.all([
      adminProductAPI.getAll().catch(() => ({ data: [] })),
      adminProductGroupAPI.getAll().catch(() => ({ data: [] })),
      adminBrandAPI.getAll().catch(() => ({ data: [] })),
      adminCategoryAPI.getAll().catch(() => ({ data: [] })),
      adminUnitAPI.getAll().catch(() => ({ data: [] })),
      outletAPI.getAll({}).catch(() => ({ data: [] })),
      priceBookAPI.getAll({}).catch(() => ({ data: [] })),
    ]).then(([prodRes, grpRes, brRes, catRes, unitRes, outRes, pbRes]) => {
      const prods = Array.isArray(prodRes?.data) ? prodRes.data : []
      setCatalogProducts(prods)
      setGroups(Array.isArray(grpRes?.data) ? grpRes.data : [])
      setBrands(Array.isArray(brRes?.data) ? brRes.data : [])
      setCategories(Array.isArray(catRes?.data) ? catRes.data : [])
      setUnits(Array.isArray(unitRes?.data) ? unitRes.data : [])

      const outs = Array.isArray(outRes?.data) ? outRes.data : (Array.isArray(outRes) ? outRes : [])
      const activeOutlets = outs.filter((o) => o.active !== false)
      const finalOutlets = activeOutlets.length > 0 ? activeOutlets : (outs.length > 0 ? outs : FALLBACK_OUTLETS)
      setOutlets(finalOutlets)
      setOutlet((prev) => prev || finalOutlets[0]?.code || finalOutlets[0]?.description || finalOutlets[0]?.name || 'MAIN-OUTLET')

      const pbs = Array.isArray(pbRes?.data) ? pbRes.data : (Array.isArray(pbRes) ? pbRes : [])
      const activePbs = pbs.filter((pb) => pb.active !== false)
      const finalPbs = activePbs.length > 0 ? activePbs : (pbs.length > 0 ? pbs : FALLBACK_PRICEBOOKS)
      setPriceBooks(finalPbs)
      setPriceBook((prev) => prev || finalPbs[0]?.code || finalPbs[0]?.description || finalPbs[0]?.name || 'BASEPRICE')

      // Seed initial 3 items for demonstration
      if (prods.length > 0) {
        const seeded = prods.slice(0, 3).map((p) => ({
          ...p,
          copies: 1,
          country: p.country || p.origin || 'Cambodia',
        }))
        setPrintQueue(seeded)
        
        // Auto-select initial product's group and brand
        const first = seeded[0]
        if (first) {
          const rawG = first.productGroup || first.group || ''
          const grpList = Array.isArray(grpRes?.data) ? grpRes.data : []
          if (rawG) {
            const foundG = grpList.find((g) =>
              String(g.id) === rawG ||
              String(g.code || '').toLowerCase() === rawG.toLowerCase() ||
              String(g.description || '').toLowerCase() === rawG.toLowerCase() ||
              String(g.name || '').toLowerCase() === rawG.toLowerCase() ||
              String(g.nameKh || '').toLowerCase() === rawG.toLowerCase()
            )
            setSelectedGroup(foundG ? (foundG.description || foundG.code || foundG.id) : rawG)
          }
          const rawB = first.brand || ''
          const brList = Array.isArray(brRes?.data) ? brRes.data : []
          if (rawB) {
            const foundB = brList.find((b) =>
              String(b.id) === rawB ||
              String(b.code || '').toLowerCase() === rawB.toLowerCase() ||
              String(b.description || '').toLowerCase() === rawB.toLowerCase() ||
              String(b.name || '').toLowerCase() === rawB.toLowerCase() ||
              String(b.nameKh || '').toLowerCase() === rawB.toLowerCase()
            )
            setSelectedBrand(foundB ? (foundB.description || foundB.code || foundB.id) : rawB)
          }
        }
      }
    })
  }, [])

  // Dynamic Size Presets based on Layout
  const sizeOptions = useMemo(() => {
    if (layout === 'a4') {
      return [
        { id: '2.5x1.15', label: 'Print A4 Size 2.5 Inch x 1.15 Inch Image' },
        { id: '3.0x1.5', label: 'Print A4 Size 3.0 Inch x 1.5 Inch Image' },
        { id: '2.0x1.0', label: 'Print A4 Size 2.0 Inch x 1.0 Inch (30 per sheet)' },
      ]
    }
    return [
      { id: '1.55x0.98', label: 'Bar Code Size 1.55 Inch x 0.98 Inch' },
      { id: '2.0x1.0', label: 'Shelf Tag Size 2.0 Inch x 1.0 Inch' },
      { id: '2.25x1.25', label: 'Standard Label 2.25 Inch x 1.25 Inch' },
      { id: '4.0x2.0', label: 'Carton Tag 4.0 Inch x 2.0 Inch' },
    ]
  }, [layout])

  const handleLayoutChange = (newLayout) => {
    setLayout(newLayout)
    if (newLayout === 'a4') {
      setPrintSize('2.5x1.15')
    } else {
      setPrintSize('1.55x0.98')
    }
  }

  // Current product displayed in the live configuration preview
  const currentPreviewProduct = printQueue[previewProductIdx] || catalogProducts[0] || {
    code: 'P-10024',
    barCode: '8851234567890',
    name: { en: 'Organic Fresh Strawberries', kh: 'ផ្លែស្ត្រប៊ែរីសរីរាង្គស្រស់' },
    basePrice: 4.50,
    uom: 'Pack',
    country: 'Cambodia',
  }

  /* ---------- Handlers ---------- */
  const handleReset = () => {
    setPrintQueue([])
    setOutlet('MAIN-OUTLET')
    setPriceBook('BASEPRICE')
    setSelectedGroup('')
    setSelectedBrand('')
    setPrintPriceBy('Product')
    setForceOneCopy(false)
    setLayout('1col')
    setPrintSize('1.55x0.98')
    setToast({ tone: 'slate', message: t('Print label configuration and queue reset.', 'ការកំណត់ និងបញ្ជីបោះពុម្ពត្រូវបានកំណត់ឡើងវិញ។') })
  }

  const promptReset = () => {
    setConfirmAction({
      title: { en: 'Reset Print Label Configuration', kh: 'កំណត់ឡើងវិញការកំណត់បោះពុម្ព' },
      message: {
        en: 'Are you sure you want to reset all print settings and clear the product queue?',
        kh: 'តើអ្នកពិតជាចង់កំណត់ឡើងវិញនូវការកំណត់ទាំងអស់ និងសម្អាតបញ្ជីផលិតផលមែនទេ?',
      },
      confirmText: { en: 'Confirm Reset', kh: 'យល់ព្រមកំណត់ឡើងវិញ' },
      cancelText: { en: 'Cancel', kh: 'បោះបង់' },
      type: 'danger',
      onConfirm: handleReset,
    })
  }

  const promptRemoveQueueItem = (idx, prodName) => {
    setConfirmAction({
      title: { en: 'Remove Item from Print Queue', kh: 'ដកទំនិញចេញពីបញ្ជីបោះពុម្ព' },
      message: {
        en: `Are you sure you want to remove "${prodName || 'Product'}" from the print queue?`,
        kh: `តើអ្នកពិតជាចង់ដក "${prodName || 'ផលិតផល'}" ចេញពីបញ្ជីបោះពុម្ពមែនទេ?`,
      },
      confirmText: { en: 'Confirm Remove', kh: 'យល់ព្រមដកចេញ' },
      cancelText: { en: 'Cancel', kh: 'បោះបង់' },
      type: 'danger',
      onConfirm: () => removeQueueItem(idx),
    })
  }

  const handleRfidPrint = () => {
    if (printQueue.length === 0) {
      setToast({ tone: 'orange', message: t('Please add products to the print queue first.', 'សូមបន្ថែមផលិតផលទៅក្នុងបញ្ជីជាមុនសិន።') })
      return
    }
    setToast({
      tone: 'blue',
      message: t(
        `📡 RFID Encoding & Printing started for ${totalCopies} tags (EPC Gen2 / ISO 18000-6C).`,
        `📡 កំពុងចាប់ផ្តើមបោះពុម្ព និងសរសេរកូដ RFID ចំនួន ${totalCopies} ស្លាក។`
      ),
    })
  }

  const handleNativePrint = () => {
    if (printQueue.length === 0) {
      setToast({ tone: 'orange', message: t('Please add products to the print queue first.', 'សូមបន្ថែមផលិតផលទៅក្នុងបញ្ជីជាមុនសិន។') })
      return
    }

    const win = window.open('', '_blank', 'width=900,height=900')
    if (!win) return

    const labelItems = []
    printQueue.forEach((p) => {
      const copiesCount = forceOneCopy ? 1 : (Number(p.copies) || 1)
      for (let i = 0; i < copiesCount; i++) {
        labelItems.push(p)
      }
    })

    const isA4 = layout === 'a4'
    const is2Col = layout === '2col'

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <title>B'Groceries - Print Labels</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Kantumruy+Pro:wght@400;600;700&family=Montserrat:wght@500;700;900&display=swap');

            * { box-sizing: border-box; margin: 0; padding: 0; }

            body {
              font-family: 'Montserrat', 'Kantumruy Pro', sans-serif;
              background: #fff;
              color: #000;
              padding: 6mm;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }

            .grid-container {
              display: grid;
              grid-template-columns: ${isA4 ? 'repeat(3, 1fr)' : is2Col ? 'repeat(2, 1fr)' : '1fr'};
              gap: ${isA4 ? '3mm' : '4mm'};
            }

            .label-card {
              border: 2px solid #0f172a;
              border-radius: 3mm;
              padding: 3mm;
              background: #fff;
              page-break-inside: avoid;
              break-inside: avoid;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              min-height: ${isA4 ? '38mm' : '32mm'};
              box-shadow: 0 1px 2px rgba(0,0,0,0.1);
            }

            .label-header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              font-size: ${isA4 ? '8px' : '9px'};
              font-weight: 900;
              border-bottom: 2px solid #cbd5e1;
              padding-bottom: 2mm;
              margin-bottom: 2mm;
            }

            .code-underline {
              text-decoration: underline;
              font-family: monospace;
              letter-spacing: 0.5px;
              color: #0f172a;
            }

            .desc {
              font-size: ${isA4 ? '10px' : '11px'};
              font-weight: 800;
              line-height: 1.2;
              margin-bottom: 1mm;
              color: #0f172a;
              display: -webkit-box;
              -webkit-line-clamp: 2;
              -webkit-box-orient: vertical;
              overflow: hidden;
            }

            .desc-kh {
              font-size: ${isA4 ? '8.5px' : '9px'};
              color: #475569;
              font-family: 'Kantumruy Pro', sans-serif;
              font-weight: 600;
              line-height: 1.15;
            }

            .price-tag {
              font-size: ${isA4 ? '15px' : '16px'};
              font-weight: 900;
              color: #10b981;
              text-align: right;
              font-family: monospace;
            }

            .barcode-box {
              text-align: center;
              margin-top: auto;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              padding: 2mm 0;
              border-top: 2px dashed #cbd5e1;
              background: #ffffff;
            }

            .barcode-box svg {
              max-width: 100%;
              height: auto;
              display: block;
              margin: 0 auto;
            }

            .a4-body {
              display: flex;
              gap: 3mm;
              align-items: center;
              margin: 2mm 0;
            }

            .img-box {
              width: 16mm;
              height: 16mm;
              border: 2px dashed #cbd5e1;
              border-radius: 2mm;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 10px;
              color: #94a3b8;
              background: #f8fafc;
              flex-shrink: 0;
              overflow: hidden;
            }

            .img-box img {
              width: 100%;
              height: 100%;
              object-fit: cover;
              border-radius: 1mm;
            }

            .info-footer {
              display: flex;
              justify-content: space-between;
              align-items: center;
              font-size: 7.5px;
              color: #64748b;
              font-weight: 600;
              border-top: 1px solid #e2e8f0;
              padding-top: 1.5mm;
              margin-top: 1mm;
            }

            @page {
              size: A4;
              margin: 8mm;
            }

            @media print {
              body { padding: 0; }
              .grid-container { gap: ${isA4 ? '2mm' : '3mm'}; }
            }
          </style>
        </head>
        <body>
          <div class="grid-container">
            ${labelItems.map((p) => {
              const code = p.code || 'SKU-001'
              const barcode = p.barCode || p.barcode || '8850000000000'
              const desc = pName(p)
              const descKh = pNameKh(p)
              const price = Number(p.basePrice ?? p.price ?? 0).toFixed(2)
              const uom = p.uom || 'Unit'
              const country = p.country || 'Cambodia'

              if (isA4) {
                return `
                  <div class="label-card">
                    <div class="desc">${desc}</div>
                    <div class="a4-body">
                      <div class="img-box">${p.imageUrl ? `<img src="${p.imageUrl}" alt="Product"/>` : '🖼️'}</div>
                      <div style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center;">
                        ${getBarcodeSvgHtml(barcode, { width: 1.15, height: 26, displayValue: true, fontSize: 9, lineColor: '#000000', background: 'transparent' })}
                        <div style="font-size:7.5px; color:#64748b; margin-top:1.5mm; font-weight:700; font-family:monospace;">Code: ${code} · ${country}</div>
                      </div>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; border-top:2px dashed #cbd5e1; padding-top:2mm; margin-top:auto;">
                      <div style="flex:1;">
                        <div class="desc-kh">${descKh}</div>
                        <div style="font-size:7px; color:#94a3b8; margin-top:0.5mm; font-weight:600;">${uom}</div>
                      </div>
                      <span class="price-tag">$${price}</span>
                    </div>
                  </div>
                `
              }

              return `
                <div class="label-card">
                  <div class="label-header">
                    <span class="code-underline">${code}</span>
                    <span class="price-tag">$${price}</span>
                  </div>
                  <div style="margin-bottom:2mm;">
                    <div class="desc">${desc}</div>
                    <div class="desc-kh">${descKh}</div>
                  </div>
                  <div class="barcode-box">
                    ${getBarcodeSvgHtml(barcode, { width: 1.4, height: 34, displayValue: true, fontSize: 10, lineColor: '#000000', background: 'transparent' })}
                  </div>
                  <div class="info-footer">
                    <span>${uom}</span>
                    <span>${country}</span>
                  </div>
                </div>
              `
            }).join('')}
          </div>
          <script>
            window.onload = () => {
              setTimeout(() => {
                window.print();
              }, 500);
            };
          </script>
        </body>
      </html>
    `
    win.document.write(htmlContent)
    win.document.close()
  }

  const selectQueueItem = (idx, customList = null) => {
    const list = customList || printQueue
    setPreviewProductIdx(idx)
    const item = list[idx]
    if (!item) return

    // Sync Product Group
    const rawGrp = item.productGroup || item.group || ''
    if (rawGrp) {
      const pGrp = String(rawGrp).toLowerCase().trim()
      const foundG = groups.find((g) =>
        String(g.id) === pGrp ||
        String(g.code || '').toLowerCase().trim() === pGrp ||
        String(g.description || '').toLowerCase().trim() === pGrp ||
        String(g.name || '').toLowerCase().trim() === pGrp ||
        String(g.nameKh || '').toLowerCase().trim() === pGrp
      )
      setSelectedGroup(foundG ? getGroupVal(foundG) : rawGrp)
    } else {
      setSelectedGroup('')
    }

    // Sync Brand
    const rawBrand = item.brand || ''
    if (rawBrand) {
      const pBr = String(rawBrand).toLowerCase().trim()
      const foundB = brands.find((b) =>
        String(b.id) === pBr ||
        String(b.code || '').toLowerCase().trim() === pBr ||
        String(b.description || '').toLowerCase().trim() === pBr ||
        String(b.name || '').toLowerCase().trim() === pBr ||
        String(b.nameKh || '').toLowerCase().trim() === pBr
      )
      setSelectedBrand(foundB ? getBrandVal(foundB) : rawBrand)
    } else {
      setSelectedBrand('')
    }
  }

  const patchQueueItem = (idx, patch) => {
    setPrintQueue(printQueue.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
  }

  const removeQueueItem = (idx) => {
    const next = printQueue.filter((_, i) => i !== idx)
    setPrintQueue(next)
    if (next.length > 0) {
      const nextIdx = Math.min(previewProductIdx, next.length - 1)
      selectQueueItem(nextIdx, next)
    } else {
      setSelectedGroup('')
      setSelectedBrand('')
    }
  }

  const addProductToQueue = (p) => {
    const existingIdx = printQueue.findIndex((it) => String(it.id) === String(p.id))
    let nextQueue
    let targetIdx
    if (existingIdx >= 0) {
      nextQueue = printQueue.map((it, i) => (i === existingIdx ? { ...it, copies: (Number(it.copies) || 1) + 1 } : it))
      targetIdx = existingIdx
    } else {
      const newItem = {
        ...p,
        copies: 1,
        country: p.country || p.origin || 'Cambodia',
      }
      nextQueue = [...printQueue, newItem]
      targetIdx = nextQueue.length - 1
    }
    setPrintQueue(nextQueue)
    selectQueueItem(targetIdx, nextQueue)
    setToast({ tone: 'green', message: t(`✓ Added ${pName(p)} to print queue`, `✓ បានបន្ថែម ${pName(p)} ទៅក្នុងបញ្ជីបោះពុម្ព`) })
  }

  const matchGroup = (p, gVal) => {
    if (!gVal) return true
    const gLower = gVal.toLowerCase()
    const pGroup = String(p.productGroup || p.group || '').toLowerCase()
    return pGroup === gLower || pGroup.includes(gLower)
  }

  const matchBrand = (p, bVal) => {
    if (!bVal) return true
    const bLower = bVal.toLowerCase()
    const pBrand = String(p.brand || '').toLowerCase()
    return pBrand === bLower || pBrand.includes(bLower)
  }

  const matchingGroupBrandProducts = useMemo(() => {
    if (!selectedGroup && !selectedBrand) return []
    return catalogProducts.filter((p) => matchGroup(p, selectedGroup) && matchBrand(p, selectedBrand))
  }, [catalogProducts, selectedGroup, selectedBrand])

  const addAllMatchingToQueue = () => {
    if (matchingGroupBrandProducts.length === 0) return
    const nextQueue = [...printQueue]
    matchingGroupBrandProducts.forEach((p) => {
      const existing = nextQueue.find((it) => String(it.id) === String(p.id))
      if (existing) {
        existing.copies = (Number(existing.copies) || 1) + 1
      } else {
        nextQueue.push({
          ...p,
          copies: 1,
          country: p.country || p.origin || 'Cambodia',
        })
      }
    })
    setPrintQueue(nextQueue)
    setToast({
      tone: 'green',
      message: t(
        `✓ Added ${matchingGroupBrandProducts.length} matching products to print queue.`,
        `✓ បានបន្ថែម ${matchingGroupBrandProducts.length} ផលិតផលត្រូវគ្នាក្នុងបញ្ជីបោះពុម្ព។`
      ),
    })
  }

  // Summary Metrics
  const totalItems = printQueue.length
  const totalCopies = printQueue.reduce((sum, it) => sum + (forceOneCopy ? 1 : (Number(it.copies) || 1)), 0)
  const totalQueueValue = printQueue.reduce((sum, it) => sum + (Number(it.basePrice ?? it.price ?? 0) * (forceOneCopy ? 1 : (Number(it.copies) || 1))), 0)

  // Filtered Catalog for Add Modal
  const modalFilteredProducts = useMemo(() => {
    const q = searchModalQuery.trim().toLowerCase()
    return catalogProducts.filter((p) => {
      const matchesQ = !q || (
        String(p.code || '').toLowerCase().includes(q) ||
        String(p.barCode || p.barcode || '').toLowerCase().includes(q) ||
        String(pName(p)).toLowerCase().includes(q) ||
        String(pNameKh(p)).toLowerCase().includes(q)
      )
      const matchesG = matchGroup(p, modalGroupFilter)
      const matchesB = matchBrand(p, modalBrandFilter)
      return matchesQ && matchesG && matchesB
    })
  }, [catalogProducts, searchModalQuery, modalGroupFilter, modalBrandFilter])

  return (
    <div className="space-y-6">

      {/* =========================================================================
         1. HEADER / BREADCRUMB
         ========================================================================= */}
      {/* =========================================================================
         1. HEADER / BREADCRUMB
         ========================================================================= */}
      <div className={`flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b pb-5 ${
        isDark ? 'border-slate-800' : 'border-slate-200'
      }`}>
        <div>
          {/* Breadcrumb */}
          <nav className={`mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${
            isDark ? 'text-slate-400' : 'text-slate-500'
          }`}>
            <Link to="/admin/products" className={`transition hover:text-[#77BC1F] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {t('Stocks', 'ស្តុក')}
            </Link>
            <span className={isDark ? 'text-slate-600' : 'text-slate-300'}>/</span>
            <span className="text-[#77BC1F]">{t('Print Label', 'បោះពុម្ពស្លាក')}</span>
          </nav>

          <h1 className={`text-2xl font-black md:text-3xl flex items-center gap-3 ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}>
            <span className="flex h-11 w-11 p-2 items-center justify-center rounded-xl bg-[#77BC1F]/15 ring-1 ring-[#77BC1F]/30">
              <img src={copyIcon} alt="" className="h-7 w-7 object-contain drop-shadow" />
            </span>
            {t('Print Label', 'បោះពុម្ពស្លាក')}
          </h1>
          <p className={`mt-1 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {t('Add, view and edit your Print Label in one place', 'បន្ថែម មើល និងកែសម្រួលស្លាកបោះពុម្ពរបស់អ្នកនៅកន្លែងតែមួយ')}
          </p>
        </div>

        {/* Top-Right Action Buttons: Reset | RFID Print | Preview */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Reset (gray / outline) */}
          <GhostButton onClick={promptReset}>
            🔄 {t('Reset', 'កំណត់ឡើងវិញ')}
          </GhostButton>

          {/* RFID Print (Navy outline / neutral) */}
          <button
            type="button"
            onClick={handleRfidPrint}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition active:translate-y-0 ${
              isDark
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-sm'
            }`}
          >
            📡 {t('RFID Print', 'បោះពុម្ព RFID')}
          </button>

          {/* Preview & Print (Primary Brand Green) */}
          <button
            type="button"
            onClick={handleNativePrint}
            className="inline-flex items-center gap-2 rounded-xl bg-[#77BC1F] px-5 py-2.5 text-xs font-black text-white shadow-lg shadow-[#77BC1F]/30 transition hover:bg-[#68a71b] hover:-translate-y-0.5 active:translate-y-0"
          >
            👁️ {t('Preview & Print', 'មើលគំរូ & បោះពុម្ព')}
          </button>
        </div>
      </div>

      {/* Toast Alert */}
      {toast && (
        <div className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold ${
          toast.tone === 'green' ? 'border-[#77BC1F]/40 bg-[#77BC1F]/10 text-[#77BC1F]' :
          toast.tone === 'blue' ? 'border-sky-500/40 bg-sky-500/10 text-sky-400' :
          toast.tone === 'orange' ? 'border-[#FF9900]/40 bg-[#FF9900]/10 text-[#FF9900]' :
          isDark ? 'border-slate-700 bg-slate-800/80 text-slate-300' : 'border-slate-200 bg-white text-slate-700'
        }`}>
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="text-xs opacity-70 hover:opacity-100">✕</button>
        </div>
      )}

      {/* =========================================================================
         2. PRINT LABEL CONFIGURATION PANEL (Card divided into left & right)
         ========================================================================= */}
      <section className={`rounded-3xl border shadow-sm overflow-hidden ${
        isDark ? 'border-slate-800 bg-[#162232]' : 'border-slate-200 bg-white'
      }`}>
        <div className={`grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x ${
          isDark ? 'divide-slate-800' : 'divide-slate-200'
        }`}>

          {/* LEFT SIDE: Print Label (Layout, Size & Live Label Preview) */}
          <div className={`lg:col-span-5 p-6 sm:p-7 space-y-5 ${
            isDark ? 'bg-[#121c29]/50' : 'bg-slate-50/70'
          }`}>
            <div>
              <h2 className={`text-base font-black flex items-center gap-2 ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}>
                <span className="h-2.5 w-2.5 rounded-full bg-[#77BC1F]"></span>
                {t('Print Label', 'បោះពុម្ពស្លាក')}
              </h2>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {t('Input print label information', 'បញ្ចូលព័ត៌មានស្លាកបោះពុម្ព')}
              </p>
            </div>

            {/* Radio Button Group: 1 Column / 2 Column / A4 */}
            <div className="space-y-2">
              <label className={`text-xs font-bold uppercase tracking-wider ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}>
                {t('Print Layout', 'ទម្រង់ប្លង់បោះពុម្ព')}
              </label>
              <div className={`flex flex-wrap items-center gap-2 rounded-2xl border p-1.5 ${
                isDark ? 'border-slate-800 bg-slate-950/80' : 'border-slate-200 bg-white'
              }`}>
                {[
                  { key: '1col', label: '1 Column' },
                  { key: '2col', label: '2 Column' },
                  { key: 'a4', label: 'A4' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleLayoutChange(opt.key)}
                    className={`flex-1 rounded-xl py-2 px-3 text-xs font-extrabold transition text-center ${
                      layout === opt.key
                        ? 'bg-[#77BC1F] text-white shadow-md shadow-[#77BC1F]/30'
                        : isDark
                          ? 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Print Size Dropdown */}
            <div className="space-y-1.5">
              <label className={`text-xs font-bold uppercase tracking-wider ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}>
                {t('Print Size', 'ទំហំស្លាក')}
              </label>
              <select
                value={printSize}
                onChange={(e) => setPrintSize(e.target.value)}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-bold outline-none transition focus:border-[#77BC1F] focus:ring-2 focus:ring-[#77BC1F]/20 ${
                  isDark
                    ? 'border-slate-700 bg-slate-950 text-white'
                    : 'border-slate-200 bg-white text-slate-900'
                }`}
              >
                {layout !== 'a4' ? (
                  <>
                    <option value="1.55x0.98">Bar Code Size 1.55 Inch x 0.98 Inch (40 × 30 mm)</option>
                    <option value="2.00x1.00">Bar Code Size 2.00 Inch x 1.00 Inch (50 × 25 mm)</option>
                    <option value="2.25x1.25">Bar Code Size 2.25 Inch x 1.25 Inch (58 × 40 mm)</option>
                    <option value="3.00x2.00">Bar Code Size 3.00 Inch x 2.00 Inch (80 × 50 mm)</option>
                  </>
                ) : (
                  <>
                    <option value="a4-2.5x1.15">Print A4 Size 2.5 Inch x 1.15 Inch Image (24 Labels/Page)</option>
                    <option value="a4-3.0x1.50">Print A4 Size 3.0 Inch x 1.50 Inch Image (18 Labels/Page)</option>
                    <option value="a4-4.0x2.00">Print A4 Size 4.0 Inch x 2.00 Inch Image (10 Labels/Page)</option>
                  </>
                )}
              </select>
            </div>

            {/* Live Label Preview Box */}
            <div className="space-y-2 pt-2">
              <div className={`flex items-center justify-between text-xs ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}>
                <span className="font-bold uppercase tracking-wider">{t('Live Label Preview', 'ការមើលគំរូជាក់ស្តែង')}</span>
                <span className="text-[11px] text-[#77BC1F] font-mono font-bold">[{layout.toUpperCase()} - {printSize}]</span>
              </div>

              {/* Printable Label Box (Thermal sticker canvas remains white for barcode scanners) */}
              <div className={`rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center min-h-[240px] ${
                isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-300 bg-slate-100'
              }`}>
                {layout !== 'a4' ? (
                  /* 1/2 Column Printable Box */
                  <div className="w-full max-w-[300px] rounded-xl border-2 border-slate-300 bg-white p-4 text-slate-900 shadow-xl space-y-2.5">
                    {/* Header: Product code underlined + Right Price */}
                    <div className="flex items-center justify-between border-b-2 border-slate-300 pb-2">
                      <span className="font-mono text-xs font-black underline text-slate-900 tracking-wider">
                        {currentPreviewProduct.code || 'P-10024'}
                      </span>
                      <span className="font-mono text-base font-black text-emerald-600">
                        ${Number(currentPreviewProduct.basePrice ?? currentPreviewProduct.price ?? 0).toFixed(2)}
                      </span>
                    </div>

                    {/* Product Description */}
                    <div className="space-y-1">
                      <h4 className="font-black text-sm text-slate-900 leading-tight line-clamp-2">
                        {pName(currentPreviewProduct)}
                      </h4>
                      <p className="text-xs font-semibold text-slate-600 leading-tight line-clamp-1" style={{ fontFamily: "'Kantumruy Pro', sans-serif" }}>
                        {pNameKh(currentPreviewProduct)}
                      </p>
                    </div>

                    {/* Barcode graphic and number below */}
                    <div className="text-center pt-2 border-t-2 border-dashed border-slate-300 flex flex-col items-center justify-center">
                      <div className="bg-white p-2 rounded-lg w-full flex items-center justify-center" style={{ minHeight: '50px' }}>
                        <Barcode
                          value={currentPreviewProduct.barCode || currentPreviewProduct.barcode || currentPreviewProduct.code || '8851234567890'}
                          width={1.5}
                          height={36}
                          displayValue={true}
                          fontSize={11}
                          lineColor="#000000"
                          background="transparent"
                        />
                      </div>
                    </div>

                    {/* Additional Info Footer */}
                    <div className="flex items-center justify-between text-xs border-t border-slate-200 pt-2">
                      <span className="text-slate-500 font-semibold">
                        {currentPreviewProduct.uom || 'Pack'}
                      </span>
                      <span className="text-slate-500 font-semibold">
                        {currentPreviewProduct.country || 'Cambodia'}
                      </span>
                    </div>
                  </div>
                ) : (
                  /* A4 Layout Printable Box */
                  <div className="w-full max-w-[340px] rounded-xl border-2 border-slate-300 bg-white p-4 text-slate-900 shadow-xl space-y-3">
                    {/* Heading Description */}
                    <div className="border-b-2 border-slate-300 pb-2">
                      <h4 className="font-black text-sm text-slate-900 leading-tight line-clamp-2">
                        {pName(currentPreviewProduct)}
                      </h4>
                    </div>

                    {/* Image box on left + Barcode & code on right */}
                    <div className="flex items-center gap-4">
                      <div className="h-16 w-16 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs font-bold text-slate-500 flex-shrink-0 overflow-hidden">
                        {currentPreviewProduct.imageUrl ? (
                          <img src={currentPreviewProduct.imageUrl} alt="" className="h-full w-full rounded-lg object-cover" />
                        ) : (
                          <span className="text-2xl">🖼️</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col items-center justify-center">
                        <div className="w-full flex items-center justify-center bg-white p-1" style={{ minHeight: '40px' }}>
                          <Barcode
                            value={currentPreviewProduct.barCode || currentPreviewProduct.barcode || currentPreviewProduct.code || '8851234567890'}
                            width={1.2}
                            height={28}
                            displayValue={true}
                            fontSize={10}
                            lineColor="#000000"
                            background="transparent"
                          />
                        </div>
                        <div className="font-mono text-[10px] text-slate-600 mt-1 font-bold">
                          Code: {currentPreviewProduct.code || 'P-10024'}
                        </div>
                      </div>
                    </div>

                    {/* Small Khmer label, quantity/unit, and price below */}
                    <div className="flex items-end justify-between border-t-2 border-dashed border-slate-300 pt-2.5 gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-700 truncate" style={{ fontFamily: "'Kantumruy Pro', sans-serif" }}>
                          {pNameKh(currentPreviewProduct)}
                        </p>
                        <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                          {currentPreviewProduct.uom || 'Pack'} · {currentPreviewProduct.country || 'Cambodia'}
                        </p>
                      </div>

                      <div className="font-mono text-lg font-black text-emerald-600 flex-shrink-0">
                        ${Number(currentPreviewProduct.basePrice ?? currentPreviewProduct.price ?? 0).toFixed(2)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT SIDE: Two-column Form Grid & Filter Controls */}
          <div className={`lg:col-span-7 p-6 sm:p-7 space-y-5 flex flex-col justify-between ${
            isDark ? 'bg-[#162232]' : 'bg-white'
          }`}>
            <div className="space-y-5">
              <div>
                <h3 className={`text-sm font-extrabold uppercase tracking-wide ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}>
                  {t('Target Outlet & Price Configuration', 'ការកំណត់សាខា និងតម្លៃ')}
                </h3>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {t('Select price book, outlet inventory source and filter criteria.', 'ជ្រើសរើសសៀវភៅតម្លៃ សាខា និងលក្ខខណ្ឌច្រោះ។')}
                </p>
              </div>

              {/* Two-Column Form Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {/* Outlet (Required) */}
                <div className="space-y-1.5">
                  <label className={`text-xs font-bold uppercase tracking-wider flex items-center justify-between ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}>
                    <span>{t('Outlet', 'សាខា')} <span className="text-[#FF9900]">*</span></span>
                    {outlets.length > 0 && <span className="text-[10px] text-[#77BC1F] font-mono">({outlets.length} live)</span>}
                  </label>
                  <select
                    value={outlet}
                    onChange={(e) => setOutlet(e.target.value)}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-bold outline-none transition focus:border-[#77BC1F] ${
                      isDark
                        ? 'border-slate-700 bg-slate-950 text-white'
                        : 'border-slate-200 bg-white text-slate-900'
                    }`}
                  >
                    {outlets.map((o) => {
                      const val = o.code || o.description || o.name || String(o.id)
                      const label = o.code ? `${o.code} - ${o.description || o.name || ''}` : (o.description || o.name || val)
                      return (
                        <option key={o.id || val} value={val}>
                          {label}
                        </option>
                      )
                    })}
                  </select>
                </div>

                {/* Price Book (Required) */}
                <div className="space-y-1.5">
                  <label className={`text-xs font-bold uppercase tracking-wider flex items-center justify-between ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}>
                    <span>{t('Price Book', 'សៀវភៅតម្លៃ')} <span className="text-[#FF9900]">*</span></span>
                    {priceBooks.length > 0 && <span className="text-[10px] text-[#77BC1F] font-mono">({priceBooks.length} live)</span>}
                  </label>
                  <select
                    value={priceBook}
                    onChange={(e) => setPriceBook(e.target.value)}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-bold outline-none transition focus:border-[#77BC1F] ${
                      isDark
                        ? 'border-slate-700 bg-slate-950 text-white'
                        : 'border-slate-200 bg-white text-slate-900'
                    }`}
                  >
                    {priceBooks.map((pb) => {
                      const val = pb.code || pb.description || pb.name || String(pb.id)
                      const label = pb.code ? `${pb.code} (${pb.description || pb.name || ''})` : (pb.description || pb.name || val)
                      return (
                        <option key={pb.id || val} value={val}>
                          {label}
                        </option>
                      )
                    })}
                  </select>
                </div>

                {/* Product Group */}
                <div className="space-y-1.5">
                  <label className={`text-xs font-bold uppercase tracking-wider flex items-center justify-between ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}>
                    <span>{t('Product Group', 'ក្រុមផលិតផល')}</span>
                    {groups.length > 0 && <span className="text-[10px] text-[#77BC1F] font-mono">({groups.length} live)</span>}
                  </label>
                  <select
                    value={selectedGroup}
                    onChange={(e) => setSelectedGroup(e.target.value)}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-bold outline-none transition focus:border-[#77BC1F] ${
                      isDark
                        ? 'border-slate-700 bg-slate-950 text-white'
                        : 'border-slate-200 bg-white text-slate-900'
                    }`}
                  >
                    <option value="">{t('All Groups', 'គ្រប់ក្រុមផលិតផល')}</option>
                    {groups.map((g) => {
                      const label = getGroupLabel(g)
                      const val = getGroupVal(g)
                      return (
                        <option key={g.id || g.code || val} value={val}>
                          {label}
                        </option>
                      )
                    })}
                  </select>
                </div>

                {/* Brand */}
                <div className="space-y-1.5">
                  <label className={`text-xs font-bold uppercase tracking-wider flex items-center justify-between ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}>
                    <span>{t('Brand', 'ម៉ាកយីហោ')}</span>
                    {brands.length > 0 && <span className="text-[10px] text-[#77BC1F] font-mono">({brands.length} live)</span>}
                  </label>
                  <select
                    value={selectedBrand}
                    onChange={(e) => setSelectedBrand(e.target.value)}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-bold outline-none transition focus:border-[#77BC1F] ${
                      isDark
                        ? 'border-slate-700 bg-slate-950 text-white'
                        : 'border-slate-200 bg-white text-slate-900'
                    }`}
                  >
                    <option value="">{t('All Brands', 'គ្រប់ម៉ាក')}</option>
                    {brands.map((b) => {
                      const label = getBrandLabel(b)
                      const val = getBrandVal(b)
                      return (
                        <option key={b.id || b.code || val} value={val}>
                          {label}
                        </option>
                      )
                    })}
                  </select>
                </div>

                {/* Quick Matching Products Banner when Group or Brand is chosen */}
                {(selectedGroup || selectedBrand) && (
                  <div className={`sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                    isDark ? 'border-[#77BC1F]/30 bg-[#77BC1F]/10' : 'border-[#77BC1F]/40 bg-[#77BC1F]/10'
                  }`}>
                    <div className="flex items-center gap-2">
                      <span className="text-sm">🏷️</span>
                      <span className={`text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {t('Found', 'បានរកឃើញ')}{' '}
                        <strong className="text-[#77BC1F] font-mono text-sm">{matchingGroupBrandProducts.length}</strong>{' '}
                        {t('product(s) in catalog matching selected filter.', 'ផលិតផលក្នុងបញ្ជីត្រូវនឹងលក្ខខណ្ឌ។')}
                      </span>
                    </div>
                    {matchingGroupBrandProducts.length > 0 && (
                      <button
                        type="button"
                        onClick={addAllMatchingToQueue}
                        className="rounded-xl bg-[#77BC1F] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-md shadow-[#77BC1F]/30 transition hover:bg-[#68a71b] hover:scale-105 active:scale-95"
                      >
                        + {t('Add All to Print Queue', 'បន្ថែមទាំងអស់ទៅក្នុងបញ្ជី')}
                      </button>
                    )}
                  </div>
                )}

              </div>

              {/* Print Price By dropdown + "1 copy" Checkbox */}
              <div className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 ${
                isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
              }`}>
                <div className="flex-1 min-w-[200px] space-y-1">
                  <label className={`text-xs font-bold uppercase tracking-wider ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}>
                    {t('Print Price By', 'បោះពុម្ពតម្លៃតាម')}
                  </label>
                  <select
                    value={printPriceBy}
                    onChange={(e) => setPrintPriceBy(e.target.value)}
                    className={`w-full rounded-xl border px-3 py-2 text-xs font-bold outline-none transition focus:border-[#77BC1F] ${
                      isDark
                        ? 'border-slate-700 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    <option value="Product">{t('Product Standard Price', 'តម្លៃស្តង់ដារផលិតផល')}</option>
                    <option value="Variant">{t('Variant Specific Price', 'តម្លៃតាមជម្រើស')}</option>
                    <option value="Promotion">{t('Active Promotion Price', 'តម្លៃប្រូម៉ូសិន')}</option>
                    <option value="Member">{t('Member Club Price', 'តម្លៃសមាជិក')}</option>
                  </select>
                </div>

                <div className="flex items-center gap-2 pt-4">
                  <label className={`flex items-center gap-2 text-xs font-bold cursor-pointer border px-3.5 py-2 rounded-xl transition ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 text-white hover:border-[#77BC1F]'
                      : 'bg-white border-slate-200 text-slate-800 hover:border-[#77BC1F]'
                  }`}>
                    <input
                      type="checkbox"
                      checked={forceOneCopy}
                      onChange={(e) => setForceOneCopy(e.target.checked)}
                      className="rounded accent-[#77BC1F] text-[#77BC1F] focus:ring-[#77BC1F]"
                    />
                    <span>{t('1 copy for all items', '១ ច្បាប់ សម្រាប់គ្រប់ទំនិញ')}</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Quick Action Hint */}
            <div className={`flex items-center justify-between text-xs pt-3 border-t ${
              isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
            }`}>
              <span>
                {t('Queue count:', 'ចំនួនក្នុងបញ្ជី:')}{' '}
                <strong className={isDark ? 'text-white' : 'text-slate-900'}>{printQueue.length}</strong> {t('SKUs', 'មុខ')}
              </span>
              <span>
                {t('Total Tags to Print:', 'ចំនួនស្លាកត្រូវបោះពុម្ព:')}{' '}
                <strong className="text-[#77BC1F] font-mono text-sm">{totalCopies}</strong>
              </span>
            </div>
          </div>

        </div>
      </section>

      {/* =========================================================================
         3. PRODUCT LIST TABLE
         ========================================================================= */}
      <section className={`overflow-hidden rounded-3xl border shadow-sm ${
        isDark ? 'border-slate-800 bg-[#162232]' : 'border-slate-200 bg-white'
      }`}>
        
        {/* Section Header */}
        <div className={`flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between border-b ${
          isDark ? 'border-slate-800' : 'border-slate-200'
        }`}>
          <div>
            <h2 className={`text-lg font-black flex items-center gap-2 ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}>
              <span>📋</span> {t('Product List', 'បញ្ជីផលិតផល')} ({printQueue.length})
            </h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {t(
                'The type of product we choose determines how manage inventory and print',
                'ប្រភេទផលិតផលដែលយើងជ្រើសរើសកំណត់ពីរបៀបគ្រប់គ្រងស្តុក និងការបោះពុម្ព'
              )}
            </p>
          </div>

          {/* Top-Right Controls: Grid/Layout Toggle + Add Button */}
          <div className="flex items-center gap-2.5">
            {/* Grid/Layout Toggle */}
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'table' ? 'grid' : 'table')}
              className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 shadow-sm'
              }`}
              title={t('Toggle View Mode', 'ប្តូរទម្រង់បង្ហាញ')}
            >
              {viewMode === 'table' ? '⊞' : '☰'}
            </button>

            {/* Add Button (Brand Green) */}
            <button
              type="button"
              onClick={() => { setSearchModalQuery(''); setAddModalOpen(true) }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#77BC1F] px-4 py-2.5 text-xs font-black text-white shadow-lg shadow-[#77BC1F]/30 transition hover:bg-[#68a71b] hover:scale-105 active:scale-95"
            >
              <span>+</span> {t('Add Product', 'បន្ថែមផលិតផល')}
            </button>
          </div>
        </div>

        {/* Product Table View */}
        {viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className={`border-b text-xs font-bold uppercase tracking-wider ${
                  isDark
                    ? 'border-slate-800 bg-slate-950/60 text-slate-400'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}>
                  <th className="px-5 py-3.5">{t('Code', 'កូដ')}</th>
                  <th className="px-5 py-3.5">{t('Barcode', 'បារកូដ')}</th>
                  <th className="px-5 py-3.5">{t('Description', 'ការពិពណ៌នា')}</th>
                  <th className="px-5 py-3.5">{t('Country', 'ប្រទេស')}</th>
                  <th className="px-5 py-3.5 text-right">{t('Onhand', 'ក្នុងស្តុក')}</th>
                  <th className="px-5 py-3.5 text-center w-28">{t('Copies', 'ចំនួនច្បាប់')}</th>
                  <th className="px-5 py-3.5">{t('UOM', 'ខ្នាត')}</th>
                  <th className="px-5 py-3.5 text-right">{t('Price ($)', 'តម្លៃ ($)')}</th>
                  <th className="px-5 py-3.5 text-center">{t('Action', 'សកម្មភាព')}</th>
                </tr>
              </thead>
              <tbody>
                {printQueue.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-20 text-center">
                      <span className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl text-3xl ${
                        isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                      }`}>🖨️</span>
                      <p className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {t('No products in print queue', 'មិនទាន់មានផលិតផលក្នុងបញ្ជីបោះពុម្ពនៅឡើយទេ')}
                      </p>
                      <p className={`text-xs mt-1 max-w-sm mx-auto ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                        {t('Click "+ Add Product" button above to select items from catalog.', 'ចុចប៊ូតុង "+ បន្ថែមផលិតផល" ខាងលើ ដើម្បីជ្រើសរើសទំនិញពីបញ្ជី។')}
                      </p>
                    </td>
                  </tr>
                ) : (
                  printQueue.map((item, idx) => {
                    const isSelected = previewProductIdx === idx
                    return (
                      <tr
                        key={item.id || idx}
                        onClick={() => selectQueueItem(idx)}
                        className={`border-b transition cursor-pointer ${
                          isDark ? 'border-slate-800/60' : 'border-slate-100'
                        } ${
                          isSelected
                            ? 'bg-[#77BC1F]/15'
                            : isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'
                        }`}
                      >
                        {/* Code */}
                        <td className="px-5 py-3.5 font-mono text-xs font-bold text-[#77BC1F]">
                          {item.code || '—'}
                        </td>

                        {/* Barcode */}
                        <td className={`px-5 py-3.5 font-mono text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          <div className="flex flex-col gap-1 items-start">
                            <span className="font-bold">{item.barCode || item.barcode || '—'}</span>
                            {(item.barCode || item.barcode) && (
                              <div className="bg-white rounded px-1.5 py-0.5 inline-flex items-center shadow-sm">
                                <Barcode value={item.barCode || item.barcode} height={16} width={1.2} displayValue={false} />
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Description */}
                        <td className={`px-5 py-3.5 font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          <div>{pName(item)}</div>
                          <div className={`text-xs font-normal font-khmer ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {pNameKh(item)}
                          </div>
                        </td>

                        {/* Country */}
                        <td className={`px-5 py-3.5 text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          {item.country || 'Cambodia'}
                        </td>

                        {/* Onhand */}
                        <td className={`px-5 py-3.5 text-right font-mono font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          {Number(item.onHand ?? 0).toFixed(2)}
                        </td>

                        {/* Copies */}
                        <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="number"
                            min="1"
                            max="999"
                            disabled={forceOneCopy}
                            value={forceOneCopy ? 1 : (item.copies || 1)}
                            onChange={(e) => patchQueueItem(idx, { copies: Math.max(1, parseInt(e.target.value) || 1) })}
                            className={`w-20 rounded-lg border px-2.5 py-1 text-center font-mono text-sm font-black outline-none transition disabled:opacity-50 ${
                              isDark
                                ? 'border-slate-700 bg-slate-950 text-white focus:border-[#77BC1F]'
                                : 'border-slate-200 bg-white text-slate-900 focus:border-[#77BC1F]'
                            }`}
                          />
                        </td>

                        {/* UOM */}
                        <td className="px-5 py-3.5 text-xs">
                          <span className={`rounded px-2 py-0.5 font-medium ${
                            isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'
                          }`}>
                            {item.uom || 'Pcs'}
                          </span>
                        </td>

                        {/* Price */}
                        <td className={`px-5 py-3.5 text-right font-mono text-sm font-black ${
                          isDark ? 'text-emerald-400' : 'text-emerald-600'
                        }`}>
                          ${Number(item.basePrice ?? item.price ?? 0).toFixed(2)}
                        </td>

                        {/* Action */}
                        <td className="px-5 py-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => promptRemoveQueueItem(idx, pName(item))}
                            className={`rounded-lg p-1.5 transition ${
                              isDark
                                ? 'text-slate-400 hover:bg-red-500/20 hover:text-red-300'
                                : 'text-slate-400 hover:bg-red-50 hover:text-red-600'
                            }`}
                            title={t('Remove from queue', 'ដកចេញពីបញ្ជី')}
                          >
                            🗑️
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Grid View Mode */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 p-6">
            {printQueue.map((item, idx) => (
              <div
                key={item.id || idx}
                onClick={() => selectQueueItem(idx)}
                className={`rounded-2xl border p-4 transition cursor-pointer flex flex-col justify-between ${
                  previewProductIdx === idx
                    ? `border-[#77BC1F] ring-2 ring-[#77BC1F]/30 ${isDark ? 'bg-slate-950' : 'bg-slate-50'}`
                    : isDark
                      ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      : 'border-slate-200 bg-white hover:border-slate-300 shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-mono text-[#77BC1F] font-bold">{item.code}</span>
                    <span className={`font-mono font-black ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                      ${Number(item.basePrice ?? 0).toFixed(2)}
                    </span>
                  </div>
                  <h4 className={`font-bold text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>{pName(item)}</h4>
                  <p className={`text-xs font-khmer truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{pNameKh(item)}</p>
                </div>

                <div className={`mt-4 flex items-center justify-between border-t pt-3 ${
                  isDark ? 'border-slate-800' : 'border-slate-100'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('Copies:', 'ច្បាប់:')}</span>
                    <input
                      type="number"
                      min="1"
                      disabled={forceOneCopy}
                      value={forceOneCopy ? 1 : (item.copies || 1)}
                      onChange={(e) => patchQueueItem(idx, { copies: Math.max(1, parseInt(e.target.value) || 1) })}
                      onClick={(e) => e.stopPropagation()}
                      className={`w-14 rounded-lg border px-2 py-0.5 text-center font-mono text-xs font-black ${
                        isDark ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
                      }`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); promptRemoveQueueItem(idx, pName(item)); }}
                    className="text-slate-400 hover:text-red-500 p-1 transition"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Running Total Bar */}
        <div className={`flex flex-wrap items-center justify-between gap-4 border-t px-6 py-4 ${
          isDark ? 'border-slate-800 bg-slate-950/80 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-600'
        }`}>
          <div className="flex items-center gap-4 text-xs">
            <span>
              {t('Total Products:', 'មុខទំនិញសរុប:')}{' '}
              <strong className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{totalItems}</strong>
            </span>
            <span>·</span>
            <span>
              {t('Total Copies:', 'ចំនួនច្បាប់សរុប:')}{' '}
              <strong className="text-[#77BC1F] font-mono text-sm">{totalCopies}</strong>
            </span>
          </div>

          <div className="flex items-center gap-6">
            <div className="text-right">
              <span className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {t('Running Total Value:', 'តម្លៃសរុប:')}
              </span>
              <span className={`ml-2 font-mono text-lg font-black ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                ${totalQueueValue.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

      </section>

      {/* Confirmation Modal */}
      {confirmAction && (
        <ConfirmModal
          open={!!confirmAction}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => {
            const fn = confirmAction.onConfirm
            setConfirmAction(null)
            fn?.()
          }}
          {...confirmAction}
        />
      )}

      {/* =========================================================================
         ADD PRODUCT MODAL
         ========================================================================= */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={t('Add Products to Print Queue', 'បន្ថែមផលិតផលទៅក្នុងបញ្ជីបោះពុម្ព')}
        wide
      >
        <div className="space-y-4">
          {/* 3-Part Filter Toolbar: Search Query + Live Group Filter + Live Brand Filter */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="relative sm:col-span-6">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></span>
              <input
                type="text"
                value={searchModalQuery}
                onChange={(e) => setSearchModalQuery(e.target.value)}
                placeholder={t('Search catalog by code, barcode, or description...', 'ស្វែងរកតាមកូដ បារកូដ ឬឈ្មោះ...')}
                className={`w-full rounded-xl border py-2 pl-10 pr-4 text-xs font-medium outline-none transition focus:border-[#77BC1F] focus:ring-1 focus:ring-[#77BC1F] ${
                  isDark
                    ? 'border-slate-700 bg-slate-950/80 text-white placeholder-slate-500'
                    : 'border-slate-200 bg-white text-slate-900 placeholder-slate-400'
                }`}
              />
            </div>

            <div className="sm:col-span-3">
              <select
                value={modalGroupFilter}
                onChange={(e) => setModalGroupFilter(e.target.value)}
                className={`w-full rounded-xl border py-2 px-3 text-xs font-semibold outline-none transition focus:border-[#77BC1F] ${
                  isDark
                    ? 'border-slate-700 bg-slate-950/80 text-white'
                    : 'border-slate-200 bg-white text-slate-800'
                }`}
              >
                <option value="">{t('All Groups', 'គ្រប់ក្រុម')}</option>
                {groups.map((g) => (
                  <option key={g.id || g.code} value={getGroupVal(g)}>
                    {getGroupLabel(g)}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <select
                value={modalBrandFilter}
                onChange={(e) => setModalBrandFilter(e.target.value)}
                className={`w-full rounded-xl border py-2 px-3 text-xs font-semibold outline-none transition focus:border-[#77BC1F] ${
                  isDark
                    ? 'border-slate-700 bg-slate-950/80 text-white'
                    : 'border-slate-200 bg-white text-slate-800'
                }`}
              >
                <option value="">{t('All Brands', 'គ្រប់ម៉ាក')}</option>
                {brands.map((b) => (
                  <option key={b.id || b.code} value={getBrandVal(b)}>
                    {getBrandLabel(b)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={`max-h-96 overflow-y-auto rounded-xl border divide-y ${
            isDark
              ? 'border-slate-800 divide-slate-800/70 bg-slate-950/40'
              : 'border-slate-200 divide-slate-100 bg-white'
          }`}>
            {modalFilteredProducts.length === 0 ? (
              <div className={`p-8 text-center text-sm font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {t('No products matching search criteria.', 'មិនមានផលិតផលត្រូវនឹងការស្វែងរកទេ។')}
              </div>
            ) : (
              modalFilteredProducts.map((p) => {
                const inQueue = printQueue.some((it) => String(it.id) === String(p.id))
                const pGroup = p.productGroup || p.group
                const pBrand = p.brand
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between p-3.5 transition ${
                      isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {p.imageUrl ? (
                        <img
                          src={p.imageUrl}
                          alt=""
                          className={`h-10 w-10 rounded-lg object-cover ring-1 shrink-0 ${
                            isDark ? 'ring-slate-700' : 'ring-slate-200'
                          }`}
                          onError={(e) => { e.currentTarget.style.display = 'none' }}
                        />
                      ) : (
                        <span className={`flex h-10 w-10 items-center justify-center rounded-lg text-sm shrink-0 ${
                          isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                        }`}>🥫</span>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className={`font-bold text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>{pName(p)}</h4>
                          {pGroup && (
                            <span className="rounded bg-[#77BC1F]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#77BC1F] shrink-0">
                              {pGroup}
                            </span>
                          )}
                          {pBrand && (
                            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-400 shrink-0">
                              {pBrand}
                            </span>
                          )}
                        </div>
                        <p className={`font-mono text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          Code: <span className="text-[#77BC1F] font-semibold">{p.code || '—'}</span> · Barcode:{' '}
                          <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{p.barCode || p.barcode || '—'}</span> · UOM:{' '}
                          <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{p.uom || 'Unit'}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className={`font-mono text-sm font-black ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                        ${Number(p.basePrice ?? p.price ?? 0).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => addProductToQueue(p)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                          inQueue
                            ? isDark
                              ? 'bg-[#77BC1F]/20 text-[#77BC1F] hover:bg-[#77BC1F] hover:text-white'
                              : 'bg-[#77BC1F]/15 text-[#5a9412] hover:bg-[#77BC1F] hover:text-white'
                            : 'bg-[#77BC1F] text-white shadow-md shadow-[#77BC1F]/30 hover:bg-[#68a71b]'
                        }`}
                      >
                        {inQueue ? `+1 ${t('Copy', 'ច្បាប់')}` : `+ ${t('Add', 'បន្ថែម')}`}
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          <div className="flex justify-end pt-2">
            <GhostButton onClick={() => setAddModalOpen(false)}>
              {t('Done', 'រួចរាល់')}
            </GhostButton>
          </div>
        </div>
      </Modal>

    </div>
  )
}

export default PrintLabelSection
