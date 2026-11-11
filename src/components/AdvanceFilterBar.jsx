import SearchableFilterSelect from './SearchableFilterSelect';
import { useMemo, useState } from 'react';
import { useLang } from '../mapping/i18n';
import { useStore } from '../mapping/store';
import { CATEGORY_METADATA } from '../utils/planogramData';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';

export default function AdvanceFilterBar({
  searchQuery = '',
  onSearchChange,
  filters = {},
  onFilterChange,
  onResetFilters,
  facets = { categories: [], merchCategories: [], rounds: [], sides: [], blocks: [], cells: [], positions: [] },
  totalCount = 0,
  filteredCount = 0,
  viewMode = 'tree',
  onViewModeChange,
  showViewMode = false,
  extraActions = null,
  scanOrigin = 'locations',
}) {
  const { t, lang } = useLang();
  const { openScanner } = useStore();
  const [panelOpen, setPanelOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const handleScanCode = (decodedText) => {
    if (!decodedText) return;
    let code = String(decodedText).trim();
    if (code.includes('http://') || code.includes('https://')) {
      try {
        const url = new URL(code);
        const paramCode =
          url.searchParams.get('code') ||
          url.searchParams.get('sku') ||
          url.searchParams.get('loc') ||
          url.hash.replace('#', '');
        if (paramCode) {
          code = paramCode;
        } else {
          const parts = url.pathname.split('/').filter(Boolean);
          if (parts.length > 0) code = parts[parts.length - 1];
        }
      } catch {
        // use raw code
      }
    }
    onSearchChange(code);
    setScannerOpen(false);
  };

  // Compute active advance filters count (excluding search query)
  const activeFilterKeys = ['category', 'merchCategory', 'round', 'side', 'block', 'cell', 'position', 'status'].filter(
    (k) => filters[k] && filters[k] !== 'ALL',
  );
  const totalActiveFilters = activeFilterKeys.length + (searchQuery.trim() ? 1 : 0);

  const selectedCategory = filters.category || 'ALL';

  const availableMerchCategories = useMemo(() => {
    const list = facets.merchCategories || [];
    if (!filters.category || filters.category === 'ALL') return list;
    return list.filter((m) => m.dept === filters.category);
  }, [facets.merchCategories, filters.category]);

  const handleCategoryChipClick = (catCode) => {
    if (selectedCategory === catCode) {
      onFilterChange('category', 'ALL');
    } else {
      onFilterChange('category', catCode);
    }
  };

  return (
    <div
      className="card advance-filter-container no-print"
      style={{
        marginBottom: '1.25rem',
        padding: '1.15rem 1.25rem',
        background: 'var(--card-bg, #ffffff)',
        border: '1px solid var(--border, #e2e8f0)',
        borderRadius: '16px',
        boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.05))',
        transition: 'all 0.2s ease',
      }}
    >
      {/* -------------------- Top Row: Search Textbox & Main Controls -------------------- */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.65rem',
          flexWrap: 'wrap',
          marginBottom: '0.85rem',
        }}
      >
        {/* Search Textbox */}
        <div style={{ flex: '1 1 280px', minWidth: '240px', position: 'relative' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              background: 'var(--bg, #f8fafc)',
              border: '1.5px solid var(--border-strong, #cbd5e1)',
              borderRadius: '12px',
              padding: '0 0.85rem',
              transition: 'all 0.2s ease',
            }}
          >
            <span style={{ fontSize: '1rem', marginRight: '0.5rem', opacity: 0.7 }} aria-hidden>
              
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('filter.searchPlaceholder') || 'Search location code, category, SKU, name...'}
              style={{
                width: '100%',
                border: 'none',
                background: 'transparent',
                padding: '0.65rem 0',
                fontSize: '0.88rem',
                outline: 'none',
                color: 'var(--text, #0f172a)',
                fontWeight: 500,
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                title="Clear search"
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '1rem',
                  cursor: 'pointer',
                  color: 'var(--text-muted, #64748b)',
                  padding: '2px 6px',
                  borderRadius: '50%',
                  marginRight: '4px',
                }}
              >
                ✕
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (openScanner) {
                  openScanner(scanOrigin || 'locations');
                } else {
                  setScannerOpen(true);
                }
              }}
              title={t('filter.scanCameraTitle') || 'Open camera to scan QR Code or Barcode'}
              style={{
                background: 'rgba(var(--primary-rgb), 0.12)',
                border: '1px solid rgba(var(--primary-rgb), 0.3)',
                color: 'var(--primary-dark, #166534)',
                fontSize: '0.78rem',
                fontWeight: 700,
                padding: '4px 8px',
                borderRadius: '8px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                whiteSpace: 'nowrap',
              }}
            >
              <span>📷</span>
              <span className="hidden-mobile">Scan</span>
            </button>
          </div>
        </div>

        {/* Advance Filter Toggle Button */}
        <button
          type="button"
          onClick={() => setPanelOpen((prev) => !prev)}
          className={`btn ${panelOpen || activeFilterKeys.length > 0 ? 'primary' : 'ghost'}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.6rem 0.95rem',
            borderRadius: '12px',
            fontSize: '0.85rem',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: panelOpen || activeFilterKeys.length > 0 ? '0 2px 8px rgba(var(--primary-rgb), 0.25)' : 'none',
          }}
        >
          <span>⚡</span>
          <span>{t('filter.toggle') || 'Filter Advance'}</span>
          {activeFilterKeys.length > 0 && (
            <span
              style={{
                background: 'rgba(255, 255, 255, 0.95)',
                color: '#15803d',
                padding: '1px 7px',
                borderRadius: '12px',
                fontSize: '0.75rem',
                fontWeight: 800,
              }}
            >
              {activeFilterKeys.length}
            </span>
          )}
          <span style={{ fontSize: '0.72rem', marginLeft: '2px' }}>{panelOpen ? '▲' : '▼'}</span>
        </button>

        {/* View Mode Switcher (Tree vs Table) if enabled */}
        {showViewMode && onViewModeChange && (
          <div className="segmented pill" style={{ height: '38px', borderRadius: '12px' }}>
            <button
              type="button"
              className={viewMode === 'tree' ? 'active' : ''}
              onClick={() => onViewModeChange('tree')}
              title={t('filter.viewTree')}
              style={{ padding: '0 12px', fontSize: '0.82rem', fontWeight: 600 }}
            >
              🌲 {t('filter.viewTree')}
            </button>
            <button
              type="button"
              className={viewMode === 'table' ? 'active' : ''}
              onClick={() => onViewModeChange('table')}
              title={t('filter.viewTable')}
              style={{ padding: '0 12px', fontSize: '0.82rem', fontWeight: 600 }}
            >
              📋 {t('filter.viewTable')}
            </button>
          </div>
        )}

        {/* Live Filter Count Badge */}
        <div
          style={{
            marginLeft: 'auto',
            fontSize: '0.85rem',
            fontWeight: 600,
            color: 'var(--text-muted, #64748b)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <span
            className="count-pill light"
            style={{
              fontSize: '0.8rem',
              padding: '5px 12px',
              borderRadius: '20px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: filteredCount > 0 ? '#10b981' : '#94a3b8',
                display: 'inline-block',
              }}
            />
            {t('filter.showingCount', { matched: filteredCount, total: totalCount })}
          </span>
          {extraActions}
        </div>
      </div>

      {/* -------------------- Category Quick Filter Chips -------------------- */}
      <div style={{ marginBottom: '0.35rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            overflowX: 'auto',
            paddingBottom: '4px',
            WebkitOverflowScrolling: 'touch',
          }}
        >
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: 'var(--text-muted, #64748b)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              whiteSpace: 'nowrap',
              marginRight: '2px',
            }}
          >
            🏷️ {t('filter.category')}:
          </span>

          {/* All Categories Chip */}
          <button
            type="button"
            className={`chip ${selectedCategory === 'ALL' ? 'active' : ''}`}
            onClick={() => handleCategoryChipClick('ALL')}
            style={{
              padding: '4px 11px',
              borderRadius: '20px',
              fontSize: '0.8rem',
              fontWeight: selectedCategory === 'ALL' ? 700 : 500,
              cursor: 'pointer',
              border: selectedCategory === 'ALL' ? '1.5px solid var(--primary)' : '1px solid var(--border, #e2e8f0)',
              background: selectedCategory === 'ALL' ? 'var(--primary-light, var(--primary-50))' : 'var(--bg, #f8fafc)',
              color: selectedCategory === 'ALL' ? 'var(--primary-dark, #166534)' : 'var(--text, #0f172a)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
              flexShrink: 0,
            }}
          >
            <span>🌐</span>
            <span>{t('filter.allCategories') || 'All Categories'}</span>
            <span
              style={{
                fontSize: '0.72rem',
                opacity: 0.85,
                padding: '0 5px',
                borderRadius: '8px',
                background: selectedCategory === 'ALL' ? 'rgba(var(--primary-rgb), 0.2)' : 'rgba(0,0,0,0.06)',
                fontWeight: 700,
              }}
            >
              {totalCount}
            </span>
          </button>

          {/* Dynamic Category Chips */}
          {facets.categories.map((c) => {
            const isSelected = selectedCategory === c.code;
            const meta = c.info || CATEGORY_METADATA[c.code] || {};
            const icon = meta.icon || '🏷️';
            const catName = meta.nameEn || c.code;

            return (
              <button
                key={c.code}
                type="button"
                className={`chip ${isSelected ? 'active' : ''}`}
                onClick={() => handleCategoryChipClick(c.code)}
                title={`${c.code}: ${catName} — ${c.count} slots`}
                style={{
                  padding: '4px 11px',
                  borderRadius: '20px',
                  fontSize: '0.8rem',
                  fontWeight: isSelected ? 700 : 500,
                  cursor: 'pointer',
                  border: isSelected ? `2px solid ${meta.color || 'var(--primary)'}` : '1px solid var(--border, #e2e8f0)',
                  background: isSelected ? (meta.bg || 'rgba(var(--primary-rgb), 0.15)') : 'var(--bg, #f8fafc)',
                  color: isSelected ? (meta.color || '#166534') : 'var(--text, #0f172a)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease',
                  flexShrink: 0,
                }}
              >
                <span>{icon}</span>
                <span>{c.code}</span>
                <span style={{ fontSize: '0.72rem', opacity: 0.8 }}>
                  {catName}
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    opacity: 0.85,
                    padding: '0 5px',
                    borderRadius: '8px',
                    background: isSelected ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.05)',
                    fontWeight: 700,
                  }}
                >
                  {c.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* -------------------- Expandable Advance Filter Panel -------------------- */}
      {panelOpen && (
        <div
          style={{
            marginTop: '1rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--border, #e2e8f0)',
            animation: 'fadeIn 0.2s ease-in',
          }}
        >
          {/* Section 1: Store Hierarchy */}
          <div style={{ marginBottom: '1rem' }}>
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                color: 'var(--text-muted, #64748b)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <span>🏬</span>
              <span>1. Store Hierarchy & Merchandise Zone</span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '0.75rem',
              }}
            >
              {/* 1. Department / Zone Dropdown */}
              <label className="field" style={{ margin: 0 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>🏬 {t('filter.department')}</span>
                <SearchableFilterSelect label={t('filter.department')} isKh={lang === 'km' || lang === 'kh'}
                  value={filters.category || 'ALL'}
                  onChange={(e) => {
                    onFilterChange('category', e.target.value);
                    if (filters.merchCategory && filters.merchCategory !== 'ALL') {
                      onFilterChange('merchCategory', 'ALL');
                    }
                  }}
                  style={{
                    fontSize: '0.85rem',
                    padding: '0.5rem 0.65rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-strong, #cbd5e1)',
                    background: 'var(--bg, #f8fafc)',
                    color: 'var(--text, #0f172a)',
                  }}
                >
                  <option value="ALL">{t('filter.allDepartments')} ({totalCount})</option>
                  {facets.categories.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.info?.icon || '🏷️'} {c.code} — {c.info?.nameEn || c.code} / {c.info?.nameKm || ''} ({c.count})
                    </option>
                  ))}
                </SearchableFilterSelect>
              </label>

              {/* 2. Merchandise Category Dropdown */}
              <label className="field" style={{ margin: 0 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>🏷️ {t('filter.merchCategory')}</span>
                <SearchableFilterSelect label={t('filter.merchCategory')} isKh={lang === 'km' || lang === 'kh'}
                  value={filters.merchCategory || 'ALL'}
                  onChange={(e) => onFilterChange('merchCategory', e.target.value)}
                  style={{
                    fontSize: '0.85rem',
                    padding: '0.5rem 0.65rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-strong, #cbd5e1)',
                    background: 'var(--bg, #f8fafc)',
                    color: 'var(--text, #0f172a)',
                  }}
                >
                  <option value="ALL">
                    {t('filter.allMerchCategories')} ({availableMerchCategories.length})
                  </option>
                  {availableMerchCategories.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.nameEn} • {m.nameKm} ({m.count})
                    </option>
                  ))}
                </SearchableFilterSelect>
              </label>

              {/* 3. Round / Aisle Dropdown */}
              <label className="field" style={{ margin: 0 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>🚶 {t('filter.round')}</span>
                <SearchableFilterSelect label={t('filter.round')} isKh={lang === 'km' || lang === 'kh'}
                  value={filters.round || 'ALL'}
                  onChange={(e) => onFilterChange('round', e.target.value)}
                  style={{
                    fontSize: '0.85rem',
                    padding: '0.5rem 0.65rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-strong, #cbd5e1)',
                    background: 'var(--bg, #f8fafc)',
                    color: 'var(--text, #0f172a)',
                  }}
                >
                  <option value="ALL">{t('filter.allRounds')}</option>
                  {facets.rounds.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.code} ({r.count} slots)
                    </option>
                  ))}
                </SearchableFilterSelect>
              </label>

              {/* 4. Side Dropdown */}
              <label className="field" style={{ margin: 0 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>↔️ {t('filter.side')}</span>
                <SearchableFilterSelect label={t('filter.side')} isKh={lang === 'km' || lang === 'kh'}
                  value={filters.side || 'ALL'}
                  onChange={(e) => onFilterChange('side', e.target.value)}
                  style={{
                    fontSize: '0.85rem',
                    padding: '0.5rem 0.65rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-strong, #cbd5e1)',
                    background: 'var(--bg, #f8fafc)',
                    color: 'var(--text, #0f172a)',
                  }}
                >
                  <option value="ALL">{t('filter.allSides')}</option>
                  {facets.sides.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code === 'L' ? 'Left ឆ្វេង (L)' : s.code === 'R' ? 'Right ស្តាំ (R)' : s.code} ({s.count})
                    </option>
                  ))}
                </SearchableFilterSelect>
              </label>
            </div>
          </div>

          {/* Section 2: Physical Shelf Coordinates */}
          <div style={{ marginBottom: '1rem' }}>
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                color: 'var(--text-muted, #64748b)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <span>🎯</span>
              <span>2. Physical Shelf Coordinates & Slot Status</span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '0.75rem',
              }}
            >
              {/* Gondola / Table Bay Dropdown */}
              <label className="field" style={{ margin: 0 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>🪑 {t('filter.block')}</span>
                <SearchableFilterSelect label={t('filter.block')} isKh={lang === 'km' || lang === 'kh'}
                  value={filters.block || 'ALL'}
                  onChange={(e) => onFilterChange('block', e.target.value)}
                  style={{
                    fontSize: '0.85rem',
                    padding: '0.5rem 0.65rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-strong, #cbd5e1)',
                    background: 'var(--bg, #f8fafc)',
                    color: 'var(--text, #0f172a)',
                  }}
                >
                  <option value="ALL">{t('filter.allBlocks')}</option>
                  {facets.blocks.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code} ({b.count})
                    </option>
                  ))}
                </SearchableFilterSelect>
              </label>

              {/* Cell (Shelf Tier) Dropdown */}
              <label className="field" style={{ margin: 0 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>🧱 {t('filter.cell')}</span>
                <SearchableFilterSelect label={t('filter.cell')} isKh={lang === 'km' || lang === 'kh'}
                  value={filters.cell || 'ALL'}
                  onChange={(e) => onFilterChange('cell', e.target.value)}
                  style={{
                    fontSize: '0.85rem',
                    padding: '0.5rem 0.65rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-strong, #cbd5e1)',
                    background: 'var(--bg, #f8fafc)',
                    color: 'var(--text, #0f172a)',
                  }}
                >
                  <option value="ALL">{t('filter.allCells')}</option>
                  {facets.cells.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.count})
                    </option>
                  ))}
                </SearchableFilterSelect>
              </label>

              {/* Position (Count Left to Right) Dropdown */}
              <label className="field" style={{ margin: 0 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>🎯 {t('filter.position')}</span>
                <SearchableFilterSelect label={t('filter.position')} isKh={lang === 'km' || lang === 'kh'}
                  value={filters.position || 'ALL'}
                  onChange={(e) => onFilterChange('position', e.target.value)}
                  style={{
                    fontSize: '0.85rem',
                    padding: '0.5rem 0.65rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-strong, #cbd5e1)',
                    background: 'var(--bg, #f8fafc)',
                    color: 'var(--text, #0f172a)',
                  }}
                >
                  <option value="ALL">{t('filter.allPositions')}</option>
                  {facets.positions.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} ({p.count})
                    </option>
                  ))}
                </SearchableFilterSelect>
              </label>

              {/* Placement Status Dropdown */}
              <label className="field" style={{ margin: 0 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>📌 {t('filter.status')}</span>
                <SearchableFilterSelect label={t('filter.status')} isKh={lang === 'km' || lang === 'kh'}
                  value={filters.status || 'ALL'}
                  onChange={(e) => onFilterChange('status', e.target.value)}
                  style={{
                    fontSize: '0.85rem',
                    padding: '0.5rem 0.65rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-strong, #cbd5e1)',
                    background: 'var(--bg, #f8fafc)',
                    color: 'var(--text, #0f172a)',
                  }}
                >
                  <option value="ALL">{t('filter.allStatus')}</option>
                  <option value="assigned">🟢 {t('filter.assigned')}</option>
                  <option value="empty">⚪ {t('filter.empty')}</option>
                  <option value="mapped">🔗 {t('filter.mapped')}</option>
                </SearchableFilterSelect>
              </label>
            </div>
          </div>

          {/* Panel Footer Controls */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.5rem',
              paddingTop: '0.75rem',
              borderTop: '1px dashed var(--border, #cbd5e1)',
            }}
          >
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              {totalActiveFilters > 0 ? (
                <span style={{ color: '#16a34a', fontWeight: 600 }}>
                  ⚡ <strong>{totalActiveFilters}</strong> {t('filter.active') || 'active'} filters applied
                </span>
              ) : (
                <span>Tip: You can filter by Department, Walkway, Gondola Bay, Tier level, or Occupancy.</span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {totalActiveFilters > 0 && (
                <button
                  type="button"
                  className="btn small danger ghost"
                  onClick={onResetFilters}
                  style={{ borderRadius: '8px', fontWeight: 600 }}
                >
                  🔄 {t('filter.clearAll')}
                </button>
              )}
              <button
                type="button"
                className="btn small ghost"
                onClick={() => setPanelOpen(false)}
                style={{ borderRadius: '8px', fontWeight: 600 }}
              >
                Close ▲
              </button>
            </div>
          </div>
        </div>
      )}

      {/* -------------------- Active Filter Chips Bar -------------------- */}
      {totalActiveFilters > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            flexWrap: 'wrap',
            paddingTop: '0.65rem',
            borderTop: '1px solid var(--border, #e2e8f0)',
            marginTop: '0.65rem',
          }}
        >
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Active:
          </span>

          {searchQuery.trim() && (
            <span className="filter-pill-badge pill-blue">
              Search: "{searchQuery}"
              <button
                type="button"
                onClick={() => onSearchChange('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit', fontWeight: 700 }}
              >
                ✕
              </button>
            </span>
          )}

          {filters.category && filters.category !== 'ALL' && (
            <span className="filter-pill-badge pill-green">
              Department: {filters.category}
              <button
                type="button"
                onClick={() => onFilterChange('category', 'ALL')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit', fontWeight: 700 }}
              >
                ✕
              </button>
            </span>
          )}

          {filters.merchCategory && filters.merchCategory !== 'ALL' && (
            <span className="filter-pill-badge pill-teal">
              Category: {filters.merchCategory}
              <button
                type="button"
                onClick={() => onFilterChange('merchCategory', 'ALL')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit', fontWeight: 700 }}
              >
                ✕
              </button>
            </span>
          )}

          {filters.round && filters.round !== 'ALL' && (
            <span className="filter-pill-badge pill-amber">
              Round: {filters.round}
              <button
                type="button"
                onClick={() => onFilterChange('round', 'ALL')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit', fontWeight: 700 }}
              >
                ✕
              </button>
            </span>
          )}

          {filters.side && filters.side !== 'ALL' && (
            <span className="filter-pill-badge pill-purple">
              Side: {filters.side === 'L' ? 'Left' : 'Right'}
              <button
                type="button"
                onClick={() => onFilterChange('side', 'ALL')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit', fontWeight: 700 }}
              >
                ✕
              </button>
            </span>
          )}

          {filters.block && filters.block !== 'ALL' && (
            <span className="filter-pill-badge pill-rose">
              Block: {filters.block}
              <button
                type="button"
                onClick={() => onFilterChange('block', 'ALL')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit', fontWeight: 700 }}
              >
                ✕
              </button>
            </span>
          )}

          {filters.cell && filters.cell !== 'ALL' && (
            <span className="filter-pill-badge pill-blue">
              Cell: {filters.cell}
              <button
                type="button"
                onClick={() => onFilterChange('cell', 'ALL')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit', fontWeight: 700 }}
              >
                ✕
              </button>
            </span>
          )}

          {filters.position && filters.position !== 'ALL' && (
            <span className="filter-pill-badge pill-teal">
              Position: {filters.position}
              <button
                type="button"
                onClick={() => onFilterChange('position', 'ALL')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit', fontWeight: 700 }}
              >
                ✕
              </button>
            </span>
          )}

          {filters.status && filters.status !== 'ALL' && (
            <span className="filter-pill-badge pill-slate">
              Status: {filters.status}
              <button
                type="button"
                onClick={() => onFilterChange('status', 'ALL')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit', fontWeight: 700 }}
              >
                ✕
              </button>
            </span>
          )}

          <button
            type="button"
            onClick={onResetFilters}
            style={{
              background: 'none',
              border: 'none',
              color: '#ef4444',
              cursor: 'pointer',
              fontSize: '0.75rem',
              fontWeight: 700,
              padding: '2px 6px',
              textDecoration: 'underline',
              marginLeft: 'auto',
            }}
          >
            {t('filter.clearAll')}
          </button>
        </div>
      )}

      {scannerOpen && (
        <CameraBarcodeScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={handleScanCode}
          title="Scan Location QR or Barcode"
        />
      )}
    </div>
  );
}
