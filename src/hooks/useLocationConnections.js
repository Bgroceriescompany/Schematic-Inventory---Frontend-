import { useEffect, useMemo, useRef, useState } from 'react';
import { adminLocationCodeAPI } from '../api/api';
import { resolveLocationConnections } from '../utils/locationConnections';

export function useLocationConnections(code, block, db) {
  const [locations, setLocations] = useState(null);
  const [loading, setLoading] = useState(true);
  const generation = useRef(0);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const request = ++generation.current;
      try {
        const result = await adminLocationCodeAPI.getAll();
        if (active && request === generation.current && Array.isArray(result.data)) setLocations(result.data);
      } finally {
        if (active && request === generation.current) setLoading(false);
      }
    };
    const update = () => { refresh().catch(() => {}); };
    update();
    window.addEventListener('stock_locations_updated', update);
    window.addEventListener('store_mapping_db_updated', update);
    return () => {
      active = false;
      window.removeEventListener('stock_locations_updated', update);
      window.removeEventListener('store_mapping_db_updated', update);
    };
  }, [code]);
  const connections = useMemo(() => resolveLocationConnections(code, block, db, locations), [code, block, db, locations]);
  return { ...connections, loading };
}
