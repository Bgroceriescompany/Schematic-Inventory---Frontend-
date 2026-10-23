import { useState } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { locationArea } from '../../utils/locationArea';
import { toLocationArray } from '../../utils/planogramData';
import { TextInput } from './stockUI';

export default function LocationLinkField({ items, targetArea, value, onChange }) {
  const { isDark } = useTheme();
  const { lang } = useLanguage();
  const kh = lang === 'kh' || lang === 'km';
  const [search, setSearch] = useState('');
  const selected = toLocationArray(value);
  const name = targetArea === 'WAREHOUSE' ? (kh ? 'ទីតាំងឃ្លាំង' : 'Warehouse Locations') : (kh ? 'ទីតាំងឃ្លាំងស្តុក' : 'Stock Room Locations');
  const available = items.filter(item => locationArea(item) === targetArea);
  const matches = available.filter(item => [item.code, item.fullCode, item.zone, item.aisle].some(value => String(value || '').toLowerCase().includes(search.toLowerCase())));
  return <fieldset className="min-w-0 space-y-1.5">
    <legend className={`text-xs font-bold uppercase tracking-wide ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{`${kh ? 'ភ្ជាប់ទៅ' : 'Linked'} ${name} (${selected.length})`}</legend>
    <div className={`space-y-2 rounded-xl border p-3 ${isDark ? 'border-slate-700/60 bg-slate-950/40' : 'border-slate-200 bg-slate-50'}`}>
      <div className="flex flex-wrap gap-2">{selected.map(code => <button key={code} type="button" onClick={() => onChange(selected.filter(item => item !== code))} className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1 font-mono text-xs font-bold text-sky-500" aria-label={`${kh ? 'ដកចេញ' : 'Unlink'} ${code}`}>{code} ×</button>)}</div>
      <TextInput aria-label={`${kh ? 'ស្វែងរក' : 'Search'} ${name}`} value={search} onChange={event => setSearch(event.target.value)} placeholder={kh ? 'ស្វែងរកកូដទីតាំង…' : 'Search location code…'} />
      <div className="max-h-40 overflow-y-auto space-y-1">
        {matches.map(item => {
          const code = item.code || item.fullCode;
          return <label key={item.id || code} className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
            <input type="checkbox" checked={selected.includes(code)} onChange={event => onChange(event.target.checked ? [...selected, code] : selected.filter(value => value !== code))} />
            <span className="font-mono font-semibold">{code}</span>
          </label>;
        })}
        {!matches.length && <p className="p-2 text-xs text-slate-500">{available.length ? (kh ? 'រកមិនឃើញទីតាំង។' : 'No matching locations.') : (kh ? 'សូមបង្កើតកូដទីតាំងជាមុនសិន។' : `Create ${name.toLowerCase()} first to link them here.`)}</p>}
      </div>
      <p className="text-xs text-slate-500">{kh ? 'ការភ្ជាប់ត្រូវបានរក្សាទុកទាំងសងខាង។' : 'Select one or more locations. Saving updates the links on both sides.'}</p>
    </div>
  </fieldset>;
}
