import React from 'react';
import {
  X,
  Settings,
  LogOut,
  MapPin,
} from 'lucide-react';
import Logo1 from '../../assets/Logo1.png';
import { useLogoVisibility } from '../../hooks/useLogoVisibility';
import { ThemeToggle } from '../../mapping/theme';

export default function MobileDrawer({
  isOpen,
  onClose,
  user,
  roleLabel,
  activeTabs,
  tabIcons,
  tabBadges = {},
  isTabActive,
  onSelectTab,
  isBackendConnected,
  lang,
  onSetLang,
  onOpenSettings,
  onOpenChangePassword,
  onLogout,
  t,
}) {
  const { logoHidden } = useLogoVisibility();
  if (!isOpen) return null;

  return (
    <div
      className="mobile-drawer-backdrop no-print"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="mobile-drawer no-print"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Head */}
        <div className="mobile-drawer-head">
          {!logoHidden && <div className="mobile-drawer-brand"
            role="button" tabIndex={0} style={{ cursor: 'pointer' }}
            title={t('nav.dashboard') || 'Dashboard'}
            aria-label={t('nav.dashboard') || 'Dashboard'}
            onClick={() => { onSelectTab('dashboard'); onClose(); }}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelectTab('dashboard');
                onClose();
              }
            }}>
            <div className="brand-logo-frame medium">
              <img src={Logo1} alt="B'Groceries" className="brand-logo-img" />
            </div>
          </div>}
          <button
            type="button"
            className="btn-close"
            onClick={onClose}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="mobile-drawer-body">
          {/* User Card */}
          <div
            className="mobile-drawer-user clickable"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClose();
                onOpenSettings();
              }
            }}
            role="button"
            tabIndex={0}
            title={t('settings.title') || 'Settings & Profile'}
          >
            <span className="user-avatar large">
              {(user?.fullName || user?.username || '?').charAt(0).toUpperCase()}
            </span>
            <div className="mobile-drawer-user-info">
              <strong>{user?.fullName || user?.username}</strong>
              <span className="mobile-drawer-role">{roleLabel}</span>
            </div>
            <button
              type="button"
              className="icon-btn tiny-topbar settings-btn"
              style={{ marginLeft: 'auto' }}
              title={t('settings.title') || 'Settings'}
              aria-label={t('settings.title') || 'Settings'}
            >
              <Settings size={16} />
            </button>
          </div>

          {/* Quick Actions (Theme, Language, Status) */}
          <div className="mobile-quick-actions">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <ThemeToggle />
              <div className="lang-switcher full-width">
                <button
                  type="button"
                  className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
                  onClick={() => onSetLang('en')}
                >
                  EN
                </button>
                <button
                  type="button"
                  className={`lang-btn lang-km ${lang === 'km' ? 'active' : ''}`}
                  onClick={() => onSetLang('km')}
                >
                  ខ្មែរ
                </button>
              </div>
            </div>

            <div className="status-indicator mobile-status">
              <span className={`status-dot ${isBackendConnected ? 'online' : 'local'}`} />
              <span className="status-label">
                {isBackendConnected ? (t('nav.online') || 'Online Mode') : 'Local Storage Mode'}
              </span>
            </div>
          </div>

          {/* Workspace Navigation Links */}
          <div className="mobile-drawer-nav">
            <span className="mobile-nav-title">{t('ui.workspace') || 'Workspace'}</span>
            {activeTabs.map((k) => {
              const IconComponent = tabIcons[k] || MapPin;
              const active = isTabActive(k);
              const badgeCount = Number(tabBadges?.[k]) || 0;
              return (
                <button
                  key={k}
                  type="button"
                  className={`mobile-nav-item ${active ? 'active' : ''}`}
                  onClick={() => {
                    onSelectTab(k);
                    onClose();
                  }}
                >
                  <IconComponent className="mobile-nav-ico" size={20} strokeWidth={2} />
                  <span className="mobile-nav-text">{t(`nav.${k}`) || k}</span>
                  {badgeCount > 0 && (
                    <span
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
                        boxShadow: '0 2px 6px rgba(239, 68, 68, 0.45)',
                      }}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                  {active && <span className="active-dot" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Drawer Foot */}
        <div className="mobile-drawer-foot">
          <button
            type="button"
            className="btn secondary full-width"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
          >
            <Settings size={18} /> {t('settings.title') || 'Settings'}
          </button>
          <button
            type="button"
            className="btn ghost full-width"
            onClick={() => {
              onClose();
              onOpenChangePassword();
            }}
          >
            🔑 {t('pwdChange.userBtn') || 'Change Password'}
          </button>
          <button
            type="button"
            className="btn danger full-width"
            onClick={() => {
              onClose();
              onLogout();
            }}
          >
            <LogOut size={18} /> {t('nav.logout') || 'Log Out'}
          </button>
        </div>
      </div>
    </div>
  );
}
