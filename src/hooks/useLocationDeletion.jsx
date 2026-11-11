import { useRef, useState } from 'react';
import DeleteConfirmationDialog from '../components/DeleteConfirmationDialog';
import { deleteSelectedLocations, locationSelectionKey } from '../utils/deleteSelectedLocations';

export function useLocationDeletion({ items, filterKey, canRemove, remove, removeMany, refresh, isKh = false }) {
  const [selection, setSelection] = useState({ key: filterKey, ids: new Set() });
  const ids = selection.key === filterKey ? selection.ids : new Set();
  // Discard the old filter's selection, including when returning to that filter.
  if (selection.key !== filterKey) setSelection({ key: filterKey, ids: new Set() });
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const inFlight = useRef(false);
  const allowed = item => { try { canRemove(item); return true; } catch { return false; } };
  const update = (rows, checked) => setSelection(previous => {
    const next = new Set(previous.key === filterKey ? previous.ids : []);
    for (const item of rows) {
      const key = locationSelectionKey(item);
      if (checked && key && allowed(item)) next.add(key);
      else next.delete(key);
    }
    return { key: filterKey, ids: next };
  });
  const requestRemove = rows => {
    if (inFlight.current || pending) return;
    if (!rows.length) return;
    setError('');
    setPending(rows.slice());
  };
  const confirm = async () => {
    if (!pending || inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError(''); setNotice('');
    setProgress({ completed: 0, total: pending.length });
    try {
      const result = await deleteSelectedLocations(pending, items, canRemove, remove, removeMany,
        (completed, total) => setProgress({ completed, total }));
      setSelection(previous => ({ ...previous, ids: new Set([...previous.ids].filter(id => !result.completed.includes(id))) }));
      setPending(result.remaining.length ? result.remaining : null);
      setError(result.error);
      setNotice(result.notice || '');
      if (result.completed.length) await refresh();
    } catch (err) { setError(err.message || 'Could not refresh locations.'); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const rowCheckbox = item => <input type="checkbox" aria-label={`Select ${item.code || item.fullCode || item.id}`}
    disabled={busy || !allowed(item)} checked={ids.has(locationSelectionKey(item))}
    onChange={event => update([item], event.target.checked)} />;
  const pageCheckbox = rows => {
    const selectable = rows.filter(allowed);
    const count = selectable.filter(item => ids.has(locationSelectionKey(item))).length;
    return <input type="checkbox" aria-label="Select all locations on this page" disabled={busy || !selectable.length}
      checked={selectable.length > 0 && count === selectable.length}
      ref={node => { if (node) node.indeterminate = count > 0 && count < selectable.length; }}
      onChange={event => update(selectable, event.target.checked)} />;
  };
  const toolbar = rows => {
    const selected = rows.filter(item => ids.has(locationSelectionKey(item)));
    return <div className="flex items-center gap-3 p-3">
      <button type="button" className="btn small danger" disabled={busy || !selected.length} onClick={() => requestRemove(selected)}>
        {isKh ? 'លុបដែលបានជ្រើស' : 'Delete selected'} ({selected.length})
      </button>
      {selected.length > 0 && <button type="button" className="btn small ghost" disabled={busy} onClick={() => update(selected, false)}>{isKh ? 'សម្អាត' : 'Clear selection'}</button>}
    </div>;
  };
  const dialog = <>
    {notice && <p role="status" className="notice success" style={{ whiteSpace: 'pre-wrap' }}>{notice}</p>}
    {error && !pending && <p role="alert">{error}</p>}
    <DeleteConfirmationDialog open={!!pending} busy={busy} isKh={isKh}
      title={isKh ? 'បញ្ជាក់ការលុបទីតាំង' : 'Confirm location deletion'} onClose={() => { if (!inFlight.current) setPending(null); }} onConfirm={confirm}>
      <p>{isKh ? `លុបទីតាំងដែលបានជ្រើស ${pending?.length || 0}?` : `Delete these ${pending?.length || 0} selected location(s)? Products in this location will automatically transfer to Receiving Stage. This cannot be undone.`}</p>
      {busy && <p role="status" aria-live="polite">{isKh ? 'បានលុប' : 'Deleted'} {progress.completed} / {progress.total}</p>}
      <ul style={{ maxHeight: 200, overflow: 'auto', overflowWrap: 'anywhere' }}>{pending?.map(item => <li key={locationSelectionKey(item)}>{item.code || item.fullCode || item.id}</li>)}</ul>
      {error && <p role="alert">{error} {isKh ? 'សូមពិនិត្យបញ្ជីដែលនៅសល់។' : 'Review the remaining locations before retrying.'}</p>}
    </DeleteConfirmationDialog>
  </>;
  return { rowCheckbox, pageCheckbox, toolbar, dialog, busy, requestRemove };
}
