import XLSX from 'xlsx-js-style'

/**
 * Clean & Format Date values to human-friendly format
 * e.g. "2026-10-02T13:20:31.000Z" -> "2026-10-02 13:20"
 */
const formatReadableDate = (val) => {
  if (!val) return ''
  if (typeof val !== 'string' && !(val instanceof Date)) return String(val)
  const str = String(val).trim()
  if (/^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(str)) {
    const d = new Date(str)
    if (!isNaN(d.getTime())) {
      const year = d.getFullYear()
      const month = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      const hours = String(d.getHours()).padStart(2, '0')
      const minutes = String(d.getMinutes()).padStart(2, '0')
      if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
        return `${year}-${month}-${day}`
      }
      return `${year}-${month}-${day} ${hours}:${minutes}`
    }
  }
  return str
}

/**
 * Determine column semantic type based on column header name
 */
const getColumnType = (headerText = '') => {
  const h = String(headerText).trim().toLowerCase()

  // 1. Barcode, Code, Phone, Serial, IDs -> Stored as text to preserve leading zeroes and avoid scientific notation
  if (
    /(barcode|bar\s*code|sku|phone|tel|serial|imei|tin|id\b|code\b|uom|zip|ref\b|reference|po\s*number|inv\s*no|invoice\s*no)/i.test(h) &&
    !/(price|cost|amount|total|balance|qty|quantity)/i.test(h)
  ) {
    return 'identifier'
  }

  // 2. Monetary / Currency columns
  if (
    /(price|cost|amount|total|subtotal|balance|tariff|markup|paid|deposit|refund|fee|salary|revenue|debit|credit|grand\s*total|unit\s*price|avg\s*cost)/i.test(h) &&
    !/(qty|quantity|count|pieces|pcs|num)/i.test(h)
  ) {
    return 'currency'
  }

  // 3. Quantities and Item Counts
  if (
    /(qty|quantity|count|pieces|pcs|units|onhand|on\s*hand|pack|cases|boxes|items|stock\s*qty)/i.test(h)
  ) {
    return 'quantity'
  }

  // 4. Rates & Percentages
  if (/(rate|percent|discount|tax\s*%|margin\s*%)/i.test(h)) {
    return 'percentage'
  }

  // 5. Dates
  if (/(date|time|created|updated|expiry|expiration|period|timestamp)/i.test(h)) {
    return 'date'
  }

  // 6. Status & Booleans
  if (/(status|active|state|verified|approved|published|enabled)/i.test(h)) {
    return 'status'
  }

  return 'text'
}

/**
 * Format a single cell value cleanly according to its column type
 */
const sanitizeCellValue = (rawVal, colType) => {
  if (rawVal === null || rawVal === undefined) return ''

  if (typeof rawVal === 'boolean') {
    return rawVal ? 'Active' : 'Inactive'
  }

  if (typeof rawVal === 'number') {
    return isNaN(rawVal) ? '' : rawVal
  }

  const strVal = String(rawVal).trim()
  if (strVal === '') return ''

  if (colType === 'identifier') {
    return strVal
  }

  if (colType === 'currency' || colType === 'quantity' || colType === 'percentage') {
    const cleanStr = strVal.replace(/[$,\s]/g, '')
    if (cleanStr !== '' && !isNaN(Number(cleanStr))) {
      return Number(cleanStr)
    }
  }

  if (colType === 'date') {
    return formatReadableDate(strVal)
  }

  return strVal
}

// Border presets
const THIN_BORDER = { style: 'thin', color: { rgb: 'CBD5E1' } }
const HEADER_BORDER = { style: 'medium', color: { rgb: '0F172A' } }
const HEADER_SIDE_BORDER = { style: 'thin', color: { rgb: '14532D' } }

/**
 * Enterprise Excel (.xlsx) Exporter with rich styles, bold colored headers,
 * zebra-striped data rows, accounting summaries, auto-filters, and frozen panes.
 */
