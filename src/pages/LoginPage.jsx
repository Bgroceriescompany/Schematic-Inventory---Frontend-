import { useState } from 'react';
import inside from '../assets/inside.png';
import Logo1 from '../assets/Logo1.png';
import { useAuth } from '../mapping/auth';
import { ICONS } from '../components/ui';
import { useLang } from '../mapping/i18n';
import { ThemeToggle } from '../mapping/theme';
<<<<<<< HEAD
import SessionExpiredDialog from '../components/SessionExpiredDialog';
import PasswordHelpDialog from '../components/PasswordHelpDialog';

export default function LoginPage() {
  const { login, isLoading, sessionExpired, dismissSessionExpired } = useAuth();
  const { t, lang, setLang } = useLang();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
=======

export default function LoginPage() {
  const { login, isLoading } = useAuth();
  const { t, lang, setLang } = useLang();

  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin123');
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState(null);
  const [shake, setShake] = useState(false);
<<<<<<< HEAD
  const [showPasswordHelp, setShowPasswordHelp] = useState(false);
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278

  const fail = (msg) => {
    setError(msg);
    setShake(true);
    window.setTimeout(() => setShake(false), 500);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      fail(lang === 'km' ? 'សូមបញ្ចូលឈ្មោះគណនី និងពាក្យសម្ងាត់' : 'Please enter username and password');
      return;
    }

    const res = await login(username, password);
    if (!res.success) {
      fail(res.error || (lang === 'km' ? 'ឈ្មោះគណនី ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវទេ' : 'Invalid username or password'));
    }
  };

<<<<<<< HEAD
=======
  const fillDemo = (u, p) => {
    setUsername(u);
    setPassword(p);
    setError(null);
  };

  const demos = [
    { u: 'admin', p: 'admin123', icon: '👑', role: 'STORE_MANAGER', tone: 'green' },
    { u: 'staff', p: 'staff123', icon: '📦', role: 'SHELF_STAFF', tone: 'orange' },
    { u: 'stock', p: 'stock123', icon: '🚚', role: 'STOCK_CONTROLLER', tone: 'blue' },
    { u: 'itdev', p: 'dev123', icon: '💻', role: 'IT_DEV', tone: 'purple' },
    { u: 'designer', p: 'design123', icon: '🎨', role: 'DESIGNER', tone: 'pink' },
  ];

>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
  const features = [
    { icon: ICONS.location, text: t('login.feat1') },
    { icon: ICONS.bookmark, text: t('login.feat2') },
    { icon: ICONS.flash, text: t('login.feat3') },
  ];

  return (
    <div className="auth">
<<<<<<< HEAD
      {showPasswordHelp && <PasswordHelpDialog onClose={() => setShowPasswordHelp(false)} />}
      {sessionExpired && <SessionExpiredDialog onDismiss={() => {
        dismissSessionExpired();
        setPassword('');
        window.requestAnimationFrame(() => document.querySelector('.auth-form input')?.focus());
      }} />}
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
      {/* ---------- Left: brand hero ---------- */}
      <aside className="auth-hero" style={{ backgroundImage: `url(${inside})` }}>
        <div className="auth-hero-overlay" />
        <div className="auth-hero-content">
          <span className="auth-hero-badge">
            <span className="pulse-dot" /> {t('login.heroBadge')}
          </span>
          <h2 className="auth-hero-title">
            {t('login.heroTitle')}
            <br />
            <span className="text-gradient">{t('login.heroTitle2')}</span>
          </h2>
          <p className="auth-hero-desc">{t('login.heroDesc')}</p>

          <ul className="auth-features">
            {features.map((f, i) => (
              <li key={f.text} style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
                <img src={f.icon} alt="" />
                <span>{f.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="auth-float-card float-a">
          <img src={ICONS.tick} alt="" />
          <div>
            <strong>MS-07</strong>
            <span>Z1-T2-F3-B1 → SR-Z1-T1-F2-B3</span>
          </div>
        </div>
        <div className="auth-float-card float-b">
          <img src={ICONS.chart} alt="" />
          <div>
            <strong>98%</strong>
            <span>{t('map.statCoverage')}</span>
          </div>
        </div>
      </aside>

      {/* ---------- Right: form ---------- */}
      <main className="auth-panel">
        <div className="auth-blob blob-1" aria-hidden />
        <div className="auth-blob blob-2" aria-hidden />

        <div className="auth-topbar">
          <ThemeToggle />
          <div className="lang-switcher auth-lang-switcher">
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => setLang('en')}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn lang-km ${lang === 'km' ? 'active' : ''}`}
              onClick={() => setLang('km')}
            >
              ខ្មែរ
            </button>
          </div>
        </div>

        <div className={`auth-card ${shake ? 'shake' : ''}`}>
          <div className="auth-brand-badge">
            <div className="brand-logo-frame large">
              <img src={Logo1} alt="B'Groceries" className="brand-logo-img" />
            </div>
            <div className="auth-brand-text">
              <div className="brand-heading-row">
                <span className="brand-name-text auth-brand-name">B'Groceries</span>
                <span className="brand-pill-badge">{t('app.badgeTag')}</span>
              </div>
              <span className="brand-subtitle-text auth-brand-sub">{t('app.subtitle')}</span>
            </div>
          </div>
          <h1 className="auth-title">{t('login.welcome')} 👋</h1>
          <p className="auth-subtitle">{t('login.instructions')}</p>

<<<<<<< HEAD
          {sessionExpired && <div className="notice warning" role="status">{t('session.expired')}</div>}
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
          {error && (
            <div className="notice error" role="alert">
              ⚠️ {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            <div className="float-field">
              <span className="float-icon" aria-hidden>
                <svg viewBox="0 0 24 24" width="18" height="18">
                  <circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
                  <path d="M4 21c0-4 4-6 8-6s8 2 8 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </span>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder=" "
                autoComplete="username"
                required
              />
              <label htmlFor="username">{t('login.username')}</label>
            </div>

            <div className="float-field">
              <span className="float-icon" aria-hidden>
                <svg viewBox="0 0 24 24" width="18" height="18">
                  <rect x="4" y="10" width="16" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2" />
                </svg>
              </span>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder=" "
                autoComplete="current-password"
                required
              />
              <label htmlFor="password">{t('login.password')}</label>
              <button
                type="button"
                className="pwd-toggle"
                onClick={() => setShowPassword(!showPassword)}
                title={showPassword ? t('login.hidePassword') : t('login.showPassword')}
              >
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>

            <div className="auth-row">
              <label className="checkbox-label">
                <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
                <span>{t('login.rememberMe')}</span>
              </label>
              <span className="auth-secure">
                <img src={ICONS.shield} alt="" /> {t('login.secure')}
              </span>
            </div>

<<<<<<< HEAD
            <button type="button" className="auth-forgot-password"
              onClick={() => setShowPasswordHelp(true)}>
              {t('login.forgotPassword')}
            </button>

=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
            <button type="submit" className="btn primary auth-submit" disabled={isLoading}>
              {isLoading ? (
                <>
                  <span className="spinner" /> {t('login.signingIn')}
                </>
              ) : (
                <>
                  {t('login.signIn')} <span className="arrow">→</span>
                </>
              )}
            </button>
          </form>

<<<<<<< HEAD
=======
          <div className="auth-divider">
            <span>{t('login.demoTitle')}</span>
          </div>
          <p className="auth-demo-hint">{t('login.demoDesc')}</p>

          <div className="demo-grid">
            {demos.map((d) => (
              <button
                key={d.u}
                type="button"
                className={`demo-chip tone-${d.tone} ${username === d.u ? 'active' : ''}`}
                onClick={() => fillDemo(d.u, d.p)}
              >
                <span className="demo-chip-icon">{d.icon}</span>
                <span className="demo-chip-role">{t(`role.${d.role}`)}</span>
                <span className="demo-chip-creds">
                  {d.u} / {d.p}
                </span>
              </button>
            ))}
          </div>
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
        </div>

        <footer className="auth-footer">B'Groceries Retail Management Platform &copy; 2026</footer>
      </main>
    </div>
  );
}
