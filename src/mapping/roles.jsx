import { createContext, useContext, useEffect, useState } from 'react';
import { canDeductStockLocation, canTransferStockAreas, TRANSFER_ROUTES } from '../utils/stockLocationAccess';
import { useLang } from './i18n';
import {
  PERMISSION_LEVELS,
  STORE_MODULES,
  createDefaultPermissions,
  normalizeModuleKey,
} from '../data/rolePrivilegesData';

export const DEFAULT_ROLES = [
  { id: 'ADMIN', name: 'Admin', icon: '🛡️', tone: 'red', isAdmin: true, isSystem: true,
    description: 'Full administration, users, role permissions and backup maintenance.', permissions: createDefaultPermissions('ADMIN') },
  { id: 'PURCHASE_SUPERVISOR', name: 'Purchase Supervisor', icon: '🛒', tone: 'purple', isAdmin: false, isSystem: true,
    description: 'Review product catalog, stock levels and operational reports. No user administration or stock changes by default.', permissions: createDefaultPermissions('PURCHASE_SUPERVISOR') },
  { id: 'ASSISTANT_STORE_MANAGER', name: 'Assistant Store Manager', icon: '🏪', tone: 'blue', isAdmin: false, isSystem: true,
    description: 'Manage daily store operations and replenishment. No user administration or system maintenance.', permissions: createDefaultPermissions('OPERATIONS') },
  {
    id: 'WAREHOUSE_STAFF', name: 'Warehouse', icon: '🏭', tone: 'cyan',
    isAdmin: false, isSystem: true,
    description: 'Deduct stock at Warehouse and Receive Stage only. Transfer Receiving Stage to Warehouse and Warehouse to Stock Room only.',
    permissions: createDefaultPermissions('WAREHOUSE_OPERATIONS'),
  },
  {
    id: 'STORE_MANAGER',
    name: 'Store Manager',
    icon: '👑',
    tone: 'amber',
    isAdmin: true,
    isSystem: true,
    description: 'Full store operations, user directory access, and retail layout administration.',
    permissions: createDefaultPermissions('ADMIN'),
  },
  {
    id: 'SHELF_STAFF',
    name: 'Shelf Staff',
    icon: '📦',
    tone: 'green',
    isAdmin: false,
    isSystem: true,
    description: 'Floor shelf mapping, stock replenishment, QR barcode scanning, and shelf tags.',
    permissions: createDefaultPermissions('SHELF_STAFF'),
  },
  {
    id: 'STOCK_CONTROLLER',
    name: 'Stock Controller',
    icon: '🚚',
    tone: 'blue',
    isAdmin: false,
    isSystem: true,
    description: 'Deduct stock at Receive Stage, Main Store and Stock Room only. Transfer Warehouse to Stock Room and Stock Room to Main Store.',
    permissions: createDefaultPermissions('OPERATIONS'),
  },
  {
    id: 'IT_DEV',
    name: 'IT',
    icon: '💻',
    tone: 'indigo',
    isAdmin: true,
    isSystem: true,
    description: 'Software development, system integrations, security, and technical admin.',
    permissions: createDefaultPermissions('ADMIN'),
  },
  {
    id: 'DESIGNER',
    name: 'Designer',
    icon: '🎨',
    tone: 'pink',
    isAdmin: false,
    isSystem: false,
    description: 'UI/UX design, visual floor plans, retail signage, and product branding.',
    permissions: (() => {
      const p = createDefaultPermissions('AUDITOR');
      p.modules.location = PERMISSION_LEVELS.MODIFY;
      p.modules.mapping = PERMISSION_LEVELS.MODIFY;
      p.modules.labels = PERMISSION_LEVELS.MODIFY;
      p.modules.users = PERMISSION_LEVELS.NO_ACCESS;
      const locMod = STORE_MODULES.find((m) => m.id === 'location');
      if (locMod) locMod.features.forEach((f) => (p.features[f.id] = PERMISSION_LEVELS.MODIFY));
      const mapMod = STORE_MODULES.find((m) => m.id === 'mapping');
      if (mapMod) mapMod.features.forEach((f) => (p.features[f.id] = PERMISSION_LEVELS.MODIFY));
      const lblMod = STORE_MODULES.find((m) => m.id === 'labels');
      if (lblMod) lblMod.features.forEach((f) => (p.features[f.id] = PERMISSION_LEVELS.MODIFY));
      const usrMod = STORE_MODULES.find((m) => m.id === 'users');
      if (usrMod) usrMod.features.forEach((f) => (p.features[f.id] = PERMISSION_LEVELS.NO_ACCESS));
      return p;
    })(),
  },
];

