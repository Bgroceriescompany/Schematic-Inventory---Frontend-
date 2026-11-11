export const LABEL_AREA_FEATURES = {
  STORE: 'labels_area_store',
  STOCK_ROOM: 'labels_area_stock_room',
  WAREHOUSE: 'labels_area_warehouse',
};

export function labelAreaPermission(area, permission, isAdmin = false) {
  const feature = LABEL_AREA_FEATURES[area];
  if (!feature) return 'NO_ACCESS';
  return isAdmin ? 'MODIFY' : permission('labels', feature);
}

export function canPrintLabelAreas(areas, permission, isAdmin = false) {
  return areas.length > 0 && areas.every(area => labelAreaPermission(area, permission, isAdmin) === 'MODIFY');
}
