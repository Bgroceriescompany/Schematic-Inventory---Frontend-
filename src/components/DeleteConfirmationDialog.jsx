import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import '../utils/confirmDelete.css';

export default function DeleteConfirmationDialog({ open, busy = false, title = 'Confirm Delete', children, onClose, onConfirm, isKh = false }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const node = dialog.current;
    if (!open || !node) return;
    const previousFocus = document.activeElement;
    node.showModal();
    return () => { node.close(); previousFocus?.focus?.({ preventScroll: true }); };
  }, [open]);
  if (!open) return null;
  return createPortal(<dialog ref={dialog} className="delete-confirmation-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <h2 id={titleId}>{title}</h2>
    {children}
    <div className="delete-confirmation-actions">
      <button type="button" autoFocus disabled={busy} onClick={onClose}>{isKh ? 'បោះបង់' : 'Cancel'}</button>
      <button type="button" className="delete-confirmation-submit" disabled={busy} onClick={onConfirm}>
        {busy ? (isKh ? 'កំពុងលុប…' : 'Deleting…') : (isKh ? 'បញ្ជាក់ការលុប' : 'Confirm Delete')}
      </button>
    </div>
  </dialog>, document.body);
}
