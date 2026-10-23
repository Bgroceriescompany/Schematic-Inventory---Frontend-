import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { adminLocationCodeAPI } from '../../api/api';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { ListPagination, useListPagination } from '../../components/ListPagination';
import { useStockAccess } from '../../mapping/useStockAccess';
import { locationArea } from '../../utils/locationArea';
import { SectionShell, Modal, Field, TextInput, SelectInput, PrimaryButton, GhostButton } from './stockUI';
import locationIcon from '../../assets/icon/3dicons-location-dynamic-color.png';
import './LocationCodes.css';
import LocationLinkField from './LocationLinkField';
import { saveLinkedLocation } from '../../services/locationAssignment';
import { toLocationArray } from '../../utils/planogramData';

const blank = () => ({ code: '', zone: 'WH-01', aisle: 'A01', bay: 'B01', shelf: 'S01', position: 'P01', linkedStockRoom: '', remark: '', status: 'ACTIVE' });

export default function WarehouseLocationCodes() {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const kh = lang === 'kh' || lang === 'km';
  const tr = (en, km) => kh ? km : en;
  const { canArea, canOpen } = useStockAccess();
  const canCreate = canArea('WAREHOUSE', 'create');
  const canEdit = canArea('WAREHOUSE', 'edit');
  const canDelete = canArea('WAREHOUSE', 'delete');
  const canLink = canArea('WAREHOUSE', 'link') && canArea('STOCK_ROOM', 'link') && canArea('STOCK_ROOM', 'edit');
  const canRefillOps = canOpen('/admin/products/add-product-refill-location');

  const openWarehouseWorkflow = (mode, locationCode = '') => {
    sessionStorage.setItem('stock_target_area', 'WAREHOUSE');
    navigate('/admin/products/add-product-refill-location', {
      state: {
        area: 'WAREHOUSE',
        mode,
        ...(locationCode ? { locationCode } : {}),
      },
    });
  };
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedRack, setSelectedRack] = useState('all');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const refresh = useCallback(async () => {
    try {
      const res = await adminLocationCodeAPI.getAll(canLink ? {} : { area: 'WAREHOUSE' });
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [canLink]);
  useEffect(() => {
    refresh();
    window.addEventListener('stock_locations_updated', refresh);
    return () => window.removeEventListener('stock_locations_updated', refresh);
  }, [refresh]);
  useEffect(() => {
    if (sessionStorage.getItem('stock_target_action') === 'create') {
      sessionStorage.removeItem('stock_target_action');
      sessionStorage.removeItem('stock_target_area');
      if (canCreate) setForm(blank());
    }
  }, [canCreate]);
  const save = async (event) => {
    event.preventDefault();
    if (!(form?.id ? canEdit : canCreate) || busy) return;
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(code)) {
      setError(tr('Use letters, numbers, hyphens or underscores for the code.', 'សូមប្រើអក្សរ លេខ និងសញ្ញា - ឬ _ សម្រាប់កូដ។'));
      return;
    }
    if (items.some(item => item.id !== form.id && String(item.code || item.fullCode).toUpperCase() === code)) {
      setError(tr('This location code already exists in another location.', 'កូដទីតាំងនេះមានរួចហើយ។'));
      return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      const payload = { ...form, code, fullCode: code, area: 'WAREHOUSE', locationType: 'WAREHOUSE', active: form.status === 'ACTIVE' };
      if (canLink) await saveLinkedLocation(payload, items, adminLocationCodeAPI, canArea);
      else {
        const original = items.find((item) => item.id === form.id);
        const links = (item) => toLocationArray(item?.linkedStockRoom || item?.stockRoomLocationCode);
        if (JSON.stringify(links(original)) !== JSON.stringify(links(payload)) || (links(original).length && original.code !== code)) {
          throw new Error('Changing links or renaming a linked code requires link and edit access to Stock Room.');
        }
        await (form.id ? adminLocationCodeAPI.update(form.id, payload) : adminLocationCodeAPI.create(payload));
      }
      setForm(null);
      setMessage(tr('Warehouse location saved.', 'បានរក្សាទុកទីតាំងឃ្លាំង។'));
      await refresh();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const remove = async (item) => {
    if (!canDelete || busy) return;
    if (!canLink && toLocationArray(item.linkedStockRoom || item.stockRoomLocationCode).length) { setError('Deleting a linked location requires link and edit access to Stock Room.'); return; }
    if (!window.confirm(tr(`Delete warehouse location ${item.code}?`, `លុបទីតាំងឃ្លាំង ${item.code}?`))) return;
    setBusy(true); setError(''); setMessage('');
    try { await adminLocationCodeAPI.delete(item.id); await refresh(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const warehouse = items.filter(item => locationArea(item) === 'WAREHOUSE');
  const rackOf = item => item.aisle || item.round || '';
  const racks = [...new Set(warehouse.map(rackOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const filtered = warehouse.filter(item => {
    const active = item.active !== false && item.status !== 'INACTIVE';
    return (statusFilter === 'all' || active === (statusFilter === 'active'))
      && (selectedRack === 'all' || rackOf(item) === selectedRack)
      && [item.code, item.zone, item.aisle, item.bay, item.shelf, item.remark].some(value => String(value || '').toLowerCase().includes(query.trim().toLowerCase()));
  }).sort((a, b) => `${rackOf(a)} ${a.code}`.localeCompare(`${rackOf(b)} ${b.code}`, undefined, { numeric: true }));
  const pagination = useListPagination(filtered, JSON.stringify([query, statusFilter, selectedRack]));
  const selectCls = `w-full rounded-lg border px-3 py-2 text-sm font-medium outline-none transition ${isDark ? 'border-slate-700/80 bg-slate-950/80 text-white' : 'border-slate-300 bg-white text-slate-800'} focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20`;
  const openCreate = () => { setError(''); setForm(blank()); };
  return (
    <SectionShell icon={locationIcon} color="#0ea5e9"
      title={{ en: 'Warehouse Location Codes', kh: 'កូដទីតាំងឃ្លាំង' }}
      subtitle={{ en: 'Warehouse ↔ Stock Room ↔ Main Store. Link warehouse codes to stock room locations.', kh: 'ឃ្លាំង ↔ ឃ្លាំងស្តុក ↔ ហាងសំខាន់។ ភ្ជាប់កូដឃ្លាំងទៅទីតាំងឃ្លាំងស្តុក។' }}
      actions={<Link to="/admin/products/location-codes"><GhostButton>← {tr('Location Codes', 'កូដទីតាំង')}</GhostButton></Link>}>
      {!form && error && <p role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-500">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-2 text-sm font-semibold text-green-600">{message}</p>}

      {canRefillOps && (
        <div className={`mb-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-2xl border p-2.5 shadow-sm ${isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-200 bg-white'}`}>
          <button
            type="button"
            onClick={() => openWarehouseWorkflow('REFILL')}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-black transition cursor-pointer ${
              isDark
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500 hover:text-white'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white'
            }`}
          >
            <span className="text-base">🔄</span>
            <span>{tr('1. Refill Inventory (+)', '១. បំពេញស្តុក (Refill)')}</span>
          </button>

          <button
            type="button"
            onClick={() => openWarehouseWorkflow('DEDUCT')}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-black transition cursor-pointer ${
              isDark
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-600 hover:text-white'
                : 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-600 hover:text-white'
            }`}
          >
            <span className="text-base">📤</span>
            <span>{tr('2. Deduct / Issue (-)', '២. កាត់ស្តុក / បញ្ចេញ (Deduct)')}</span>
          </button>

          <button
            type="button"
            onClick={() => openWarehouseWorkflow('ADD_PRODUCT')}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-black transition cursor-pointer ${
              isDark
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-600 hover:text-white'
                : 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-600 hover:text-white'
            }`}
          >
            <span className="text-base">🏷️</span>
            <span>{tr('3. Assign Product', '៣. កំណត់ផលិតផល (Assign)')}</span>
          </button>

          <button
            type="button"
            onClick={() => openWarehouseWorkflow('HISTORY')}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-black transition cursor-pointer ${
              isDark
                ? 'border-purple-500/40 bg-purple-500/15 text-purple-300 hover:bg-purple-600 hover:text-white'
                : 'border-purple-300 bg-purple-50 text-purple-800 hover:bg-purple-600 hover:text-white'
            }`}
          >
            <span className="text-base">📜</span>
            <span>{tr('4. Activity History', '៤. ប្រវត្តិប្រតិបត្តិការ')}</span>
          </button>
        </div>
      )}

      <section className={`overflow-hidden rounded-2xl border shadow-xl ${isDark ? 'border-slate-700/60 bg-slate-900/80 shadow-black/20' : 'border-slate-200 bg-white shadow-slate-200/50'}`}>
        <div className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5 ${isDark ? 'border-slate-700/60 bg-slate-800/40' : 'border-slate-200 bg-slate-50'}`}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/15 text-xl shadow-xs">🏭</span>
            <div>
              <h2 className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>{tr('Warehouse Locations', 'ទីតាំងឃ្លាំង')}</h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{tr('Warehouse zones, racks, shelves and storage positions.', 'តំបន់ ធ្នើ ជាន់ និងទីតាំងក្នុងឃ្លាំង។')}</p>
            </div>
          </div>
          {canCreate && <PrimaryButton onClick={openCreate}>＋ {tr('New Warehouse Location', 'បន្ថែមទីតាំងឃ្លាំង')}</PrimaryButton>}
        </div>
        <div className={`space-y-3 border-b p-3.5 ${isDark ? 'border-slate-700/60 bg-slate-900/40' : 'border-slate-200 bg-slate-50/50'}`}>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <svg className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></svg>
              <input className={`${selectCls} !pl-10`} aria-label={tr('Search warehouse locations', 'ស្វែងរកទីតាំងឃ្លាំង')} placeholder={tr('Search code, zone or rack…', 'ស្វែងរកកូដ តំបន់ ឬធ្នើ…')} value={query} onChange={e => setQuery(e.target.value)} />
            </div>
            <div className="w-full shrink-0 sm:w-[150px]"><select aria-label={tr('Filter by status', 'តម្រងស្ថានភាព')} className={selectCls} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="all">{tr('All Statuses', 'ស្ថានភាពទាំងអស់')}</option><option value="active">{tr('Active Only', 'សកម្ម')}</option><option value="inactive">{tr('Inactive Only', 'អសកម្ម')}</option></select></div>
            <span className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-xs font-bold text-sky-500 ${isDark ? 'border-slate-700/70 bg-slate-950/70' : 'border-slate-200 bg-white shadow-2xs'}`}><span className="h-2 w-2 rounded-full bg-sky-500" />{filtered.length} {tr('Locations', 'ទីតាំង')}</span>
            {(query || statusFilter !== 'all' || selectedRack !== 'all') && <button type="button" className="rounded-lg border border-rose-500/20 px-2.5 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/10" onClick={() => { setQuery(''); setStatusFilter('all'); setSelectedRack('all'); }}>↺ {tr('Reset', 'សម្អាត')}</button>}
          </div>
          {racks.length > 0 && <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className={`mr-1.5 text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{tr('Group by Rack:', 'ក្រុមធ្នើរ:')}</span>
            {['all', ...racks].map(rack => <button key={rack} type="button" onClick={() => setSelectedRack(rack)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${selectedRack === rack ? 'border-sky-500 bg-sky-500 font-bold text-white shadow-sm' : isDark ? 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-500' : 'border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300'}`}>{rack === 'all' ? tr('All Racks', 'ធ្នើរទាំងអស់') : `▤ ${rack}`} ({rack === 'all' ? warehouse.length : warehouse.filter(item => rackOf(item) === rack).length})</button>)}
          </div>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead><tr className={`border-b text-xs font-bold uppercase tracking-wide ${isDark ? 'border-slate-700/60 bg-slate-800/40 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
              <th className="w-12 px-3 py-3 text-center">#</th>
              {['Location Code', 'Linked Stock Room', 'Zone', 'Aisle / Rack', 'Bay', 'Shelf', 'Position', 'Status', 'Actions'].map((label, index) => <th className={`whitespace-nowrap px-4 py-3 ${index === 8 ? 'text-right' : ''}`} key={label}>{tr(label, ['កូដទីតាំង', 'ឃ្លាំងស្តុកភ្ជាប់', 'តំបន់', 'ជួរ / ធ្នើ', 'ប្លុក', 'ជាន់', 'ទីតាំង', 'ស្ថានភាព', 'សកម្មភាព'][index])}</th>)}
            </tr></thead>
            <tbody>{pagination.items.map((item, index) => <tr className={`location-row border-b transition last:border-0 ${isDark ? 'border-slate-800/60 hover:bg-slate-800/40' : 'border-slate-200 hover:bg-slate-50/80'}`} key={item.id}>
              <td className={`px-3 py-3 text-center font-mono text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{pagination.offset + index + 1}</td>
              <td className="whitespace-nowrap px-4 py-3"><span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2 py-1 font-mono font-bold text-sky-500">{item.code || '—'}</span></td>
              <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{toLocationArray(item.linkedStockRoom || item.stockRoomLocationCode).map(code => <span key={code} className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 font-mono text-xs text-amber-500">{code}</span>)}{!toLocationArray(item.linkedStockRoom || item.stockRoomLocationCode).length && '—'}</div></td>
              {[item.zone, rackOf(item), item.bay, item.shelf, item.position].map((value, index) => <td className="whitespace-nowrap px-4 py-3 font-mono text-xs" key={index}>{value || '—'}</td>)}
              <td className="px-4 py-3"><span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${item.active !== false && item.status !== 'INACTIVE' ? 'border-emerald-500/20 bg-emerald-500/15 text-emerald-500' : 'border-slate-500/20 bg-slate-500/15 text-slate-500'}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{item.active !== false && item.status !== 'INACTIVE' ? tr('Active', 'សកម្ម') : tr('Inactive', 'អសកម្ម')}</span></td>
              <td className="px-4 py-3">
                <div className="flex justify-end items-center gap-1.5 flex-wrap">
                  {canRefillOps && (
                    <>
                      <button
                        type="button"
                        onClick={() => openWarehouseWorkflow('REFILL', item.code)}
                        title={tr('Refill Inventory (+)', 'បំពេញស្តុក (+)')}
                        className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs font-bold text-emerald-500 hover:bg-emerald-500 hover:text-white transition cursor-pointer"
                      >
                        🔄 {tr('Refill', 'បំពេញ')}
                      </button>
                      <button
                        type="button"
                        onClick={() => openWarehouseWorkflow('DEDUCT', item.code)}
                        title={tr('Deduct / Issue (-)', 'កាត់ស្តុក (-)')}
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-xs font-bold text-rose-500 hover:bg-rose-500 hover:text-white transition cursor-pointer"
                      >
                        📤 {tr('Deduct', 'កាត់ស្តុក')}
                      </button>
                      <button
                        type="button"
                        onClick={() => openWarehouseWorkflow('ADD_PRODUCT', item.code)}
                        title={tr('Assign Product', 'កំណត់ផលិតផល')}
                        className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-xs font-bold text-sky-500 hover:bg-sky-500 hover:text-white transition cursor-pointer"
                      >
                        🏷️ {tr('Assign', 'ដាក់ទំនិញ')}
                      </button>
                    </>
                  )}
                  {(canEdit || canDelete) && (
                    <>
                      <GhostButton disabled={busy || !canEdit} onClick={() => { setError(''); setForm({ ...blank(), ...item }); }}>{tr('Edit', 'កែប្រែ')}</GhostButton>
                      <GhostButton disabled={busy || !canDelete} onClick={() => remove(item)}>{tr('Delete', 'លុប')}</GhostButton>
                    </>
                  )}
                </div>
              </td>
            </tr>)}</tbody>
          </table>
          {!filtered.length && <div className="px-4 py-14 text-center"><span className={`mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full ${isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>🏭</span><p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{loading ? tr('Loading…', 'កំពុងផ្ទុក…') : tr('No warehouse locations found.', 'រកមិនឃើញទីតាំងឃ្លាំង។')}</p></div>}
        </div>
        <div className={isDark ? 'border-t border-slate-700/60 text-slate-400' : 'border-t border-slate-200 text-slate-600'}><ListPagination pagination={pagination} isKh={kh} /></div>
      </section>
      <Modal open={!!form} onClose={() => !busy && setForm(null)} wide title={tr(form?.id ? 'Edit Warehouse Location' : 'Add Warehouse Location', 'ទីតាំងឃ្លាំង')}>
        {form && <form onSubmit={save} className="space-y-4">
          {error && <p role="alert" className="text-red-500">{error}</p>}
          <div className="flex flex-col gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div><span className="block text-[11px] font-bold uppercase tracking-wider text-sky-500">{tr('Location Code Preview', 'មើលកូដទីតាំង')}</span><p className="mt-1 break-all font-mono text-lg font-black text-sky-500">{form.code.trim().toUpperCase() || 'WH-01-A01-B01-S01-P01'}</p></div>
            <span className="self-start rounded-full border border-sky-500/30 bg-sky-500/15 px-3 py-1 text-xs font-bold text-sky-500">🏭 {tr('Warehouse', 'ឃ្លាំង')}</span>
          </div>
          <Field label={tr('Warehouse Location ID', 'កូដទីតាំងឃ្លាំង')} required>
            <TextInput aria-label={tr('Warehouse Location ID', 'កូដទីតាំងឃ្លាំង')} required maxLength={100} placeholder="WH-01-A01-B01-S01-P01" value={form.code} onChange={event => setForm({ ...form, code: event.target.value })} />
          </Field>
          <fieldset disabled={!canLink}><LocationLinkField items={items} targetArea="STOCK_ROOM" value={form.linkedStockRoom || form.stockRoomLocationCode} onChange={codes => setForm({ ...form, linkedStockRoom: codes.join(', '), stockRoomLocation: codes.join(', '), stockRoomLocationCode: codes.join(', ') })} /></fieldset>
          {!canLink && <p className="text-sm opacity-75">Link changes require access to both Warehouse and Stock Room.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              ['zone', 'Warehouse Zone', 'តំបន់ឃ្លាំង'],
              ['aisle', 'Aisle / Rack', 'ជួរ / ធ្នើ'], ['bay', 'Bay', 'ប្លុក'], ['shelf', 'Shelf / Level', 'ធ្នើ / ជាន់'],
              ['position', 'Position', 'ទីតាំង'], ['remark', 'Notes', 'កំណត់ចំណាំ'],
            ].map(([key, en, km]) => <Field key={key} label={tr(en, km)}><TextInput aria-label={tr(en, km)} required={key !== 'remark'} maxLength={key === 'code' ? 100 : key === 'remark' ? 255 : 50} placeholder={key === 'code' ? 'WH-01-A01-B01-S01-P01' : ''} value={form[key] || ''} onChange={e => setForm({ ...form, [key]: e.target.value })} /></Field>)}
            <Field label={tr('Status', 'ស្ថានភាព')}><SelectInput value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option value="ACTIVE">{tr('Active', 'សកម្ម')}</option><option value="INACTIVE">{tr('Inactive', 'អសកម្ម')}</option></SelectInput></Field>
          </div>
          <div className={`flex justify-end gap-2 border-t pt-4 ${isDark ? 'border-slate-700/60' : 'border-slate-200'}`}><GhostButton type="button" disabled={busy} onClick={() => setForm(null)}>{tr('Cancel', 'បោះបង់')}</GhostButton><PrimaryButton type="submit" disabled={busy}>{busy ? tr('Saving…', 'កំពុងរក្សាទុក…') : tr('Save', 'រក្សាទុក')}</PrimaryButton></div>
        </form>}
      </Modal>
    </SectionShell>
  );
}
