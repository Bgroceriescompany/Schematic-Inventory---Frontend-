import { useState } from 'react';
import { useAuth } from '../mapping/auth';
import { useLang } from '../mapping/i18n';
import { ICONS } from './ui';

export default function ForcePasswordChangeModal({ forced = true, onClose }) {
  const { user, changePassword, logout } = useAuth();
  const { t } = useLang();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Password strength calculation
  const getStrength = (pwd) => {
    if (!pwd) return { level: 0, text: '', color: '#e2e8f0' };
    let score = 0;
    if (pwd.length >= 6) score++;
    if (pwd.length >= 8) score++;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
    if (/[0-9]/.test(pwd)) score++;
    if (/[^A-Za-z0-9]/.test(pwd)) score++;

    if (score <= 1) return { level: 1, text: t('pwdChange.weak'), color: '#ef4444' };
    if (score <= 3) return { level: 2, text: t('pwdChange.medium'), color: '#f59e0b' };
    return { level: 3, text: t('pwdChange.strong'), color: '#10b981' };
  };

  const strength = getStrength(newPassword);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 4) {
      setError(t('pwdChange.minError'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(t('pwdChange.matchError'));
      return;
    }

    if (currentPassword && newPassword === currentPassword) {
      setError(t('pwdChange.sameError'));
      return;
    }

    setIsSubmitting(true);
    const res = await changePassword(currentPassword, newPassword);
    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error || 'Failed to update password');
    } else {
      setSuccess(true);
      setTimeout(() => {
        if (onClose) onClose();
      }, 1200);
    }
  };

  return (
    <div className="modal-backdrop force-pwd-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card force-pwd-card">
        <div className="modal-header force-pwd-header">
          <div className="force-pwd-header-left">
            <div className="force-pwd-icon-wrap">
              <img src={ICONS.lock} alt="" className="force-pwd-icon" />
            </div>
            <div>
              <h4>{t('pwdChange.title')}</h4>
              <span className="force-pwd-user">
                @{user?.username} ({user?.fullName})
              </span>
            </div>
          </div>
          {!forced && onClose && (
            <button type="button" className="btn-close" onClick={onClose} aria-label="Close">
              ✕
            </button>
          )}
        </div>

        <div className="modal-body">
          <div className="notice-banner">
            <span className="notice-icon">🛡️</span>
            <p>{t('pwdChange.subtitle')}</p>
          </div>

          {error && <div className="notice error">{error}</div>}
          {success && <div className="notice success">{t('pwdChange.success')}</div>}

          <form onSubmit={handleSubmit} className="stack">
            <label className="field">
              <span>{t('pwdChange.current')}</span>
              <div className="input-with-icon">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  autoFocus
                />
                <button
                  type="button"
                  className="pwd-toggle"
                  onClick={() => setShowCurrent(!showCurrent)}
                  title={showCurrent ? 'Hide' : 'Show'}
                >
                  {showCurrent ? '🙈' : '👁️'}
                </button>
              </div>
            </label>

            <label className="field">
              <span>{t('pwdChange.new')}</span>
              <div className="input-with-icon">
                <input
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  className="pwd-toggle"
                  onClick={() => setShowNew(!showNew)}
                  title={showNew ? 'Hide' : 'Show'}
                >
                  {showNew ? '🙈' : '👁️'}
                </button>
              </div>
              {newPassword && (
                <div className="pwd-meter">
                  <div className="pwd-meter-bars">
                    <span className={`bar ${strength.level >= 1 ? 'filled' : ''}`} style={{ backgroundColor: strength.level >= 1 ? strength.color : undefined }} />
                    <span className={`bar ${strength.level >= 2 ? 'filled' : ''}`} style={{ backgroundColor: strength.level >= 2 ? strength.color : undefined }} />
                    <span className={`bar ${strength.level >= 3 ? 'filled' : ''}`} style={{ backgroundColor: strength.level >= 3 ? strength.color : undefined }} />
                  </div>
                  <span className="pwd-meter-text" style={{ color: strength.color }}>
                    {strength.text}
                  </span>
                </div>
              )}
            </label>

            <label className="field">
              <span>{t('pwdChange.confirm')}</span>
              <div className="input-with-icon">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  className="pwd-toggle"
                  onClick={() => setShowConfirm(!showConfirm)}
                  title={showConfirm ? 'Hide' : 'Show'}
                >
                  {showConfirm ? '🙈' : '👁️'}
                </button>
              </div>
              {confirmPassword && newPassword !== confirmPassword && (
                <span className="field-hint error">⚠️ {t('pwdChange.matchError')}</span>
              )}
            </label>

            <div className="modal-footer force-pwd-footer">
              {forced ? (
                <button type="button" className="btn ghost danger" onClick={logout}>
                  🚪 {t('nav.logout')}
                </button>
              ) : (
                <button type="button" className="btn ghost" onClick={onClose}>
                  {t('common.cancel')}
                </button>
              )}
              <button
                type="submit"
                className="btn primary"
                disabled={isSubmitting || success || !newPassword || newPassword !== confirmPassword}
              >
                {isSubmitting ? (
                  <>
                    <span className="spinner" /> Saving...
                  </>
                ) : (
                  <>✨ {t('pwdChange.submit')}</>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
