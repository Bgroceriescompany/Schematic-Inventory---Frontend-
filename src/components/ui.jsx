import React, { useState } from 'react';
import icoBag from '../assets/icon/3dicons-bag-dynamic-color.png';
import icoBookmark from '../assets/icon/3dicons-bookmark-dynamic-color.png';
import icoChart from '../assets/icon/3dicons-chart-dynamic-color.png';
import icoCube from '../assets/icon/3dicons-cube-dynamic-color.png';
import icoFlash from '../assets/icon/3dicons-flash-dynamic-color.png';
import icoFolder from '../assets/icon/3dicons-folder-dynamic-color.png';
import icoLink from '../assets/icon/3dicons-link-dynamic-color.png';
import icoLocation from '../assets/icon/3dicons-location-dynamic-color.png';
import icoLock from '../assets/icon/3dicons-lock-dynamic-color.png';
import icoShield from '../assets/icon/3dicons-shield-dynamic-color.png';
import icoTarget from '../assets/icon/3dicons-target-dynamic-color.png';
import icoTick from '../assets/icon/3dicons-tick-dynamic-color.png';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';

/** Shared 3D illustration icons used across pages. */
export const ICONS = {
  bag: icoBag,
  bookmark: icoBookmark,
  chart: icoChart,
  cube: icoCube,
  flash: icoFlash,
  folder: icoFolder,
  link: icoLink,
  location: icoLocation,
  lock: icoLock,
  shield: icoShield,
  target: icoTarget,
  tick: icoTick,
};

export function PageHeader(props) {
  return (
    <header className="page-hero no-print">
      <div className="page-hero-glow" aria-hidden />
      <img src={ICONS[props.icon]} alt="" className="page-hero-icon" />
      <div className="page-hero-text">
        {props.eyebrow && <span className="page-hero-eyebrow">{props.eyebrow}</span>}
        <h1>{props.title}</h1>
        {props.desc && <p>{props.desc}</p>}
      </div>
      {props.actions && <div className="page-hero-actions">{props.actions}</div>}
    </header>
  );
}

export function StatCard(props) {
  const tone = props.tone ?? 'green';
  return (
    <div className={`stat-card tone-${tone}`}>
      <div className="stat-body">
        <span className="stat-label">{props.label}</span>
        <span className="stat-value">{props.value}</span>
        {props.hint && <span className="stat-hint">{props.hint}</span>}
      </div>
      <img src={ICONS[props.icon]} alt="" className="stat-icon" />
      {props.progress !== undefined && (
        <div className="stat-progress">
          <span style={{ width: `${Math.max(0, Math.min(100, props.progress))}%` }} />
        </div>
      )}
    </div>
  );
}

export function StatGrid({ children }) {
  return <div className="stat-grid no-print">{children}</div>;
}

export function EmptyState(props) {
  return (
    <div className="empty-state">
      <img src={ICONS[props.icon]} alt="" />
      <h4>{props.title}</h4>
      {props.desc && <p>{props.desc}</p>}
      {props.action}
    </div>
  );
}

export function SearchBox(props) {
  const [scannerOpen, setScannerOpen] = useState(false);

  const handleScan = (scannedCode) => {
    props.onChange(scannedCode);
    setScannerOpen(false);
  };

  return (
    <>
      <label className="search-box" style={{ position: 'relative' }}>
        <input
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder={props.placeholder}
        />
        {props.value && (
          <button type="button" className="search-clear" onClick={() => props.onChange('')} aria-label="clear">
            ×
          </button>
        )}
        <button
          type="button"
          className="search-scan-btn"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setScannerOpen(true);
          }}
          title="Open camera to scan QR or Barcode"
          aria-label="Open camera to scan QR or Barcode"
          style={{
            background: 'rgba(var(--primary-rgb), 0.12)',
            border: '1px solid rgba(var(--primary-rgb), 0.35)',
            borderRadius: '999px',
            color: 'var(--primary-700)',
            cursor: 'pointer',
            padding: '3px 8px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11px',
            fontWeight: 700,
            lineHeight: 1,
            marginLeft: '4px',
            transition: 'all 0.15s ease',
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 7V5a2 2 0 0 1 2-2h2" />
            <path d="M17 3h2a2 2 0 0 1 2 2v2" />
            <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
            <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
            <rect x="7" y="7" width="10" height="10" rx="1.5" />
            <line x1="7" y1="12" x2="17" y2="12" strokeDasharray="2 2" />
          </svg>
          <span style={{ fontSize: '10.5px' }}>Scan</span>
        </button>
      </label>

      {scannerOpen && (
        <CameraBarcodeScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={handleScan}
          title="Scan Product QR or Barcode"
        />
      )}
    </>
  );
}

export function Avatar({ text, seed }) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  const initials = text
    .replace(/[^A-Za-z0-9\u1780-\u17FF ]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <span className="avatar" style={{ background: `linear-gradient(135deg, hsl(${h} 70% 55%), hsl(${(h + 40) % 360} 70% 45%))` }}>
      {initials || '?'}
    </span>
  );
}
