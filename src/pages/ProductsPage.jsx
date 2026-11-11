import { requestDeleteConfirmation } from '../utils/confirmDelete';
import { ListPagination, useListPagination } from '../components/ListPagination'
import { useMemo, useState } from 'react';
import { Avatar, EmptyState, PageHeader, SearchBox, StatCard, StatGrid } from '../components/ui';
import { blockArea, blockCode, deleteProduct, saveProduct } from '../mapping/db';
import { useLang } from '../mapping/i18n';
import { useStore } from '../mapping/store';
import { getCategoryInfo } from '../utils/planogramData';

export default function ProductsPage() {
  const { db, act, saveProductEntity, deleteProductEntity, isBackendConnected } = useStore();
  const { t, pick } = useLang();
  const [editId, setEditId] = useState(null);
  const [sku, setSku] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameKm, setNameKm] = useState('');
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState('ALL');
  const [placementFilter, setPlacementFilter] = useState('ALL'); // 'ALL' | 'PLACED' | 'UNPLACED'

  const clear = () => {
    setEditId(null);
    setSku('');
    setNameEn('');
    setNameKm('');
  };

  const submit = async () => {
    try {
      if (saveProductEntity) {
        const res = await saveProductEntity({ id: editId, sku, nameEn, nameKm });
        if (res && res.success === false) {
          setError(t(res.error) || res.error);
        } else {
          setError(null);
          clear();
        }
      } else {
        const err = act((d) => saveProduct(d, editId, sku, nameEn, nameKm));
        if (err) setError(t(err));
        else {
          setError(null);
          clear();
        }
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteProduct = async (p) => {
    if (!(await requestDeleteConfirmation(`Delete product "${p.sku || p.code || p.nameEn || p.id}"? This action cannot be undone.`))) return;

    try {
      if (deleteProductEntity) {
        const res = await deleteProductEntity(p.id);
        if (res && res.success === false) {
          setError(t(res.error) || res.error);
        } else {
          setError(null);
          if (editId === p.id) clear();
        }
      } else {
        const err = act((d) => deleteProduct(d, p.id));
        setError(err ? t(err) : null);
        if (!err && editId === p.id) clear();
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const placedIds = new Set(db.blocks.filter((b) => b.productId).map((b) => b.productId));
  const placed = db.products.filter((p) => placedIds.has(p.id)).length;

  const productCategories = useMemo(() => {
    const map = new Map();
    for (const p of db.products) {
      const prefix = p.sku?.split('-')[0]?.toUpperCase() || 'OTHER';
      map.set(prefix, (map.get(prefix) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([code, count]) => ({ code, count, info: getCategoryInfo(code) }))
      .sort((a, b) => b.count - a.count);
  }, [db.products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const searchTerms = q ? q.split(/\s+/).filter(Boolean) : [];

    return db.products.filter((p) => {
      const catPrefix = p.sku?.split('-')[0]?.toUpperCase() || 'OTHER';
      if (selectedCat !== 'ALL' && catPrefix !== selectedCat) return false;

      const isPlaced = placedIds.has(p.id);
      if (placementFilter === 'PLACED' && !isPlaced) return false;
      if (placementFilter === 'UNPLACED' && isPlaced) return false;

      if (searchTerms.length > 0) {
        const text = `${p.sku || ''} ${p.nameEn || ''} ${p.nameKm || ''} ${catPrefix}`.toLowerCase();
        const matches = searchTerms.every((term) => text.includes(term));
        if (!matches) return false;
      }
      return true;
    });
  }, [db.products, query, selectedCat, placementFilter, placedIds]);

  const pagination = useListPagination(filtered, JSON.stringify([query, selectedCat, placementFilter]))

  return (
    <div className="page">
      <PageHeader icon="bag" eyebrow={t('ui.workspace')} title={t('prod.title')} desc={t('prod.pageDesc')} />

      <StatGrid>
        <StatCard icon="bag" tone="green" label={t('prod.statTotal')} value={db.products.length} />
        <StatCard
          icon="tick"
          tone="blue"
          label={t('prod.statPlaced')}
          value={placed}
          progress={db.products.length ? (placed / db.products.length) * 100 : 0}
        />
        <StatCard icon="target" tone="orange" label={t('prod.statUnplaced')} value={db.products.length - placed} />
      </StatGrid>

      <div className="split">
        {/* ---------- Form ---------- */}
        <section className={`card form-card ${editId ? 'is-editing' : ''}`}>
          <div className="card-head">
            <div>
              <h3>{editId ? `✏️ ${t('prod.editing')}` : `➕ ${t('prod.new')}`}</h3>
              <p className="muted">{t('prod.formHint')}</p>
            </div>
          </div>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <label className="field">
              <span>{t('prod.sku')}</span>
              <input className="mono" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU-0001" />
            </label>
            <label className="field">
              <span>🇬🇧 {t('common.nameEn')}</span>
              <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Jasmine Rice 5kg" />
            </label>
            <label className="field">
              <span>🇰🇭 {t('common.nameKm')}</span>
              <input value={nameKm} onChange={(e) => setNameKm(e.target.value)} placeholder="អង្ករម្លិះ ៥គ.ក" />
            </label>

            {(sku || nameEn || nameKm) && (
              <div className="preview-chip">
                <Avatar text={nameEn || sku} seed={sku || nameEn} />
                <div>
                  <strong>{nameEn || '—'}</strong>
                  <span>{nameKm || '—'}</span>
                </div>
                <span className="code">{sku || 'SKU'}</span>
              </div>
            )}

            {error && <div className="notice error">{error}</div>}

            <div className="row-end">
              {editId && (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    clear();
                    setError(null);
                  }}
                >
                  {t('common.cancel')}
                </button>
              )}
              <button type="submit" className="btn primary">
                {editId ? `💾 ${t('common.save')}` : `+ ${t('common.add')}`}
              </button>
            </div>
          </form>
        </section>

        {/* ---------- List ---------- */}
        <section className="card list-card">
          <div className="card-head" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
              <h3>
                📚 {t('prod.title')} <span className="count-pill">{filtered.length}</span>
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <div className="segmented pill" style={{ height: '34px' }}>
                  <button
                    type="button"
                    className={placementFilter === 'ALL' ? 'active' : ''}
                    onClick={() => setPlacementFilter('ALL')}
                  >
                    All ({db.products.length})
                  </button>
                  <button
                    type="button"
                    className={placementFilter === 'PLACED' ? 'active' : ''}
                    onClick={() => setPlacementFilter('PLACED')}
                  >
                    Placed ({placed})
                  </button>
                  <button
                    type="button"
                    className={placementFilter === 'UNPLACED' ? 'active' : ''}
                    onClick={() => setPlacementFilter('UNPLACED')}
                  >
                    Unplaced ({db.products.length - placed})
                  </button>
                </div>
                <SearchBox value={query} onChange={setQuery} placeholder={t('ui.search')} />
              </div>
            </div>

            {/* Category Quick Chips */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', paddingTop: '0.25rem' }}>
              <button
                type="button"
                className={`chip ${selectedCat === 'ALL' ? 'active' : ''}`}
                onClick={() => setSelectedCat('ALL')}
                style={{
                  padding: '3px 9px',
                  borderRadius: '16px',
                  fontSize: '0.78rem',
                  fontWeight: selectedCat === 'ALL' ? 700 : 500,
                  cursor: 'pointer',
                  border: selectedCat === 'ALL' ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                  background: selectedCat === 'ALL' ? 'rgba(var(--primary-rgb), 0.15)' : 'var(--bg, #f8fafc)',
                  color: selectedCat === 'ALL' ? 'var(--primary-700)' : 'var(--text)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <span>🌐</span>
                <span>{t('filter.allCategories')}</span>
                <span style={{ fontSize: '0.7rem', opacity: 0.8 }}>({db.products.length})</span>
              </button>

              {productCategories.map((c) => {
                const isSelected = selectedCat === c.code;
                const info = c.info || {};
                return (
                  <button
                    key={c.code}
                    type="button"
                    className={`chip ${isSelected ? 'active' : ''}`}
                    onClick={() => setSelectedCat(isSelected ? 'ALL' : c.code)}
                    style={{
                      padding: '3px 9px',
                      borderRadius: '16px',
                      fontSize: '0.78rem',
                      fontWeight: isSelected ? 700 : 500,
                      cursor: 'pointer',
                      border: isSelected ? `2px solid ${info.color || 'var(--primary)'}` : '1px solid var(--border)',
                      background: isSelected ? (info.bg || 'rgba(var(--primary-rgb), 0.15)') : 'var(--bg, #f8fafc)',
                      color: isSelected ? (info.color || '#166534') : 'var(--text)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                    }}
                  >
                    <span>{info.icon || '🏷️'}</span>
                    <span>{c.code}</span>
                    <span style={{ fontSize: '0.7rem', opacity: 0.8 }}>({c.count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {db.products.length === 0 ? (
            <EmptyState icon="bag" title={t('common.empty')} desc={t('prod.formHint')} />
          ) : filtered.length === 0 ? (
            <EmptyState icon="target" title={t('ui.noResults')} desc={t('ui.tryAgain')} />
          ) : (
            <div className="table-wrap">
              <table className="grid">
                <thead>
                  <tr>
                    <th>{t('common.product')}</th>
                    <th>{t('prod.sku')}</th>
                    <th>{t('prod.locations')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pagination.items.map((p) => {
                    const locs = db.blocks
                      .filter((b) => b.productId === p.id)
                      .map((b) => ({ code: blockCode(db, b), area: blockArea(db, b) }));
                    return (
                      <tr key={p.id} className={editId === p.id ? 'row-active' : ''}>
                        <td>
                          <div className="product-cell">
                            <Avatar text={p.nameEn} seed={p.sku} />
                            <div>
                              <strong>{p.nameEn}</strong>
                              <span>{p.nameKm}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="code">{p.sku}</span>
                        </td>
                        <td>
                          <div className="chip-list">
                            {locs.length === 0 && <span className="badge muted-badge">{t('prod.notPlaced')}</span>}
                            {locs.map((c) => (
                              <span
                                key={c.code}
                                className={`badge ${c.area === 'STOCK_ROOM' ? 'navy' : ''}`}
                                title={c.area ? t(`area.${c.area}`) : ''}
                              >
                                {c.area === 'STOCK_ROOM' ? '📦' : '🏬'} {c.code}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="actions end">
                          <button
                            className="icon-btn"
                            onClick={() => {
                              setEditId(p.id);
                              setSku(p.sku);
                              setNameEn(p.nameEn);
                              setNameKm(p.nameKm);
                              setError(null);
                            }}
                            title={`${t('common.edit')} — ${pick(p)}`}
                          >
                            ✏️
                          </button>
                          <button
                            className="icon-btn danger"
                            title={t('common.delete')}
                            onClick={() => handleDeleteProduct(p)}
                          >
                            🗑️
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <ListPagination pagination={pagination} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
