import { requestDeleteConfirmation } from '../utils/confirmDelete';
import { useMemo, useState } from 'react';
import FloorPlanScoping from '../components/FloorPlanScoping';
import { Avatar, EmptyState, PageHeader, SearchBox, StatCard, StatGrid } from '../components/ui';
import { blockCode, blocksOfArea, createMapping, deleteMapping } from '../mapping/db';
import { useLang } from '../mapping/i18n';
import { useStore } from '../mapping/store';
import { useRoles } from '../mapping/roles';
import { useAuth } from '../mapping/auth';

export default function MappingsPage() {
  const { db, act, createMappingEntity, deleteMappingEntity, isBackendConnected } = useStore();
  const { t, pick } = useLang();
  const { user } = useAuth();
  const { canModifyModule, isRoleAdmin } = useRoles();
  const canModifyMapping = isRoleAdmin(user?.role) || canModifyModule(user?.role, 'mapping');

  const [viewTab, setViewTab] = useState('visual');
  const [storeId, setStoreId] = useState('');
  const [stockId, setStockId] = useState('');
  const [msg, setMsg] = useState(null);
  const [query, setQuery] = useState('');

  const mappedIds = new Set(db.mappings.flatMap((m) => [m.storeBlockId, m.stockBlockId]));
  const productOf = (id) => db.products.find((p) => p.id === id);

  const allStore = blocksOfArea(db, 'STORE');
  const allStock = blocksOfArea(db, 'STOCK_ROOM');
  const storeOptions = allStore.filter((b) => b.productId && !mappedIds.has(b.id));
  const selectedStore = storeOptions.find((b) => b.id === storeId);
  const stockOptions = allStock.filter(
    (b) => !mappedIds.has(b.id) && (!b.productId || !selectedStore || b.productId === selectedStore.productId),
  );
  const selectedStock = stockOptions.find((b) => b.id === stockId);

  // Stats
  const stockedShelves = allStore.filter((b) => b.productId).length;
  const mappedShelves = allStore.filter((b) => mappedIds.has(b.id)).length;
  const coverage = stockedShelves ? Math.round((mappedShelves / stockedShelves) * 100) : 0;
  const freeStock = allStock.filter((b) => !mappedIds.has(b.id)).length;

  const submit = async () => {
    let created = '';
    try {
      if (createMappingEntity) {
        const res = await createMappingEntity(storeId, stockId);
        if (res && res.success === false) {
          setMsg({ kind: 'error', text: t(res.error) || res.error });
        } else {
          setMsg({ kind: 'success', text: t('map.created', { code: res.data?.code || 'MS' }) });
          setStoreId('');
          setStockId('');
        }
      } else {
        const err = act((d) => {
          const r = createMapping(d, storeId, stockId);
          if (!r.error) created = r.db.mappings[r.db.mappings.length - 1].code;
          return r;
        });
        if (err) setMsg({ kind: 'error', text: t(err) });
        else {
          setMsg({ kind: 'success', text: t('map.created', { code: created }) });
          setStoreId('');
          setStockId('');
        }
      }
    } catch (err) {
      setMsg({ kind: 'error', text: err.message });
    }
  };

  const handleDeleteMapping = async (m) => {
    if (!(await requestDeleteConfirmation(`Delete mapping "${m.code || m.id}"?`))) return;

    try {
      if (deleteMappingEntity) {
        const res = await deleteMappingEntity(m.id);
        if (res && res.success === false) setMsg({ kind: 'error', text: t(res.error) || res.error });
        else setMsg(null);
      } else {
        act((d) => deleteMapping(d, m.id));
        setMsg(null);
      }
    } catch (err) {
      setMsg({ kind: 'error', text: err.message });
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...db.mappings]
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((m) => {
        const sb = db.blocks.find((b) => b.id === m.storeBlockId);
        const rb = db.blocks.find((b) => b.id === m.stockBlockId);
        return {
          m,
          p: db.products.find((p) => p.id === m.productId),
          from: sb ? blockCode(db, sb) : '?',
          to: rb ? blockCode(db, rb) : '?',
        };
      })
      .filter(
        (r) =>
          !q ||
          [r.m.code, r.from, r.to, r.p?.sku ?? '', r.p?.nameEn ?? '', r.p?.nameKm ?? ''].some((s) =>
            s.toLowerCase().includes(q),
          ),
      );
  }, [db, query]);

  const storeProduct = selectedStore ? productOf(selectedStore.productId) : undefined;

  return (
    <div className="page">
      <PageHeader
        icon="link"
        eyebrow={t('ui.workspace')}
        title={t('nav.mappings')}
        desc={t('map.pageDesc')}
        actions={
          <div className="segmented pill">
            <button className={viewTab === 'visual' ? 'active' : ''} onClick={() => setViewTab('visual')}>
              🗺️ {t('scope.tabVisual')}
            </button>
            <button className={viewTab === 'table' ? 'active' : ''} onClick={() => setViewTab('table')}>
              📋 {t('scope.tabTable')} <span className="count-pill light">{db.mappings.length}</span>
            </button>
          </div>
        }
      />

      <StatGrid>
        <StatCard icon="link" tone="green" label={t('map.statActive')} value={db.mappings.length} />
        <StatCard
          icon="chart"
          tone="blue"
          label={t('map.statCoverage')}
          value={`${coverage}%`}
          hint={t('map.coverageHint', { a: mappedShelves, b: stockedShelves })}
          progress={coverage}
        />
        <StatCard icon="flash" tone="orange" label={t('map.statPending')} value={storeOptions.length} />
        <StatCard icon="cube" tone="purple" label={t('map.statFree')} value={freeStock} />
      </StatGrid>

      {viewTab === 'visual' && <FloorPlanScoping />}

      {viewTab === 'table' && (
        <>
          <section className="card">
            <div className="card-head">
              <div>
                <h3>🔗 {t('map.title')}</h3>
                <p className="muted">{t('map.hint')}</p>
              </div>
            </div>
            {storeOptions.length === 0 && <div className="notice error">{t('map.noStoreBlocks')}</div>}

            <div className="map-builder">
              <div className={`map-slot ${selectedStore ? 'filled' : ''}`}>
                <span className="map-slot-tag">🏬 {t('area.STORE')}</span>
                <label className="field">
                  <span>{t('map.storeBlock')}</span>
                  <select
                    value={storeId}
                    onChange={(e) => {
                      setStoreId(e.target.value);
                      setStockId('');
                    }}
                  >
                    <option value="">{t('common.select')}</option>
                    {storeOptions.map((b) => {
                      const p = productOf(b.productId);
                      return (
                        <option key={b.id} value={b.id}>
                          {blockCode(db, b)} — {p ? pick(p) : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>
                {storeProduct && (
                  <div className="map-slot-product">
                    <Avatar text={storeProduct.nameEn} seed={storeProduct.sku} />
                    <div>
                      <strong>{pick(storeProduct)}</strong>
                      <span className="mono">{storeProduct.sku}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className={`map-arrow ${selectedStore && selectedStock ? 'ready' : ''}`} aria-hidden>
                <span />
                <b>→</b>
              </div>

              <div className={`map-slot stock ${selectedStock ? 'filled' : ''}`}>
                <span className="map-slot-tag">📦 {t('area.STOCK_ROOM')}</span>
                <label className="field">
                  <span>{t('map.stockBlock')}</span>
                  <select value={stockId} onChange={(e) => setStockId(e.target.value)}>
                    <option value="">{t('common.select')}</option>
                    {stockOptions.map((b) => {
                      const p = productOf(b.productId);
                      return (
                        <option key={b.id} value={b.id}>
                          {blockCode(db, b)}
                          {p ? ` — ${pick(p)}` : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>
                {selectedStock && (
                  <div className="map-slot-product">
                    <span className="code">{blockCode(db, selectedStock)}</span>
                  </div>
                )}
              </div>

              <button
                className="btn primary map-submit"
                onClick={submit}
                disabled={!storeId || !stockId || !canModifyMapping}
                title={!canModifyMapping ? 'View only permission' : undefined}
              >
                ✨ {t('map.create')}
              </button>
            </div>
            {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
          </section>

          <section className="card">
            <div className="card-head">
              <h3>
                ✅ {t('map.list')} <span className="count-pill">{rows.length}</span>
              </h3>
              <SearchBox value={query} onChange={setQuery} placeholder={t('ui.search')} />
            </div>
            {db.mappings.length === 0 ? (
              <EmptyState icon="link" title={t('common.empty')} desc={t('map.hint')} />
            ) : rows.length === 0 ? (
              <EmptyState icon="target" title={t('ui.noResults')} desc={t('ui.tryAgain')} />
            ) : (
              <div className="table-wrap">
                <table className="grid">
                  <thead>
                    <tr>
                      <th>{t('map.code')}</th>
                      <th>{t('common.product')}</th>
                      <th>
                        {t('area.STORE')} → {t('area.STOCK_ROOM')}
                      </th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ m, p, from, to }) => (
                      <tr key={m.id}>
                        <td>
                          <span className="badge strong lg">{m.code}</span>
                        </td>
                        <td>
                          {p && (
                            <div className="product-cell">
                              <Avatar text={p.nameEn} seed={p.sku} />
                              <div>
                                <strong>{pick(p)}</strong>
                                <span className="mono">{p.sku}</span>
                              </div>
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="flow">
                            <span className="code">🏬 {from}</span>
                            <span className="flow-line" />
                            <span className="code navy">📦 {to}</span>
                          </div>
                        </td>
                        <td className="actions end">
                          {canModifyMapping ? (
                            <button
                              className="icon-btn danger"
                              title={t('common.delete')}
                              onClick={() => handleDeleteMapping(m)}
                            >
                              🗑️
                            </button>
                          ) : (
                            <span className="text-muted" style={{ fontSize: 12 }}>
                              👁️ {t('roles.viewOnly')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
