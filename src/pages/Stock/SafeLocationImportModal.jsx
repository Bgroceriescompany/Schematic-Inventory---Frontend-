import { readImportBuffer, readImportWorkbook, readImportTable } from '../../utils/excelImport';
import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { safeImportAPI } from '../../api/stockApi';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';

export default function SafeLocationImportModal({ isOpen, onClose, onImportComplete }) {
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const fileInputRef = useRef(null);

  const [parsing, setParsing] = useState(false);
  const [dryRunLoading, setDryRunLoading] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [report, setReport] = useState(null);
  const [fileName, setFileName] = useState('');
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'ERRORS_ONLY' | 'VALID_ONLY'
  const [confirmedSuccess, setConfirmedSuccess] = useState(null);
  const [importError, setImportError] = useState('');

  if (!isOpen) return null;

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || parsing || dryRunLoading || confirmLoading) return;

    setFileName(file.name);
    setParsing(true);
    setReport(null);
    setConfirmedSuccess(null);
    setImportError('');

    try {
        const aliases = { zone: 'zone', z: 'zone', fixture: 'fixture', aisle: 'fixture', fix: 'fixture', row: 'fixture', face: 'face', side: 'face', bay: 'bay', block: 'bay', col: 'bay', level: 'level', shelf: 'level', tier: 'level', position: 'position', pos: 'position', cell: 'position', area: 'area', type: 'area', code: 'code', locationcode: 'code', canonical: 'code' };
        const table = readImportTable(readImportWorkbook(await readImportBuffer(file)), aliases);
        const jsonRows = [table.headers, ...table.rows];

        // Header detection
        const headers = jsonRows[0].map(h => String(h).trim().toLowerCase());
        const zoneIdx = headers.findIndex(h => h.includes('zone') || h === 'z');
        const fixIdx = headers.findIndex(h => h.includes('fixture') || h.includes('aisle') || h === 'fix' || h === 'row');
        const faceIdx = headers.findIndex(h => h.includes('face') || h === 'side');
        const bayIdx = headers.findIndex(h => h.includes('bay') || h.includes('block') || h === 'col');
        const lvlIdx = headers.findIndex(h => h.includes('level') || h.includes('shelf') || h === 'tier');
        const posIdx = headers.findIndex(h => h.includes('pos') || h.includes('cell'));
        const areaIdx = headers.findIndex(h => h.includes('area') || h.includes('type'));
        const codeIdx = headers.findIndex(h => h.includes('code') || h === 'canonical' || h.includes('location'));

        const formattedRows = [];
        for (let i = 1; i < jsonRows.length; i++) {
          const r = jsonRows[i];
          if (!r || r.every(cell => String(cell).trim() === '')) continue; // Skip completely blank rows

          formattedRows.push({
            rowNumber: table.rowNumbers[i - 1],
            zone: zoneIdx >= 0 ? String(r[zoneIdx]) : '',
            fixture: fixIdx >= 0 ? String(r[fixIdx]) : '',
            face: faceIdx >= 0 ? String(r[faceIdx]) : 'A',
            bay: bayIdx >= 0 ? String(r[bayIdx]) : '',
            level: lvlIdx >= 0 ? String(r[lvlIdx]) : '',
            position: posIdx >= 0 ? String(r[posIdx]) : '',
            area: areaIdx >= 0 ? String(r[areaIdx]) : 'STORE',
            rawCode: codeIdx >= 0 ? String(r[codeIdx]) : ''
          });
        }

        setParsing(false);
        await runDryRun(formattedRows);

      } catch (err) {
        setParsing(false);
        setImportError('Failed to parse Excel workbook: ' + (err.message || 'Unknown error'));
      }
    finally { setParsing(false); }
  };

  const runDryRun = async (rows) => {
    try {
      setDryRunLoading(true);
      setImportError('');
      const res = await safeImportAPI.dryRun(rows);
      setReport(res?.data || null);
    } catch (err) {
      setImportError(err.message || 'Dry run validation failed');
    } finally {
      setDryRunLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!report || !report.canConfirm) return;
    try {
      setConfirmLoading(true);
      setImportError('');
      const res = await safeImportAPI.confirm(report.rows, 'Store Manager (Verified)');
      setConfirmedSuccess(res?.data || { importedCount: report.validRowsCount });
      if (onImportComplete) {
        onImportComplete();
      }
    } catch (err) {
      setImportError(err.message || 'Failed to execute import');
    } finally {
      setConfirmLoading(false);
    }
  };

  const filteredRows = report ? report.rows.filter(r => {
    if (filterMode === 'ERRORS_ONLY') return !r.valid;
    if (filterMode === 'VALID_ONLY') return r.valid;
    return true;
  }) : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md animate-fade-in">
      <div className={`w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 text-xl">
              🛡️
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  Safe Location Import (Dry-Run Mode)
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                  Strict Validation • No Overwrite
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Row-by-row pre-import validation. Rejects duplicates, #REF! errors, trailing spaces, unknown zones, and shelf mismatches before committing.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-2 text-lg font-bold"
          >
            ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          
          {/* File Upload Box */}
          {!report && !confirmedSuccess && (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#77BC1F] rounded-2xl p-10 text-center cursor-pointer transition bg-slate-50/50 dark:bg-slate-800/30 group"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls, .csv"
                disabled={parsing || dryRunLoading || confirmLoading}
                onChange={handleFileUpload}
                className="hidden"
              />
              <div className="text-4xl mb-3 group-hover:scale-110 transition-transform">📊</div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {parsing ? 'Parsing Workbook...' : 'Click to select Excel or CSV file'}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Supports .xlsx, .xls, and .csv with columns: Zone, Fixture, Bay, Level (or Shelf), Face, Position
              </p>
            </div>
          )}

          {importError && (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span>⚠️</span>
                <span>{importError}</span>
              </div>
            </div>
          )}

          {/* Success Result View */}
          {confirmedSuccess && (
            <div className="py-12 text-center space-y-3 bg-emerald-50/60 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-800 p-6">
              <span className="text-5xl">✅</span>
              <h3 className="text-xl font-black text-emerald-800 dark:text-emerald-200">
                Safe Import Successfully Committed!
              </h3>
              <p className="text-sm text-emerald-700 dark:text-emerald-300 max-w-md mx-auto">
                <strong>{confirmedSuccess.importedCount}</strong> new locations have been inserted with their canonical codes, staff-guide labels, and workbook aliases.
              </p>
              <div className="pt-4 flex justify-center gap-3">
                <button
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm"
                >
                  Close & View Locations
                </button>
              </div>
            </div>
          )}

          {/* Dry Run Report */}
          {report && !confirmedSuccess && (
            <div className="space-y-4">
              
              {/* Summary Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Total Rows</span>
                  <div className="text-lg font-black text-slate-800 dark:text-slate-100">{report.totalRows}</div>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">Valid Rows</span>
                  <div className="text-lg font-black text-emerald-700 dark:text-emerald-300">{report.validRowsCount}</div>
                </div>

                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
                  <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase">Error Rows</span>
                  <div className="text-lg font-black text-rose-700 dark:text-rose-300">{report.errorRowsCount}</div>
                </div>

                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">Duplicates</span>
                  <div className="text-lg font-black text-amber-700 dark:text-amber-300">{report.duplicateCount}</div>
                </div>

                <div className={`p-3 rounded-xl border flex flex-col justify-center ${report.canConfirm ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800' : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 text-rose-800'}`}>
                  <span className="text-[10px] font-black uppercase tracking-wider">Status</span>
                  <span className="text-xs font-black">
                    {report.canConfirm ? '✓ READY TO APPLY' : '✕ BLOCKED BY ERRORS'}
                  </span>
                </div>
              </div>

              {/* Duplicate Protection Warning Banner */}
              {report.duplicateCount > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2.5">
                  <span className="text-base">🚫</span>
                  <div>
                    <strong className="block font-bold">Strict Duplicate Protection Active:</strong>
                    <span>
                      {report.duplicateCount} duplicate code(s) detected. The system strictly rejects duplicates instead of upserting/overwriting existing data. You must resolve these duplicate codes before this import can be confirmed.
                    </span>
                  </div>
                </div>
              )}

              {/* Row Filter Bar */}
              <div className="flex items-center justify-between pt-2">
                <div className="flex gap-2">
                  <button
                    onClick={() => setFilterMode('ALL')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${filterMode === 'ALL' ? 'bg-[#232F3F] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'}`}
                  >
                    All Rows ({report.rows.length})
                  </button>
                  <button
                    onClick={() => setFilterMode('ERRORS_ONLY')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${filterMode === 'ERRORS_ONLY' ? 'bg-rose-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'}`}
                  >
                    Issues & Errors ({report.errorRowsCount})
                  </button>
                  <button
                    onClick={() => setFilterMode('VALID_ONLY')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${filterMode === 'VALID_ONLY' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'}`}
                  >
                    Valid Only ({report.validRowsCount})
                  </button>
                </div>

                <button
                  onClick={() => { setReport(null); setFileName(''); }}
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  Upload different file
                </button>
              </div>

              {/* Row Report Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 font-bold sticky top-0 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="p-2.5 w-16">Row</th>
                      <th className="p-2.5 w-24">Status</th>
                      <th className="p-2.5">Canonical Code</th>
                      <th className="p-2.5">Staff-Guide Format</th>
                      <th className="p-2.5">Validation Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                    {filteredRows.map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={!row.valid ? 'bg-rose-50/40 dark:bg-rose-950/20' : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/50'}
                      >
                        <td className="p-2.5 text-slate-400 font-mono font-bold">#{row.rowNumber}</td>
                        <td className="p-2.5">
                          {row.valid ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                              ✓ Valid
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                              ✕ Rejected
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {row.canonicalCode || row.rawCode || '—'}
                        </td>
                        <td className="p-2.5 text-slate-600 dark:text-slate-300">
                          {row.staffGuideName || '—'}
                        </td>
                        <td className="p-2.5">
                          {row.errors?.length > 0 ? (
                            <div className="space-y-1">
                              {row.errors.map((err, i) => (
                                <span key={i} className="block text-rose-600 dark:text-rose-400 font-semibold text-[11px]">
                                  • {err}
                                </span>
                              ))}
                            </div>
                          ) : row.warnings?.length > 0 ? (
                            <div className="space-y-1">
                              {row.warnings.map((warn, i) => (
                                <span key={i} className="block text-amber-600 dark:text-amber-400 text-[11px]">
                                  ⚠️ {warn}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400 text-[11px]">
                              Passed all checks
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <div className="text-xs text-slate-500">
            {report && (
              <span>
                File: <strong>{fileName}</strong> • {report.validRowsCount} valid / {report.totalRows} total
              </span>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Cancel
            </button>

            {report && !confirmedSuccess && (
              <button
                type="button"
                disabled={!report.canConfirm || confirmLoading}
                onClick={handleConfirmImport}
                className={`px-5 py-2 text-xs font-black rounded-xl text-white shadow-sm transition flex items-center gap-1.5 ${
                  report.canConfirm
                    ? 'bg-[#77BC1F] hover:bg-[#68a619] cursor-pointer'
                    : 'bg-slate-400 opacity-60 cursor-not-allowed'
                }`}
              >
                {confirmLoading ? 'Committing Import...' : 'Confirm & Apply Safe Import'}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
