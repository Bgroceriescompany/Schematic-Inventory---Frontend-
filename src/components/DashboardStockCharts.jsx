import React, { useId, useState } from 'react';
import { AREA_LABELS } from '../utils/stockReport';

const COLORS = ['#14b8a6', '#6366f1', '#f59e0b', '#ec4899', '#38bdf8', '#94a3b8'];
const format = value => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
const point = angle => [100 + 82 * Math.cos(angle), 100 + 82 * Math.sin(angle)];

function StockChart({ title, description, entries, donut, isKh }) {
  const [tooltip, setTooltip] = useState(null);
  const tooltipId = useId();
  const chartName = donut ? 'Donut chart' : 'Pie chart';
  const total = entries.reduce((sum, entry) => sum + entry.value, 0);
  let cumulative = 0;
  return <article className="dashboard-chart-card">
    <h3>{title}</h3><p>{description}</p>
    {total > 0 ? <div className="dashboard-chart-content">
      <div className="dashboard-chart-visual" onMouseEnter={() => setTooltip('')} onMouseLeave={() => setTooltip(null)} onKeyDown={event => { if (event.key === 'Escape') setTooltip(null); }}>
        <svg viewBox="0 0 200 200" role="img" aria-label={`${title}: ${entries.map(entry => `${entry.label} ${format(entry.value)}`).join(', ')}`}>
          {entries.map((entry, index) => {
            const fraction = entry.value / total;
            const start = cumulative;
            cumulative += fraction;
            const [x1, y1] = point(start * Math.PI * 2 - Math.PI / 2);
            const [x2, y2] = point(cumulative * Math.PI * 2 - Math.PI / 2);
            const label = `${entry.label}: ${format(entry.value)} (${(fraction * 100).toFixed(1)}%)`;
            return <g key={entry.key} className="dashboard-chart-segment" tabIndex={0} role="img" aria-label={label}
              aria-describedby={tooltip !== null ? tooltipId : undefined}
              onMouseEnter={() => setTooltip(label)} onMouseLeave={() => setTooltip('')}
              onFocus={() => setTooltip(label)} onBlur={() => setTooltip(null)}>
              {donut ? <circle cx="100" cy="100" r="76" fill="none" stroke={COLORS[index % COLORS.length]} strokeWidth="26" pathLength="100" strokeDasharray={`${fraction * 100} ${100 - fraction * 100}`} strokeDashoffset={-start * 100} transform="rotate(-90 100 100)" />
                : fraction === 1 ? <circle cx="100" cy="100" r="82" fill={COLORS[index % COLORS.length]} />
                  : <path d={`M 100 100 L ${x1} ${y1} A 82 82 0 ${fraction > 0.5 ? 1 : 0} 1 ${x2} ${y2} Z`} fill={COLORS[index % COLORS.length]} stroke="var(--surface, #fff)" strokeWidth="2" />}
            </g>;
          })}
        </svg>
        {donut && <div className="dashboard-chart-center"><strong>{format(total)}</strong><span>{isKh ? 'ឯកតា' : 'units'}</span></div>}
        {tooltip !== null && <div id={tooltipId} role="tooltip" className="dashboard-chart-tooltip"><strong>{chartName}</strong>{tooltip && <span>{tooltip}</span>}</div>}
      </div>
      <ul className="dashboard-chart-legend">{entries.map((entry, index) => <li key={entry.key}>
        <span className="dashboard-chart-dot" style={{ background: COLORS[index % COLORS.length] }} />
        <span className="dashboard-chart-label">{entry.label}</span>
        <span><strong>{format(entry.value)}</strong><small>{(entry.value / total * 100).toFixed(1)}%</small></span>
      </li>)}</ul>
    </div> : <p className="dashboard-chart-empty">{isKh ? 'មិនទាន់មានស្តុកវិជ្ជមានសម្រាប់បង្ហាញ' : 'No positive stock balances to display.'}</p>}
  </article>;
}

export default function DashboardStockCharts({ rows, products, isKh }) {
  // Aggregate signed balances first; nonpositive totals have no slice in a share chart.
  const areas = new Map();
  rows.forEach(row => areas.set(row.area, (areas.get(row.area) || 0) + (row.qty ?? 0)));
  const areaEntries = [...areas].filter(([, value]) => value > 0).map(([area, value]) => ({ key: area, label: isKh ? ({ STORE: 'ហាងសំខាន់', STOCK_ROOM: 'ឃ្លាំងស្តុក', WAREHOUSE: 'ឃ្លាំង', RECEIVING: 'កន្លែងទទួលទំនិញ', UNKNOWN: 'មិនបានចាត់ថ្នាក់' }[area] || area) : AREA_LABELS[area] || area, value }));
  const positiveProducts = products.filter(product => product.total > 0);
  const productEntries = positiveProducts.slice(0, 5).map(product => ({ key: product.productKey, label: `${product.name} (${product.sku || product.productKey})`, value: product.total }));
  const other = positiveProducts.slice(5).reduce((sum, product) => sum + product.total, 0);
  if (other > 0) productEntries.push({ key: 'other-products', label: isKh ? 'ទំនិញផ្សេងទៀត' : 'Other products', value: other });
  return <div className="dashboard-charts-grid">
    <StockChart title={isKh ? 'ស្តុកតាមតំបន់' : 'Stock by area'} description={isKh ? 'គំនូសតាងរង្វង់ · ចំណែកស្តុកវិជ្ជមានតាមតំបន់' : 'Donut chart · Share of positive area balances'} entries={areaEntries} donut isKh={isKh} />
    <StockChart title={isKh ? 'ចំណែកស្តុកតាមទំនិញ' : 'Stock by product'} description={isKh ? 'គំនូសតាងចំណិត · ទំនិញកំពូលទាំងប្រាំ និងទំនិញផ្សេងទៀត' : 'Pie chart · Top five products and remaining stock'} entries={productEntries} isKh={isKh} />
  </div>;
}
