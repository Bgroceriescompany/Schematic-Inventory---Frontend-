import { adminLocationCodeAPI } from '../api/api'
import { toLocationArray } from '../utils/planogramData'
import { locationArea } from '../utils/locationArea'

const codeOf = location => location.code || location.fullCode || ''
const storesOf = location => toLocationArray(location.linkedStoreLocations ?? location.linkedStoreLocation ?? location.mainStoreLocationCode)
const roomsOf = location => toLocationArray(location.linkedStockRoom ?? location.stockRoomLocation ?? location.stockRoomLocationCode)
const warehousesOf = location => toLocationArray(location.linkedWarehouseLocations ?? location.linkedWarehouse)
const storeFields = links => ({ linkedStoreLocations: links, linkedStoreLocation: links.join(', '), mainStoreLocationCode: links.join(', ') })
const roomFields = links => ({ linkedStockRoom: links.join(', '), stockRoomLocation: links.join(', '), stockRoomLocationCode: links.join(', ') })
const warehouseFields = links => ({ linkedWarehouseLocations: links, linkedWarehouse: links.join(', ') })
const relations = {
  STORE: [{ area: 'STOCK_ROOM', read: roomsOf, write: roomFields }],
  STOCK_ROOM: [{ area: 'STORE', read: storesOf, write: storeFields }, { area: 'WAREHOUSE', read: warehousesOf, write: warehouseFields }],
  WAREHOUSE: [{ area: 'STOCK_ROOM', read: roomsOf, write: roomFields }],
}

// Save both sides of a location link, including removing obsolete reverse links.
export async function saveLinkedLocation(location, locations, api = adminLocationCodeAPI, canArea = null) {
  const code = codeOf(location)
  const area = locationArea(location)
  const edges = relations[area]
  const original = locations.find(item => location.id && String(item.id) === String(location.id))
  if (canArea) {
    if (!canArea(area, location.id ? 'edit' : 'create')) throw new Error('You cannot modify location codes in this area.')
    for (const edge of edges) {
      const before = original ? edge.read(original) : []
      const after = edge.read(location)
      const changed = JSON.stringify(before) !== JSON.stringify(after) || (before.length && codeOf(original) !== code)
      const reverse = relations[edge.area].find(e => e.area === area)
      const reverseChanges = locations.some(other => locationArea(other) === edge.area && (() => {
        const previous = reverse.read(other)
        const next = previous.filter(value => value !== code && value !== codeOf(original || location))
        if (after.includes(codeOf(other))) next.push(code)
        return JSON.stringify(previous) !== JSON.stringify(next)
      })())
      if ((changed || reverseChanges) && !(canArea(area, 'link') && canArea(edge.area, 'link') && canArea(edge.area, 'edit'))) {
        throw new Error('Changing linked locations requires link and edit permissions for both areas.')
      }
    }
  }
  if (original && locationArea(original) !== area) throw new Error('A linked location cannot be moved to another area. Create a new location in that area instead.')
  if (area === 'WAREHOUSE' && storesOf(location).length) throw new Error('Warehouse locations link to Stock Room. Main Store locations must be linked through Stock Room.')
  if (area === 'STORE' && warehousesOf(location).length) throw new Error('Main Store locations link to Stock Room. Warehouse locations must be linked through Stock Room.')
  for (const edge of edges) {
    for (const link of edge.read(location)) {
      if (!locations.some(item => codeOf(item) === link && locationArea(item) === edge.area)) {
        throw new Error(`Linked location ${link} is missing or does not belong to ${edge.area}.`)
      }
    }
  }
  const payload = { ...original, ...location }
  for (const edge of edges) Object.assign(payload, edge.write(edge.read(location)))
  const result = location.id
    ? await api.update(location.id, payload)
    : await api.create(payload)
  const saved = result.data
  const changed = [saved]
  for (const other of locations) {
    const edge = edges.find(edge => edge.area === locationArea(other))
    if (!edge) continue
    const reverse = relations[edge.area].find(edge => edge.area === area)
    const previous = reverse.read(other)
    const next = previous.filter(value => value !== code && value !== codeOf(original || location))
    if (edge.read(location).includes(codeOf(other))) next.push(code)
    if (JSON.stringify(previous) === JSON.stringify(next)) continue
    const payload = { ...other, ...reverse.write(next) }
    try {
      changed.push((await api.update(other.id || codeOf(other), payload)).data)
    } catch (error) {
      throw new Error(`Location saved, but the reverse link for ${codeOf(other)} failed. Retry saving: ${error.message}`)
    }
  }
  return { saved, changed }
}
