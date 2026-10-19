import { useAuth } from './auth';
import { useRoles } from './roles';
import { AREA_MODULES, canOpenStockRoute } from '../data/stockRoutePermissions';

export function useStockAccess() {
  const { user } = useAuth();
  const { getRolePermission } = useRoles();
  const permission = (module, feature) => getRolePermission(user?.role, module, feature);
  const areaPermission = (area, action) => {
    const module = AREA_MODULES[area];
    return module ? permission(module, `${module}_${action}`) : 'NO_ACCESS';
  };
  const canArea = (area, action) => action === 'view'
    ? ['READ', 'MODIFY'].includes(areaPermission(area, action))
    : areaPermission(area, action) === 'MODIFY';
  return {
    permission, canArea, canOpen: (path) => canOpenStockRoute(path, permission),
    canImportAll: Object.keys(AREA_MODULES).filter((a) => a !== 'WAREHOUSE').every((a) => canArea(a, 'import') && canArea(a, 'create') && canArea(a, 'edit') && canArea(a, 'link')) && permission('stock', 'stock_categories') === 'MODIFY',
  };
}
