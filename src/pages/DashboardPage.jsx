import { dashboardDateRange, inDashboardDateRange, dashboardActivityTrend } from '../utils/dashboardDateRange';
import { AUDIT_FEED_ENABLED } from '../data/systemFeatures';
import DashboardStockOverview from '../components/DashboardStockOverview';
import ProductPicture from '../components/ProductPicture';
import { useLocationStock } from '../hooks/useLocationStock';
import { buildStockReport } from '../utils/stockReport';
import { buildShelfAlerts } from '../utils/dashboardStock';
import { enrichProductList } from '../utils/productMeta';
import React, { useState, useEffect, useMemo } from 'react';
import { PageHeader, StatCard, StatGrid } from '../components/ui';
import { useStore, isDummyProduct } from '../mapping/store';
import { useAuth } from '../mapping/auth';
import { useRoles } from '../mapping/roles';
import { useLang } from '../mapping/i18n';
import { CATEGORY_METADATA, parseLocationCode } from '../utils/planogramData';
import {
  getAuditPosts,
  getAuditMetrics,
  getUnreadAuditInfo,
  createAuditPost,
  toggleLikeAuditPost,
} from '../services/auditService';
import './Dashboard.css';

export default function DashboardPage({ onNavigateTab }) {
  const { db, refreshFromBackend, setActiveTab, setActiveLocationCode } = useStore();
  const { user } = useAuth();
  const { t, lang, pick } = useLang();
  const isKh = lang === 'km' || lang === 'kh';
  const { canModifyFeature, isRoleAdmin } = useRoles();
  const canRefill = isRoleAdmin(user?.role) || canModifyFeature(user?.role, 'dashboard_quick_refill', 'dashboard');

  const { stockRows, catalog, stockLoading, stockError, refreshStock } = useLocationStock('dashboard');
  const stockReportRows = useMemo(() => buildStockReport(stockRows, enrichProductList(catalog), db.locations || db.blocks || []), [stockRows, catalog, db.locations, db.blocks]);

  // Fetch live state from backend on mount
  useEffect(() => {
    if (refreshFromBackend) {
      refreshFromBackend();
    }
  }, [refreshFromBackend]);

  // Audit service state
  const [auditPosts, setAuditPosts] = useState(getAuditPosts);
  const [activityPeriod, setActivityPeriod] = useState('today');
  const [periodClock, setPeriodClock] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setPeriodClock(new Date()), 60_000); return () => clearInterval(timer); }, []);
  const activityRange = useMemo(() => dashboardDateRange(activityPeriod, periodClock), [activityPeriod, periodClock]);
  const periodPosts = useMemo(() => auditPosts.filter(post => inDashboardDateRange(post.createdAt, activityRange)), [auditPosts, activityRange]);
  const metrics = useMemo(() => getAuditMetrics(periodPosts, { isInPeriod: date => inDashboardDateRange(date, activityRange) }), [periodPosts, activityRange]);
  const periodLabels = isKh ? { today: 'ថ្ងៃនេះ', yesterday: 'ម្សិលមិញ', week: 'សប្ដាហ៍នេះ', month: 'ខែនេះ' } : { today: 'Today', yesterday: 'Yesterday', week: 'This Week', month: 'This Month' };
  const activityPeriodLabel = periodLabels[activityPeriod];
  const [unreadInfo, setUnreadInfo] = useState(() => getUnreadAuditInfo());

  // Listen to audit and refill history updates
  useEffect(() => {
    const handleUpdate = () => {
      const posts = getAuditPosts();
      setAuditPosts(posts);
      setUnreadInfo(getUnreadAuditInfo(posts));
    };
    window.addEventListener('store_audit_updated', handleUpdate);
    window.addEventListener('refill_history_updated', handleUpdate);
    window.addEventListener('store_audit_seen_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('store_audit_updated', handleUpdate);
      window.removeEventListener('refill_history_updated', handleUpdate);
      window.removeEventListener('store_audit_seen_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  // Modal for Quick Refill
  const [refillModalOpen, setRefillModalOpen] = useState(false);
  const [selectedUrgentItem, setSelectedUrgentItem] = useState(null);
  const [refillFormData, setRefillFormData] = useState({
    locationCode: '',
    productSku: '',
    productName: '',
    productCategory: 'Grocery',
    quantityBefore: 0,
    quantityAdded: 0,
    unit: 'pcs',
    note: '',
  });

  // Calculate Store & Mapping Metrics
  const totalBlocks = db.blocks?.length || 0;
  const totalProducts = db.products?.length || 0;
  const mappedBlocksCount = useMemo(() => {
    return (db.blocks || []).filter((b) => Boolean(b.productId || b.assignedProductSku)).length;
  }, [db.blocks]);

  const mapPercent = totalBlocks > 0 ? ((mappedBlocksCount / totalBlocks) * 100) : 0;

  // Format percentage with one decimal place if less than 1% but greater than 0
  const formatMapPercent = () => {
    if (mapPercent === 0) return '0';
    if (mapPercent < 1) return '< 1';
    return Math.round(mapPercent).toString();
  };

  // Category breakdown calculation
  const categoryStats = useMemo(() => {
    const cats = Object.values(CATEGORY_METADATA);
    const codeMap = new Map();

    // Group blocks by parsed category
    for (const b of db.blocks || []) {
      const p = parseLocationCode(b.code || b.locationCode || '');
      const catKey = p?.category || 'GRC';
      if (!codeMap.has(catKey)) {
        codeMap.set(catKey, { total: 0, mapped: 0 });
      }
      const entry = codeMap.get(catKey);
      entry.total++;
      if (b.productId || b.assignedProductSku) {
        entry.mapped++;
      }
    }

    return cats.map((cat) => {
      const stat = codeMap.get(cat.code) || codeMap.get(cat.alias) || { total: 0, mapped: 0 };
      const pct = stat.total > 0 ? Math.round((stat.mapped / stat.total) * 100) : 0;
      return {
        ...cat,
        totalSlots: stat.total,
        mappedSlots: stat.mapped,
        percent: pct,
        status: stat.total === 0 ? 'EMPTY' : pct >= 80 ? 'OPTIMAL' : pct >= 45 ? 'ATTENTION' : 'REFILL_NEEDED',
      };
    });
  }, [db.blocks]);

  const displayCategories = useMemo(() => {
    if (totalBlocks === 0) return [];
    const activeCats = categoryStats.filter((c) => c.totalSlots > 0);
    return activeCats.length > 0 ? activeCats : categoryStats.slice(0, 8);
  }, [totalBlocks, categoryStats]);

  // Refill alerts use Main Store balances, summed across batches at each location.
  const urgentRefillItems = useMemo(() => stockError || stockLoading ? [] : buildShelfAlerts(stockReportRows, db.blocks || []), [stockReportRows, db.blocks, stockError, stockLoading]);

  const weeklyVelocity = useMemo(() => dashboardActivityTrend(periodPosts, activityRange, isKh ? 'km' : 'en'), [periodPosts, activityRange, isKh]);

  const maxVelocity = useMemo(() => {
    let max = 5;
    for (const d of weeklyVelocity) {
      if (d.refill > max) max = d.refill;
      if (d.audit > max) max = d.audit;
    }
    return max;
  }, [weeklyVelocity]);

  // Navigate directly to Transfer Stock module with pre-selected location, product and quantity
  const handleNavigateToRefill = (item = null) => {
    const targetRoute = '/admin/products/stock-transfer';
    const locCode = item?.location || '';
    const prodId = item?.productId || (typeof item?.id === 'string' && item.id.startsWith('urg-') ? item.id.replace('urg-', '') : item?.id) || '';
    const prodSku = item?.sku || '';
    const qty = item?.neededQty || (item ? Math.max(1, (item.capacity || 24) - (item.stock || 0)) : 12);

    sessionStorage.setItem('stock_target_route', targetRoute);
    if (locCode) sessionStorage.setItem('stock_target_location', locCode);
    sessionStorage.setItem('stock_target_mode', 'TRANSFER');
    if (prodId) sessionStorage.setItem('stock_target_product_id', String(prodId));
    if (prodSku) sessionStorage.setItem('stock_target_product_sku', String(prodSku));
    if (qty) sessionStorage.setItem('stock_target_quantity', String(qty));

    if (setActiveLocationCode && locCode) {
      setActiveLocationCode(locCode);
    }

    if (onNavigateTab) {
      onNavigateTab('stock');
    } else if (setActiveTab) {
      setActiveTab('stock');
    }

    window.dispatchEvent(
      new CustomEvent('navigate_to_stock', {
        detail: {
          route: targetRoute,
          locationCode: locCode,
          mode: 'TRANSFER',
          productId: prodId,
          productSku: prodSku,
          quantity: qty,
        },
      })
    );
  };

  // Backwards-compatible alias for any legacy triggers
  const handleOpenRefill = handleNavigateToRefill;

  const handleSaveRefill = (e) => {
    e.preventDefault();
    const qtyBefore = Number(refillFormData.quantityBefore) || 0;
    const qtyAdded = Number(refillFormData.quantityAdded) || 0;
    const qtyAfter = qtyBefore + qtyAdded;

    createAuditPost(
      {
        type: 'TRANSFER',
        locationCode: refillFormData.locationCode,
        locationName: `Shelf Location ${refillFormData.locationCode}`,
        productSku: refillFormData.productSku,
        productName: refillFormData.productName,
        productCategory: refillFormData.productCategory,
        quantityBefore: qtyBefore,
        quantityAfter: qtyAfter,
        unit: refillFormData.unit,
        status: 'VERIFIED',
        proofBadge: '📸 Shelf Facing Refill Verified',
        note: refillFormData.note,
        tags: ['#Refill', `#${refillFormData.productCategory.replace(/\s+/g, '')}`, '#FastRestock'],
      },
      user
    );

    setRefillModalOpen(false);
  };

  // Recent 3 posts for the mini social widget
  const recentPosts = periodPosts.slice(0, 3);

  // Pluralization helper
  const pluralize = (count, singular, plural) => {
    return count === 1 ? singular : (plural || `${singular}s`);
  };

  // Time formatter
  const formatTimeAgo = (iso) => {
    try {
      const diffMin = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
      if (diffMin < 1) return isKh ? 'អម្បាញ់មិញ' : 'Just now';
      if (diffMin < 60) return isKh ? `${diffMin} នាទីមុន` : `${diffMin}m ago`;
      const diffHour = Math.floor(diffMin / 60);
      if (diffHour < 24) return isKh ? `${diffHour} ម៉ោងមុន` : `${diffHour}h ago`;
      const diffDay = Math.floor(diffHour / 24);
      return isKh ? `${diffDay} ថ្ងៃមុន` : `${diffDay}d ago`;
    } catch {
      return '';
    }
  };

  return (
    <div className="dashboard-page">
      {/* Hero Banner Header */}
      <PageHeader
        icon="chart"
        eyebrow={isKh ? 'ផ្ទាំងបញ្ជាប្រតិបត្តិការហាង' : 'Store Operations & Intelligence'}
        title={
          isKh
            ? `សួស្តី ${user?.fullName || user?.username || ''} · ផ្ទាំងគ្រប់គ្រងស្តុក B'Groceries`
            : `Store Operations Dashboard`
        }
        desc={
          isKh
            ? 'ត្រួតពិនិត្យស្ថានភាពទីតាំងធ្នើ កម្រិតបំពេញស្តុកទំនិញបន្ទាន់ និងសកម្មភាពសវនកម្មប្រចាំថ្ងៃរបស់ក្រុមការងារ។'
            : "Main Store, Stock Room and Warehouse balances, product pictures, refill priorities, and recent activity."
        }
        actions={
          <div className="dashboard-hero-actions">
            <label className="dashboard-period-filter">
              <span>{isKh ? 'រយៈពេលសកម្មភាព' : 'Activity period'}</span>
              <select aria-label="Dashboard activity period" value={activityPeriod} onChange={event => setActivityPeriod(event.target.value)}>
                {Object.entries(periodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {AUDIT_FEED_ENABLED && (<button
              type="button"
              className="btn primary"
              onClick={() => onNavigateTab && onNavigateTab('audit')}
            >
              <span>📰</span>
              <span>{isKh ? 'របាយការណ៍សវនកម្ម (Social Feed)' : 'Audit Social Feed'}</span>
            </button>)}
            <button
              type="button"
              className="btn ghost"
              onClick={() => onNavigateTab && onNavigateTab('locations')}
            >
              <span>📍</span>
              <span>{isKh ? 'ផែនទីធ្នើ' : 'Shelf Planogram'}</span>
            </button>
          </div>
        }
      />

      <DashboardStockOverview rows={stockReportRows} loading={stockLoading} error={stockError} onRefresh={refreshStock} onReports={() => onNavigateTab?.('reports')} isKh={isKh}/>
      {/* KPI Cards Grid */}
      <StatGrid>
        <StatCard
          label={isKh ? 'ទីតាំងធ្នើសរុប' : 'Total Shelf Slots'}
          value={totalBlocks.toLocaleString()}
          hint={isKh ? `${formatMapPercent()}% បានភ្ជាប់ទំនិញរួចរាល់` : `${formatMapPercent()}% mapped to products`}
          progress={Math.round(mapPercent)}
          tone="green"
          icon="location"
        />

        <StatCard
          label={isKh ? 'ទំនិញត្រូវការបំពេញបន្ទាន់' : 'Urgent Refill Alerts'}
          value={stockLoading ? '…' : stockError ? '—' : urgentRefillItems.length}
          hint={isKh ? 'ស្តុកតិចជាងកម្រិតកំណត់លើធ្នើ' : 'Recorded store balances at or below reorder level'}
          tone="orange"
          icon="flash"
        />

        <StatCard
          label={isKh ? 'ការបំពេញស្តុក' : 'Refills Logged'}
          value={metrics.todayRefillsCount !== undefined ? metrics.todayRefillsCount : metrics.totalRefills}
          hint={isKh ? `+${metrics.unitsReplenishedToday} ឯកតាបានបញ្ចូល` : `${activityPeriodLabel} · +${metrics.unitsReplenishedToday} units replenished`}
          tone="blue"
          icon="cube"
        />

        <StatCard
          label={isKh ? 'ការត្រួតពិនិត្យសវនកម្ម' : 'Stock Audits Completed'}
          value={metrics.totalAudits}
          hint={isKh ? `${metrics.totalDiscrepancies} ករណីខុសគ្នារកឃើញ` : `${metrics.totalDiscrepancies} discrepancies flagged`}
          tone="purple"
          icon="tick"
        />
      </StatGrid>

      {/* Main 2-Column Dashboard Layout */}
      <div className="dash-columns-layout">
        {/* Left Column: Urgent Refill Alerts & Category Heatmap */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Urgent Refill Queue */}
          <div className="dash-panel">
            <div className="dash-panel-header">
              <div className="dash-panel-title">
                <span>🚨</span>
                <span>{isKh ? 'បញ្ជីទំនិញខ្វះស្តុក ត្រូវការបំពេញបន្ទាន់' : 'Urgent Shelf Refill Queue'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="dash-section-badge">
                  {urgentRefillItems.length} {isKh ? 'មុខទំនិញ' : pluralize(urgentRefillItems.length, 'Item', 'Items')} {isKh ? '' : 'Needed'}
                </span>
                {canRefill && (
                  <button
                    type="button"
                    className="btn tiny ghost"
                    style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    onClick={() => handleNavigateToRefill(urgentRefillItems[0] || null)}
                    title={isKh ? 'ទៅកាន់ Transfer Stock' : 'Open Transfer Stock'}
                  >
                    🔄 {isKh ? 'បន្ថែម & បំពេញ' : 'Transfer Stock'} →
                  </button>
                )}
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="dash-urgent-table">
                <thead>
                  <tr>
                    <th>{isKh ? 'ទំនិញ' : 'Product'}</th>
                    <th>{isKh ? 'ទីតាំងធ្នើ' : 'Location'}</th>
                    <th>{isKh ? 'ស្តុកបច្ចុប្បន្ន' : 'Stock / Max'}</th>
                    <th>{isKh ? 'សកម្មភាព' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {urgentRefillItems.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--text-muted, #94a3b8)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 26 }}>✨</span>
                          <span style={{ fontWeight: 600, fontSize: 14 }}>
                            {isKh ? 'គ្មានទំនិញត្រូវការបំពេញបន្ទាន់ទេ' : stockLoading ? 'Loading shelf balances…' : stockError ? 'Shelf balances unavailable' : 'No recorded balances below reorder level'}
                          </span>
                          <span style={{ fontSize: 12, opacity: 0.7 }}>
                            {isKh ? 'ធ្នើទាំងអស់មានស្តុកគ្រប់គ្រាន់ ឬមិនទាន់មានទំនិញខ្វះស្តុក' : stockError ? stockError : 'Based on recorded Main Store stock. Default reorder level: 5 units when none is configured.'}
                          </span>
                          <button
                            type="button"
                            className="btn tiny ghost"
                            style={{ marginTop: 6 }}
                            onClick={() => handleNavigateToRefill(null)}
                          >
                            🔄 {isKh ? 'ទៅកាន់ Transfer Stock' : 'Go to Transfer Stock'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    urgentRefillItems.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <div className="dash-prod-cell">
                            <ProductPicture src={item.img} name={item.name}/>
                            <div className="dash-prod-info">
                              <span className="dash-prod-name" title={item.name}>
                                {item.name}
                              </span>
                              <span className="dash-prod-sku">{item.sku}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            className="dash-loc-pill"
                            style={{ cursor: 'pointer' }}
                            title={
                              isKh
                                ? `ទៅកាន់ Transfer Stock សម្រាប់ទីតាំង ${item.location}`
                                : `Go to Transfer Stock for ${item.location}`
                            }
                            onClick={() => handleNavigateToRefill(item)}
                          >
                            {item.location}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`dash-stock-level ${
                              item.stock <= 3 ? 'critical' : 'low'
                            }`}
                          >
                            {item.stock}{item.capacity != null ? ' / ' + item.capacity : ''} {item.unit}
                          </span>
                        </td>
                        <td>
                          {canRefill ? (
                            <button
                              type="button"
                              className="btn tiny primary"
                              title={
                                isKh
                                  ? `បំពេញទំនិញ ${item.name} នៅទីតាំង ${item.location} ក្នុង Transfer Stock`
                                  : `Refill ${item.name} at ${item.location} in Transfer Stock`
                              }
                              onClick={() => handleNavigateToRefill(item)}
                            >
                              ⚡ {isKh ? 'បំពេញឥឡូវ' : 'Refill'}
                            </button>
                          ) : (
                            <span className="text-muted" style={{ fontSize: 11 }}>
                              👁️ View Only
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Department / Category Fill Rate Status */}
          <div className="dash-panel">
            <div className="dash-panel-header">
              <div className="dash-panel-title">
                <span>🏬</span>
                <span>{isKh ? 'កម្រិតបំពេញស្តុកតាមផ្នែកទំនិញ (Departments)' : 'Category Mapping Coverage'}</span>
              </div>
              <button
                type="button"
                className="btn tiny ghost"
                onClick={() => onNavigateTab && onNavigateTab('locations')}
              >
                {isKh ? 'មើលផែនទីលម្អិត →' : 'View Planogram →'}
              </button>
            </div>

            <div className="dash-cat-grid">
              {displayCategories.length === 0 ? (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '36px 16px', color: 'var(--text-muted, #94a3b8)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 26 }}>🏬</span>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>
                      {isKh ? 'មិនទាន់មានទីតាំងធ្នើក្នុងហាងនៅឡើយទេ' : 'No shelf locations configured yet'}
                    </span>
                    <span style={{ fontSize: 12, opacity: 0.7 }}>
                      {isKh ? 'សូមបង្កើតតំបន់ ឬនាំចូលប្លង់ហាងក្នុងផ្ទាំង Shelf Planogram' : 'Create store zones or import a planogram in Shelf Planogram'}
                    </span>
                  </div>
                </div>
              ) : (
                displayCategories.map((cat) => (
                  <div
                    key={cat.code}
                    className="dash-cat-card"
                    onClick={() => onNavigateTab && onNavigateTab('locations')}
                  >
                    <div className="dash-cat-top">
                      <div
                        className="dash-cat-icon-frame"
                        style={{ background: cat.bg, color: cat.color }}
                      >
                        {cat.icon}
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 6,
                          background:
                            cat.status === 'OPTIMAL'
                              ? 'rgba(16, 185, 129, 0.15)'
                              : cat.status === 'ATTENTION'
                              ? 'rgba(245, 158, 11, 0.15)'
                              : cat.status === 'EMPTY'
                              ? 'rgba(148, 163, 184, 0.15)'
                              : 'rgba(239, 68, 68, 0.15)',
                          color:
                            cat.status === 'OPTIMAL'
                              ? '#10b981'
                              : cat.status === 'ATTENTION'
                              ? '#d97706'
                              : cat.status === 'EMPTY'
                              ? '#94a3b8'
                              : '#ef4444',
                        }}
                      >
                        {cat.status === 'OPTIMAL'
                          ? 'Well mapped'
                          : cat.status === 'ATTENTION'
                          ? 'In progress'
                          : cat.status === 'EMPTY'
                          ? 'Empty'
                          : 'Needs mapping'}
                      </span>
                    </div>

                    <div className="dash-cat-name-block">
                      <span className="dash-cat-name">
                        {isKh ? cat.nameKm : cat.nameEn}
                      </span>
                      <span className="dash-cat-sub">
                        {cat.mappedSlots} / {cat.totalSlots} {isKh ? 'ទីតាំងបានភ្ជាប់' : 'slots mapped'}
                      </span>
                    </div>

                    <div className="dash-cat-progress">
                      <div
                        className="dash-cat-progress-bar"
                        style={{
                          width: `${cat.percent}%`,
                          backgroundColor: cat.color || 'var(--primary)',
                        }}
                      />
                    </div>

                    <div className="dash-cat-stats-row">
                      <span style={{ color: 'var(--text-muted)' }}>{isKh ? 'កម្រិតពេញ' : 'Mapped'}</span>
                      <span style={{ color: cat.color }}>{cat.percent}%</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Weekly Refill & Audit Velocity */}
          <div className="dash-panel">
            <div className="dash-panel-header">
              <div className="dash-panel-title">
                <span>📊</span>
                <span>{isKh ? 'សកម្មភាពបំពេញ និងសវនកម្មប្រចាំសប្តាហ៍' : 'Activity by Day'}</span>
              </div>
              <div className="dash-chart-legend">
                <div className="dash-legend-item">
                  <span className="dash-legend-dot" style={{ background: 'var(--primary)' }} />
                  <span>{isKh ? 'បំពេញស្តុក (Refills)' : 'Refills'}</span>
                </div>
                <div className="dash-legend-item">
                  <span className="dash-legend-dot" style={{ background: '#3b82f6' }} />
                  <span>{isKh ? 'សវនកម្ម (Audits)' : 'Audits'}</span>
                </div>
              </div>
            </div>

            <div className="dash-velocity-chart">
              {weeklyVelocity.map((d) => (
                <div key={d.day} className="dash-chart-col">
                  <div className="dash-bars-group">
                    <div
                      className="dash-bar refill"
                      style={{ height: `${(d.refill / maxVelocity) * 100}%` }}
                      title={`${isKh ? 'បំពេញស្តុក' : 'Refills'}: ${d.refill}`}
                    />
                    <div
                      className="dash-bar audit"
                      style={{ height: `${(d.audit / maxVelocity) * 100}%` }}
                      title={`${isKh ? 'សវនកម្ម' : 'Audits'}: ${d.audit}`}
                    />
                  </div>
                  <span className="dash-chart-day">{d.day}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Live Social Audit Feed Preview & Team Leaderboard */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Live Social Audit Feed Preview */}
          {AUDIT_FEED_ENABLED && (<div className="dash-panel">
            <div className="dash-panel-header">
              <div className="dash-panel-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>📱</span>
                <span>{isKh ? 'សកម្មភាពផ្ទៃក្នុងទើបកើតឡើង' : 'Live Internal Audit Feed'}</span>
                {unreadInfo.count > 0 && (
                  <span
                    title={`${unreadInfo.count} new notification${unreadInfo.count === 1 ? '' : 's'}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: 22,
                      height: 22,
                      padding: unreadInfo.count > 9 ? '0 6px' : '0',
                      borderRadius: '999px',
                      background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                      color: '#ffffff',
                      fontSize: 11,
                      fontWeight: 800,
                      lineHeight: 1,
                      boxShadow: '0 2px 6px rgba(239, 68, 68, 0.45)',
                    }}
                  >
                    {unreadInfo.count > 99 ? '99+' : unreadInfo.count}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn tiny ghost"
                onClick={() => onNavigateTab && onNavigateTab('audit')}
                style={{ fontWeight: 700, color: 'var(--primary-dark)' }}
              >
                {isKh ? 'មើលទាំងអស់ →' : 'View All →'}
              </button>
            </div>

            <div className="dash-mini-feed">
              {recentPosts.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted, #94a3b8)', fontSize: 13 }}>
                  <span style={{ fontSize: 24, display: 'block', marginBottom: 6 }}>📋</span>
                  {isKh ? 'មិនទាន់មានសកម្មភាពសវនកម្មនៅឡើយទេ' : 'No recent audit activities recorded'}
                </div>
              ) : (
                recentPosts.map((post) => {
                  const isUnread = unreadInfo.unreadIds.has(String(post.id));
                  const unreadNumber = isUnread
                    ? unreadInfo.unreadPosts.findIndex((u) => String(u.id) === String(post.id)) + 1
                    : 0;
                  return (
                    <div
                      key={post.id}
                      className="dash-feed-card"
                      onClick={() => onNavigateTab && onNavigateTab('audit')}
                      style={
                        isUnread
                          ? { borderColor: 'rgba(239, 68, 68, 0.4)', position: 'relative' }
                          : undefined
                      }
                    >
                      <div className="dash-feed-card-header">
                        <div className="dash-feed-author">
                          <div
                            className="dash-feed-avatar"
                            style={{ background: post.author.avatarBg, position: 'relative' }}
                          >
                            {(post.author.fullName || post.author.username || '?').charAt(0)}
                            {isUnread && (
                              <span
                                style={{
                                  position: 'absolute',
                                  top: -5,
                                  right: -5,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  minWidth: 18,
                                  height: 18,
                                  padding: unreadNumber > 9 ? '0 4px' : '0',
                                  borderRadius: '999px',
                                  background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                                  color: '#ffffff',
                                  fontSize: 10,
                                  fontWeight: 900,
                                  lineHeight: 1,
                                  boxShadow: '0 2px 5px rgba(239, 68, 68, 0.5), 0 0 0 1.5px #ffffff',
                                }}
                              >
                                {unreadNumber || 1}
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="dash-feed-author-name">{post.author.fullName}</span>
                            <div className="dash-feed-time">
                              {formatTimeAgo(post.createdAt)} · #{post.id}
                            </div>
                          </div>
                        </div>

                      {(() => {
                        const isDeduct =
                          post.type === 'DEDUCT' ||
                          Number(post.quantityChange) < 0 ||
                          (post.note && post.note.includes('[Deduction/Issue:')) ||
                          (Array.isArray(post.tags) && (post.tags.includes('#StockDeduct') || post.tags.includes('#InventoryReduction')));
                        const qtyVal = Math.abs(Number(post.quantityChange || (post.quantityAfter - post.quantityBefore) || 0));

                        return (
                          <span
                            className={`dash-feed-action-pill ${
                              isDeduct
                                ? 'deduction'
                                : post.type === 'TRANSFER'
                                ? 'refill'
                                : post.status === 'FLAGGED'
                                ? 'flagged'
                                : 'audit'
                            }`}
                          >
                            {isDeduct
                              ? `-${qtyVal} ${post.unit || 'units'}`
                              : post.type === 'TRANSFER'
                              ? `+${qtyVal} ${post.unit || 'units'}`
                              : post.type.replace('_', ' ')}
                          </span>
                        );
                      })()}
                    </div>

                    <div className="dash-feed-body">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                        <strong>{post.productName}</strong>
                        {post.productSku && (
                          <span style={{ fontSize: 10.5, fontFamily: 'var(--mono)', color: 'var(--text-muted)', fontWeight: 700 }}>
                            SKU: {post.productSku}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                        <span style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--text)' }}>
                          📍 {post.locationCode}
                        </span>
                        {post.stockRoomCode && (
                          <span style={{ fontFamily: 'var(--mono)', color: '#d97706', fontWeight: 700 }}>
                            ⇄ 📦 {post.stockRoomCode}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <span>
                          📊 {isKh ? 'ស្តុក៖' : 'Stock:'} <strong>{post.quantityBefore} ➔ {post.quantityAfter} {post.unit}</strong>
                        </span>
                        {post.batchLot && (
                          <span style={{ fontFamily: 'var(--mono)' }}>🏷️ {post.batchLot}</span>
                        )}
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text)' }}>
                        {post.note}
                      </p>
                    </div>

                    <div className="dash-feed-footer">
                      <span>❤️ {(post.likes || []).length} {isKh ? 'ចូលចិត្ត' : 'likes'}</span>
                      <span>💬 {(post.comments || []).length} {isKh ? 'មតិយោបល់' : 'comments'}</span>
                      {post.proofBadge && (
                        <span style={{ marginLeft: 'auto', fontSize: 10.5, fontWeight: 700, color: '#059669' }}>
                          {post.proofBadge}
                        </span>
                      )}
                    </div>
                  </div>
                  );
                })
              )}
            </div>

            <button
              type="button"
              className="btn secondary full-width"
              onClick={() => onNavigateTab && onNavigateTab('audit')}
            >
              📢 {isKh ? 'បើកផ្ទាំងរបាយការណ៍សវនកម្ម (Social Wall)' : 'Open Full Audit Social Feed'}
            </button>
          </div>)}

          {/* Operations Team Leaderboard */}
          <div className="dash-panel">
            <div className="dash-panel-header">
              <div className="dash-panel-title">
                <span>🏆</span>
                <span>{isKh ? 'បុគ្គលិកឆ្នើមប្រចាំសប្តាហ៍' : 'Team Ops Leaderboard'}</span>
              </div>
              <span className="dash-section-badge">{activityPeriodLabel}</span>
            </div>

            <div className="dash-leaderboard">
              {metrics.leaderboard.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--text-muted, #94a3b8)', fontSize: 13 }}>
                  <span>{isKh ? 'មិនទាន់មានពិន្ទុបុគ្គលិកនៅឡើយទេ' : 'No leaderboard points recorded yet'}</span>
                </div>
              ) : (
                metrics.leaderboard.map((u, idx) => (
                  <div key={u.name} className="dash-leaderboard-item">
                    <div className="dash-leader-user">
                      <span
                        className={`dash-rank-badge ${
                          idx === 0 ? 'top-1' : idx === 1 ? 'top-2' : idx === 2 ? 'top-3' : ''
                        }`}
                      >
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                      </span>

                      <div
                        className="dash-feed-avatar"
                        style={{ background: u.avatarBg, width: 28, height: 28, fontSize: 12 }}
                      >
                        {u.name.charAt(0)}
                      </div>

                      <div>
                        <strong style={{ fontSize: 13, color: 'var(--text-heading)' }}>{u.name}</strong>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {u.refills} refills · {u.audits} audits
                        </div>
                      </div>
                    </div>

                    <div className="dash-leader-score">
                      {u.points} <span style={{ fontSize: 10, fontWeight: 600 }}>pts</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Quick Operations Checklist */}
          <div className="dash-panel" style={{ background: 'rgba(var(--primary-rgb), 0.05)', borderColor: 'rgba(var(--primary-rgb), 0.25)' }}>
            <div className="dash-panel-header">
              <div className="dash-panel-title" style={{ color: 'var(--primary-dark)' }}>
                <span>✅</span>
                <span>{isKh ? 'ស្តង់ដារត្រួតពិនិត្យធ្នើ (SOP)' : 'Store Shelf SOP Rules'}</span>
              </div>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.6, color: 'var(--text)' }}>
              <li><strong>FIFO First:</strong> Pull older expiry batches to front facing.</li>
              <li><strong>Refill Threshold:</strong> Review shelves at or below their reorder level; default is 5 units.</li>
              <li><strong>Discrepancies:</strong> Record damaged or missing items using Deduct / Issue.</li>
              <li><strong>Tag Verification:</strong> Ensure QR barcode labels are clean and scannable.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Quick Refill Modal */}
      {AUDIT_FEED_ENABLED && refillModalOpen && (
        <div className="modal-overlay" onClick={() => setRefillModalOpen(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">
                ⚡ {isKh ? 'កត់ត្រាការបំពេញស្តុកលើធ្នើ (Refill)' : 'Log Shelf Product Refill'}
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => setRefillModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRefill}>
              <div className="modal-body">
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                    {isKh ? 'កូដទីតាំងធ្នើ' : 'Shelf Location Code'} *
                  </label>
                  <input
                    type="text"
                    required
                    value={refillFormData.locationCode}
                    onChange={(e) =>
                      setRefillFormData({ ...refillFormData, locationCode: e.target.value })
                    }
                    placeholder={isKh ? 'ឧទាហរណ៍ Z1-T1-F1-B1' : 'e.g. Z1-T1-F1-B1'}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'កូដទំនិញ (SKU)' : 'Product SKU'} *
                    </label>
                    <input
                      type="text"
                      required
                      value={refillFormData.productSku}
                      onChange={(e) =>
                        setRefillFormData({ ...refillFormData, productSku: e.target.value })
                      }
                      placeholder={isKh ? 'ឧទាហរណ៍ SKU-1001' : 'e.g. SKU-1001'}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'ឈ្មោះទំនិញ' : 'Product Name'} *
                    </label>
                    <input
                      type="text"
                      required
                      value={refillFormData.productName}
                      onChange={(e) =>
                        setRefillFormData({ ...refillFormData, productName: e.target.value })
                      }
                      placeholder={isKh ? 'ឧទាហរណ៍ ឈ្មោះទំនិញ' : 'e.g. Product Name'}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'ស្តុកមុនបំពេញ' : 'Qty Before'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={refillFormData.quantityBefore}
                      onChange={(e) =>
                        setRefillFormData({
                          ...refillFormData,
                          quantityBefore: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'ចំនួនបន្ថែម' : 'Qty Added (+)'} *
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={refillFormData.quantityAdded}
                      onChange={(e) =>
                        setRefillFormData({
                          ...refillFormData,
                          quantityAdded: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'ឯកតា' : 'Unit'}
                    </label>
                    <input
                      type="text"
                      value={refillFormData.unit}
                      onChange={(e) =>
                        setRefillFormData({ ...refillFormData, unit: e.target.value })
                      }
                      placeholder="cans / packs"
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                    {isKh ? 'កំណត់ចំណាំសវនកម្ម / FIFO' : 'Audit Note / Observations'}
                  </label>
                  <textarea
                    rows="3"
                    value={refillFormData.note}
                    onChange={(e) =>
                      setRefillFormData({ ...refillFormData, note: e.target.value })
                    }
                    placeholder="e.g. Restocked 1 box from backroom pallet. Expiry confirmed, front facing organized."
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setRefillModalOpen(false)}
                >
                  {isKh ? 'បោះបង់' : 'Cancel'}
                </button>
                <button type="submit" className="btn primary">
                  🚀 {isKh ? 'រក្សាទុក & ចែករំលែកលើ Social Feed' : 'Save & Publish to Social Feed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
