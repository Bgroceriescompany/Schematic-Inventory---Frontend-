import { useState } from 'react';
import { useLang } from '../mapping/i18n';

const areas = {
  STORE: { name: 'Main Store', km: 'ហាងសំខាន់', icon: '🏬', color: 'var(--primary-600)', background: 'rgba(var(--primary-rgb),0.1)' },
  STOCK_ROOM: { name: 'Stock Room', km: 'ឃ្លាំងស្តុក', icon: '📦', color: '#b45309', background: 'rgba(var(--accent-rgb),0.1)' },
  WAREHOUSE: { name: 'Warehouse', km: 'ឃ្លាំង', icon: '🏭', color: '#0284c7', background: 'rgba(14,165,233,0.1)' },
};

function connectionGroups(info) {
  if (info.area === 'STOCK_ROOM') return [
    { area: 'STORE', nodes: info.mainStores, direct: true },
    { area: 'WAREHOUSE', nodes: info.warehouses, direct: true },
  ];
  return info.area === 'STORE'
    ? [{ area: 'STOCK_ROOM', nodes: info.stockRooms, direct: true }, { area: 'WAREHOUSE', nodes: info.upstreamWarehouses, direct: false }]
    : [{ area: 'STOCK_ROOM', nodes: info.stockRooms, direct: true }, { area: 'STORE', nodes: info.downstreamStores, direct: false }];
}

export function LocationConnectionSummary({ info }) {
  const { lang } = useLang();
  const kh = lang === 'km' || lang === 'kh';
  return connectionGroups(info).map(group => <span key={group.area}
    className="filter-pill-badge"
    style={{ fontSize: '0.74rem', padding: '3px 8px', borderRadius: '6px', whiteSpace: 'normal', overflowWrap: 'anywhere', color: group.nodes.length ? areas[group.area].color : 'var(--text-muted)', background: group.nodes.length ? areas[group.area].background : 'var(--bg)', border: '1px solid var(--border)' }}>
    {areas[group.area].icon} {kh ? areas[group.area].km : areas[group.area].name}{!group.direct && (kh ? ' តាមឃ្លាំងស្តុក' : ' via Stock Room')}: {info.loading ? (kh ? 'កំពុងផ្ទុក…' : 'Loading…') : group.nodes.map(node => node.code).join(', ') || (kh ? 'មិនទាន់ភ្ជាប់' : 'Unlinked')}
  </span>);
}

/** Both detail surfaces share these two area-aware link panels. */
export default function LocationConnections({ info, onOpenLocation }) {
  const { lang } = useLang();
  const kh = lang === 'km' || lang === 'kh';
  const [copied, setCopied] = useState('');
  const tr = (en, km) => kh ? km : en;
  const renderCode = node => {
    const style = areas[node.area];
    return <span key={node.code} style={{ display: 'inline-flex', maxWidth: '100%', alignItems: 'center', borderRadius: '8px', border: `1px solid ${style.color}`, background: style.background }}>
      <button type="button" disabled={!node.available || !onOpenLocation} onClick={() => onOpenLocation?.(node.code)}
        aria-label={tr(`View ${style.name} location ${node.code}`, `មើលទីតាំង ${node.code}`)}
        title={node.available ? tr(`View ${style.name} location`, 'មើលទីតាំង') : tr('Location no longer available', 'រកមិនឃើញទីតាំង')}
        style={{ border: 0, background: 'transparent', color: 'var(--text-heading)', padding: '7px 9px', fontFamily: 'var(--mono)', fontSize: '0.8rem', fontWeight: 800, cursor: node.available && onOpenLocation ? 'pointer' : 'default', overflowWrap: 'anywhere', textAlign: 'left' }}>
        {style.icon} {node.code} {node.available ? '→' : tr('(unavailable)', '(មិនមាន)')}
      </button>
      <button type="button" className="icon-btn tiny ghost" aria-label={tr(`Copy code ${node.code}`, `ចម្លងកូដ ${node.code}`)} style={{ padding: '4px 7px', color: style.color }}
        onClick={async () => { try { await navigator.clipboard.writeText(node.code); setCopied(node.code); } catch { setCopied(''); } }}>
        {copied === node.code ? '✓' : '📋'}
      </button>
    </span>;
  };
  const badgeList = nodes => <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>{nodes.map(renderCode)}</div>;
  return <div data-testid="location-connections" style={{ marginBottom: '1.25rem' }}>
    <p style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '0 0 0.6rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
      {tr('Location Code Flow:', 'លំហូរកូដទីតាំង:')} 🏬 {tr('Main Store', 'ហាងសំខាន់')} ↔ 📦 {tr('Stock Room', 'ឃ្លាំងស្តុក')} ↔ 🏭 {tr('Warehouse', 'ឃ្លាំង')}
    </p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '0.9rem' }}>
      {connectionGroups(info).map(group => <section key={group.area} aria-label={`Linked ${areas[group.area].name} Locations${group.direct ? '' : ' via Stock Room'}`}
        className="card" style={{ minWidth: 0, margin: 0, padding: '1.1rem', background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.8rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-heading)' }}>{areas[group.area].icon} {tr(`Linked ${areas[group.area].name} Locations`, `ទីតាំង${areas[group.area].km}ដែលភ្ជាប់`)}</h3>
          <span style={{ fontSize: '0.68rem', fontWeight: 700, borderRadius: '5px', padding: '3px 6px', background: group.nodes.length ? areas[group.area].background : 'var(--bg)', color: group.nodes.length ? areas[group.area].color : 'var(--text-muted)', border: '1px solid var(--border)' }}>
            {info.loading ? tr('Loading…', 'កំពុងផ្ទុក…') : group.nodes.length ? `${group.nodes.length} ${tr('linked', 'បានភ្ជាប់')}` : tr('Unlinked', 'មិនទាន់ភ្ជាប់')}
          </span>
        </div>
        {info.loading ? <p role="status" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{tr('Loading location links…', 'កំពុងផ្ទុកការភ្ជាប់ទីតាំង…')}</p>
          : group.direct ? (group.nodes.length ? badgeList(group.nodes) : <p style={{ margin: 0, padding: '0.8rem', border: '1px dashed var(--border)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{tr(`No ${areas[group.area].name} locations linked to this ${areas[info.area].name} location.`, 'មិនទាន់មានទីតាំងភ្ជាប់ទេ។')}</p>)
            : <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>{tr('Connected through the Stock Room locations below.', 'ភ្ជាប់តាមទីតាំងឃ្លាំងស្តុកខាងក្រោម។')}</p>
              {info.paths.length ? info.paths.map(path => <div key={path.stockRoom.code} style={{ borderTop: '1px dashed var(--border)', paddingTop: '0.6rem' }}>
                <div style={{ marginBottom: '0.45rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{tr('Via', 'តាមរយៈ')} {badgeList([path.stockRoom])}</div>
                {(group.area === 'WAREHOUSE' ? path.warehouses : path.mainStores).length
                  ? badgeList(group.area === 'WAREHOUSE' ? path.warehouses : path.mainStores)
                  : <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>{tr(`No ${areas[group.area].name} locations linked to this Stock Room.`, 'មិនទាន់មានទីតាំងភ្ជាប់ទៅឃ្លាំងស្តុកនេះទេ។')}</p>}
              </div>) : <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>{tr('Link a Stock Room location to see the rest of the flow.', 'ភ្ជាប់ទីតាំងឃ្លាំងស្តុកដើម្បីមើលលំហូរបន្ត។')}</p>}
            </div>}
      </section>)}
    </div>
  </div>;
}
