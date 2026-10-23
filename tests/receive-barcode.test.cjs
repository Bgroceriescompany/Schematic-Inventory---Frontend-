const test = require('node:test')
const assert = require('node:assert/strict')

// Replicate pure helper functions exported from ReceiveProductsCreate logic
const getBaseBarcode = (line) => {
  if (!line) return 'ITEM-001'
  const bc = line.barCode || line.raw?.barCode || line.raw?.barcode
  if (bc && bc !== '—' && String(bc).trim()) return String(bc).trim()
  const code = line.code || line.raw?.code
  if (code && String(code).trim()) return String(code).trim()
  return line.productId ? `PRD-${line.productId}` : 'ITEM-001'
}

const generateBarcodesForQty = (line, qty, mode = 'product') => {
  const count = Math.max(0, Math.floor(Number(qty) || 0))
  if (count <= 0) return []
  const base = getBaseBarcode(line)
  const hasRealBarcode = Boolean(line.barCode && line.barCode !== '—' && String(line.barCode).trim())

  const results = []
  for (let idx = 0; idx < count; idx++) {
    if (mode === 'product') {
      if (hasRealBarcode) {
        results.push({ serial: base, qty: 1 })
      } else {
        const suffix = String(idx + 1).padStart(count >= 100 ? 3 : 2, '0')
        results.push({ serial: `${base}-${suffix}`, qty: 1 })
      }
    } else if (mode === 'sequential') {
      const suffix = String(idx + 1).padStart(count >= 100 ? 3 : 2, '0')
      results.push({ serial: `${base}-${suffix}`, qty: 1 })
    } else if (mode === 'sn') {
      const yr = new Date().getFullYear()
      const seq = String(1000 + idx + 1).padStart(5, '0')
      results.push({ serial: `SN-${yr}${seq}`, qty: 1 })
    } else {
      results.push({ serial: base, qty: 1 })
    }
  }
  return results
}

test('getBaseBarcode returns manufacturer barcode when present, or product code when missing', () => {
  // Case 1: Product has real manufacturer barcode
  const p1 = { code: 'PRD-101', barCode: '8851234567890', productId: 101 }
  assert.equal(getBaseBarcode(p1), '8851234567890')

  // Case 2: Product has empty or dash barcode as seen in user screenshot
  const p2 = { code: 'PRD-0001', barCode: '—', productId: 1 }
  assert.equal(getBaseBarcode(p2), 'PRD-0001')

  // Case 3: Product has raw fallback
  const p3 = { productId: 42, raw: { barcode: '12345678' } }
  assert.equal(getBaseBarcode(p3), '12345678')

  // Case 4: No code or barcode
  const p4 = { productId: 99 }
  assert.equal(getBaseBarcode(p4), 'PRD-99')
})

test('generateBarcodesForQty auto-fills correct unit barcodes based on quantity', () => {
  // Product with real barcode
  const line1 = { code: 'PRD-001', barCode: '885001', productId: 1 }
  const r1 = generateBarcodesForQty(line1, 3, 'product')
  assert.equal(r1.length, 3)
  assert.deepEqual(r1.map((s) => s.serial), ['885001', '885001', '885001'])

  // Product without barcode (dash '—' like user screenshot): generates sequential unit codes
  const line2 = { code: 'PRD-0001', barCode: '—', productId: 1 }
  const r2 = generateBarcodesForQty(line2, 3, 'product')
  assert.equal(r2.length, 3)
  assert.deepEqual(r2.map((s) => s.serial), ['PRD-0001-01', 'PRD-0001-02', 'PRD-0001-03'])

  // Sequential mode
  const r3 = generateBarcodesForQty(line1, 2, 'sequential')
  assert.deepEqual(r3.map((s) => s.serial), ['885001-01', '885001-02'])

  // Unique SN mode
  const yr = new Date().getFullYear()
  const r4 = generateBarcodesForQty(line1, 2, 'sn')
  assert.equal(r4.length, 2)
  assert.match(r4[0].serial, new RegExp(`^SN-${yr}`))

  // Edge cases
  assert.deepEqual(generateBarcodesForQty(line1, 0), [])
  assert.deepEqual(generateBarcodesForQty(line1, -5), [])
})
