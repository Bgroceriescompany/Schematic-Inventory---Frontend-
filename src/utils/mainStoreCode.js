// Workbook formats only. Explicit reserve/warehouse records keep their own rules.
export function mainStoreCode(code, record = {}) {
  if (record.area && record.area !== 'STORE') return null;
  const value = String(code || '').trim().toUpperCase();
  let m = value.match(/^(R\d+)-([AB])(\d+)-([A-G])$/);
  if (!m) m = value.match(/^((?:DAI|FRZ|FRU|HOT|ICECREAM|RTC|RTE|REF|VEG|DISP)\d+)-([A-C])(\d+)([A-G])$/);
  if (!m) {
    const ch = value.match(/^(CH\d+)-([A-G])$/);
    if (ch) m = [value, ch[1], 'A', '1', ch[2]];
  }
  if (!m) return null;
  return { fixture: m[1], face: m[2], bay: m[3].padStart(2, '0'), level: m[4], bayCode: m[2] + m[3].padStart(2, '0') };
}
