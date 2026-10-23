import React from 'react';
import { MapPin } from 'lucide-react';

export default function MobileBottomNav({
  activeTabs,
  tabIcons,
  tabBadges = {},
  isTabActive,
  onSelectTab,
  t,
}) {
  return (
    <nav className="mobile-bottom-nav show-on-mobile no-print">
      {activeTabs.map((k) => {
        const IconComponent = tabIcons[k] || MapPin;
        const active = isTabActive(k);
        const badgeCount = Number(tabBadges?.[k]) || 0;
        return (
          <button
            key={k}
            type="button"
            className={`mobile-bottom-btn ${active ? 'active' : ''}`}
            onClick={() => onSelectTab(k)}
            style={{ position: 'relative' }}
          >
            <span style={{ position: 'relative', display: 'inline-flex' }}>
              <IconComponent className="bottom-ico" size={20} strokeWidth={2} />
              {badgeCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -10,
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
            <span className="bottom-label">{t(`nav.${k}`) || k}</span>
          </button>
        );
      })}
    </nav>
  );
}
