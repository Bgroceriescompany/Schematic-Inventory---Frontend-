import { AUDIT_FEED_ENABLED } from './data/systemFeatures';
import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import {
  LayoutDashboard,
  MapPin,
  Package,
  FileText,
  Link2,
  Tag,
  Users,
  ScanLine,
  BarChart3,
} from 'lucide-react';
import { AuthProvider, useAuth } from './mapping/auth';
import ForcePasswordChangeModal from './components/ForcePasswordChangeModal';
import SettingsModal from './components/SettingsModal';
import ErrorBoundary from './components/ErrorBoundary';
import PageLoader from './components/PageLoader';
import { LangProvider, useLang } from './mapping/i18n';
import {
  HeaderNavbar,
  Sidebar,
  MobileDrawer,
  MobileBottomNav,
} from './components/navigation';

// Pages
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const AuditReportPage = lazy(() => import('./pages/AuditReportPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const LocationsPage = lazy(() => import('./pages/LocationsPage'));
const LocationProductsPage = lazy(() => import('./pages/LocationProductsPage'));
import LoginPage from './pages/LoginPage';
const MappingsPage = lazy(() => import('./pages/MappingsPage'));
const ScannerPage = lazy(() => import('./pages/ScannerPage'));
const Stock = lazy(() => import('./pages/Stock/Stock'));
const QrLabelsPage = lazy(() => import('./pages/QrLabelsPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));

// Context Providers
import { StoreProvider, useStore } from './mapping/store';
import { ThemeProvider } from './mapping/theme';
import { RolesProvider, useRoles } from './mapping/roles';
import { getUnreadAuditInfo } from './services/auditService';

const TAB_ICON = {
  dashboard: LayoutDashboard,
  locations: MapPin,
  'location-products': MapPin,
  stock: Package,
  products: Package,
  reports: BarChart3,
  audit: FileText,
  mappings: Link2,
  labels: Tag,
  users: Users,
  scanner: ScanLine,
};

const NAV_LAYOUT_KEY = 'store_mapping_nav_layout';

function Shell() {
  const { t, lang, setLang } = useLang();
  const { user, logout, mustChangePassword } = useAuth();
  const {
    isBackendConnected,
    activeTab,
    setActiveTab,
    activeLocationCode,
    setActiveLocationCode,
    scannerOrigin,
    openScanner,
    applyScanToLocations,
  } = useStore();

  const tab = activeTab || 'locations';
  const isTabActive = (k) =>
    tab === k ||
    (k === 'locations' && (tab === 'location-products' || (tab === 'scanner' && scannerOrigin === 'locations')));

  // Modals state
  const [showManualPwdModal, setShowManualPwdModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sidebar collapse & responsive tiers
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [screenTier, setScreenTier] = useState(() => {
    const w = window.innerWidth;
    if (w <= 768) return 'mobile';
    if (w <= 1024) return 'tablet';
    if (w <= 1366) return 'laptop';
    return 'desktop';
  });

  const [tabletExpanded, setTabletExpanded] = useState(() => {
    return localStorage.getItem('sidebar_tablet_expanded') === 'true';
  });

  // Navigation layout preference: 'top' | 'sidebar'
  const [navLayout, setNavLayout] = useState(() => {
    return localStorage.getItem(NAV_LAYOUT_KEY) === 'sidebar' ? 'sidebar' : 'top';
  });

  const handleSelectNavLayout = (layout) => {
    setNavLayout(layout);
    localStorage.setItem(NAV_LAYOUT_KEY, layout);
  };

  // Screen resize listener
  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      let tier = 'desktop';
      if (w <= 768) tier = 'mobile';
      else if (w <= 1024) tier = 'tablet';
      else if (w <= 1366) tier = 'laptop';

      setScreenTier(tier);

      if (tier === 'laptop' && !localStorage.getItem('sidebar_collapsed_laptop')) {
        setSidebarCollapsed(true);
      }
      if (tier === 'desktop' && w >= 1367 && !localStorage.getItem('sidebar_collapsed_desktop')) {
        setSidebarCollapsed(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // External stock navigation listener
  useEffect(() => {
    const handleStockNav = () => {
      setActiveTab('stock');
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('navigate_to_stock', handleStockNav);
    return () => window.removeEventListener('navigate_to_stock', handleStockNav);
  }, [setActiveTab]);

  // Live unread Audit Feed notification counter
  const [auditUnreadCount, setAuditUnreadCount] = useState(() => {
    try {
      return getUnreadAuditInfo().count;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    if (!AUDIT_FEED_ENABLED) return;
    const syncUnreadCount = () => {
      try {
        setAuditUnreadCount(getUnreadAuditInfo().count);
      } catch {
        // ignore
      }
    };
    syncUnreadCount();
    window.addEventListener('store_audit_updated', syncUnreadCount);
    window.addEventListener('refill_history_updated', syncUnreadCount);
    window.addEventListener('store_audit_seen_updated', syncUnreadCount);
    window.addEventListener('storage', syncUnreadCount);
    return () => {
      window.removeEventListener('store_audit_updated', syncUnreadCount);
      window.removeEventListener('refill_history_updated', syncUnreadCount);
      window.removeEventListener('store_audit_seen_updated', syncUnreadCount);
      window.removeEventListener('storage', syncUnreadCount);
    };
  }, [tab]);

  const tabBadges = useMemo(() => ({
    audit: auditUnreadCount,
  }), [auditUnreadCount]);

  const { isRoleAdmin, formatRole, canAccessModule, canAccessFeature } = useRoles();
  const canOpenStock = canAccessModule(user?.role, 'stock') || ['store_locations', 'stockroom_locations', 'warehouse_locations'].some((id) => canAccessFeature(user?.role, `${id}_view`, id));

  const allTabs = ['dashboard', 'locations', 'stock', 'reports', 'audit', 'mappings', 'labels', 'users'];

  const activeTabs = useMemo(() => {
    const list = allTabs.filter((tabKey) => {
      if (tabKey === 'audit') return AUDIT_FEED_ENABLED;
      if (tabKey === 'reports') return true;
      const modKey =
        tabKey === 'locations' ? 'location' : tabKey === 'labels' ? 'labels' : tabKey;
      return tabKey === 'stock' ? canOpenStock : canAccessModule(user?.role, modKey);
    });
    // Fallback: if no tabs accessible, show dashboard
    return list;
  }, [user?.role, canAccessModule, canOpenStock]);

  // If currently active tab is not accessible, switch to the first accessible tab
  useEffect(() => {
    if (activeTabs.length > 0 && !activeTabs.includes(tab) && tab !== 'location-products' && tab !== 'scanner') {
      setActiveTab(activeTabs[0]);
    }
  }, [activeTabs, tab, setActiveTab]);

  const roleMeta = formatRole(user?.role || '');
  const roleLabel = user ? `${roleMeta.icon} ${t(`role.${user.role}`) || roleMeta.name}` : '';

  const selectTab = (tName) => {
    setActiveTab(tName);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSidebarToggle = () => {
    if (screenTier === 'tablet') {
      const newExpanded = !tabletExpanded;
      setTabletExpanded(newExpanded);
      localStorage.setItem('sidebar_tablet_expanded', String(newExpanded));
    } else {
      const newCollapsed = !sidebarCollapsed;
      setSidebarCollapsed(newCollapsed);
      localStorage.setItem(`sidebar_collapsed_${screenTier}`, String(newCollapsed));
    }
  };

  return (
    <div
      className={`app ${navLayout === 'sidebar' ? 'layout-has-sidebar' : 'layout-has-topbar'} ${
        sidebarCollapsed ? 'sidebar-is-collapsed' : ''
      } ${screenTier === 'tablet' && tabletExpanded ? 'sidebar-tablet-expanded' : ''}`}
    >
      {/* Forced and Voluntary Password Modals */}
      {mustChangePassword && <ForcePasswordChangeModal forced={true} />}
      {showManualPwdModal && (
        <ForcePasswordChangeModal
          forced={false}
          onClose={() => setShowManualPwdModal(false)}
        />
      )}

      {/* Global Settings & Preferences Modal */}
      <SettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        navLayout={navLayout}
        onSelectNavLayout={handleSelectNavLayout}
        onOpenChangePassword={() => setShowManualPwdModal(true)}
      />

      {/* Sidebar Component (Desktop / Tablet layout) */}
      {navLayout === 'sidebar' && (
        <Sidebar
          user={user}
          roleLabel={roleLabel}
          activeTabs={activeTabs}
          tabIcons={TAB_ICON}
          tabBadges={tabBadges}
          activeTab={tab}
          isTabActive={isTabActive}
          onSelectTab={selectTab}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={handleSidebarToggle}
          screenTier={screenTier}
          tabletExpanded={tabletExpanded}
          onCloseTabletOverlay={() => {
            setTabletExpanded(false);
            localStorage.setItem('sidebar_tablet_expanded', 'false');
          }}
          isBackendConnected={isBackendConnected}
          lang={lang}
          onSetLang={setLang}
          onOpenSettings={() => setShowSettingsModal(true)}
          onLogout={logout}
          t={t}
        />
      )}

      {/* Main Content Area Wrapper */}
      <div className="app-content-wrap">
        {/* Header Navbar Component */}
        <HeaderNavbar
          user={user}
          roleLabel={roleLabel}
          navLayout={navLayout}
          activeTabs={activeTabs}
          tabIcons={TAB_ICON}
          tabBadges={tabBadges}
          activeTab={tab}
          isTabActive={isTabActive}
          onSelectTab={selectTab}
          isBackendConnected={isBackendConnected}
          lang={lang}
          onSetLang={setLang}
          onOpenScanner={() => openScanner(tab === 'scanner' ? (scannerOrigin || 'locations') : tab)}
          onOpenSettings={() => setShowSettingsModal(true)}
          onLogout={logout}
          mobileMenuOpen={mobileMenuOpen}
          onToggleMobileMenu={() => setMobileMenuOpen(!mobileMenuOpen)}
          t={t}
        />

        {/* Mobile Navigation Drawer Component */}
        <MobileDrawer
          isOpen={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          user={user}
          roleLabel={roleLabel}
          activeTabs={activeTabs}
          tabIcons={TAB_ICON}
          tabBadges={tabBadges}
          isTabActive={isTabActive}
          onSelectTab={selectTab}
          isBackendConnected={isBackendConnected}
          lang={lang}
          onSetLang={setLang}
          onOpenSettings={() => setShowSettingsModal(true)}
          onOpenChangePassword={() => setShowManualPwdModal(true)}
          onLogout={logout}
          t={t}
        />

        {/* Active Page Viewport with Error Boundary */}
        <main className="main-content" key={tab}>
          <ErrorBoundary>
            <Suspense fallback={<PageLoader loading />}>
            {!activeTabs.length && <p role="alert">No modules are assigned to your role. Contact your administrator.</p>}
            {tab === 'dashboard' && canAccessModule(user?.role, 'dashboard') && <DashboardPage onNavigateTab={selectTab} />}
            {tab === 'locations' && canAccessModule(user?.role, 'location') && <LocationsPage />}
            {tab === 'location-products' && canAccessModule(user?.role, 'location') && (
              <LocationProductsPage
                locationCode={activeLocationCode}
                onBack={() => selectTab('locations')}
                onSelectLocation={(code) => setActiveLocationCode(code)}
              />
            )}
            {(tab === 'stock' || tab === 'products') && canOpenStock && <Stock />}
            {tab === 'reports' && <ReportsPage onNavigateTab={selectTab} />}
            {AUDIT_FEED_ENABLED && tab === 'audit' && <AuditReportPage onNavigateTab={selectTab} />}
            {tab === 'mappings' && canAccessModule(user?.role, 'mapping') && <MappingsPage />}
            {tab === 'labels' && canAccessModule(user?.role, 'labels') && <QrLabelsPage />}
            {tab === 'users' && canAccessModule(user?.role, 'users') && <UsersPage />}
            {tab === 'scanner' && canAccessModule(user?.role, 'location') && (
              <ScannerPage
                onBack={() => selectTab(scannerOrigin || 'locations')}
                onApplyScan={(code) => applyScanToLocations(code)}
              />
            )}
            </Suspense>
          </ErrorBoundary>
        </main>

        {/* Mobile Bottom Navigation Bar (< 768px) */}
        <MobileBottomNav
          activeTabs={activeTabs}
          tabIcons={TAB_ICON}
          tabBadges={tabBadges}
          isTabActive={isTabActive}
          onSelectTab={selectTab}
          t={t}
        />
      </div>
    </div>
  );
}

function AppContent() {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return <Shell />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LangProvider>
          <AuthProvider>
            <RolesProvider>
              <StoreProvider>
                <AppContent />
              </StoreProvider>
            </RolesProvider>
          </AuthProvider>
        </LangProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
