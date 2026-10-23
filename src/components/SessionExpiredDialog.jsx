import { useEffect, useRef } from 'react';
import { useLang } from '../mapping/i18n';
import './SessionExpiredDialog.css';

export default function SessionExpiredDialog({ onDismiss }) {
  const dialog = useRef(null);
  const { t } = useLang();
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} className="session-expired-dialog" role="alertdialog"
      aria-labelledby="session-expired-title" aria-describedby="session-expired-description"
      onCancel={event => { event.preventDefault(); onDismiss(); }}>
      <div className="modal-header">
        <h2 id="session-expired-title">{t('session.expiredTitle')}</h2>
      </div>
      <div className="modal-body">
        <p id="session-expired-description">{t('session.expiredPopup')}</p>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn primary" autoFocus onClick={onDismiss}>
          {t('session.signInAgain')}
        </button>
      </div>
    </dialog>
  );
}