export const exportStyledExcel = (arg1 = {}, arg2, arg3, arg4, arg5, arg6, arg7) => {
  let opts = {}

  // Detect positional call: exportStyledExcel(headers, data, filename, sheetName, title, subtitle, summary)
  if (Array.isArray(arg1)) {
    opts = {
      headers: arg1,
      data: arg2 || [],
      filename: arg3 || 'bgroceries-export.xlsx',
      sheetName: arg4 || 'Report',
      title: arg5 || (typeof arg4 === 'string' ? arg4 : "B'GROCERIES SUPERMARKET REPORT"),
      subtitle: arg6 || '',
      summary: arg7 || null,
    }
  } else if (typeof arg1 === 'object' && arg1 !== null) {
    opts = { ...arg1 }
  }

  const rawFilename = opts.filename || opts.fileName || opts.name || 'bgroceries-export.xlsx'
  const cleanFilename = rawFilename.endsWith('.xlsx') ? rawFilename : `${rawFilename}.xlsx`
  const rawSheetName = String(opts.sheetName || opts.sheet || 'Report')
    .slice(0, 31)
    .replace(/[\\/?*[\]:]/g, '_')
  const title = String(opts.title || opts.reportTitle || "B'GROCERIES SUPERMARKET REPORT")
  const subtitle = String(opts.subtitle || opts.description || '')
  const companyName = String(opts.companyName || "B'GROCERIES SUPERMARKET & LOGISTICS")
  const systemName = String(opts.systemName || "B'Groceries POS & Inventory ERP")
  const summary = opts.summary || null
  const showTotals = opts.showTotals !== false

  // Color options (defaults to luxury dark emerald + slate)
  const headerBgColor = opts.headerBgColor || '166534' // Rich Emerald Green
  const headerTextColor = opts.headerTextColor || 'FFFFFF' // Pure White
  const titleBgColor = opts.titleBgColor || '0F172A' // Midnight Navy
  const subtitleBgColor = opts.subtitleBgColor || '1E293B' // Slate 800

  let rawHeaders = opts.headers || opts.columns || []
  let rawData = opts.data || opts.dataRows || opts.rows || []
  const explicitKeys = opts.columnKeys || opts.keys || opts.colKeys || null

  // If data is array of objects (not array of arrays), safely extract cell values
  if (
    Array.isArray(rawData) &&
    rawData.length > 0 &&
    !Array.isArray(rawData[0]) &&
    typeof rawData[0] === 'object' &&
    rawData[0] !== null
  ) {
    if ((!rawHeaders || rawHeaders.length === 0) && (!explicitKeys || explicitKeys.length === 0)) {
      rawHeaders = Object.keys(rawData[0])
    }

    rawData = rawData.map((rowObj) => {
      if (Array.isArray(rowObj)) return rowObj
      if (typeof rowObj !== 'object' || rowObj === null) return [rowObj]

      // 1. If explicit column keys provided (e.g. ['docNo', 'date', 'amount'])
      if (Array.isArray(explicitKeys) && explicitKeys.length > 0) {
        return explicitKeys.map((k) => (rowObj[k] !== undefined && rowObj[k] !== null ? rowObj[k] : ''))
      }

      const objKeys = Object.keys(rowObj)

      // 2. Map matching each header
      return (rawHeaders || []).map((h, colIdx) => {
        // If header item is an object with key/field/prop
        const keyName = typeof h === 'object' && h !== null ? (h.key || h.prop || h.id || h.field) : null
        if (keyName && rowObj[keyName] !== undefined && rowObj[keyName] !== null) {
          return rowObj[keyName]
        }

        const headerStr = typeof h === 'object' && h !== null ? (h.en || h.label || h.title || String(h)) : String(h || '')

        // Exact match
        if (rowObj[headerStr] !== undefined && rowObj[headerStr] !== null) {
          return rowObj[headerStr]
        }

        // Fuzzy match: ignore case, spaces, underscores, symbols, parens, dollar signs
        const normH = headerStr.toLowerCase().replace(/[^a-z0-9]/g, '')
        const matchedKey = objKeys.find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === normH)
        if (matchedKey && rowObj[matchedKey] !== undefined && rowObj[matchedKey] !== null) {
          return rowObj[matchedKey]
        }

        // Fallback: match by index if object keys count matches headers count
        if (colIdx < objKeys.length && rowObj[objKeys[colIdx]] !== undefined && rowObj[objKeys[colIdx]] !== null) {
          return rowObj[objKeys[colIdx]]
        }

        return ''
      })
    })
  }

  const headers = (rawHeaders || []).map((h) =>
    typeof h === 'object' && h !== null ? (h.en || h.label || h.title || String(h)) : String(h || '')
  )
  const colCount = Math.max(1, headers.length)
  const lastColIdx = colCount - 1

  const now = new Date()
  const formattedDate =
    now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' ' +
    now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

  const colTypes = headers.map((h) => getColumnType(h))

  const cleanDataRows = (rawData || []).map((row) => {
    if (!Array.isArray(row)) return new Array(colCount).fill('')
    return headers.map((_, colIdx) => sanitizeCellValue(row[colIdx], colTypes[colIdx]))
  })

  // 1. Build Header Banner Rows
  const titleRow = [companyName]
  const subtitleRow = [title.toUpperCase()]
  const metaParts = [
    `📅 Export Date: ${formattedDate}`,
    `🏢 System: ${systemName}`,
    `📊 Records: ${cleanDataRows.length}`,
  ]
  if (subtitle) {
    metaParts.push(`ℹ️ ${subtitle}`)
  }
  const metaRow = [metaParts.join('   |   ')]
  const blankRow = []

  // 2. Assemble Sheet AOA
  const sheetAOA = [
    titleRow,     // Row 0
    subtitleRow,  // Row 1
    metaRow,      // Row 2
    blankRow,     // Row 3
    headers,      // Row 4 (Table Headers)
    ...cleanDataRows, // Rows 5+
  ]

  const headerRowIdx = 4
  const startDataRowIdx = 5
  const endDataRowIdx = startDataRowIdx + cleanDataRows.length - 1

  // 3. Summary / Totals Row
  let summaryRowIdx = null
  let isExplicitSummary = false
  if (cleanDataRows.length > 0) {
    if (summary && typeof summary === 'object') {
      isExplicitSummary = true
      sheetAOA.push(blankRow)
      summaryRowIdx = sheetAOA.length
      const summaryHeaderRow = new Array(colCount).fill('')
      summaryHeaderRow[0] = '📊 SUMMARY TOTALS'
      sheetAOA.push(summaryHeaderRow)

      Object.entries(summary).forEach(([k, v]) => {
        const itemRow = new Array(colCount).fill('')
        itemRow[0] = `• ${k}:`
        itemRow[1] = v
        sheetAOA.push(itemRow)
      })
    } else if (showTotals) {
      const totalsRow = new Array(colCount).fill('')
      totalsRow[0] = `TOTAL (${cleanDataRows.length} Records)`

      let hasNumericSummary = false
      headers.forEach((_, cIdx) => {
        const type = colTypes[cIdx]
        if (type === 'currency' || type === 'quantity') {
          let sum = 0
          let count = 0
          cleanDataRows.forEach((r) => {
            const val = r[cIdx]
            if (typeof val === 'number' && !isNaN(val)) {
              sum += val
              count++
            }
          })
          if (count > 0) {
            totalsRow[cIdx] = Number(sum.toFixed(2))
            hasNumericSummary = true
          }
        }
      })

      if (hasNumericSummary) {
        sheetAOA.push(totalsRow)
        summaryRowIdx = sheetAOA.length - 1
      }
    }
  }

  // 4. Create Worksheet
  const ws = XLSX.utils.aoa_to_sheet(sheetAOA)

  // 5. Merges
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIdx } },
  ]

  // 6. Style Top Header Banners
  // Row 0: Company Header (Midnight Navy, Bold White, 15pt)
  for (let c = 0; c < colCount; c++) {
    const ref = XLSX.utils.encode_cell({ r: 0, c })
    if (!ws[ref]) ws[ref] = { t: 's', v: '' }
    ws[ref].s = {
      fill: { fgColor: { rgb: titleBgColor } },
      font: { name: 'Calibri', sz: 15, bold: true, color: { rgb: 'FFFFFF' } },
      alignment: { horizontal: 'center', vertical: 'center' },
    }
  }

  // Row 1: Report Title (Slate 800, Bold White, 12.5pt)
  for (let c = 0; c < colCount; c++) {
    const ref = XLSX.utils.encode_cell({ r: 1, c })
    if (!ws[ref]) ws[ref] = { t: 's', v: '' }
    ws[ref].s = {
      fill: { fgColor: { rgb: subtitleBgColor } },
      font: { name: 'Calibri', sz: 12.5, bold: true, color: { rgb: 'FFFFFF' } },
      alignment: { horizontal: 'center', vertical: 'center' },
    }
  }

  // Row 2: Metadata Info Bar (Light Tint, Slate Text, 9.5pt)
  for (let c = 0; c < colCount; c++) {
    const ref = XLSX.utils.encode_cell({ r: 2, c })
    if (!ws[ref]) ws[ref] = { t: 's', v: '' }
    ws[ref].s = {
      fill: { fgColor: { rgb: 'F1F5F9' } },
      font: { name: 'Calibri', sz: 9.5, bold: false, color: { rgb: '334155' } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: { bottom: { style: 'thin', color: { rgb: 'CBD5E1' } } },
    }
  }

  // 7. Style Table Headers (ROW 4) - BOLD, COLORED, HIGH-CONTRAST
  for (let c = 0; c < colCount; c++) {
    const cellRef = XLSX.utils.encode_cell({ r: headerRowIdx, c })
    if (!ws[cellRef]) continue

    const type = colTypes[c]
    const alignH = type === 'currency' || type === 'quantity' ? 'right' : (type === 'identifier' || type === 'date' || type === 'status' ? 'center' : 'left')

    ws[cellRef].s = {
      fill: { fgColor: { rgb: headerBgColor } }, // Rich Emerald Green
      font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: headerTextColor } },
      alignment: { horizontal: alignH, vertical: 'center', wrapText: true },
      border: {
        top: HEADER_BORDER,
        bottom: HEADER_BORDER,
        left: HEADER_SIDE_BORDER,
        right: HEADER_SIDE_BORDER,
      },
    }
  }

  // 8. Style Data Rows (Zebra Striping, Alignment, Number Formats, Borders)
  for (let r = startDataRowIdx; r <= endDataRowIdx; r++) {
    const isEven = (r - startDataRowIdx) % 2 === 0
    const rowBg = isEven ? 'FFFFFF' : 'F8FAFC' // Subtle alternating zebra stripe

    for (let c = 0; c < colCount; c++) {
      const cellRef = XLSX.utils.encode_cell({ r, c })
      const cell = ws[cellRef]
      if (!cell) continue

      const type = colTypes[c]
      let alignH = 'left'
      let fontColor = '0F172A'
      let isBold = false

      if (type === 'currency') {
        alignH = 'right'
        if (typeof cell.v === 'number') {
          cell.z = '"$"#,##0.00'
        }
      } else if (type === 'quantity') {
        alignH = 'right'
        if (typeof cell.v === 'number') {
          cell.z = Number.isInteger(cell.v) ? '#,##0' : '#,##0.00'
        }
      } else if (type === 'percentage') {
        alignH = 'right'
        if (typeof cell.v === 'number') {
          cell.z = '0.0%'
        }
      } else if (type === 'identifier' || type === 'date' || type === 'status') {
        alignH = 'center'
        if (type === 'identifier') {
          cell.t = 's'
          cell.z = '@' // Text mode prevents barcode/phone corruption
        }
        if (type === 'status') {
          const vStr = String(cell.v).toLowerCase()
          if (vStr === 'active' || vStr === 'success' || vStr === 'completed') {
            fontColor = '15803D' // Green
            isBold = true
          } else if (vStr === 'inactive' || vStr === 'cancelled' || vStr === 'rejected') {
            fontColor = 'DC2626' // Red
          } else if (vStr === 'pending' || vStr === 'draft' || vStr === 'open') {
            fontColor = 'D97706' // Amber
            isBold = true
          }
        }
      }

      cell.s = {
        fill: { fgColor: { rgb: rowBg } },
        font: { name: 'Calibri', sz: 10, bold: isBold, color: { rgb: fontColor } },
        alignment: { horizontal: alignH, vertical: 'center' },
        border: {
          top: THIN_BORDER,
          bottom: THIN_BORDER,
          left: THIN_BORDER,
          right: THIN_BORDER,
        },
      }
    }
  }

  // 9. Style Summary / Totals Row
  if (summaryRowIdx !== null && !isExplicitSummary) {
    for (let c = 0; c < colCount; c++) {
      const cellRef = XLSX.utils.encode_cell({ r: summaryRowIdx, c })
      const cell = ws[cellRef]
      if (!cell) continue

      const type = colTypes[c]
      const alignH = c === 0 ? 'left' : (type === 'currency' || type === 'quantity' ? 'right' : 'center')

      if (type === 'currency' && typeof cell.v === 'number') {
        cell.z = '"$"#,##0.00'
      } else if (type === 'quantity' && typeof cell.v === 'number') {
        cell.z = Number.isInteger(cell.v) ? '#,##0' : '#,##0.00'
      }

      cell.s = {
        fill: { fgColor: { rgb: 'FEF3C7' } }, // Soft Amber Accounting Highlight
        font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '78350F' } },
        alignment: { horizontal: alignH, vertical: 'center' },
        border: {
          top: { style: 'thin', color: { rgb: 'B45309' } },
          bottom: { style: 'double', color: { rgb: 'B45309' } }, // Official accounting double underline
          left: THIN_BORDER,
          right: THIN_BORDER,
        },
      }
    }
  }

  // 10. Smart Column Widths
  const colWidths = headers.map((header, colIdx) => {
    let maxContentLen = String(header || '').length

    cleanDataRows.forEach((row) => {
      const cellVal = row[colIdx]
      if (cellVal !== undefined && cellVal !== null) {
        const len = String(cellVal).length
        if (len > maxContentLen) maxContentLen = len
      }
    })

    const type = colTypes[colIdx]
    let minW = 14
    let extraPad = 4
    let maxW = 50

    if (type === 'currency') {
      minW = 16
      extraPad = 6
      maxW = 28
    } else if (type === 'quantity') {
      minW = 12
      extraPad = 4
      maxW = 20
    } else if (type === 'identifier') {
      minW = 16
      extraPad = 4
      maxW = 32
    } else if (type === 'date') {
      minW = 18
      extraPad = 4
      maxW = 24
    } else if (type === 'status') {
      minW = 14
      extraPad = 4
      maxW = 20
    } else {
      minW = 16
      extraPad = 4
      maxW = 55
    }

    return { wch: Math.max(minW, Math.min(maxW, maxContentLen + extraPad)) }
  })
  ws['!cols'] = colWidths

  // 11. Row Heights
  const rowHeights = [
    { hpt: 32 }, // Row 0: Company Banner
    { hpt: 25 }, // Row 1: Report Title
    { hpt: 20 }, // Row 2: Metadata Bar
    { hpt: 8 },  // Row 3: Blank Spacer
    { hpt: 28 }, // Row 4: Column Headers (Roomy & Bold)
  ]

  for (let i = 0; i < cleanDataRows.length; i++) {
    rowHeights.push({ hpt: 22 }) // Data rows (comfortable line-height)
  }

  if (summaryRowIdx !== null) {
    rowHeights.push({ hpt: 26 }) // Summary row
  }
  ws['!rows'] = rowHeights

  // 12. Freeze Pane & Gridlines
  ws['!views'] = [
    {
      state: 'frozen',
      xSplit: 0,
      ySplit: headerRowIdx + 1,
      topLeftCell: `A${headerRowIdx + 2}`,
      activeCell: `A${headerRowIdx + 2}`,
      showGridLines: true,
    },
  ]

  // 13. Auto-Filter on Table Headers
  if (headers.length > 0 && cleanDataRows.length > 0) {
    ws['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: headerRowIdx, c: 0 },
        e: { r: endDataRowIdx, c: lastColIdx },
      }),
    }
  }

  // 14. Save & Download
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, rawSheetName)
  if (opts.returnBuffer) return XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
  XLSX.writeFile(wb, cleanFilename)
}

