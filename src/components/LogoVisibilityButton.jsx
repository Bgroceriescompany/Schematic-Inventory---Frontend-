import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useLogoVisibility } from '../hooks/useLogoVisibility';

export default function LogoVisibilityButton({ lang = 'en' }) {
  const { isAdmin, logoHidden, toggleLogo } = useLogoVisibility();
  if (!isAdmin) return null;
  const label = lang === 'km' || lang === 'kh'
    ? (logoHidden ? 'បង្ហាញឡូហ្គោ និងឈ្មោះ' : 'លាក់ឡូហ្គោ និងឈ្មោះ')
    : (logoHidden ? 'Show logo and name' : 'Hide logo and name');
  const Icon = logoHidden ? Eye : EyeOff;
  return <button type="button" className="btn small ghost" onClick={toggleLogo}
    aria-label={label} title={label} aria-pressed={logoHidden}
    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
    <Icon size={16} /><span>{label}</span>
  </button>;
}
