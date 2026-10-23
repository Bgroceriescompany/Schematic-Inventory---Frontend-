import { useRef, useState } from 'react';
import { Upload, ShieldCheck } from 'lucide-react';
import { validateBackup, restoreBrowserBackup } from '../utils/backupRestore';
import { collectFullDatabaseBackup, downloadBackupFile } from '../utils/databaseBackup';
import './BackupRestoreCard.css';

export default function BackupRestoreCard({ db, user, isAdmin }) {
  const input = useRef(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [restored, setRestored] = useState(false);
  if (!isAdmin) return null;
  const readFile = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setError(''); setPreview(null); setConfirmed(false); setRestored(false);
    if (!file) return;
    setBusy(true);
    try {
      if (!/\.json$/i.test(file.name) || file.size > 50 * 1024 * 1024) throw new Error('Choose a JSON backup smaller than 50 MB.');
      const data = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
      setPreview({ data, summary: validateBackup(data), filename: file.name });
    } catch (err) { setError(err instanceof SyntaxError ? 'This file is not valid JSON.' : err.message); }
    finally { setBusy(false); }
  };
  const restore = () => {
    if (!confirmed || !preview || !isAdmin) return;
    setBusy(true); setError('');
    try {
      // The rollback download is prepared before replacing any browser data.
      downloadBackupFile(collectFullDatabaseBackup(db, user), 'BGroceries_Before_Restore');
      restoreBrowserBackup(preview.data);
      setRestored(true); setPreview(null);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return <section className="settings-backup-card backup-restore-card">
    <div className="backup-card-header"><div className="backup-card-icon"><Upload size={24}/></div><div className="backup-card-meta"><h5 className="backup-card-title">Restore from backup</h5><p className="backup-card-desc">Upload a previously downloaded B’Groceries JSON file. Review its contents before restoring.</p></div></div>
    <p className="backup-scope-note">Restores browser-held records present in the file. PostgreSQL data, login accounts and role permissions stay unchanged. Connected server records remain authoritative after reload. Use a PostgreSQL backup to recover server data.</p>
    <input ref={input} type="file" accept=".json,application/json" onChange={readFile} hidden aria-label="Choose backup JSON file" />
    <button type="button" className="btn backup-action-btn" disabled={busy} onClick={() => input.current?.click()}><Upload size={16}/>{busy ? 'Reading backup…' : 'Choose backup file'}</button>
    {error && <p className="backup-restore-error" role="alert">{error}</p>}
    {preview && <div className="backup-restore-preview">
      <strong><ShieldCheck size={17}/> Valid backup: {preview.filename}</strong>
      <p>Saved {preview.summary.exportedAt ? new Date(preview.summary.exportedAt).toLocaleString() : 'at an unknown time'}</p>
      <div className="backup-stats-strip"><span>{preview.summary.products} products</span><span>{preview.summary.locations} locations</span><span>{preview.summary.logs} refill / deduct records</span></div>
      <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/> Replace matching browser data with this backup. A copy of current data will download first.</label>
      <div className="backup-card-actions"><button type="button" className="btn primary" disabled={!confirmed || busy} onClick={restore}>Restore browser data</button><button type="button" className="btn" onClick={() => setPreview(null)}>Cancel</button></div>
    </div>}
    {restored && <div role="status" className="backup-restore-preview"><strong>Browser data restored.</strong><p>Reload to read the restored local records. The connected server’s data takes priority.</p><button type="button" className="btn primary" onClick={() => window.location.reload()}>Reload application</button></div>}
  </section>;
}
