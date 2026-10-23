import { useEffect, useRef } from 'react';
import { ArrowLeft, Headset, LockKeyhole, Send, X } from 'lucide-react';
import { useLang } from '../mapping/i18n';
import './PasswordHelpDialog.css';

export default function PasswordHelpDialog({ onClose }) {
  const ref = useRef(null);
  const { t } = useLang();
  useEffect(() => {
    const previousFocus = document.activeElement;
    const dialog = ref.current;
    dialog.showModal();
    return () => { dialog.close(); previousFocus?.focus(); };
  }, []);

  return (
    <dialog ref={ref} className="password-help" aria-labelledby="password-help-title"
      aria-describedby="password-help-description"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <button className="password-help-close" type="button" onClick={onClose} aria-label={t('login.closeHelp')}>
        <X size={20} aria-hidden="true" />
      </button>
      <div className="password-help-icon"><LockKeyhole size={28} strokeWidth={1.7} aria-hidden="true" /></div>
      <p className="password-help-eyebrow">{t('login.accountSupport')}</p>
      <h2 id="password-help-title">{t('login.forgotPassword')}</h2>
      <p id="password-help-description" className="password-help-description">{t('login.resetHelpDescription')}</p>
      <div className="password-help-contact">
        <span className="password-help-contact-icon"><Headset size={24} aria-hidden="true" /></span>
        <div><strong>{t('login.contactITTitle')}</strong><p>{t('login.contactAdminIT')}</p></div>
      </div>
      <a className="password-help-telegram" href="https://t.me/BGroceriesIT" target="_blank" rel="noopener noreferrer">
        <Send size={18} aria-hidden="true" /> {t('login.contactTelegram')}
      </a>
      <p className="password-help-note">{t('login.shareUsername')}</p>
      <button type="button" className="password-help-back" autoFocus onClick={onClose}>
        <ArrowLeft size={18} aria-hidden="true" /> {t('login.backToSignIn')}
      </button>
    </dialog>
  );
}
