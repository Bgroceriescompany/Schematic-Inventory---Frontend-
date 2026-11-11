import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Settings,
  LogOut,
  MapPin,
} from 'lucide-react';
import Logo1 from '../../assets/Logo1.png';
import DashboardClock from '../DashboardClock';
import { useLogoVisibility } from '../../hooks/useLogoVisibility';
import { ThemeToggle } from '../../mapping/theme';
import { useTheme } from '../../context/ThemeContext';

export default function Sidebar({
  user,
  roleLabel,
  activeTabs,
  tabIcons,
  tabBadges = {},
  activeTab,
  isTabActive,
  onSelectTab,
  sidebarCollapsed,
  onToggleSidebar,
  screenTier,
  tabletExpanded,
  onCloseTabletOverlay,
  isBackendConnected,
  lang,
  onSetLang,
  onOpenSettings,
  onLogout,
  t,
}) {
  const { theme } = useTheme();
  const { logoHidden } = useLogoVisibility();

  return (
    <>
      <aside
        className={`app-sidebar hide-on-mobile no-print ${sidebarCollapsed ? 'collapsed' : ''} ${
          screenTier === 'tablet' && tabletExpanded ? 'tablet-expanded' : ''
        }`}
      >
        {/* Sidebar Header with Brand & Collapse Trigger */}
        <div className="sidebar-header">
          {!logoHidden && <div
            className="sidebar-brand-card"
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
            <div className="sidebar-brand-top">
              <div className="brand-logo-frame large">
                <img src={Logo1} alt="B'Groceries" className="brand-logo-img" />
              </div>
            </div>
          </div>}

          {/* Sidebar collapse/expand toggle button */}
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={onToggleSidebar}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label="Toggle Sidebar"
          >
            {sidebarCollapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          </button>
        </div>

        {/* Section Heading */}
        {!sidebarCollapsed && (
          <div className="sidebar-section-heading">
            <span>{t('ui.workspace') || 'Workspace'}</span>
          </div>
        )}

        {/* Navigation Item List */}
        <nav className="sidebar-nav">
          {activeTabs.map((k) => {
            const IconComponent = tabIcons[k] || MapPin;
            const active = isTabActive(k);
            const badgeCount = Number(tabBadges?.[k]) || 0;
            return (
              <button
                key={k}
                type="button"
                className={`sidebar-nav-btn ${active ? 'active' : ''} ${sidebarCollapsed ? 'icon-only' : ''}`}
                onClick={() => onSelectTab(k)}
                title={sidebarCollapsed ? (t(`nav.${k}`) || k) : undefined}
                style={{ position: 'relative' }}
              >
                <span className="sidebar-nav-ico" style={{ position: 'relative' }}>
                  <IconComponent size={20} strokeWidth={2} />
                  {sidebarCollapsed && badgeCount > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: -6,
                        right: -8,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minWidth: 18,
                        height: 18,
                        padding: badgeCount > 9 ? '0 4px' : '0',
                        borderRadius: '999px',
                        background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                        color: '#ffffff',
                        fontSize: '10px',
                        fontWeight: 800,
                        lineHeight: 1,
                        boxShadow: '0 2px 5px rgba(239, 68, 68, 0.5), 0 0 0 2px #ffffff',
                      }}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </span>
                {!sidebarCollapsed && (
                  <span className="sidebar-nav-label">{t(`nav.${k}`) || k}</span>
                )}
                {!sidebarCollapsed && badgeCount > 0 && (
                  <span
                    className="sidebar-noti-badge"
                    title={`${badgeCount} new notification${badgeCount === 1 ? '' : 's'}`}
                    style={{
                      marginLeft: 'auto',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: 22,
                      height: 22,
                      padding: badgeCount > 9 ? '0 6px' : '0',
                      borderRadius: '999px',
                      background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                      color: '#ffffff',
                      fontSize: '11px',
                      fontWeight: 800,
                      lineHeight: 1,
                      boxShadow: '0 2px 6px rgba(239, 68, 68, 0.45), 0 0 0 2px rgba(255, 255, 255, 0.9)',
                      flexShrink: 0,
                    }}
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
                {active && <span className="sidebar-active-indicator" />}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer with Status, User & Controls */}
        <div className="sidebar-footer flex flex-col gap-2 p-3 mt-auto border-t">
          <DashboardClock isKh={lang === 'kh' || lang === 'km'} compact={sidebarCollapsed} className="sidebar-live-clock" />
          {!sidebarCollapsed && (
            <div
              className="sidebar-status-indicator"
              title={isBackendConnected ? 'Connected to Spring Boot API' : 'Using Local Storage Mode'}
            >
              <span className={`status-dot ${isBackendConnected ? 'online' : 'local'}`} />
              <span className="status-label">{isBackendConnected ? (t('nav.online') || 'Online') : 'Local'}</span>
            </div>
          )}

          {/* User Profile Card */}
          <div
            className={`sidebar-user-card ${sidebarCollapsed ? 'compact' : ''}`}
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
            {!sidebarCollapsed && (
              <div className="sidebar-user-info">
                <span className="user-name">{user?.fullName || user?.username}</span>
                <span className="user-role-badge">{roleLabel}</span>
              </div>
            )}
            <button
              type="button"
              className="sidebar-settings-btn"
              title={t('settings.title') || 'Settings'}
              onClick={(e) => {
                e.stopPropagation();
                onOpenSettings();
              }}
              aria-label={t('settings.title') || 'Settings'}
            >
              <Settings size={16} />
            </button>
          </div>

          {/* Quick controls row: Theme, Language, Logout */}
          <div className={`sidebar-controls-row ${sidebarCollapsed ? 'column' : ''}`}>
            <ThemeToggle showLabel={false} />

            {!sidebarCollapsed ? (
              <div className="lang-switcher compact">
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
            ) : (
              <button
                type="button"
                className="icon-btn tiny-topbar"
                onClick={() => onSetLang(lang === 'en' ? 'km' : 'en')}
                title="Toggle Language"
              >
                {lang === 'en' ? '🇰🇭' : '🇺🇸'}
              </button>
            )}

            <button
              type="button"
              className="btn small sidebar-logout-btn"
              onClick={onLogout}
              title={t('nav.logout') || 'Log Out'}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Tablet Overlay Backdrop */}
      {screenTier === 'tablet' && tabletExpanded && (
        <div
          className="sidebar-tablet-backdrop"
          onClick={onCloseTabletOverlay}
          role="presentation"
        />
      )}
    </>
  );
}
