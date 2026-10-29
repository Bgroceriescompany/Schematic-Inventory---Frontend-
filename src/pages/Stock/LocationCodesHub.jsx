import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useStockAccess } from '../../mapping/useStockAccess';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { adminLocationCodeAPI } from '../../api/api';
import { SectionShell, PrimaryButton } from './stockUI';
import ImportPlanogramModal from './ImportPlanogramModal';
import SafeLocationImportModal from './SafeLocationImportModal';
import locationIcon from '../../assets/icon/3dicons-location-dynamic-color.png';

const AREAS = [
  ['STORE', 'main-store', '🏪', 'Main Store Locations', 'ទីតាំងហាងសំខាន់', 'Store floor shelves and customer-facing display locations.'],
  ['STOCK_ROOM', 'stock-room', '📦', 'Stock Room Locations', 'ទីតាំងឃ្លាំងស្តុក', 'Back-of-store reserve racks and replenishment positions.'],
  ['WAREHOUSE', 'warehouse', '🏭', 'Warehouse Locations', 'ទីតាំងឃ្លាំង', 'Separate warehouse zones, racks, shelves and storage codes.'],
];
export default function LocationCodesHub() {
  const { canArea, canImportAll } = useStockAccess();
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const kh = lang === 'kh' || lang === 'km';
  const [counts, setCounts] = useState({});
  const [importKind, setImportKind] = useState(null);
  const allowed = AREAS.filter(([area]) => canArea(area, 'view'));
  const areaKey = allowed.map(([area]) => area).join(',');
  useEffect(() => {
    let live = true;
    const refresh = async () => {
      const values = await Promise.all(areaKey.split(',').filter(Boolean).map(async (area) => {
        try { const res = await adminLocationCodeAPI.getAll({ area }); return [area, res.data.length]; }
        catch { return [area, null]; }
      }));
      if (live) setCounts(Object.fromEntries(values));
    };
    refresh();
    window.addEventListener('stock_locations_updated', refresh);
    return () => { live = false; window.removeEventListener('stock_locations_updated', refresh); };
  }, [areaKey]);
  return <SectionShell icon={locationIcon} color="var(--primary)" title={{ en: 'Location Codes', kh: 'កូដទីតាំង' }} subtitle={{ en: 'Manage each physical area independently. Only areas assigned to your role are shown.', kh: 'គ្រប់គ្រងតំបន់នីមួយៗតាមសិទ្ធិតួនាទីរបស់អ្នក។' }}>
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      {allowed.map(([area, path, icon, title, khTitle, description]) => <section key={area} className={isDark ? 'rounded-2xl border border-slate-700 bg-slate-900 p-6' : 'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm'}>
        <span className="text-4xl">{icon}</span><h2 className="my-3 text-xl font-bold">{kh ? khTitle : title}</h2>
        <p className="mb-4 text-sm opacity-75">{description}</p><p className="mb-4 text-2xl font-bold">{counts[area] ?? '—'} <small className="text-sm font-normal">locations</small></p>
        <p className="mb-4 text-xs">{canArea(area, 'create') || canArea(area, 'edit') ? 'Manage permitted actions' : 'View only'}</p>
        <Link className="btn primary" to={'/admin/products/location-codes/' + path}>{kh ? 'បើកម៉ូឌុល' : 'Open locations'}</Link>
      </section>)}
    </div>
    {!allowed.length && <p role="alert">No location areas are assigned to your role.</p>}
    {canImportAll && <div className="mt-6 flex flex-wrap gap-3"><PrimaryButton onClick={() => setImportKind('planogram')}>Import Planogram Excel</PrimaryButton><PrimaryButton onClick={() => setImportKind('safe')}>Safe Import</PrimaryButton>
      <ImportPlanogramModal open={importKind === 'planogram'} onClose={() => setImportKind(null)} />
      <SafeLocationImportModal isOpen={importKind === 'safe'} onClose={() => setImportKind(null)} />
    </div>}
  </SectionShell>;
}
export { LocationCodesHub };
