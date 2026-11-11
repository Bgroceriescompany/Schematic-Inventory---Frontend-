import { exportStyledExcel } from './excelExport.js';

// Render thumbnails at export time: embedded PNGs work offline in Excel.
export function loadReportThumbnail(src) {
  if (!src || typeof src !== 'string') return Promise.resolve(null);
  return new Promise(resolve => {
    const image = new Image();
    const finish = value => { clearTimeout(timer); image.onload = image.onerror = null; resolve(value); };
    const timer = setTimeout(() => finish(null), 10000);
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
        const context = canvas.getContext('2d');
        const scale = Math.min(116 / image.naturalWidth, 116 / image.naturalHeight);
        const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
        context.drawImage(image, (128 - width) / 2, (128 - height) / 2, width, height);
        finish(canvas.toDataURL('image/png'));
      } catch { finish(null); }
    };
    image.onerror = () => finish(null);
    image.src = src;
  });
}

export async function buildPhotoReport(opts, loadImage = loadReportThumbnail) {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const direct = Array.isArray(opts.images);
  await workbook.xlsx.load(exportStyledExcel({ ...opts, returnBuffer: true,
    headers: direct ? ['Picture', ...opts.headers] : opts.headers,
    data: direct ? opts.data.map(row => ['', ...row]) : opts.data,
  }));
  let sheet = workbook.worksheets[0], startRow = 6, sources = opts.images || [];
  if (opts.pictureRows) {
    sheet = workbook.addWorksheet('Product Pictures');
    sheet.addRow(['Picture', 'Document / Reference', 'Product code', 'Product', 'Quantity']);
    for (const row of opts.pictureRows) sheet.addRow(['', row.reference || '', row.sku || '', row.name || '', row.quantity ?? '']);
    sheet.columns.forEach((col, index) => { col.width = [14, 30, 22, 42, 14][index]; });
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF166534' } };
    sheet.getRow(1).height = 26;
    sheet.autoFilter = { from: 'A1', to: `E${Math.max(1, opts.pictureRows.length + 1)}` };
    startRow = 2; sources = opts.pictureRows.map(row => row.src);
  }
  sheet.getColumn(1).width = 14;
  sheet.views = [{ state: 'frozen', ySplit: startRow - 1 }];
  sheet.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${startRow - 1}:${startRow - 1}` };
  // Cache identical product pictures and bound concurrent image loading.
  const unique = [...new Set(sources.filter(Boolean))], cache = new Map();
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(6, unique.length) }, async () => {
    while (cursor < unique.length) { const src = unique[cursor++]; try { cache.set(src, await loadImage(src)); } catch { cache.set(src, null); } }
  }));
  const imageIds = new Map(); let unavailable = 0;
  sources.forEach((src, index) => {
    const row = sheet.getRow(startRow + index); row.height = 60;
    row.alignment = { vertical: 'middle', wrapText: true };
    const data = cache.get(src);
    if (!data) { row.getCell(1).value = src ? 'Picture unavailable' : 'No picture'; if (src) unavailable++; return; }
    if (!imageIds.has(src)) imageIds.set(src, workbook.addImage({ base64: data, extension: 'png' }));
    sheet.addImage(imageIds.get(src), { tl: { col: 0.15, row: startRow + index - 1 + 0.05 }, ext: { width: 72, height: 72 }, editAs: 'oneCell' });
  });
  return { workbook, unavailable };
}

export async function exportPhotoReport(opts) {
  const { workbook, unavailable } = await buildPhotoReport(opts);
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a'); link.href = url; link.download = opts.filename; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return unavailable;
}

export async function waitForReportPictures(root) {
  await Promise.all([...root.querySelectorAll('.product-picture img')].map(img => new Promise(resolve => {
    const finish = () => { clearTimeout(timer); img.removeEventListener('load', finish); img.removeEventListener('error', finish); resolve(); };
    const timer = setTimeout(finish, 10000);
    img.addEventListener('load', finish); img.addEventListener('error', finish);
    img.loading = 'eager';
    if (img.complete) finish();
  })));
}
