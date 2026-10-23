import * as XLSX from 'xlsx';

export const normalizeHeader = value => String(value ?? '').replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

export async function readImportBuffer(file) {
  if (!file || !/\.(xlsx|xls|xlsm|csv)$/i.test(file.name)) throw new Error('Choose an Excel (.xlsx, .xls, .xlsm) or CSV file.');
  if (!file.size) throw new Error('This file is empty.');
  if (file.size > 20 * 1024 * 1024) throw new Error('This file exceeds 20 MB. Split it into smaller workbooks.');
  return file.arrayBuffer();
}

export function readImportWorkbook(buffer) {
  let workbook;
  try { workbook = XLSX.read(buffer, { type: 'array', cellText: true, cellFormula: true }); }
  catch { throw new Error('Cannot read this workbook. Open it in Excel and save a new, unprotected .xlsx copy.'); }
  const visible = workbook.SheetNames.filter((name, i) => !workbook.Workbook?.Sheets?.[i]?.Hidden && workbook.Sheets[name]?.['!ref']);
  if (!visible.length) throw new Error('The workbook contains no visible data sheets.');
  for (const name of visible) {
    const sheet = workbook.Sheets[name];
    const range = XLSX.utils.decode_range(sheet['!ref']);
    if (range.e.r >= 50000 || range.e.c >= 256) throw new Error(`Sheet "${name}" exceeds 50,000 rows or 256 columns. Remove unused formatting or split the sheet.`);
    for (const [address, cell] of Object.entries(sheet)) {
      if (address.startsWith('!')) continue;
      if (cell.t === 'e' || (cell.f && cell.v == null)) throw new Error(`Sheet "${name}", cell ${address}: fix the Excel error or recalculate and save before importing.`);
    }
  }
  return { ...workbook, SheetNames: visible };
}

export function readImportTable(workbook, aliases, sheetName) {
  const candidates = (sheetName ? [sheetName] : workbook.SheetNames).map(name => {
    const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, raw: false, defval: '', blankrows: true });
    let headerIndex = -1, score = 0;
    matrix.slice(0, 30).forEach((row, i) => {
      const found = new Set(row.map(normalizeHeader).filter(h => aliases[h]));
      if (found.size > score) { score = found.size; headerIndex = i; }
    });
    return { name, matrix, headerIndex, score };
  }).filter(c => c.score > 0);
  if (!candidates.length) throw new Error('No recognized column headers found in the first 30 rows. Use the import template.');
  if (candidates.length > 1) throw new Error(`Multiple data sheets found (${candidates.map(c => c.name).join(', ')}). Import one data sheet per workbook to avoid silently skipping records.`);
  const { name, matrix, headerIndex } = candidates[0];
  const headers = matrix[headerIndex].map(h => String(h).trim());
  const mapped = headers.map(h => aliases[normalizeHeader(h)]).filter(Boolean);
  if (new Set(mapped).size !== mapped.length) throw new Error(`Sheet "${name}" contains duplicate columns for the same field. Remove duplicate headers.`);
  const records = matrix.slice(headerIndex + 1).map((cells, i) => ({ cells: cells.map(c => String(c ?? '').trim()), row: headerIndex + i + 2 })).filter(r => r.cells.some(Boolean));
  if (!records.length) throw new Error(`Sheet "${name}" has headers but no data rows.`);
  return { headers, rows: records.map(r => r.cells), rowNumbers: records.map(r => r.row), sheetName: name };
}
