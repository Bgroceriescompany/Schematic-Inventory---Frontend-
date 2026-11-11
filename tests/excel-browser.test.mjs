import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from 'esbuild';
import { resolveConfig } from 'vite';

test('browser spreadsheet bundle initializes without Node streams and round-trips a workbook', async () => {
  const config = await resolveConfig({}, 'serve');
  const streamAlias = config.resolve.alias.find(entry => entry.find === 'stream');
  assert.ok(streamAlias);
  const result = await build({
    stdin: { contents: "import XLSX from 'xlsx-js-style'; globalThis.XLSX = XLSX;", resolveDir: process.cwd() },
    bundle: true, platform: 'browser', format: 'iife', write: false,
    alias: { stream: streamAlias.replacement },
  });
  const context = vm.createContext({ console });
  vm.runInContext(result.outputFiles[0].text, context);
  const XLSX = context.XLSX;
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([['Code', 'Quantity'], ['00123', 4]]);
  sheet.A1.s = { font: { bold: true } };
  XLSX.utils.book_append_sheet(workbook, sheet, 'Mapping');
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
  const restored = XLSX.read(bytes, { type: 'array' });
  assert.equal(restored.Sheets.Mapping.A2.v, '00123');
  assert.equal(restored.Sheets.Mapping.B2.v, 4);
});
