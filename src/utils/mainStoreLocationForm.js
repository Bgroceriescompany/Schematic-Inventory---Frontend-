import { mainStoreCode } from './mainStoreCode';

const upper = value => String(value ?? '').trim().toUpperCase();
const codeKey = code => {
  const parsed = mainStoreCode(upper(code), { area: 'STORE' });
  return parsed ? `${parsed.fixture}|${parsed.face}|${Number(parsed.bay)}|${parsed.level}` : upper(code);
};
export function workbookLocationCode(form) {
  const fixture = upper(form.fixture);
  const face = upper(form.face);
  const bay = String(Number(form.fixtureBay)).padStart(form.bayWidth || 1, '0');
  const level = upper(form.level);
  if (/^CH\d+$/.test(fixture)) return `${fixture}-${level}`;
  if (/^R\d+$/.test(fixture)) return `${fixture}-${face}${bay}-${level}`;
  return `${fixture}-${face}${bay}${level}`;
}

export function mainStoreTemplateForm(template, locations, defaults) {
  const code = upper(template?.code || template?.fullCode);
  const parsed = mainStoreCode(code, { area: 'STORE' });
  const parts = code.split('-');
  const form = {
    ...defaults, area: 'STORE', id: null, active: true, isAutoCode: true,
    codeFormat: parsed ? 'workbook' : 'standard',
    store: template?.store || parts.length >= 7 && parts[0] || defaults.store,
    zone: template?.zone || parts.length >= 7 && parts[1] || defaults.zone,
    zoneName: template?.zoneName || defaults.zoneName,
    zoneNameKm: template?.zoneNameKm || defaults.zoneNameKm,
    aisle: template?.aisle || template?.round || parts.length >= 7 && parts[2] || defaults.aisle,
    side: template?.side || parts.length >= 7 && parts[3] || defaults.side,
    bay: template?.bay || template?.block || parts.length >= 7 && parts[4] || defaults.bay,
    shelf: template?.shelf || template?.cell || parts.length >= 7 && parts[5] || defaults.shelf,
    position: template?.position || parts.length >= 7 && parts[6] || defaults.position,
    categoryDesc: template?.categoryDesc || template?.categoryEn || '', categoryKm: template?.categoryKm || '',
    linkedStoreLocations: [], linkedStoreLocation: '', linkedStockRoom: '', stockRoomLocation: '', linkedWarehouseLocations: [],
    remark: '', barcode: '',
  };
  const existing = new Set(locations.map(item => codeKey(item.code || item.fullCode)));
  if (parsed) {
    Object.assign(form, { fixture: parsed.fixture, face: parsed.face, fixtureBay: Number(parsed.bay), level: parsed.level,
      bayWidth: code.match(/-[A-C](\d+)/)?.[1].length || 1 });
    // Keep the chosen fixture/bay where possible; never overwrite a used slot.
    for (let offset = 0; offset < 10000; offset++) {
      const step = Math.floor(offset / 7);
      form.level = String.fromCharCode(65 + offset % 7);
      if (/^CH\d+$/.test(parsed.fixture)) form.fixture = `CH${Number(parsed.fixture.slice(2)) + step}`;
      else form.fixtureBay = Number(parsed.bay) + step;
      form.code = workbookLocationCode(form);
      if (!existing.has(codeKey(form.code))) break;
    }
  } else {
    const prefix = [form.store, form.zone, form.aisle, form.side, form.bay, form.shelf].map(upper).join('-');
    let position = Math.max(1, Number(upper(form.position).replace(/^P/, '')) || 1);
    while (existing.has(`${prefix}-P${String(position).padStart(2, '0')}`)) position++;
    form.position = `P${String(position).padStart(2, '0')}`;
    form.code = `${prefix}-${form.position}`;
  }
  form.barcode = form.code;
  return form;
}

export function validateMainStoreCode(code, locations, id = null) {
  const clean = upper(code);
  const parsed = mainStoreCode(clean, { area: 'STORE' });
  if (parsed && Number(parsed.bay) < 1) throw new Error('Bay number must be at least 1.');
  if (!mainStoreCode(clean, { area: 'STORE' }) && !/^BG\d+-[A-Z0-9]+-[A-Z0-9]+-(L|R|BOTH|ENDCAP)-[A-Z0-9]+-[A-Z0-9]+-[A-Z0-9]+$/.test(clean)) {
    throw new Error('Use a Main Store code matching your existing workbook or BG store format.');
  }
  if (locations.some(item => (id == null || String(item.id) !== String(id)) && codeKey(item.code || item.fullCode) === codeKey(clean))) {
    throw new Error(`Location ${clean} already exists. Choose an unused location code.`);
  }
  return clean;
}