const ROLES_STORAGE_KEY = 'store_mapping_custom_roles';

function getStoredRoles() {
  try {
    const raw = localStorage.getItem(ROLES_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(ROLES_STORAGE_KEY, JSON.stringify(DEFAULT_ROLES));
      return DEFAULT_ROLES;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.some((r) => !r || typeof r.id !== 'string' || typeof r.name !== 'string')) {
      return DEFAULT_ROLES;
    }

    // Ensure all DEFAULT_ROLES exist and have permissions
    const existingIds = new Set(parsed.map((r) => r.id));
    let hasMerged = false;

    for (const def of DEFAULT_ROLES) {
      if (def.isSystem && !existingIds.has(def.id)) {
        parsed.push(def);
        hasMerged = true;
      }
    }

    // Rename only legacy default labels; keep customized permissions and names.
    for (const role of parsed) {
      const previousWarehouse = createDefaultPermissions('WAREHOUSE_OPERATIONS');
      previousWarehouse.features.stock_refill_mgmt = 'NO_ACCESS';
      if (role.id === 'WAREHOUSE_STAFF' && JSON.stringify(role.permissions) === JSON.stringify(previousWarehouse)) {
        role.permissions = createDefaultPermissions('WAREHOUSE_OPERATIONS');
        role.description = DEFAULT_ROLES.find(r => r.id === role.id).description;
        hasMerged = true;
      }
      if (role.id === 'STOCK_CONTROLLER' && ['Warehouse logistics, inventory intake, and stockroom-to-floor allocations.', 'Manage and deduct stock at outlet Main Store and Stock Room locations only. Warehouse stock changes are blocked.'].includes(role.description)) {
        role.description = DEFAULT_ROLES.find(r => r.id === role.id).description;
        hasMerged = true;
      }
      if (role.id === 'WAREHOUSE_STAFF' && JSON.stringify(role.permissions) === JSON.stringify(createDefaultPermissions('WAREHOUSE_ONLY'))) {
        role.permissions = createDefaultPermissions('WAREHOUSE_OPERATIONS');
        role.description = DEFAULT_ROLES.find(r => r.id === role.id).description;
        hasMerged = true;
      }
      if (role.id === 'IT_DEV' && role.name === 'IT Dev') { role.name = 'IT'; hasMerged = true; }
      if (role.id === 'WAREHOUSE_STAFF' && role.name === 'Warehouse Staff') { role.name = 'Warehouse'; hasMerged = true; }
    }
    // Ensure every role in parsed has a valid permissions object
    parsed.forEach((r) => {
      if (!r.permissions || !r.permissions.modules || !r.permissions.features) {
        if (r.isAdmin) {
          r.permissions = createDefaultPermissions('ADMIN');
        } else if (r.id === 'SHELF_STAFF') {
          r.permissions = createDefaultPermissions('SHELF_STAFF');
        } else if (r.id === 'STOCK_CONTROLLER') {
          r.permissions = createDefaultPermissions('OPERATIONS');
        } else {
          r.permissions = DEFAULT_ROLES.find(def => def.id === r.id)?.permissions || createDefaultPermissions('SHELF_STAFF');
        }
        hasMerged = true;
      }
    });

    for (const role of parsed) {
      for (const route of TRANSFER_ROUTES) {
        if (role.permissions.features[route.id] === undefined) {
          role.permissions.features[route.id] = canTransferStockAreas(role.id, route.from, route.to) ? 'MODIFY' : 'NO_ACCESS';
          hasMerged = true;
        }
      }
      for (const area of ['RECEIVING', 'STORE', 'STOCK_ROOM', 'WAREHOUSE']) {
        const key = `stock_deduct_${area.toLowerCase()}`;
        if (role.permissions.features[key] === undefined) {
          role.permissions.features[key] = canDeductStockLocation(role.id, area) ? 'MODIFY' : 'NO_ACCESS';
          hasMerged = true;
        }
      }
      if (['STOCK_CONTROLLER', 'WAREHOUSE_STAFF'].includes(role.id) && role.description?.startsWith(role.id === 'STOCK_CONTROLLER' ? 'Deduct stock at Main Store' : 'Manage Warehouse stock.')) {
        role.description = DEFAULT_ROLES.find(r => r.id === role.id).description;
        hasMerged = true;
      }
    }
    // Make legacy label grants explicit so the new area controls match effective access.
    for (const role of parsed) {
      const permissions = role.permissions;
      const legacy = permissions.features.labels_print ?? permissions.modules.labels ?? 'NO_ACCESS';
      for (const key of ['labels_area_store', 'labels_area_stock_room', 'labels_area_warehouse']) {
        if (permissions.features[key] === undefined) {
          permissions.features[key] = legacy;
          hasMerged = true;
        }
      }
    }

    if (hasMerged) {
      localStorage.setItem(ROLES_STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return DEFAULT_ROLES;
  }
}

function saveStoredRoles(roles) {
  localStorage.setItem(ROLES_STORAGE_KEY, JSON.stringify(roles));
  // Dispatch custom event for cross-component sync
  window.dispatchEvent(new CustomEvent('roles-updated', { detail: roles }));
}

const RolesContext = createContext(null);

export function RolesProvider({ children }) {
  const [roles, setRoles] = useState(() => getStoredRoles());

  useEffect(() => {
    const handleSync = () => {
      setRoles(getStoredRoles());
    };
    window.addEventListener('roles-updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('roles-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const getRole = (id) => {
    if (!id) return null;
    if (typeof id === 'object' && id.id) return id;
    const normalized = (String(id) || '').trim().toUpperCase();
    return roles.find((r) => r.id.toUpperCase() === normalized) || null;
  };

  const isRoleAdmin = (id) => {
    const role = getRole(id);
    if (role) return !!role.isAdmin;
    const normalized = (String(id) || '').trim().toUpperCase();
    return (
      normalized === 'STORE_MANAGER' ||
      normalized === 'IT_DEV' ||
      normalized === 'ADMIN' ||
      normalized === 'ADMINISTRATOR' ||
      normalized === 'SUPERADMIN'
    );
  };

  const formatRole = (id) => {
    const found = getRole(id);
    if (found) {
      return {
        id: found.id,
        name: found.name,
        icon: found.icon || '👤',
        tone: found.tone || 'slate',
        isAdmin: !!found.isAdmin,
        isSystem: !!found.isSystem,
        description: found.description,
        permissions: found.permissions || createDefaultPermissions(found.isAdmin ? 'ADMIN' : 'SHELF_STAFF'),
      };
    }
    // Fallback for custom or unrecognized role string
    const normalized = (String(id) || '').trim();
    const words = normalized
      .split(/[_-\s]+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');

    const isAdmin = isRoleAdmin(normalized);
    return {
      id: normalized.toUpperCase(),
      name: words || 'Custom Role',
      icon: isAdmin ? '👑' : '👤',
      tone: isAdmin ? 'amber' : 'slate',
      isAdmin,
      isSystem: false,
      permissions: createDefaultPermissions(isAdmin ? 'ADMIN' : 'SHELF_STAFF'),
    };
  };

  /**
   * Resolve specific permission for a role (roleId or role object), moduleId, and optional featureId.
   * Returns: 'NO_ACCESS' | 'READ' | 'MODIFY'
   */
  const getRolePermission = (roleOrId, moduleId, featureId = null) => {
    const role = typeof roleOrId === 'object' && roleOrId ? roleOrId : getRole(roleOrId);

    // Stock movement restrictions apply even when the role retains administrator access.
    if (featureId?.startsWith('stock_transfer_') || featureId?.startsWith('stock_deduct_')) {
      return role?.permissions?.features?.[featureId] || PERMISSION_LEVELS.NO_ACCESS;
    }
    // If role is superadmin or has isAdmin flag
    if (role && role.isAdmin) {
      return PERMISSION_LEVELS.MODIFY;
    }

    if (!role) {
      const norm = (String(roleOrId) || '').trim().toUpperCase();
      if (isRoleAdmin(norm)) return PERMISSION_LEVELS.MODIFY;
      return PERMISSION_LEVELS.NO_ACCESS;
    }

    const perms = role.permissions || {};
    const modules = perms.modules || {};
    const features = perms.features || {};

    const normMod = normalizeModuleKey(moduleId);

    // 1. If featureId is requested
    if (featureId) {
      if (features[featureId] !== undefined) {
        return features[featureId];
      }
      // Fallback to module level if feature is not explicitly declared
      if (modules[normMod] !== undefined) {
        return modules[normMod];
      }
      return PERMISSION_LEVELS.NO_ACCESS;
    }

    // 2. Module level requested
    if (modules[normMod] !== undefined) {
      return modules[normMod];
    }

    // 3. Derive module permission from its features if module key missing
    const modDef = STORE_MODULES.find((m) => m.id === normMod);
    if (modDef && modDef.features) {
      const childLevels = modDef.features
        .map((f) => features[f.id])
        .filter(Boolean);
      if (childLevels.includes(PERMISSION_LEVELS.MODIFY)) return PERMISSION_LEVELS.MODIFY;
      if (childLevels.includes(PERMISSION_LEVELS.READ)) return PERMISSION_LEVELS.READ;
    }

    return PERMISSION_LEVELS.NO_ACCESS;
  };

  /**
   * Check if role can access (READ or MODIFY) a given module
   */
  const canAccessModule = (roleOrId, moduleId) => {
    return getRolePermission(roleOrId, moduleId) !== PERMISSION_LEVELS.NO_ACCESS;
  };

  /**
   * Check if role has MODIFY permission for a given module
   */
  const canModifyModule = (roleOrId, moduleId) => {
    return getRolePermission(roleOrId, moduleId) === PERMISSION_LEVELS.MODIFY;
  };

  /**
   * Check if role can access (READ or MODIFY) a specific feature
   */
  const canAccessFeature = (roleOrId, featureId, moduleId = null) => {
    return getRolePermission(roleOrId, moduleId, featureId) !== PERMISSION_LEVELS.NO_ACCESS;
  };

  /**
   * Check if role has MODIFY permission for a specific feature
   */
  const canModifyFeature = (roleOrId, featureId, moduleId = null) => {
    return getRolePermission(roleOrId, moduleId, featureId) === PERMISSION_LEVELS.MODIFY;
  };

  /**
   * Return entire permissions map for a role
   */
  const getEffectivePermissions = (roleOrId) => {
    const role = typeof roleOrId === 'object' && roleOrId ? roleOrId : getRole(roleOrId);
    if (role && role.isAdmin) {
      const effective = createDefaultPermissions('ADMIN');
      for (const [key, value] of Object.entries(role.permissions?.features || {})) {
        if (key.startsWith('stock_transfer_') || key.startsWith('stock_deduct_')) effective.features[key] = value;
      }
      return effective;
    }
    if (role && role.permissions) {
      return role.permissions;
    }
    const isAdmin = isRoleAdmin(roleOrId);
    return createDefaultPermissions(isAdmin ? 'ADMIN' : 'SHELF_STAFF');
  };

  const createRole = (data) => {
    const trimmedName = data.name.trim();
    if (!trimmedName) {
      return { success: false, error: 'Role name cannot be empty' };
    }

    // Generate clean ID from name or custom ID
    const rawId = data.id && data.id.trim() ? data.id : trimmedName;
    const cleanId = rawId
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!cleanId) {
      return { success: false, error: 'Invalid role identifier code' };
    }

    if (roles.some((r) => r.id.toUpperCase() === cleanId)) {
      return { success: false, error: `Role with identifier "${cleanId}" already exists` };
    }
    if (roles.some((r) => r.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
      return { success: false, error: 'A role with this name already exists' };
    }

    // Initialize or adopt permissions
    const permissions =
      data.permissions ||
      createDefaultPermissions(data.isAdmin ? 'ADMIN' : 'SHELF_STAFF');

    const newRole = {
      id: cleanId,
      name: trimmedName,
      icon: data.icon?.trim() || '👤',
      tone: data.tone || 'indigo',
      isAdmin: !!data.isAdmin,
      isSystem: false,
      description: data.description?.trim() || '',
      permissions,
      createdAt: new Date().toISOString(),
    };

    const nextList = [...roles, newRole];
    try { saveStoredRoles(nextList); } catch {
      return { success: false, error: 'Unable to save roles. Check browser storage and try again.' };
    }
    setRoles(nextList);

    return { success: true, role: newRole };
  };

  const updateRole = (id, data) => {
    const cleanId = id.trim().toUpperCase();
    const targetIdx = roles.findIndex((r) => r.id.toUpperCase() === cleanId);
    if (targetIdx === -1) {
      return { success: false, error: 'Role not found' };
    }

    const existing = roles[targetIdx];
    const nextName = data.name !== undefined ? data.name.trim() : existing.name;
    if (!nextName) return { success: false, error: 'Role name cannot be empty' };
    if (roles.some((r) => r.id !== existing.id && r.name.trim().toLowerCase() === nextName.toLowerCase())) {
      return { success: false, error: 'A role with this name already exists' };
    }
    if (existing.isAdmin && data.isAdmin === false && !roles.some((r) => r.id !== existing.id && r.isAdmin)) {
      return { success: false, error: 'Keep at least one administrator role' };
    }

    let permissions = existing.permissions;
    if (data.permissions !== undefined) {
      permissions = data.permissions;
    } else if (data.isAdmin && !existing.isAdmin) {
      permissions = createDefaultPermissions('ADMIN');
    }

    const updated = {
      ...existing,
      name: data.name !== undefined ? data.name.trim() : existing.name,
      icon: data.icon !== undefined ? data.icon.trim() : existing.icon,
      tone: data.tone !== undefined ? data.tone : existing.tone,
      isAdmin: data.isAdmin !== undefined ? data.isAdmin : existing.isAdmin,
      description: data.description !== undefined ? data.description.trim() : existing.description,
      permissions,
      updatedAt: new Date().toISOString(),
    };

    const nextList = [...roles];
    nextList[targetIdx] = updated;
    try { saveStoredRoles(nextList); } catch {
      return { success: false, error: 'Unable to save roles. Check browser storage and try again.' };
    }
    setRoles(nextList);

    return { success: true, role: updated };
  };

  const deleteRole = (id, currentUsers = []) => {
    const cleanId = id.trim().toUpperCase();
    const target = roles.find((r) => r.id.toUpperCase() === cleanId);
    if (!target) {
      return { success: false, error: 'Role not found' };
    }

    if (target.isSystem) {
      return { success: false, error: 'Cannot delete built-in system role' };
    }
    if (target.isAdmin && !roles.some((r) => r.id !== target.id && r.isAdmin)) {
      return { success: false, error: 'Keep at least one administrator role' };
    }

    // Safety check: is any user currently assigned this role?
    const inUseCount = currentUsers.filter(
      (u) => String(u.role || '').trim().toUpperCase() === cleanId
    ).length;
    if (inUseCount > 0) {
      return {
        success: false,
        error: `Cannot delete role "${target.name}" because ${inUseCount} user(s) are currently assigned to it. Please reassign those users first.`,
      };
    }

    const nextList = roles.filter((r) => r.id.toUpperCase() !== cleanId);
    try { saveStoredRoles(nextList); } catch {
      return { success: false, error: 'Unable to save roles. Check browser storage and try again.' };
    }
    setRoles(nextList);

    return { success: true };
  };

  const resetToDefaults = () => {
    setRoles(DEFAULT_ROLES);
    saveStoredRoles(DEFAULT_ROLES);
  };

  return (
    <RolesContext.Provider
      value={{
        roles,
        getRole,
        formatRole,
        isRoleAdmin,
        getRolePermission,
        canAccessModule,
        canModifyModule,
        canAccessFeature,
        canModifyFeature,
        getEffectivePermissions,
        createRole,
        updateRole,
        deleteRole,
        resetToDefaults,
      }}
    >
      {children}
    </RolesContext.Provider>
  );
}

export function useRoles() {
  const ctx = useContext(RolesContext);
  if (!ctx) {
    throw new Error('useRoles must be used within a RolesProvider');
  }
  return ctx;
}

/**
 * Reusable Role Badge component
 */
export function RoleBadge({
  roleId,
  showIcon = true,
  className = '',
  size = 'md',
  showAdminBadge = false,
}) {
  const { formatRole } = useRoles();
  const { t } = useLang();
  const meta = formatRole(roleId);
  const roleKey = `role.${meta.id}`;
  const translatedName = t(roleKey);
  const localizedName = translatedName && translatedName !== roleKey ? translatedName : meta.name;

  return (
    <span
      className={`role-chip role-tone-${meta.tone} size-${size} ${className}`}
      data-role={meta.id}
      data-tone={meta.tone}
      title={meta.description || localizedName}
    >
      {showIcon && <span className="role-icon">{meta.icon}</span>}
      <span className="role-name">{localizedName}</span>
      {showAdminBadge && meta.isAdmin && (
        <span className="role-admin-flag" title="Administrator access">
          👑
        </span>
      )}
    </span>
  );
}
