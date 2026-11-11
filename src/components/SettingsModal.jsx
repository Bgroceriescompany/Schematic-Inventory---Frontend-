import BackupRestoreCard from './BackupRestoreCard';
import LogoVisibilityButton from './LogoVisibilityButton';
import { sessionMinutes } from '../utils/accountSession';
import { useEffect, useState } from 'react';
import { useAuth } from '../mapping/auth';
import { useLang } from '../mapping/i18n';
import { useStore } from '../mapping/store';
import { useTheme } from '../mapping/theme';
import { useRoles } from '../mapping/roles';
import {
  collectFullDatabaseBackup,
  downloadBackupFile,
  getAutoBackupConfig,
  saveAutoBackupConfig,
  getLatestAutoBackupSnapshot,
  createAutoBackupSnapshot,
  checkAndRunAutoBackup,
} from '../utils/databaseBackup';

export default function SettingsModal({
  isOpen,
  onClose,
  navLayout,
  onSelectNavLayout,
  onOpenChangePassword,
}) {
  const { user, logout } = useAuth();
  const { t, lang, setLang } = useLang();
  const { theme, setTheme, colorTheme, setColorTheme } = useTheme();
  const { isBackendConnected, db } = useStore();
  const { formatRole, isRoleAdmin } = useRoles();

  const roleMeta = user ? formatRole(user.role) : null;
  const isAdmin = Boolean(roleMeta?.isAdmin || isRoleAdmin(user?.role));

  const [autoBackupConfig, setAutoBackupConfig] = useState(() => getAutoBackupConfig());
  const [latestSnapshot, setLatestSnapshot] = useState(null);
  const [isDownloadingBackup, setIsDownloadingBackup] = useState(false);
  const [isCreatingSnapshot, setIsCreatingSnapshot] = useState(false);
  const [backupToast, setBackupToast] = useState(null);
  const [backupStats, setBackupStats] = useState({
    products: 0,
    locations: 0,
    refills: 0,
    users: 0,
  });

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Sync auto backup status & snapshot metrics on modal open
  useEffect(() => {
    if (!isOpen || !isAdmin) return;

    setAutoBackupConfig(getAutoBackupConfig());
    getLatestAutoBackupSnapshot().then(setLatestSnapshot).catch(() => setLatestSnapshot(null));

    checkAndRunAutoBackup(db, user).then(snap => { if (snap?.success) setLatestSnapshot(snap); }).catch(() => {});

    try {
      const rawStock = localStorage.getItem('bgs-stock-location-codes');
      const stockCount = rawStock ? JSON.parse(rawStock).length : 0;
      const rawRefill = localStorage.getItem('bgs_add_product_refill_history');
      const refillCount = rawRefill ? JSON.parse(rawRefill).length : 0;
      const rawUsers = localStorage.getItem('store_mapping_local_users');
      const userCount = rawUsers ? JSON.parse(rawUsers).length : 0;

      setBackupStats({
        products: db?.products?.length || 0,
        locations: (db?.locationCodes?.length || 0) + stockCount,
        refills: refillCount,
        users: userCount,
      });
    } catch {
      // Safe fallback
    }
  }, [isOpen, isAdmin, db, user]);

  // Scheduler runs while the signed-in administrator has the app open.
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const tick = () => checkAndRunAutoBackup(db, user).then(result => {
      if (active && result?.success) setLatestSnapshot(result);
    }).catch(() => {});
    const timer = setInterval(tick, 60000);
    return () => { active = false; clearInterval(timer); };
  }, [isAdmin, db, user]);

  // Auto-dismiss toast after 5s
  useEffect(() => {
    if (!backupToast) return;
    const timer = setTimeout(() => setBackupToast(null), 5000);
    return () => clearTimeout(timer);
  }, [backupToast]);

  const handleDownloadFullBackup = () => {
    setIsDownloadingBackup(true);
    setTimeout(async () => {
      try {
        const fullBackup = collectFullDatabaseBackup(db, user);
        const filename = downloadBackupFile(fullBackup, 'BGroceries_Full_Database_Backup');
        const counts = fullBackup.backupMetadata.counts;
        setBackupToast({
          type: 'success',
          msg: `${t('settings.backupSuccessToast')} (${counts.totalProducts} products, ${counts.mainStoreLocations + counts.stockRoomLocations} locations, ${counts.refillAndDeductRecords} refills)`,
        });
      } catch (err) {
        console.error('Failed to download full database backup:', err);
        setBackupToast({
          type: 'error',
          msg: `Download failed: ${err.message || 'Unknown error'}`,
        });
      } finally {
        setIsDownloadingBackup(false);
      }
    }, 150);
  };

  const handleToggleAutoBackup = async (newEnabled) => {
    const updated = { ...autoBackupConfig, enabled: newEnabled };
    setAutoBackupConfig(updated);
    saveAutoBackupConfig(updated);
    if (newEnabled) {
      const snap = await checkAndRunAutoBackup(db, user);
      if (snap) {
        getLatestAutoBackupSnapshot().then(setLatestSnapshot).catch(() => setLatestSnapshot(null));
      }
    }
  };

  const handleChangeFrequency = (newFreq) => {
    const updated = { ...autoBackupConfig, frequency: newFreq };
    setAutoBackupConfig(updated);
    saveAutoBackupConfig(updated);
  };

  const handleCreateSnapshotNow = () => {
    setIsCreatingSnapshot(true);
    setTimeout(async () => {
      try {
        const res = await createAutoBackupSnapshot(db, user);
        if (res && res.success) {
          getLatestAutoBackupSnapshot().then(setLatestSnapshot).catch(() => setLatestSnapshot(null));
          setBackupToast({
            type: 'success',
            msg: t('settings.snapshotSuccessToast'),
          });
        } else {
          setBackupToast({
            type: 'error',
            msg: res?.error || 'Failed to create snapshot.',
          });
        }
      } catch (err) {
        setBackupToast({
          type: 'error',
          msg: err.message || 'Error creating snapshot',
        });
      } finally {
        setIsCreatingSnapshot(false);
      }
    }, 150);
  };

  const handleDownloadLatestSnapshot = async () => {
    if (!latestSnapshot?.data) {
      const snap = await createAutoBackupSnapshot(db, user);
      if (snap?.data) {
        downloadBackupFile(snap.data, 'BGroceries_AutoBackup_Snapshot');
        getLatestAutoBackupSnapshot().then(setLatestSnapshot).catch(() => setLatestSnapshot(null));
        setBackupToast({
          type: 'success',
          msg: t('settings.backupSuccessToast'),
        });
      }
      return;
    }
    downloadBackupFile(latestSnapshot.data, 'BGroceries_AutoBackup_Snapshot');
    setBackupToast({
      type: 'success',
      msg: t('settings.backupSuccessToast'),
    });
  };

  if (!isOpen) return null;

  const roleLabel = user ? `${roleMeta?.icon} ${t(`role.${user.role}`) || roleMeta?.name}` : '';

  return (
    <div
      className="modal-backdrop settings-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        className="modal-box settings-modal-box"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="settings-modal-head">
          <div className="settings-title-group">
            <div className="settings-icon-bubble">⚙️</div>
            <div>
              <h2 id="settings-modal-title" className="settings-modal-title">
                {t('settings.title')}
              </h2>
              <p className="settings-modal-subtitle">{t('settings.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            className="btn-close"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="settings-modal-body">
          {/* User Profile Card */}
          <div className="settings-profile-card">
            <div className="settings-avatar-wrap">
              <span className="settings-avatar">
                {(user?.fullName || user?.username || '?').charAt(0).toUpperCase()}
              </span>
              <span className="settings-avatar-status" />
            </div>

            <div className="settings-user-info">
              <div className="settings-user-top">
                <h3 className="settings-user-name">
                  {user?.fullName || user?.username}
                </h3>
                <span className="settings-badge-active">
                  ● {t('settings.activeBadge')}
                </span>
              </div>

              <div className="settings-user-meta">
                <span className="settings-user-handle">@{user?.username}</span>
                <span className="settings-role-chip">{roleLabel}</span>
              </div>

              <div className="settings-backend-pill">
                <span
                  className={`status-dot ${isBackendConnected ? 'online' : 'local'}`}
                />
                <span className="settings-backend-text">
                  {isBackendConnected
                    ? t('settings.statusOnline')
                    : t('settings.statusLocal')}
                </span>
              </div>
            </div>
          </div>

          {/* Section: Navigation Layout Options */}
          {isAdmin && <div className="settings-section">
            <h4 className="settings-section-title">{lang === 'km' ? 'ឡូហ្គោ និងឈ្មោះប្រព័ន្ធ' : 'Logo and brand name'}</h4>
            <p className="settings-section-desc">{lang === 'km' ? 'បង្ហាញ ឬលាក់ឡូហ្គោ និងឈ្មោះនៅទំព័រចូល និងក្នុងគណនីនេះ។ រក្សាទុកក្នុងកម្មវិធីរុករកនេះ ទោះបីចាកចេញពីគណនីក៏ដោយ។' : 'Show or hide the logo and brand name in navigation and on the login page. Your choice stays saved in this browser after logout.'}</p>
            <LogoVisibilityButton lang={lang} />
          </div>}
          <div className="settings-section">
            <div className="settings-section-head">
              <span className="settings-section-icon">🧭</span>
              <div>
                <h4 className="settings-section-title">{t('settings.navSection')}</h4>
                <p className="settings-section-desc">{t('settings.navDesc')}</p>
              </div>
            </div>

            <div className="layout-picker-grid">
              {/* Option 1: Top Header Navbar */}
              <div
                className={`layout-option-card ${navLayout === 'top' ? 'selected' : ''}`}
                onClick={() => onSelectNavLayout('top')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNavLayout('top');
                  }
                }}
              >
                <div className="layout-card-radio">
                  <span className={`radio-dot ${navLayout === 'top' ? 'active' : ''}`} />
                </div>

                <div className="layout-preview-box preview-top">
                  <div className="preview-topbar">
                    <div className="preview-logo-dot" />
                    <div className="preview-nav-pills">
                      <div className="preview-pill active" />
                      <div className="preview-pill" />
                      <div className="preview-pill" />
                    </div>
                    <div className="preview-avatar-dot" />
                  </div>
                  <div className="preview-body">
                    <div className="preview-hero-strip" />
                    <div className="preview-cards-row">
                      <div className="preview-card-block" />
                      <div className="preview-card-block" />
                    </div>
                  </div>
                </div>

                <div className="layout-card-info">
                  <div className="layout-card-title-row">
                    <span className="layout-title">{t('settings.layoutTop')}</span>
                    {navLayout === 'top' && (
                      <span className="layout-active-pill">✓ Active</span>
                    )}
                  </div>
                  <p className="layout-desc">{t('settings.layoutTopDesc')}</p>
                </div>
              </div>

              {/* Option 2: Sidebar Navbar */}
              <div
                className={`layout-option-card ${navLayout === 'sidebar' ? 'selected' : ''}`}
                onClick={() => onSelectNavLayout('sidebar')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNavLayout('sidebar');
                  }
                }}
              >
                <div className="layout-card-radio">
                  <span className={`radio-dot ${navLayout === 'sidebar' ? 'active' : ''}`} />
                </div>

                <div className="layout-preview-box preview-sidebar">
                  <div className="preview-sidebar-strip">
                    <div className="preview-logo-dot" />
                    <div className="preview-side-nav-pills">
                      <div className="preview-side-pill active" />
                      <div className="preview-side-pill" />
                      <div className="preview-side-pill" />
                    </div>
                    <div className="preview-avatar-dot" />
                  </div>
                  <div className="preview-body">
                    <div className="preview-hero-strip" />
                    <div className="preview-cards-row">
                      <div className="preview-card-block" />
                      <div className="preview-card-block" />
                    </div>
                  </div>
                </div>

                <div className="layout-card-info">
                  <div className="layout-card-title-row">
                    <span className="layout-title">{t('settings.layoutSidebar')}</span>
                    {navLayout === 'sidebar' && (
                      <span className="layout-active-pill">✓ Active</span>
                    )}
                  </div>
                  <p className="layout-desc">{t('settings.layoutSidebarDesc')}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Section: Display & Preferences */}
          <div className="settings-section">
            <div className="settings-section-head">
              <span className="settings-section-icon">🎨</span>
              <div>
                <h4 className="settings-section-title">{t('settings.prefSection')}</h4>
              </div>
            </div>

            <div className="settings-controls-grid">
              {/* Theme Mode */}
              <div className="settings-control-box">
                <span className="control-label">{t('settings.theme')}</span>
                <div className="theme-toggle-group">
                  <button
                    type="button"
                    className={`theme-pick-btn ${theme === 'light' ? 'active' : ''}`}
                    onClick={() => setTheme('light')}
                  >
                    <span>☀️</span>
                    <span>{t('settings.themeLight')}</span>
                  </button>
                  <button
                    type="button"
                    className={`theme-pick-btn ${theme === 'dark' ? 'active' : ''}`}
                    onClick={() => setTheme('dark')}
                  >
                    <span>🌙</span>
                    <span>{t('settings.themeDark')}</span>
                  </button>
                </div>
              </div>

              {/* Language Selection */}
              <div className="settings-control-box">
                <span className="control-label">{t('settings.language')}</span>
                <div className="theme-toggle-group">
                  <button
                    type="button"
                    className={`theme-pick-btn ${lang === 'en' ? 'active' : ''}`}
                    onClick={() => setLang('en')}
                  >
                    <span>🇺🇸</span>
                    <span>English (EN)</span>
                  </button>
                  <button
                    type="button"
                    className={`theme-pick-btn ${lang === 'km' ? 'active' : ''}`}
                    onClick={() => setLang('km')}
                  >
                    <span>🇰🇭</span>
                    <span>ភាសាខ្មែរ (KM)</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Section: Color Theme */}
          <div className="settings-section">
            <div className="settings-section-head">
              <span className="settings-section-icon">🎨</span>
              <div>
                <h4 className="settings-section-title">{t('settings.colorThemeSection') || 'Color Theme'}</h4>
                <p className="settings-section-desc">{t('settings.colorThemeDesc') || 'Choose your preferred brand colors'}</p>
              </div>
            </div>

            <div className="color-theme-picker-grid">
              {/* Default Theme - Green & Orange (BGroceries) */}
              <button
                type="button"
                className={`color-theme-card ${colorTheme === 'default' ? 'selected' : ''}`}
                onClick={() => setColorTheme('default')}
              >
                <div className="color-theme-swatches">
                  <span className="color-swatch" style={{ background: '#77BC1F' }} />
                  <span className="color-swatch" style={{ background: '#FF9900' }} />
                  <span className="color-swatch" style={{ background: '#232F3F' }} />
                </div>
                <div className="color-theme-info">
                  <span className="color-theme-name">Green & Orange</span>
                  {colorTheme === 'default' && <span className="color-theme-check">✓</span>}
                </div>
              </button>

              {/* Blue Theme */}
              <button
                type="button"
                className={`color-theme-card ${colorTheme === 'blue' ? 'selected' : ''}`}
                onClick={() => setColorTheme('blue')}
              >
                <div className="color-theme-swatches">
                  <span className="color-swatch" style={{ background: '#3b82f6' }} />
                  <span className="color-swatch" style={{ background: '#f59e0b' }} />
                  <span className="color-swatch" style={{ background: '#1e293b' }} />
                </div>
                <div className="color-theme-info">
                  <span className="color-theme-name">Blue & Amber</span>
                  {colorTheme === 'blue' && <span className="color-theme-check">✓</span>}
                </div>
              </button>

              {/* Purple Theme */}
              <button
                type="button"
                className={`color-theme-card ${colorTheme === 'purple' ? 'selected' : ''}`}
                onClick={() => setColorTheme('purple')}
              >
                <div className="color-theme-swatches">
                  <span className="color-swatch" style={{ background: '#8b5cf6' }} />
                  <span className="color-swatch" style={{ background: '#ec4899' }} />
                  <span className="color-swatch" style={{ background: '#1e1b4b' }} />
                </div>
                <div className="color-theme-info">
                  <span className="color-theme-name">Purple & Pink</span>
                  {colorTheme === 'purple' && <span className="color-theme-check">✓</span>}
                </div>
              </button>

              {/* Teal Theme */}
              <button
                type="button"
                className={`color-theme-card ${colorTheme === 'teal' ? 'selected' : ''}`}
                onClick={() => setColorTheme('teal')}
              >
                <div className="color-theme-swatches">
                  <span className="color-swatch" style={{ background: '#14b8a6' }} />
                  <span className="color-swatch" style={{ background: '#f97316' }} />
                  <span className="color-swatch" style={{ background: '#164e63' }} />
                </div>
                <div className="color-theme-info">
                  <span className="color-theme-name">Teal & Orange</span>
                  {colorTheme === 'teal' && <span className="color-theme-check">✓</span>}
                </div>
              </button>

              {/* Red Theme */}
              <button
                type="button"
                className={`color-theme-card ${colorTheme === 'red' ? 'selected' : ''}`}
                onClick={() => setColorTheme('red')}
              >
                <div className="color-theme-swatches">
                  <span className="color-swatch" style={{ background: '#ef4444' }} />
                  <span className="color-swatch" style={{ background: '#f59e0b' }} />
                  <span className="color-swatch" style={{ background: '#450a0a' }} />
                </div>
                <div className="color-theme-info">
                  <span className="color-theme-name">Red & Amber</span>
                  {colorTheme === 'red' && <span className="color-theme-check">✓</span>}
                </div>
              </button>

              {/* Indigo Theme */}
              <button
                type="button"
                className={`color-theme-card ${colorTheme === 'indigo' ? 'selected' : ''}`}
                onClick={() => setColorTheme('indigo')}
              >
                <div className="color-theme-swatches">
                  <span className="color-swatch" style={{ background: '#6366f1' }} />
                  <span className="color-swatch" style={{ background: '#10b981' }} />
                  <span className="color-swatch" style={{ background: '#1e1b4b' }} />
                </div>
                <div className="color-theme-info">
                  <span className="color-theme-name">Indigo & Green</span>
                  {colorTheme === 'indigo' && <span className="color-theme-check">✓</span>}
                </div>
              </button>
            </div>
          </div>

          {/* Section: Database Backup & Auto-Backup (Admin Only) */}
          {isAdmin && (
            <div className="settings-section settings-backup-section">
              <div className="settings-section-head">
                <span className="settings-section-icon">💾</span>
                <div style={{ flex: 1 }}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="settings-section-title">{t('settings.backupSection')}</h4>
                    <span className="settings-admin-badge">{t('settings.adminOnlyBadge')}</span>
                  </div>
                  <p className="settings-section-desc">Download, restore and keep local snapshots of this browser’s application data.</p>
                </div>
              </div>

              {/* Toast Notification Banner */}
              {backupToast && (
                <div className={`backup-toast-banner ${backupToast.type === 'error' ? 'error' : 'success'}`}>
                  <span>{backupToast.type === 'error' ? '⚠️' : '✓'}</span>
                  <span className="flex-1 font-medium">{backupToast.msg}</span>
                  <button
                    type="button"
                    className="toast-close-btn"
                    onClick={() => setBackupToast(null)}
                    aria-label="Dismiss toast"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Card 1: Full Database Download */}
              <div className="settings-backup-card">
                <div className="backup-card-header">
                  <div className="backup-card-icon">📦</div>
                  <div className="backup-card-meta">
                    <h5 className="backup-card-title">Browser data backup</h5>
                    <p className="backup-card-desc">Download floor plans, locally saved product data, receipt history and settings as a JSON file. Server-only records and PostgreSQL stock balances require a server database backup.</p>
                  </div>
                </div>

                {/* Record statistics badges */}
                <div className="backup-stats-strip">
                  <span className="backup-stat-pill">
                    <strong>{backupStats.products}</strong> {t('prod.statTotal') || 'Products'}
                  </span>
                  <span className="backup-stat-pill">
                    <strong>{backupStats.locations}</strong> {t('loc.statLocationCodes') || 'Locations'}
                  </span>
                  <span className="backup-stat-pill">
                    <strong>{backupStats.refills}</strong> Refill/Deduct Logs
                  </span>
                  <span className="backup-stat-pill">
                    <strong>{backupStats.users}</strong> {t('users.statTotal') || 'Users'}
                  </span>
                </div>

                <div className="backup-card-actions">
                  <button
                    type="button"
                    className="btn primary backup-action-btn"
                    onClick={handleDownloadFullBackup}
                    disabled={isDownloadingBackup}
                  >
                    {isDownloadingBackup ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                        <span>Generating Database Backup...</span>
                      </>
                    ) : (
                      <>
                        <span>📥</span>
                        <span>{t('settings.downloadFullBackup')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <BackupRestoreCard db={db} user={user} isAdmin={isAdmin} />
              {/* Automated local snapshots */}
              <div className="settings-backup-card auto-backup-card">
                <div className="backup-card-header">
                  <div className="backup-card-icon">⚡</div>
                  <div className="backup-card-meta">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <h5 className="backup-card-title">{t('settings.autoBackupTitle')}</h5>
                      {/* Toggle Switch */}
                      <label className="switch" title="Toggle Auto-Backup">
                        <input
                          type="checkbox"
                          checked={autoBackupConfig.enabled}
                          onChange={(e) => handleToggleAutoBackup(e.target.checked)}
                        />
                        <span className="switch-track" />
                      </label>
                    </div>
                    <p className="backup-card-desc">Save a real snapshot on this device while the app is open. Keep a downloaded file too: clearing browser data removes local snapshots.</p>
                  </div>
                </div>

                {autoBackupConfig.enabled && (
                  <div className="auto-backup-controls">
                    {/* Schedule Frequency */}
                    <div className="auto-backup-field">
                      <span className="auto-backup-label">{t('settings.backupFrequency')}</span>
                      <div className="segmented light pill">
                        <button
                          type="button"
                          className={autoBackupConfig.frequency === 'daily' ? 'active' : ''}
                          onClick={() => handleChangeFrequency('daily')}
                        >
                          {t('settings.freqDaily')}
                        </button>
                        <button
                          type="button"
                          className={autoBackupConfig.frequency === 'hourly' ? 'active' : ''}
                          onClick={() => handleChangeFrequency('hourly')}
                        >
                          {t('settings.freqHourly')}
                        </button>
                        <button
                          type="button"
                          className={autoBackupConfig.frequency === 'every_session' ? 'active' : ''}
                          onClick={() => handleChangeFrequency('every_session')}
                        >
                          {t('settings.freqSession')}
                        </button>
                      </div>
                    </div>

                    {/* Latest Snapshot Info & Actions */}
                    <div className="snapshot-status-row">
                      <div className="snapshot-status-left">
                        <span className={`status-dot ${latestSnapshot ? 'online' : 'local'}`} />
                        <div className="snapshot-text-group">
                          <span className="snapshot-title">{t('settings.latestSnapshot')}</span>
                          <span className="snapshot-time">
                            {latestSnapshot ? (
                              <>
                                {latestSnapshot.formattedTime} ({latestSnapshot.sizeFormatted})
                              </>
                            ) : (
                              t('settings.noSnapshotYet')
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="snapshot-action-btns">
                        <button
                          type="button"
                          className="btn small secondary"
                          onClick={handleCreateSnapshotNow}
                          disabled={isCreatingSnapshot}
                          title="Generate a fresh snapshot right now"
                        >
                          {isCreatingSnapshot ? '...' : `⚡ ${t('settings.createSnapshotNow')}`}
                        </button>

                        {latestSnapshot && (
                          <button
                            type="button"
                            className="btn small primary"
                            onClick={handleDownloadLatestSnapshot}
                            title="Download the latest auto-backup snapshot (.json)"
                          >
                            📥 {t('settings.downloadLatestSnapshot')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section: Security & Actions */}
          <div className="settings-section">
            <div className="settings-section-head">
              <span className="settings-section-icon">🔒</span>
              <div>
                <h4 className="settings-section-title">{t('settings.securitySection')}</h4>
              </div>
            </div>

            <p><strong>{t('session.timeout')}:</strong> {t('session.minutes', { count: sessionMinutes(user?.sessionTimeoutMinutes) })}</p>
            <p className="text-muted">{t('session.hint')}</p>
            <div className="settings-actions-row flex items-center gap-3 mt-3">
              <button
                type="button"
                className="btn secondary settings-action-btn flex-1"
                onClick={() => {
                  onClose();
                  onOpenChangePassword();
                }}
              >
                <span>🔑</span>
                <span>{t('pwdChange.userBtn')}</span>
              </button>

              <button
                type="button"
                className="btn danger settings-action-btn flex-1"
                onClick={() => {
                  onClose();
                  logout();
                }}
              >
                <span>🚪</span>
                <span>{t('nav.logout')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="settings-modal-foot flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            className="btn primary"
            style={{ minWidth: 100, justifyContent: 'center' }}
            onClick={onClose}
          >
            ✓ {t('settings.close') || 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
