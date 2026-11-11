// Build once per data snapshot; preserve Array.find's first-match semantics.
export function indexBy(items, key) {
  const result = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (item && !result.has(item[key])) result.set(item[key], item);
  }
  return result;
}

export function groupBy(items, key) {
  const result = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item) continue;
    const group = result.get(item[key]);
    if (group) group.push(item);
    else result.set(item[key], [item]);
  }
  return result;
}

export function buildLocationIndex(db) {
  const floors = indexBy(db.floors, 'id');
  const tables = indexBy(db.tables, 'id');
  const blocksByZone = new Map();
  for (const block of db.blocks || []) {
    if (!block) continue;
    const floor = floors.get(block.floorId);
    const table = floor && tables.get(floor.tableId);
    if (!table) continue;
    const group = blocksByZone.get(table.zoneId);
    if (group) group.push(block);
    else blocksByZone.set(table.zoneId, [block]);
  }
  const mappings = new Map();
  for (const mapping of db.mappings || []) {
    if (!mapping) continue;
    for (const id of [mapping.storeBlockId, mapping.stockBlockId]) {
      if (!mappings.has(id)) mappings.set(id, mapping);
    }
  }
  return {
    floors, tables, zones: indexBy(db.zones, 'id'),
    products: indexBy(db.products, 'id'), mappings, blocksByZone,
    tablesByZone: groupBy(db.tables, 'zoneId'),
    floorsByTable: groupBy(db.floors, 'tableId'),
    blocksByFloor: groupBy(db.blocks, 'floorId'),
  };
}
