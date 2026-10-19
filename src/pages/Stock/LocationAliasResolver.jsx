import React, { useState } from 'react';
import { aliasAPI } from '../../api/stockApi';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';

export default function LocationAliasResolver() {
  const { lang } = useLanguage();
  const { isDark } = useTheme();

  const [inputCode, setInputCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resolved, setResolved] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  // Add alias form
  const [newAliasCode, setNewAliasCode] = useState('');
  const [newAliasScheme, setNewAliasScheme] = useState('CUSTOM');
  const [addingAlias, setAddingAlias] = useState(false);

  const handleResolve = async (e) => {
    if (e) e.preventDefault();
    if (!inputCode.trim()) return;

    try {
      setLoading(true);
      setErrorMsg('');
      setResolved(null);
      const res = await aliasAPI.resolve(inputCode.trim());
      setResolved(res?.data || null);
    } catch (err) {
      setErrorMsg(err.message || 'Location code not found');
    } finally {
      setLoading(false);
    }
  };

  const handleAddAlias = async (e) => {
    e.preventDefault();
    if (!resolved?.location?.id || !newAliasCode.trim()) return;

    try {
      setAddingAlias(true);
      await aliasAPI.addAlias(resolved.location.id, {
        aliasCode: newAliasCode.trim(),
        scheme: newAliasScheme
      });
      // Refresh resolution
      const res = await aliasAPI.resolve(resolved.canonicalCode);
      setResolved(res?.data || null);
      setNewAliasCode('');
    } catch (err) {
      alert('Failed to add alias: ' + err.message);
    } finally {
      setAddingAlias(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`p-6 rounded-2xl border ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'} shadow-sm space-y-6`}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#77BC1F]">
            <span> Universal Resolver</span>
            <span>•</span>
            <span>GET /api/locations/resolve</span>
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white mt-1">
            Location Code & Alias Resolver
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Resolve any format: Old App Format (e.g. <code>R1-G1-S1</code>), Workbook Format, Barcode, or Staff-Guide text into canonical location.
          </p>
        </div>

        {/* Quick sample chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400 font-semibold mr-1">Try Samples:</span>
          {['R1-G1-S1', 'BG01-PRO-AW1-L-B01-S01-P01', 'BG01-DND-CHEESE01-A-B01-A'].map(sample => (
            <button
              key={sample}
              onClick={() => { setInputCode(sample); }}
              className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 transition"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {/* Search Input Bar */}
      <form onSubmit={handleResolve} className="flex gap-2">
        <input
          type="text"
          value={inputCode}
          onChange={(e) => setInputCode(e.target.value)}
          placeholder="Enter any code: R1-G1-S1, BG01-GRC-G01-A-B01-A, barcode, or alias..."
          className="flex-1 px-4 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#77BC1F]"
        />
        <button
          type="submit"
          disabled={loading || !inputCode.trim()}
          className="px-6 py-2.5 text-xs font-black rounded-xl text-white bg-[#77BC1F] hover:bg-[#68a619] shadow-sm disabled:opacity-50 transition flex items-center gap-1.5"
        >
          {loading ? 'Resolving...' : 'Resolve Code'}
        </button>
      </form>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <span>⚠️</span>
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Resolved Card */}
      {resolved && (
        <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-5 animate-fade-in">
          
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  Matched Scheme: {resolved.matchedScheme}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  via query &ldquo;{resolved.matchedCode}&rdquo;
                </span>
              </div>

              {/* Large Staff Guide Header */}
              <h3 className="text-xl font-black text-slate-900 dark:text-white mt-2">
                {resolved.staffGuideName || resolved.location?.staffGuideName || resolved.canonicalCode}
              </h3>

              <div className="flex items-center gap-2 mt-1">
                <span className="text-xs text-slate-500 font-medium">Canonical Code:</span>
                <code className="text-xs font-mono font-black text-slate-900 dark:text-white bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                  {resolved.canonicalCode}
                </code>
                <button
                  type="button"
                  onClick={() => copyToClipboard(resolved.canonicalCode)}
                  className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold"
                >
                  {copied ? '✓ Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <span className="text-xs font-bold px-2.5 py-1 rounded bg-[#232F3F] text-white">
                {resolved.location?.area === 'STOCK_ROOM' ? '📦 Stock Room' : '🏬 Main Store'}
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                resolved.location?.temperatureClass === 'FROZEN' ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' :
                resolved.location?.temperatureClass === 'CHILLED' ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300' :
                'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
              }`}>
                Temp: {resolved.location?.temperatureClass || 'AMBIENT'}
              </span>
            </div>
          </div>

          {/* Metadata Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block font-semibold">Zone</span>
              <strong className="text-slate-800 dark:text-slate-200 text-sm">
                {resolved.location?.zone || '—'}
              </strong>
              <div className="text-[10px] text-slate-400">{resolved.location?.zoneName}</div>
            </div>

            <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block font-semibold">Fixture / Aisle</span>
              <strong className="text-slate-800 dark:text-slate-200 text-sm">
                {resolved.location?.aisle || '—'}
              </strong>
              {resolved.fixture && (
                <div className="text-[10px] text-slate-400">{resolved.fixture.fixtureType}</div>
              )}
            </div>

            <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block font-semibold">Bay & Shelf</span>
              <strong className="text-slate-800 dark:text-slate-200 text-sm">
                Bay {resolved.location?.bay} • Shelf {resolved.location?.shelf}
              </strong>
              <div className="text-[10px] text-slate-400">Face {resolved.location?.face || 'A'}</div>
            </div>

            <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block font-semibold">Barcode Value</span>
              <strong className="text-slate-800 dark:text-slate-200 font-mono text-xs">
                {resolved.location?.barcode || resolved.canonicalCode}
              </strong>
            </div>
          </div>

          {/* Aliases Registered Cloud */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Registered Aliases for this Location ({resolved.aliases?.length || 0})
            </div>
            <div className="flex flex-wrap gap-2">
              {resolved.aliases?.map(alias => (
                <div
                  key={alias.id}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                >
                  <span className={`text-[9px] font-black uppercase px-1 rounded ${
                    alias.scheme === 'CANONICAL' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                    alias.scheme === 'STAFF_GUIDE' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' :
                    alias.scheme === 'OLD_APP' ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300' :
                    'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}>
                    {alias.scheme}
                  </span>
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                    {alias.aliasCode}
                  </span>
                </div>
              ))}
            </div>

            {/* Quick Add Alias Inline */}
            <form onSubmit={handleAddAlias} className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-200 dark:border-slate-700">
              <input
                type="text"
                value={newAliasCode}
                onChange={(e) => setNewAliasCode(e.target.value)}
                placeholder="Register new alias (e.g. warehouse legacy code)..."
                className="px-3 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-800 dark:text-slate-200"
              />
              <select
                value={newAliasScheme}
                onChange={(e) => setNewAliasScheme(e.target.value)}
                className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
              >
                <option value="WORKBOOK">WORKBOOK</option>
                <option value="OLD_APP">OLD_APP</option>
                <option value="STAFF_GUIDE">STAFF_GUIDE</option>
                <option value="BARCODE">BARCODE</option>
                <option value="CUSTOM">CUSTOM</option>
              </select>
              <button
                type="submit"
                disabled={addingAlias || !newAliasCode.trim()}
                className="px-3 py-1 text-xs font-bold rounded-lg bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-50"
              >
                {addingAlias ? 'Adding...' : '+ Add Alias'}
              </button>
            </form>
          </div>

          {/* Current Stock On Hand at Location */}
          {resolved.stockOnHand && resolved.stockOnHand.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-700">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                Current Stock On Hand ({resolved.stockOnHand.length} items)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {resolved.stockOnHand.map(stock => (
                  <div
                    key={stock.id}
                    className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <strong className="text-slate-800 dark:text-slate-200 block">
                        {stock.productName || stock.productId}
                      </strong>
                      <span className="text-[10px] text-slate-400">
                        Batch: {stock.batchNo || 'Standard'} • Exp: {stock.expiryDate || 'N/A'}
                      </span>
                    </div>
                    <span className="font-mono font-black text-sm text-[#77BC1F]">
                      {stock.qty} pcs
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  );
}
