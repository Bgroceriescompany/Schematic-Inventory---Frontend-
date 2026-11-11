import React from 'react';
import {
  LayoutDashboard,
  MapPin,
  Package,
  FileText,
  Link2,
  Tag,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  ScanLine,
} from 'lucide-react';
import Logo1 from '../../assets/Logo1.png';
import DashboardClock from '../DashboardClock';
import { useLogoVisibility } from '../../hooks/useLogoVisibility';
import { ThemeToggle } from '../../mapping/theme';
import { useTheme } from '../../context/ThemeContext';

export default function HeaderNavbar({
  user,
  roleLabel,
  navLayout,
  activeTabs,
  tabIcons,
  tabBadges = {},
  activeTab,
  isTabActive,
  onSelectTab,
  isBackendConnected,
  lang,
  onSetLang,
  onOpenScanner,
  onOpenSettings,
  onLogout,
  mobileMenuOpen,
  onToggleMobileMenu,
  t,
}) {
  const { theme } = useTheme();
  const { logoHidden } = useLogoVisibility();

  return (
    <header className={`topbar no-print ${navLayout === 'sidebar' ? 'desktop-hide-sidebar' : ''}`}>
      <div className="topbar-inner">
        {/* Brand Logo & Home Trigger */}
        {!logoHidden && <div
          className="topbar-brand"
          onClick={() => onSelectTab('dashboard')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectTab('dashboard');
            }
          }}
          role="button"
          tabIndex={0}
          title={t('nav.dashboard') || 'Dashboard'}
          aria-label={t('nav.dashboard') || 'Dashboard'}
        >
          <div className="brand-logo-frame">
            <img src={Logo1} alt="B'Groceries" className="brand-logo-img" />
          </div>
        </div>}

        <DashboardClock isKh={lang === 'kh' || lang === 'km'} compact className="header-live-clock" />

        {/* Desktop Navigation Tabs */}
        <nav className="topbar-nav hide-on-mobile">
          {activeTabs.map((k) => {
            const IconComponent = tabIcons[k] || MapPin;
            const active = isTabActive(k);
            const badgeCount = Number(tabBadges?.[k]) || 0;
            return (
              <button
                key={k}
                type="button"
                className={`nav-btn ${active ? 'active' : ''}`}
                onClick={() => onSelectTab(k)}
                style={{ position: 'relative' }}
              >
                <IconComponent className="nav-ico" size={18} strokeWidth={2} />
                <span className="nav-label">{t(`nav.${k}`) || k}</span>
                {badgeCount > 0 && (
                  <span
                    className="nav-noti-badge"
                    title={`${badgeCount} new notification${badgeCount === 1 ? '' : 's'}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: 20,
                      height: 20,
                      padding: badgeCount > 9 ? '0 5px' : '0',
                      borderRadius: '999px',
                      background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                      color: '#ffffff',
                      fontSize: '11px',
                      fontWeight: 800,
                      lineHeight: 1,
                      marginLeft: '4px',
                      boxShadow: '0 2px 6px rgba(239, 68, 68, 0.45), 0 0 0 2px rgba(255, 255, 255, 0.9)',
                      fontFamily: 'system-ui, -apple-system, sans-serif',
                      flexShrink: 0,
                    }}
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <span className="spacer" />

        {/* Topbar Right Quick Controls */}
        <div className="topbar-right">
          {/* Real-time System Connectivity Indicator */}
          <div
            className="status-indicator hide-on-tablet-mobile"
            title={isBackendConnected ? 'Connected to Spring Boot API' : 'Using Local Storage Mode'}
          >
            <span className={`status-dot ${isBackendConnected ? 'online' : 'local'}`} />
            <span className="status-label">{isBackendConnected ? (t('nav.online') || 'Online') : 'Local'}</span>
          </div>

          {/* Theme Toggle (Light / Dark) */}
          <ThemeToggle className="topbar-theme-toggle" />

          {/* Quick Barcode / QR Scanner trigger - Responsive & Theme-aware */}
          <button
            type="button"
            className="btn small ghost topbar-scan-btn"
            onClick={onOpenScanner}
            title={t('filter.scanCamera') || 'Scan QR / Barcode'}
            aria-label={t('filter.scanCamera') || 'Scan QR / Barcode'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem',
              padding: '0.5rem 0.75rem',
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: '0.8rem',
              border: theme === 'dark'
                ? '1.5px solid rgba(2, 132, 199, 0.4)'
                : '1.5px solid rgba(2, 132, 199, 0.3)',
              color: theme === 'dark' ? '#38bdf8' : '#0284c7',
              background: activeTab === 'scanner'
                ? (theme === 'dark' ? 'rgba(2, 132, 199, 0.2)' : 'rgba(2, 132, 199, 0.18)')
                : (theme === 'dark' ? 'rgba(2, 132, 199, 0.12)' : 'rgba(2, 132, 199, 0.08)'),
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              minWidth: '40px',
            }}
          >
            <ScanLine size={16} strokeWidth={2.5} />
            <span className="hide-on-mobile" style={{ whiteSpace: 'nowrap' }}>
              {t('filter.scanCamera') || 'Scan'}
            </span>
          </button>

          {/* Language Switcher */}
          <div className="lang-switcher hide-on-tablet-mobile">
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => onSetLang('en')}
              title="English"
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn lang-km ${lang === 'km' ? 'active' : ''}`}
              onClick={() => onSetLang('km')}
              title="ភាសាខ្មែរ"
            >
              ខ្មែរ
            </button>
          </div>

          {/* Clickable User Profile Chip */}
          <div
            className="user-profile hide-on-mobile clickable"
            onClick={onOpenSettings}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenSettings();
              }
            }}
            title={t('settings.title') || 'Settings & Profile'}
            role="button"
            tabIndex={0}
          >
            <span className="user-avatar">
              {(user?.fullName || user?.username || '?').charAt(0).toUpperCase()}
            </span>
            <div className="user-info hide-on-laptop-compact">
              <span className="user-name">{user?.fullName || user?.username}</span>
              <span className="user-role-badge">{roleLabel}</span>
            </div>
            <button
              type="button"
              className="icon-btn tiny-topbar settings-btn"
              onClick={(e) => {
                e.stopPropagation();
                onOpenSettings();
              }}
              title={t('settings.title') || 'Settings'}
              aria-label={t('settings.title') || 'Settings'}
            >
              <Settings size={16} />
            </button>
          </div>

          {/* Logout Button */}
          <button
            type="button"
            className="topbar-logout-btn hide-on-mobile hide-on-laptop-compact"
            onClick={onLogout}
            title={t('nav.logout') || 'Log Out'}
          >
            <LogOut size={16} />
            <span className="logout-text">{t('nav.logout') || 'Log Out'}</span>
          </button>

          {/* Mobile Hamburger Drawer Toggle */}
          <button
            type="button"
            className="mobile-hamburger-btn show-on-mobile"
            onClick={onToggleMobileMenu}
            aria-label="Toggle Navigation Drawer"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>
    </header>
  );
}
