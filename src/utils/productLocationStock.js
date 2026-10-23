import { locationArea } from './locationArea.js'

export const STOCK_AREAS = [
  { id: 'RECEIVING', en: 'Receive Stage', kh: 'Receive Stage' },
  { id: 'STORE', en: 'Main Store', kh: 'ហាងសំខាន់' },
  { id: 'STOCK_ROOM', en: 'Stock Room', kh: 'ឃ្លាំងស្តុក' },
  { id: 'WAREHOUSE', en: 'Warehouse', kh: 'ឃ្លាំង' },
]
const text = value => String(value ?? '').trim()
const code = value => text(value).toUpperCase()
export const isReceivingLocation = row => text(row.locationId || row.id) === 'loc-staging-rcv' ||
  ['RECEIVING-STAGE', 'BG01-SR-RCV-A-B01-A'].includes(code(row.locationCode || row.code || row.fullCode))
export const stockFlowArea = row => isReceivingLocation(row) ? 'RECEIVING' : code(row.locationArea || row.area) || locationArea(row)
const values = value => Array.isArray(value) ? value : value == null || value === '' ? [] : [value]
export const locationStockKey = row => `${row.locationArea}:${code(row.locationCode || row.locationFullCode) || text(row.locationId)}`

// Stock is paginated by batch/location, not by product. Load the complete ledger.
export async function loadAllLocationStock(getPage) {
  const rows = []
  const seen = new Set()
  for (let page = 0; page < 10000; page++) {
    const response = await getPage({ page, size: 500 })
    if (response?.success === false) throw new Error('Location stock could not be loaded')
    const data = response?.data
    const content = Array.isArray(data) ? data : data?.content
    if (!Array.isArray(content)) throw new Error('Invalid location stock response')
    for (const row of content) {
      if (row.id != null && seen.has(String(row.id))) continue
      if (row.id != null) seen.add(String(row.id))
      rows.push(row)
    }
    if (Array.isArray(data) || data.last === true ||
      (Number.isInteger(data.totalPages) && page + 1 >= data.totalPages) ||
      (!Number.isInteger(data.totalPages) && data.last !== false && content.length < 500)) return rows
    if (!content.length) throw new Error('Incomplete location stock response')
  }
  throw new Error('Location stock pagination did not finish')
}

export function buildProductLocationIndex(stockRows = [], locations = []) {
  const index = new Map()
  const byId = new Map(locations.map(l => [text(l.id), l]))
  const byCode = new Map(locations.map(l => [code(l.code || l.fullCode), l]))
  const add = (kind, key, row) => {
    if (!text(key)) return
    const identity = `${kind}:${kind === 'sku' ? code(key) : text(key)}`
    if (!index.has(identity)) index.set(identity, [])
    index.get(identity).push(row)
  }
  stockRows.forEach(row => {
    const location = byId.get(text(row.locationId)) || byCode.get(code(row.locationCode || row.locationFullCode))
    const explicit = code(row.locationArea || location?.area)
    const locationCode = row.locationCode || row.locationFullCode || location?.code || location?.fullCode || ''
    const normalized = { ...row, locationCode,
      locationArea: isReceivingLocation({ ...row, locationCode }) ? 'RECEIVING' : STOCK_AREAS.some(a => a.id === explicit) ? explicit : locationCode ? locationArea({ code: locationCode }) : 'UNKNOWN',
      qty: row.qty != null && text(row.qty) !== '' && Number.isFinite(Number(row.qty)) ? Number(row.qty) : null,
    }
    add('id', row.productId, normalized)
    add('sku', row.productSku, normalized)
  })
  locations.forEach(location => {
    const row = { locationId: location.id, locationCode: location.code || location.fullCode || '',
      locationArea: locationArea(location), qty: null, assignmentOnly: true }
    new Set([...values(location.productIds), ...values(location.productId)]).forEach(id => add('id', id, row))
    new Set([...values(location.assignedProducts), ...values(location.assignedProductSkus), ...values(location.assignedProductSku)]).forEach(sku => add('sku', sku, row))
  })
  return index
}

export function getProductLocationRows(product, index) {
  const rows = [...new Set([
    ...(index.get(`id:${text(product.id)}`) || []),
    ...(index.get(`sku:${code(product.code || product.sku)}`) || []),
  ])]
  const stock = rows.filter(r => !r.assignmentOnly)
  const occupied = new Set(stock.map(locationStockKey))
  for (const row of rows.filter(r => r.assignmentOnly)) {
    const key = locationStockKey(row)
    if (!occupied.has(key)) { stock.push(row); occupied.add(key) }
  }
  return stock
}

export function selectLocationStock(rows = [], area = 'ALL', location = 'ALL') {
  return rows.filter(row => (area === 'ALL' || row.locationArea === area) && (location === 'ALL' || locationStockKey(row) === location))
}
export function sumLocationStock(rows = []) {
  return rows.reduce((sum, row) => sum + (Number.isFinite(row.qty) ? row.qty : 0), 0)
}
export function locationQuantity(rows = []) {
  return rows.some(row => Number.isFinite(row.qty)) ? sumLocationStock(rows) : null
}
export function getLocationOptions(products, area = 'ALL') {
  const options = new Map()
  for (const product of products) for (const row of selectLocationStock(product.stockLocations, area)) {
    const key = locationStockKey(row)
    if (!options.has(key)) options.set(key, { key, code: row.locationCode || row.locationFullCode || row.locationId || 'Unknown location', area: row.locationArea })
  }
  return [...options.values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }) || a.area.localeCompare(b.area))
}
