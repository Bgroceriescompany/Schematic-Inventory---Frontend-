const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const ZX = require('../node_modules/html5-qrcode/third_party/zxing-js.umd.js');
const JsBarcode = require('jsbarcode');
function fixture(format, value) {
  let width, height, black;
  if (format === 'QR_CODE') {
    const matrix = new ZX.QRCodeWriter().encode(value, ZX.BarcodeFormat.QR_CODE, 320, 320, new Map());
    width = matrix.getWidth(); height = matrix.getHeight(); black = (x,y) => matrix.get(x,y);
  } else {
    const data = {}; JsBarcode(data, value, { format, displayValue: false });
    const bits = data.encodings.map(e => e.data).join('');
    width = bits.length * 3 + 60; height = 220;
    black = (x,y) => y >= 30 && y < 190 && x >= 30 && x < width-30 && bits[Math.floor((x-30)/3)] === '1';
  }
  const pixels = new Uint8ClampedArray(width * height); let paths = '', previous = '', rowStart = 0;
  const flush = (row, start, end) => { if (row) for (const [x,w] of JSON.parse(row)) paths += `<rect x="${x}" y="${start}" width="${w}" height="${end-start}"/>`; };
  for (let y=0; y<=height; y++) { const runs = []; let start = -1;
    if (y<height) for (let x=0; x<=width; x++) { const b = x<width && black(x,y); if(x<width)pixels[y*width+x]=b?0:255; if(b&&start<0)start=x; if(!b&&start>=0){runs.push([start,x-start]);start=-1;} }
    const row=JSON.stringify(runs); if(row!==previous||y===height){flush(previous,rowStart,y);rowStart=y;previous=row;}
  }
  return { width, height, pixels, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="white"/><g fill="black">${paths}</g></svg>` };
}
for (const [format, value] of [['QR_CODE','BG01-PRO-DISP01-C-B01-A'],['EAN13','5901234123457'],['CODE128','TRF-SCANNER-TEST-123']]) {
  test(`scanner's bundled decoder reads a real ${format} image`, () => {
    const { width, height, pixels } = fixture(format,value);
    const bitmap = new ZX.BinaryBitmap(new ZX.HybridBinarizer(new ZX.RGBLuminanceSource(pixels,width,height)));
    assert.equal(new ZX.MultiFormatReader().decode(bitmap, new Map()).getText(), value);
  });
}
module.exports = { fixture };

