import { locationArea } from './locationArea';

const keyOf = value => String(value || '').trim().toUpperCase();
const codeOf = value => String(value?.code || value?.fullCode || value?.locationCode || '').trim();
const codesOf = value => [...new Set((Array.isArray(value) ? value : String(value || '').split(',')).map(code => String(code).trim()).filter(Boolean))];
const fields = {
  STORE: ['linkedStoreLocations', 'linkedStoreLocation', 'mainStoreLocationCode', 'mainStoreLocation', 'storeLocationCode'],
  STOCK_ROOM: ['linkedStockRoom', 'stockRoomLocation', 'stockRoomLocationCode', 'stockLocationCode'],
  WAREHOUSE: ['linkedWarehouseLocations', 'linkedWarehouse'],
};
const allowed = { STORE: ['STOCK_ROOM'], STOCK_ROOM: ['STORE', 'WAREHOUSE'], WAREHOUSE: ['STOCK_ROOM'] };

// An explicitly empty canonical field is an unlink, not a reason to revive an alias.
function linksOf(record, targetArea) {
  for (const field of fields[targetArea]) {
    if (record?.[field] !== undefined && record[field] !== null) return codesOf(record[field]);
  }
  return [];
}

/** Resolve the actual STORE ↔ STOCK_ROOM ↔ WAREHOUSE graph, including reverse links. */
export function resolveLocationConnections(code, block, db = {}, locations) {
  const targetCode = String(code || codeOf(block)).trim();
  const blocks = Array.isArray(db.blocks) ? db.blocks : [];
  const records = Array.isArray(locations) ? locations : (db.locationCodes || []);
  const authoritative = Array.isArray(locations);
  const nodes = new Map();
  const aliases = new Map();
  const blocksById = new Map(blocks.map(item => [item.id, item]));
  const blocksByCode = new Map(blocks.map(item => [keyOf(codeOf(item)), item]));
  const floors = new Map((db.floors || []).map(item => [item.id, item]));
  const tables = new Map((db.tables || []).map(item => [item.id, item]));
  const zones = new Map((db.zones || []).map(item => [item.id, item]));
  const areaOfBlock = item => {
    const floor = floors.get(item?.floorId);
    const table = tables.get(floor?.tableId);
    return item?.area || zones.get(table?.zoneId)?.area;
  };
  const entityByCode = new Map(records.map(item => [keyOf(codeOf(item)), item]));
  const addNode = (item, backingBlock) => {
    const itemCode = codeOf(item);
    if (!itemCode) return;
    const key = keyOf(itemCode);
    // Entity data replaces block link fields, including explicit unlinks.
    const record = { ...item };
    const node = { code: itemCode, area: locationArea(record), record, block: backingBlock || null, available: true };
    nodes.set(key, node);
    aliases.set(key, key);
    if (item.fullCode) aliases.set(keyOf(item.fullCode), key);
  };
  for (const item of blocks) {
    if (!item) continue;
    const entity = entityByCode.get(keyOf(codeOf(item)));
    if (authoritative && !entity && item.id !== block?.id) continue;
    if (!entity) addNode({ ...item, area: areaOfBlock(item) }, item);
  }
  for (const item of records) {
    if (!item) continue;
    const backingBlock = blocksById.get(item.blockId) || blocksByCode.get(keyOf(codeOf(item)));
    addNode(item, backingBlock);
  }
  const targetKey = aliases.get(keyOf(targetCode)) || keyOf(targetCode);
  if (!nodes.has(targetKey)) {
    const matchingBlock = block && keyOf(codeOf(block)) === keyOf(targetCode) ? block : null;
    addNode({ ...(matchingBlock || {}), code: targetCode, area: areaOfBlock(matchingBlock) || locationArea({ code: targetCode }) }, matchingBlock);
  }
  const target = nodes.get(targetKey);
  const edges = new Map();
  const edgeNodes = new Map();
  const connect = (source, targetCode, expectedArea) => {
    const key = aliases.get(keyOf(targetCode)) || keyOf(targetCode);
    if (!key || key === keyOf(source.code)) return;
    const other = nodes.get(key);
    if (other && other.area !== expectedArea) return;
    const linked = other || { code: String(targetCode).trim(), area: expectedArea, available: false, record: null, block: null };
    const edgeKey = other ? key : `${expectedArea}:${key}`;
    edgeNodes.set(edgeKey, linked);
    const sourceKey = keyOf(source.code);
    if (!edges.has(sourceKey)) edges.set(sourceKey, new Set());
    edges.get(sourceKey).add(edgeKey);
    if (other) {
      if (!edges.has(key)) edges.set(key, new Set());
      edges.get(key).add(sourceKey);
    }
  };
  for (const node of nodes.values()) {
    for (const targetArea of allowed[node.area]) {
      for (const linkedCode of linksOf(node.record, targetArea)) connect(node, linkedCode, targetArea);
    }
  }
  const matchedMappings = [];
  for (const mapping of db.mappings || []) {
    const storeBlock = blocksById.get(mapping.storeBlockId);
    const roomBlock = blocksById.get(mapping.stockBlockId);
    const storeKey = aliases.get(keyOf(codeOf(storeBlock) || mapping.storeCode)) || keyOf(codeOf(storeBlock) || mapping.storeCode);
    const roomKey = aliases.get(keyOf(codeOf(roomBlock) || mapping.stockCode)) || keyOf(codeOf(roomBlock) || mapping.stockCode);
    const store = nodes.get(storeKey);
    const room = nodes.get(roomKey);
    if (store?.area !== 'STORE' || room?.area !== 'STOCK_ROOM') continue;
    // When API entities have explicit link fields, old mapping rows cannot undo an unlink.
    const hasEntityLinks = [store, room].some(node => fields[node.area === 'STORE' ? 'STOCK_ROOM' : 'STORE'].some(field => node.record?.[field] !== undefined && node.record[field] !== null));
    if (!hasEntityLinks) connect(store, room.code, 'STOCK_ROOM');
    if ((storeKey === targetKey || roomKey === targetKey) && edges.get(storeKey)?.has(roomKey)) matchedMappings.push(mapping);
  }
  const neighbors = (key, area) => [...(edges.get(key) || [])].map(link => nodes.get(link) || edgeNodes.get(link))
    .filter(node => node?.area === area).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const stockRooms = neighbors(targetKey, 'STOCK_ROOM');
  const mainStores = neighbors(targetKey, 'STORE');
  const warehouses = neighbors(targetKey, 'WAREHOUSE');
  const paths = stockRooms.map(room => ({
    stockRoom: room,
    warehouses: neighbors(keyOf(room.code), 'WAREHOUSE'),
    mainStores: neighbors(keyOf(room.code), 'STORE'),
  }));
  const unique = nodes => [...new Map(nodes.map(node => [keyOf(node.code), node])).values()];
  const upstreamWarehouses = target?.area === 'STORE' ? unique(paths.flatMap(path => path.warehouses)) : warehouses;
  const downstreamStores = target?.area === 'WAREHOUSE' ? unique(paths.flatMap(path => path.mainStores)) : mainStores;
  return {
    targetCode: target?.code || targetCode,
    target,
    area: target?.area || 'STORE',
    isStockRoom: target?.area === 'STOCK_ROOM',
    isWarehouse: target?.area === 'WAREHOUSE',
    isLinked: !!(stockRooms.length || mainStores.length || warehouses.length),
    stockRooms, mainStores, warehouses, paths, upstreamWarehouses, downstreamStores,
    stockRoomCodes: stockRooms.map(node => node.code),
    linkedStoreCodes: downstreamStores.map(node => node.code),
    warehouseCodes: upstreamWarehouses.map(node => node.code),
    primaryStockRoom: stockRooms[0]?.code || null,
    primaryStoreCode: downstreamStores[0]?.code || null,
    primaryWarehouseCode: upstreamWarehouses[0]?.code || null,
    mappings: matchedMappings,
  };
}
