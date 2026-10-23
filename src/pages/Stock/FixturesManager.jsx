import React, { useState, useEffect, useMemo } from 'react';
import { fixtureAPI, aliasAPI } from '../../api/stockApi';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { GhostButton, Modal } from './stockUI';

export default function FixturesManager() {
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const t = (en, kh) => (lang === 'en' ? en : kh);

  const [fixtures, setFixtures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('ALL');
  const [filterArea, setFilterArea] = useState('ALL');
  const [search, setSearch] = useState('');
  const [canonicalConfig, setCanonicalConfig] = useState(null);

  // Generator modal
  const [genModalOpen, setGenModalOpen] = useState(false);
  const [selectedFixture, setSelectedFixture] = useState(null);
  const [genZone, setGenZone] = useState('GRC');
  const [genBays, setGenBays] = useState(1);
  const [genStartBay, setGenStartBay] = useState(1);
  const [genFaces, setGenFaces] = useState(['A']);
  const [genLevels, setGenLevels] = useState(['A', 'B', 'C', 'D', 'E']);
  const [genPositions, setGenPositions] = useState(1);
  const [genGenerating, setGenGenerating] = useState(false);
  const [genResult, setGenResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const loadFixtures = async () => {
    try {
      setLoading(true);
      const [resFix, resCfg] = await Promise.all([
        fixtureAPI.getAll(),
        aliasAPI.getCanonicalConfig().catch(() => ({ data: null }))
      ]);
      setFixtures(resFix?.data || []);
      setCanonicalConfig(resCfg?.data || null);
    } catch (err) {
      console.error('Failed to load fixtures:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFixtures();
  }, []);

  const openGenerator = (fixture) => {
    setSelectedFixture(fixture);
    setGenZone(fixture.zoneCode || 'GRC');
    setGenBays(fixture.bays || 1);
    setGenStartBay(1);

    const fList = fixture.faces ? fixture.faces.split(',').map(s => s.trim()) : ['A'];
    setGenFaces(fList.length > 0 ? fList : ['A']);

    const tierCount = fixture.tiers || 5;
    const lvls = [];
    for (let i = 0; i < tierCount; i++) {
      lvls.push(String.fromCharCode(65 + i));
    }
    setGenLevels(lvls);
    setGenPositions(1);
    setGenResult(null);
    setErrorMsg('');
    setGenModalOpen(true);
  };

  const handleGenerate = async () => {
    if (!selectedFixture) return;
    try {
      setGenGenerating(true);
      setErrorMsg('');
      const res = await fixtureAPI.generateLocations(selectedFixture.id, {
        zoneCode: genZone,
        bayCount: parseInt(genBays, 10) || 1,
        startBay: parseInt(genStartBay, 10) || 1,
        faces: genFaces,
        levels: genLevels,
        positionsPerShelf: parseInt(genPositions, 10) || 1
      });
      setGenResult(res?.data || { generatedCount: 0 });
      loadFixtures();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to generate locations');
    } finally {
      setGenGenerating(false);
    }
  };

  const previewCanonicalCode = useMemo(() => {
    if (!selectedFixture) return '';
    const z = (genZone || 'GRC').toUpperCase();
    const fix = selectedFixture.fixtureCode || 'G01';
    const fc = genFaces[0] || 'A';
    const b = String(genStartBay || 1).padStart(2, '0');
    const lvl = genLevels[0] || 'A';
    const pos = genPositions > 1 ? '-P01' : '';
    return `BG01-${z}-${fix}-${fc}-B${b}-${lvl}${pos}`;
  }, [selectedFixture, genZone, genStartBay, genFaces, genLevels, genPositions]);

  const previewStaffGuide = useMemo(() => {
    if (!selectedFixture) return '';
    const z = (genZone || 'GRC').toUpperCase();
    const fix = selectedFixture.fixtureCode || 'G01';
    const fc = genFaces[0] || 'A';
    const b = String(genStartBay || 1).padStart(2, '0');
    const lvl = genLevels[0] || 'A';
    const pos = genPositions > 1 ? ' Pos 01' : '';
    return `${z} • ${fix} Face ${fc} Bay ${b} Shelf ${lvl}${pos}`;
  }, [selectedFixture, genZone, genStartBay, genFaces, genLevels, genPositions]);

  const filteredFixtures = useMemo(() => {
    return fixtures.filter(f => {
      if (filterType !== 'ALL' && f.fixtureType !== filterType) return false;
      if (filterArea !== 'ALL' && f.areaType !== filterArea) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const code = (f.fixtureCode || '').toLowerCase();
        const name = (f.name || '').toLowerCase();
        const type = (f.fixtureType || '').toLowerCase();
        return code.includes(q) || name.includes(q) || type.includes(q);
      }
      return true;
    });
  }, [fixtures, filterType, filterArea, search]);

  const stats = useMemo(() => {
    const total = fixtures.length;
    const gondolas = fixtures.filter(f => f.fixtureType === 'GONDOLA').length;
    const chilled = fixtures.filter(f => f.fixtureType.includes('CHILL') || f.fixtureType === 'CHEESE_DISPLAY').length;
    const frozen = fixtures.filter(f => f.fixtureType === 'GLASS_DOOR_FREEZER').length;
    const checkouts = fixtures.filter(f => f.fixtureType === 'CHECKOUT_RACK').length;
    return { total, gondolas, chilled, frozen, checkouts };
  }, [fixtures]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className={`p-6 rounded-2xl border ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'} shadow-sm`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#77BC1F]">
              <span>🏪 Hypermarket Infrastructure</span>
              <span>•</span>
              <span>Phase 3 Canonical Catalog</span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              Store Fixtures & Location Generator
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
              Catalog of all 66 retail fixtures: 36 double-sided gondolas (1190×621×2030), open chillers (1-7°C), 3750mm multidecks, commercial glass-door freezers (-22°C to -18°C), wine cellar, and 3-face checkout racks.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {canonicalConfig && (
              <div className="text-right hidden lg:block">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Canonical Pattern</span>
                <code className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-800">
                  {canonicalConfig.patternTemplate}
                </code>
              </div>
            )}
          </div>
        </div>

        {/* Quick Stat Chips */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">Total Fixtures</span>
            <div className="text-xl font-black text-slate-800 dark:text-slate-100">{stats.total}</div>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30">
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase">DS Gondolas</span>
            <div className="text-xl font-black text-emerald-700 dark:text-emerald-300">{stats.gondolas} sets</div>
          </div>
          <div className="p-3 rounded-xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/30">
            <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 uppercase">Chillers (1-7°C)</span>
            <div className="text-xl font-black text-sky-700 dark:text-sky-300">{stats.chilled} units</div>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/30">
            <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase">Freezers (-22°C)</span>
            <div className="text-xl font-black text-indigo-700 dark:text-indigo-300">{stats.frozen} units</div>
          </div>
          <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30">
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase">Checkout DISP</span>
            <div className="text-xl font-black text-amber-700 dark:text-amber-300">{stats.checkouts} units</div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${filterType === 'ALL' ? 'bg-[#232F3F] text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'}`}
          >
            All Types ({fixtures.length})
          </button>
          <button
            onClick={() => setFilterType('GONDOLA')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${filterType === 'GONDOLA' ? 'bg-emerald-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'}`}
          >
            Gondolas (36)
          </button>
          <button
            onClick={() => setFilterType('OPEN_CHILLER')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${filterType === 'OPEN_CHILLER' ? 'bg-sky-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'}`}
          >
            Open Chillers (10)
          </button>
          <button
            onClick={() => setFilterType('LARGE_CHILLER')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${filterType === 'LARGE_CHILLER' ? 'bg-sky-700 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'}`}
          >
            Large 3750mm (3)
          </button>
          <button
            onClick={() => setFilterType('GLASS_DOOR_FREEZER')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${filterType === 'GLASS_DOOR_FREEZER' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'}`}
          >
            Freezers (-22°C)
          </button>
          <button
            onClick={() => setFilterType('CHECKOUT_RACK')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${filterType === 'CHECKOUT_RACK' ? 'bg-amber-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'}`}
          >
            Checkout DISP01-03
          </button>
        </div>

        <div className="w-full md:w-72">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search fixtures by code or name..."
            className="w-full px-3.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#77BC1F]"
          />
        </div>
      </div>

      {/* Fixtures Grid */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">Loading fixtures catalog...</div>
      ) : filteredFixtures.length === 0 ? (
        <div className="py-16 text-center text-slate-400">No fixtures found matching criteria.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredFixtures.map((fixture) => {
            const isChilled = fixture.tempMinC !== null && fixture.tempMinC >= 0;
            const isFrozen = fixture.tempMinC !== null && fixture.tempMinC < 0;

            return (
              <div
                key={fixture.id}
                className={`p-4 rounded-xl border transition hover:shadow-md ${isDark ? 'bg-slate-900 border-slate-800 hover:border-slate-700' : 'bg-white border-slate-200 hover:border-slate-300'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-black text-slate-900 dark:text-white">
                        {fixture.fixtureCode}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        isFrozen ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' :
                        isChilled ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' :
                        'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}>
                        {isFrozen ? 'Frozen (-22°C)' : isChilled ? `${fixture.tempMinC}..${fixture.tempMaxC}°C` : 'Ambient'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 font-medium">
                      {fixture.name}
                    </div>
                    {fixture.nameKm && (
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 font-khmer mt-0.5">
                        {fixture.nameKm}
                      </div>
                    )}
                  </div>

                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                    {fixture.zoneCode || 'ZONE'}
                  </span>
                </div>

                {/* Specs Pill Matrix */}
                <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Dimensions</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200 font-mono">
                      {fixture.lengthMm || 0}×{fixture.depthMm || 0}×{fixture.heightMm || 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Tiers / Levels</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {fixture.tiers || 1} Shelves (A-{String.fromCharCode(64 + (fixture.tiers || 1))})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Faces / Bays</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Face {fixture.faces || 'A'} • {fixture.bays || 1} Bay
                    </span>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    <strong className="text-slate-800 dark:text-slate-200 font-mono">{fixture.generatedLocationCount || 0}</strong> locations mapped
                  </span>

                  <button
                    onClick={() => openGenerator(fixture)}
                    className="px-3 py-1 rounded-lg text-xs font-bold text-white bg-[#77BC1F] hover:bg-[#68a619] shadow-sm flex items-center gap-1.5 transition"
                  >
                    <span>⚡ Generate Codes</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Generator Modal */}
      {genModalOpen && selectedFixture && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className={`w-full max-w-xl rounded-2xl border p-6 shadow-2xl ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
            <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="text-[11px] font-bold text-[#77BC1F] uppercase tracking-wider">Bulk Location Generator</span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  Generate Canonical Codes for {selectedFixture.fixtureCode}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedFixture.name} • {selectedFixture.lengthMm}×{selectedFixture.depthMm}×{selectedFixture.heightMm}mm
                </p>
              </div>
              <button
                onClick={() => setGenModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            {errorMsg && (
              <div className="my-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                ⚠️ {errorMsg}
              </div>
            )}

            {genResult ? (
              <div className="my-6 p-5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-center">
                <span className="text-3xl">🎉</span>
                <h4 className="text-base font-black text-emerald-800 dark:text-emerald-200 mt-2">
                  Successfully Generated {genResult.generatedCount} Locations!
                </h4>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 max-w-sm mx-auto">
                  Canonical codes, staff-guide labels, and workbook aliases have been safely registered and linked to this fixture.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <button
                    onClick={() => { setGenResult(null); setGenModalOpen(false); }}
                    className="px-4 py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 my-4">
                {/* Inputs Grid */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                      Zone (2-4 Letters)
                    </label>
                    <input
                      type="text"
                      value={genZone}
                      onChange={(e) => setGenZone(e.target.value.toUpperCase())}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                      Bay Count (1..30)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={genBays}
                      onChange={(e) => setGenBays(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                      Start Bay Number
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={genStartBay}
                      onChange={(e) => setGenStartBay(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                      Positions Per Shelf
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={genPositions}
                      onChange={(e) => setGenPositions(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold"
                    />
                  </div>
                </div>

                {/* Faces Toggle */}
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Faces to Generate
                  </label>
                  <div className="flex gap-2">
                    {['A', 'B', 'C'].map(face => {
                      const isSel = genFaces.includes(face);
                      return (
                        <button
                          key={face}
                          type="button"
                          onClick={() => {
                            if (isSel) {
                              if (genFaces.length > 1) setGenFaces(genFaces.filter(f => f !== face));
                            } else {
                              setGenFaces([...genFaces, face]);
                            }
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${isSel ? 'bg-[#232F3F] text-white border-transparent' : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'}`}
                        >
                          Face {face} {face === 'A' ? '(Front)' : face === 'B' ? '(Back/Left)' : '(Right)'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Level Letters (Bottom A Upward) */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      Shelves / Levels (Letter A starts at bottom)
                    </label>
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                      {genLevels.length} Shelves
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map(lvl => {
                      const isSel = genLevels.includes(lvl);
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => {
                            if (isSel) {
                              if (genLevels.length > 1) setGenLevels(genLevels.filter(l => l !== lvl));
                            } else {
                              setGenLevels([...genLevels, lvl].sort());
                            }
                          }}
                          className={`w-7 h-7 rounded text-xs font-black transition ${isSel ? 'bg-[#77BC1F] text-white shadow-sm' : 'bg-white dark:bg-slate-700 text-slate-500'}`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Preview Box */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Preview First Slot</div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Canonical Code:</span>
                    <code className="text-xs font-mono font-black text-slate-900 dark:text-white bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                      {previewCanonicalCode}
                    </code>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Staff-Guide Label:</span>
                    <span className="text-xs font-bold text-[#FF9900]">
                      {previewStaffGuide}
                    </span>
                  </div>
                  <div className="text-right text-[11px] text-slate-400 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                    Will generate: <strong>{(parseInt(genBays, 10) || 1) * genFaces.length * genLevels.length * (parseInt(genPositions, 10) || 1)}</strong> location rows
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setGenModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={genGenerating}
                    onClick={handleGenerate}
                    className="px-5 py-2 text-xs font-bold rounded-lg text-white bg-[#77BC1F] hover:bg-[#68a619] shadow-sm disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {genGenerating ? 'Generating...' : 'Confirm & Generate Locations'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
