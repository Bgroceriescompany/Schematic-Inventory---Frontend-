import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { buildPhotoReport, waitForReportPictures } from '../src/utils/reportPhotoExport.js';
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=';
test('Excel embeds pictures against the correct rows and preserves codes, numbers and missing-image rows', async () => {
  let loads = 0;
  const { workbook, unavailable } = await buildPhotoReport({ headers: ['SKU', 'Quantity'], data: [['00123', 2], ['00456', 3], ['00789', 4], ['01000', 5]], images: ['same', 'same', 'bad', null] }, async src => { loads++; return src === 'bad' ? null : png; });
  const reopened = new ExcelJS.Workbook(); await reopened.xlsx.load(await workbook.xlsx.writeBuffer());
  const sheet = reopened.worksheets[0];
  assert.equal(loads, 2); assert.equal(unavailable, 1);
  assert.equal(sheet.getCell('B6').value, '00123'); assert.equal(sheet.getCell('C7').value, 3);
  assert.equal(sheet.getImages().length, 2);
  assert.equal(sheet.getImages()[0].range.tl.nativeRow, 5);
  assert.equal(sheet.getImages()[1].range.tl.nativeRow, 6);
  assert.equal(sheet.getCell('A8').value, 'Picture unavailable');
  assert.equal(sheet.getCell('A9').value, 'No picture');
});
test('document picture details include every line without repeating summary costs', async () => {
  const { workbook } = await buildPhotoReport({ headers: ['Reference', 'Total Cost'], data: [['GRN-1', 12]], pictureRows: [
    {reference:'GRN-1',sku:'001',name:'First',quantity:2,src:'a'},
    {reference:'GRN-1',sku:'002',name:'Second',quantity:3,src:'b'},
    {reference:'GRN-1',sku:'003',name:'Third',quantity:4,src:'c'},
  ] }, async () => png);
  assert.equal(workbook.worksheets[0].getCell('B6').value, 12);
  const pictures = workbook.getWorksheet('Product Pictures');
  assert.equal(pictures.getImages().length, 3);
  assert.equal(pictures.getCell('D4').value, 'Third');
  assert.equal(pictures.getCell('E4').value, 4);
});
test('print waits for off-screen pictures and handles broken images', async () => {
  const listeners = new Map(); const img = {complete:false, loading:'lazy',addEventListener:(event,fn)=>listeners.set(event,fn),removeEventListener:event=>listeners.delete(event)};
  const ready = waitForReportPictures({ querySelectorAll:()=>[img] });
  assert.equal(img.loading, 'eager'); listeners.get('error')(); await ready;
  assert.equal(listeners.size, 0);
});