/**
 * Multi-Sheet Excel Exporter with rich styles
 */
export const exportMultiSheetExcel = ({
  filename = 'bgroceries-export.xlsx',
  sheets = [],
}) => {
  const cleanFilename = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`
  const wb = XLSX.utils.book_new()

  sheets.forEach((s, idx) => {
    const sheetName = String(s.sheetName || `Sheet${idx + 1}`).slice(0, 31).replace(/[\\/?*[\]:]/g, '_')
    const headers = s.headers || []
    const data = s.data || s.dataRows || []
    const colCount = Math.max(1, headers.length)
    const lastColIdx = colCount - 1
    const colTypes = headers.map((h) => getColumnType(h))

    const cleanRows = (data || []).map((row) =>
      headers.map((_, colIdx) => sanitizeCellValue(row[colIdx], colTypes[colIdx]))
    )

    const title = s.title || sheetName
    const titleRow = ["B'GROCERIES SUPERMARKET & LOGISTICS"]
    const subtitleRow = [title.toUpperCase()]
    const metaRow = [`📅 Export Date: ${new Date().toLocaleDateString('en-GB')}   |   📊 Records: ${cleanRows.length}`]
    const blankRow = []

    const aoa = [titleRow, subtitleRow, metaRow, blankRow, headers, ...cleanRows]
    const ws = XLSX.utils.aoa_to_sheet(aoa)

    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIdx } },
    ]

    // Style headers
    for (let c = 0; c < colCount; c++) {
      const cellRef = XLSX.utils.encode_cell({ r: 4, c })
      if (ws[cellRef]) {
        ws[cellRef].s = {
          fill: { fgColor: { rgb: '166534' } },
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          border: { top: HEADER_BORDER, bottom: HEADER_BORDER },
        }
      }
    }

    ws['!views'] = [{ state: 'frozen', ySplit: 5, showGridLines: true }]
    if (cleanRows.length > 0) {
      ws['!autofilter'] = {
        ref: XLSX.utils.encode_range({ s: { r: 4, c: 0 }, e: { r: 4 + cleanRows.length, c: lastColIdx } }),
      }
    }

    XLSX.utils.book_append_sheet(wb, ws, sheetName)
  })

  XLSX.writeFile(wb, cleanFilename)
}

/**
 * Backwards-compatible helper matching legacy downloadExcel signature
 */
export const downloadExcel = (filename, sheetName, headers, dataRows, title = '') => {
  exportStyledExcel({
    filename,
    sheetName,
    title: title || sheetName || "B'GROCERIES DATA EXPORT",
    headers,
    data: dataRows,
  })
}

export default exportStyledExcel
