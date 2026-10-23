import { ROLE_PRIVILEGES_DATA } from '../data/rolePrivilegesData.js'

/**
 * Utility to determine whether a user or role has administrative / staff portal access.
 *
 * Any account with an assigned operational or administrative role
 * is authorized to access the Admin Dashboard (/admin).
 *
 * Only pure unauthenticated guests or public unprivileged retail customers
 * (e.g., 'CUSTOMER', 'CLIENT', 'GUEST') are restricted to the public shop.
 */
export const isStaffOrAdminRole = (userOrRole) => {
  let target = userOrRole
  if (!target && typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('user')
      if (stored) {
        target = JSON.parse(stored)
      }
    } catch {}
  }
  if (!target) return false

  let rawRole = ''
  if (typeof target === 'string') {
    rawRole = target
  } else if (typeof target === 'object') {
    if (typeof target.role === 'string') {
      rawRole = target.role
    } else if (target.user && typeof target.user.role === 'string') {
      rawRole = target.user.role
    } else if (target.data?.user && typeof target.data.user.role === 'string') {
      rawRole = target.data.user.role
    } else if (Array.isArray(target.roles) && target.roles.length > 0) {
      const first = target.roles[0]
      rawRole = typeof first === 'string' ? first : first.name || first.role || ''
    } else if (typeof target.roleName === 'string') {
      rawRole = target.roleName
    }
  }

  // Fallback to localStorage if user object in state is incomplete
  if (!rawRole && typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('user')
      if (stored) {
        const parsed = JSON.parse(stored)
        rawRole =
          parsed?.role ||
          parsed?.user?.role ||
          parsed?.roleName ||
          (Array.isArray(parsed?.roles) ? parsed.roles[0]?.name || parsed.roles[0] : '') ||
          ''
      }
    } catch {}
  }

  if (!rawRole) return false

  const normalized = String(rawRole).trim().toUpperCase().replace(/^ROLE_/, '')
  if (!normalized) return false

  // Pure public retail customer roles that shop online and don't manage the store
  const EXCLUDED_ROLES = ['CUSTOMER', 'CLIENT', 'GUEST']
  if (EXCLUDED_ROLES.includes(normalized)) {
    return false
  }

  return true
}

/**
 * Extract normalized role name/code string from user object or string
 */
export const getUserRole = (userOrRole) => {
  let target = userOrRole
  if (!target && typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('user')
      if (stored) target = JSON.parse(stored)
    } catch {}
  }
  if (!target) return ''
  if (typeof target === 'string') return target.trim()

  let raw = ''
  if (typeof target.role === 'string') {
    raw = target.role
  } else if (typeof target.code === 'string') {
    raw = target.code
  } else if (typeof target.roleCode === 'string') {
    raw = target.roleCode
  } else if (typeof target.roleName === 'string') {
    raw = target.roleName
  } else if (typeof target.name === 'string' && (target.privileges || target.privilegesJson)) {
    raw = target.name
  } else if (target.user && typeof target.user.role === 'string') {
    raw = target.user.role
  } else if (target.data?.user && typeof target.data.user.role === 'string') {
    raw = target.data.user.role
  } else if (Array.isArray(target.roles) && target.roles.length > 0) {
    const f = target.roles[0]
    raw = typeof f === 'string' ? f : f.name || f.role || f.code || ''
  }

  if (!raw && typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('user')
      if (stored) {
        const parsed = JSON.parse(stored)
        raw = parsed?.role || parsed?.user?.role || parsed?.roleName || ''
      }
    } catch {}
  }

  return raw ? raw.trim() : ''
}

/**
 * Check if the user/role has super administrative / full-system access.
 */
export const isFullAccessAdmin = (userOrRole) => {
  const role = getUserRole(userOrRole).toUpperCase().replace(/^ROLE_/, '')
  return (
    role === 'ADMIN' ||
    role === 'SUPERADMIN' ||
    role === 'SUPER_ADMIN' ||
    role === 'SUPER ADMINISTRATOR' ||
    role === 'ROL-001'
  )
}

/**
 * Get display badge styling, icon, and formatted title for any role
 */
export const getRoleDisplayDetails = (userOrRole) => {
  const rawRole = getUserRole(userOrRole)
  const norm = rawRole.toUpperCase().replace(/^ROLE_/, '')

  if (!norm) {
    return {
      title: 'Staff Member',
      icon: '👤',
      badgeClass: 'bg-slate-500/10 text-slate-400 border-slate-700/50',
    }
  }

  if (isFullAccessAdmin(userOrRole)) {
    return {
      title: rawRole || 'Super Administrator',
      icon: '🛡️',
      badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40 shadow-purple-500/10',
    }
  }

  if (norm.includes('STORE') || norm.includes('MANAGER') || norm === 'ROL-002') {
    return {
      title: rawRole || 'Store Manager',
      icon: '🏪',
      badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/40 shadow-blue-500/10',
    }
  }

  if (norm.includes('CASHIER') || norm === 'ROL-003') {
    return {
      title: rawRole || 'Cashier',
      icon: '💵',
      badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-emerald-500/10',
    }
  }

  if (norm.includes('AUDITOR') || norm.includes('INVENTORY') || norm === 'ROL-004') {
    return {
      title: rawRole || 'Inventory Auditor',
      icon: '📦',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-amber-500/10',
    }
  }

  if (norm.includes('PURCHAS') || norm === 'ROL-005') {
    return {
      title: rawRole || 'Purchasing Officer',
      icon: '🚚',
      badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 shadow-indigo-500/10',
    }
  }

  if (norm.includes('SALE')) {
    return {
      title: rawRole || 'Sales Representative',
      icon: '💼',
      badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-cyan-500/10',
    }
  }

  return {
    title: rawRole,
    icon: '🔑',
    badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-500/40 shadow-teal-500/10',
  }
}

/**
 * The 14 Standard Business Modules in the System
 */
export const RBAC_MODULES = [
  'Dashboard',
  'Stocks',
  'Sale Dashboard',
  'Order management System',
  'Consignment',
  'Sale Payment',
  'Purchase Management',
  'Freight Management',
  'Payable Management',
  'Cash Book',
  'Employee',
  'Report',
  'Setting',
  'Integration',
]

/**
 * Standardize module names across legacy aliases and current convention
 */
export const normalizeModuleName = (mod) => {
  if (!mod || typeof mod !== 'string') return ''
  const trimmed = mod.trim()
  const lower = trimmed.toLowerCase()

  if (lower === 'stocks' || lower === 'stock') return 'Stocks'
  if (lower === 'sale dashboard' || lower === 'sale' || lower === 'sales') return 'Sale Dashboard'
  if (
    lower === 'order management system' ||
    lower === 'order management' ||
    lower === 'sale order' ||
    lower === 'sale orders'
  )
    return 'Order management System'
  if (lower === 'consignment' || lower === 'consignments') return 'Consignment'
  if (lower === 'sale payment' || lower === 'sales payment') return 'Sale Payment'
  if (lower === 'purchase management' || lower === 'purchase' || lower === 'purchases')
    return 'Purchase Management'
  if (lower === 'freight management' || lower === 'freight') return 'Freight Management'
  if (lower === 'payable management' || lower === 'payable' || lower === 'payables')
    return 'Payable Management'
  if (lower === 'cash book' || lower === 'cashbook') return 'Cash Book'
  if (lower === 'employee' || lower === 'employees') return 'Employee'
  if (lower === 'report' || lower === 'reports') return 'Report'
  if (lower === 'setting' || lower === 'settings') return 'Setting'
  if (lower === 'integration' || lower === 'integrations') return 'Integration'
  if (lower === 'dashboard' || lower === 'base menu') return 'Dashboard'

  return trimmed
}

/**
 * Built-in default role permission matrices (for default seed roles when unconfigured)
 */
export const DEFAULT_ROLE_PERMISSIONS = {
  // 1. Super Administrator (Full access everywhere)
  SUPERADMIN: {
    Dashboard: 'MODIFY',
    Stocks: 'MODIFY',
    'Sale Dashboard': 'MODIFY',
    'Order management System': 'MODIFY',
    Consignment: 'MODIFY',
    'Sale Payment': 'MODIFY',
    'Purchase Management': 'MODIFY',
    'Freight Management': 'MODIFY',
    'Payable Management': 'MODIFY',
    'Cash Book': 'MODIFY',
    Employee: 'MODIFY',
    Report: 'MODIFY',
    Setting: 'MODIFY',
    Integration: 'MODIFY',
  },

  // 2. Store Manager
  STORE_MANAGER: {
    Dashboard: 'READ',
    Stocks: 'MODIFY',
    'Sale Dashboard': 'MODIFY',
    'Order management System': 'MODIFY',
    Consignment: 'MODIFY',
    'Sale Payment': 'READ',
    'Purchase Management': 'READ',
    'Freight Management': 'READ',
    'Payable Management': 'NO_ACCESS',
    'Cash Book': 'READ',
    Employee: 'READ',
    Report: 'READ',
    Setting: 'READ',
    Integration: 'NO_ACCESS',
  },

  // 3. Cashier
  CASHIER: {
    Dashboard: 'READ',
    Stocks: 'READ',
    'Sale Dashboard': 'MODIFY',
    'Order management System': 'READ',
    Consignment: 'NO_ACCESS',
    'Sale Payment': 'MODIFY',
    'Purchase Management': 'NO_ACCESS',
    'Freight Management': 'NO_ACCESS',
    'Payable Management': 'NO_ACCESS',
    'Cash Book': 'MODIFY',
    Employee: 'NO_ACCESS',
    Report: 'READ',
    Setting: 'NO_ACCESS',
    Integration: 'NO_ACCESS',
  },

  // 4. Inventory Auditor
  INVENTORY_AUDITOR: {
    Dashboard: 'READ',
    Stocks: 'MODIFY',
    'Sale Dashboard': 'NO_ACCESS',
    'Order management System': 'READ',
    Consignment: 'READ',
    'Sale Payment': 'NO_ACCESS',
    'Purchase Management': 'MODIFY',
    'Freight Management': 'READ',
    'Payable Management': 'NO_ACCESS',
    'Cash Book': 'NO_ACCESS',
    Employee: 'NO_ACCESS',
    Report: 'READ',
    Setting: 'NO_ACCESS',
    Integration: 'NO_ACCESS',
  },

  // 5. Purchasing Officer
  PURCHASING_OFFICER: {
    Dashboard: 'READ',
    Stocks: 'READ',
    'Sale Dashboard': 'NO_ACCESS',
    'Order management System': 'NO_ACCESS',
    Consignment: 'NO_ACCESS',
    'Sale Payment': 'NO_ACCESS',
    'Purchase Management': 'MODIFY',
    'Freight Management': 'MODIFY',
    'Payable Management': 'MODIFY',
    'Cash Book': 'READ',
    Employee: 'NO_ACCESS',
    Report: 'READ',
    Setting: 'NO_ACCESS',
    Integration: 'NO_ACCESS',
  },

  // 6. Sales Representative
  SALES: {
    Dashboard: 'READ',
    Stocks: 'READ',
    'Sale Dashboard': 'MODIFY',
    'Order management System': 'MODIFY',
    Consignment: 'MODIFY',
    'Sale Payment': 'READ',
    'Purchase Management': 'NO_ACCESS',
    'Freight Management': 'NO_ACCESS',
    'Payable Management': 'NO_ACCESS',
    'Cash Book': 'NO_ACCESS',
    Employee: 'NO_ACCESS',
    Report: 'READ',
    Setting: 'NO_ACCESS',
    Integration: 'NO_ACCESS',
  },
}

/**
 * Resolve effective permissions at BOTH Module and Function ("faction") levels.
 *
 * Guarantees:
 * 1. If a role is configured with only Stocks MODIFY (and all other modules NO_ACCESS),
 *    the returned module permissions for Dashboard, Sale Dashboard, Settings, etc.,
 *    will strictly remain NO_ACCESS!
 * 2. Every single function/action defined in ROLE_PRIVILEGES_DATA is evaluated.
 * 3. Module access is derived from function permissions:
 *    A module is only accessible if at least one function in it is READ or MODIFY.
 */
export const resolveDetailedPermissions = (user, rolesList = []) => {
  // Ensure rolesList is available from parameter or local cache
  let allRoles = Array.isArray(rolesList) && rolesList.length > 0 ? rolesList : []
  if (allRoles.length === 0 && typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem('rolesList')
      if (cached) allRoles = JSON.parse(cached)
    } catch {}
  }

  // 1. Full-Access Super Administrator
  if (isFullAccessAdmin(user)) {
    const fullModules = {}
    RBAC_MODULES.forEach((m) => {
      fullModules[m] = 'MODIFY'
      // Legacy aliases
      if (m === 'Stocks') fullModules['Stock'] = 'MODIFY'
      if (m === 'Sale Dashboard') fullModules['Sale'] = 'MODIFY'
      if (m === 'Order management System') fullModules['Sale Order'] = 'MODIFY'
      if (m === 'Setting') fullModules['Settings'] = 'MODIFY'
    })

    const fullFunctions = {}
    ROLE_PRIVILEGES_DATA.forEach((item) => {
      fullFunctions[item.id] = 'MODIFY'
      fullFunctions[item.featureName.toLowerCase()] = 'MODIFY'
      if (item.path) fullFunctions[item.path] = 'MODIFY'
    })

    return {
      modules: fullModules,
      functions: fullFunctions,
      moduleMap: fullModules,
      actionMap: fullFunctions,
    }
  }

  const rawRole = getUserRole(user)
  const norm = rawRole.toUpperCase().replace(/^ROLE_/, '').trim()

  // 2. Locate matched role object in roles list or from user object itself
  const matchedRole =
    (user && typeof user === 'object' && (user.privileges || user.privilegesJson))
      ? user
      : allRoles.find((r) => {
          if (!r) return false
          const rCode = String(r.code || '').toUpperCase().trim()
          const rDesc = String(r.description || '').toUpperCase().trim()
          const rName = String(r.name || '').toUpperCase().trim()
          return (
            rCode === norm ||
            rDesc === norm ||
            rName === norm ||
            (norm && (norm.includes(rCode) || norm.includes(rDesc) || norm.includes(rName)))
          )
        })

  // Initialize all functions to NO_ACCESS
  const functions = {}
  ROLE_PRIVILEGES_DATA.forEach((item) => {
    functions[item.id] = 'NO_ACCESS'
    functions[item.featureName.toLowerCase()] = 'NO_ACCESS'
    if (item.path) functions[item.path] = 'NO_ACCESS'
  })

  // Initialize all modules to NO_ACCESS
  const modules = {}
  RBAC_MODULES.forEach((m) => {
    modules[m] = 'NO_ACCESS'
  })

  let hasCustomPrivileges = false

  if (matchedRole) {
    // A) If role has explicit privileges array
    if (Array.isArray(matchedRole.privileges) && matchedRole.privileges.length > 0) {
      hasCustomPrivileges = true
      matchedRole.privileges.forEach((p) => {
        if (!p) return

        // Support { module: 'Stocks', actions: { stocks_products: 'MODIFY', ... } }
        if (p.actions && typeof p.actions === 'object') {
          Object.entries(p.actions).forEach(([actKey, lvl]) => {
            const levelVal =
              lvl === true || lvl === 'MODIFY'
                ? 'MODIFY'
                : lvl === 'READ'
                ? 'READ'
                : 'NO_ACCESS'
            if (functions[actKey] !== undefined) functions[actKey] = levelVal
            const catItem = ROLE_PRIVILEGES_DATA.find((item) => item.id === actKey)
            if (catItem) {
              functions[catItem.id] = levelVal
              functions[catItem.featureName.toLowerCase()] = levelVal
              if (catItem.path) functions[catItem.path] = levelVal
            }
          })
        }

        const feat = p.featureName || p.actionName || p.name || ''
        const actId = p.actionId || p.id || ''
        const mod = normalizeModuleName(p.module || '')
        const lvl = p.accessLevel || p.level || (p.actions && p.accessLevel) || 'NO_ACCESS'

        if (actId && functions[actId] !== undefined) {
          functions[actId] = lvl
        }

        // Match against catalogue items by id, or featureName + module or featureName alone
        const catItem = ROLE_PRIVILEGES_DATA.find(
          (item) =>
            (actId && item.id === actId) ||
            (feat && item.featureName.toLowerCase() === feat.toLowerCase() &&
              normalizeModuleName(item.module) === mod)
        ) || ROLE_PRIVILEGES_DATA.find(
          (item) => feat && item.featureName.toLowerCase() === feat.toLowerCase()
        )

        if (catItem) {
          functions[catItem.id] = lvl
          functions[catItem.featureName.toLowerCase()] = lvl
          if (catItem.path) functions[catItem.path] = lvl
        } else if (mod && RBAC_MODULES.includes(mod)) {
          // Support module-level grants from backend seeded data
          // e.g. { module: 'Stock', featureName: 'Stock Access', accessLevel: 'MODIFY' }
          const isModuleLevel =
            !feat ||
            feat.toLowerCase() === mod.toLowerCase() ||
            feat.toLowerCase().includes('access') ||
            feat.toLowerCase().includes('module') ||
            feat.toLowerCase() === 'general'

          if (isModuleLevel && (lvl === 'MODIFY' || lvl === 'READ')) {
            if (lvl === 'MODIFY' || modules[mod] !== 'MODIFY') {
              modules[mod] = lvl
            }
            ROLE_PRIVILEGES_DATA.filter(
              (i) => normalizeModuleName(i.module) === mod
            ).forEach((action) => {
              if (functions[action.id] === 'NO_ACCESS') {
                functions[action.id] = lvl
                functions[action.featureName.toLowerCase()] = lvl
                if (action.path) functions[action.path] = lvl
              }
            })
          }
        }
      })
    }

    // B) If role has privilegesJson
    if (matchedRole.privilegesJson) {
      try {
        const parsed =
          typeof matchedRole.privilegesJson === 'string'
            ? JSON.parse(matchedRole.privilegesJson)
            : matchedRole.privilegesJson

        if (parsed && typeof parsed === 'object') {
          hasCustomPrivileges = true
          Object.entries(parsed).forEach(([key, lvl]) => {
            const levelVal =
              lvl === true || lvl === 'MODIFY'
                ? 'MODIFY'
                : lvl === 'READ'
                ? 'READ'
                : 'NO_ACCESS'

            // Directly by action id
            if (functions[key] !== undefined) {
              functions[key] = levelVal
            }

            // Also match catalogue by ID or featureName
            const catItem = ROLE_PRIVILEGES_DATA.find(
              (item) => item.id === key || item.featureName.toLowerCase() === key.toLowerCase()
            )
            if (catItem) {
              functions[catItem.id] = levelVal
              functions[catItem.featureName.toLowerCase()] = levelVal
              if (catItem.path) functions[catItem.path] = levelVal
            }
          })
        }
      } catch {
        // ignore JSON parse error
      }
    }
  }

  // If custom privileges were found on the role, strictly compute module access from functions!
  if (hasCustomPrivileges) {
    // Derive module access strictly from its assigned functions
    ROLE_PRIVILEGES_DATA.forEach((item) => {
      const mod = normalizeModuleName(item.module)
      const fLevel = functions[item.id] || 'NO_ACCESS'

      if (fLevel === 'MODIFY') {
        modules[mod] = 'MODIFY'
      } else if (fLevel === 'READ' && modules[mod] !== 'MODIFY') {
        modules[mod] = 'READ'
      }
    })

    // Add legacy aliases for backward compatibility with older components
    modules['Stock'] = modules['Stocks'] || 'NO_ACCESS'
    modules['Sale'] = modules['Sale Dashboard'] || 'NO_ACCESS'
    modules['Sale Order'] = modules['Order management System'] || 'NO_ACCESS'
    modules['Order Management'] = modules['Order management System'] || 'NO_ACCESS'
    modules['Settings'] = modules['Setting'] || 'NO_ACCESS'

    return {
      modules,
      functions,
      moduleMap: modules,
      actionMap: functions,
    }
  }

  // 3. Fallback only if no custom privileges exist: Match built-in standard templates
  let template = null
  if (norm.includes('STORE') || norm.includes('MANAGER') || norm === 'ROL-002') {
    template = DEFAULT_ROLE_PERMISSIONS.STORE_MANAGER
  } else if (norm.includes('CASHIER') || norm === 'ROL-003') {
    template = DEFAULT_ROLE_PERMISSIONS.CASHIER
  } else if (norm.includes('AUDITOR') || norm.includes('INVENTORY') || norm === 'ROL-004') {
    template = DEFAULT_ROLE_PERMISSIONS.INVENTORY_AUDITOR
  } else if (norm.includes('PURCHAS') || norm === 'ROL-005') {
    template = DEFAULT_ROLE_PERMISSIONS.PURCHASING_OFFICER
  } else if (norm.includes('SALE')) {
    template = DEFAULT_ROLE_PERMISSIONS.SALES
  }

  if (template) {
    Object.entries(template).forEach(([modName, level]) => {
      const normMod = normalizeModuleName(modName)
      modules[normMod] = level

      // Set functions belonging to this module
      ROLE_PRIVILEGES_DATA.filter((i) => normalizeModuleName(i.module) === normMod).forEach(
        (action) => {
          functions[action.id] = level
          functions[action.featureName.toLowerCase()] = level
          if (action.path) functions[action.path] = level
        }
      )
    })
  }

  // Aliases
  modules['Stock'] = modules['Stocks'] || 'NO_ACCESS'
  modules['Sale'] = modules['Sale Dashboard'] || 'NO_ACCESS'
  modules['Sale Order'] = modules['Order management System'] || 'NO_ACCESS'
  modules['Order Management'] = modules['Order management System'] || 'NO_ACCESS'
  modules['Settings'] = modules['Setting'] || 'NO_ACCESS'

  return {
    modules,
    functions,
    moduleMap: modules,
    actionMap: functions,
  }
}

/**
 * Resolve effective module permissions map for a user (backward compatible signature)
 */
export const resolveModulePermissions = (user, rolesList = []) => {
  const { modules } = resolveDetailedPermissions(user, rolesList)
  return modules
}

/**
 * Check if the user has access (READ or MODIFY) to a given module
 */
export const hasModuleAccess = (permissionsMap, moduleName) => {
  if (!permissionsMap) return false
  const norm = normalizeModuleName(moduleName)
  const lvl = permissionsMap[norm] || permissionsMap[moduleName]
  return lvl === 'READ' || lvl === 'MODIFY'
}

/**
 * Check if user can modify/write to a given module
 */
export const canModifyModule = (permissionsMap, moduleName) => {
  if (!permissionsMap) return false
  const norm = normalizeModuleName(moduleName)
  const lvl = permissionsMap[norm] || permissionsMap[moduleName]
  return lvl === 'MODIFY'
}

/**
 * Check if user has access (READ or MODIFY) to a specific function / faction / route
 */
export const hasFunctionAccess = (functionPermissionsMap, functionKeyOrPath) => {
  if (!functionPermissionsMap) return false
  const key = String(functionKeyOrPath).trim().toLowerCase()
  const lvl =
    functionPermissionsMap[functionKeyOrPath] ||
    functionPermissionsMap[key]
  return lvl === 'READ' || lvl === 'MODIFY'
}

/**
 * Check if user can modify/write to a specific function / faction
 */
export const canModifyFunction = (functionPermissionsMap, functionKeyOrPath) => {
  if (!functionPermissionsMap) return false
  const key = String(functionKeyOrPath).trim().toLowerCase()
  const lvl =
    functionPermissionsMap[functionKeyOrPath] ||
    functionPermissionsMap[key]
  return lvl === 'MODIFY'
}

export {
  STORE_MODULES,
  PERMISSION_LEVELS,
  normalizeModuleKey,
} from '../data/rolePrivilegesData.js'

export const canUserAccessModule = (user, moduleId, rolesList = []) => {
  if (isFullAccessAdmin(user)) return true
  const { modules } = resolveDetailedPermissions(user, rolesList)
  const norm = normalizeModuleName(moduleId)
  const lvl = modules[norm] || modules[moduleId]
  return lvl === 'READ' || lvl === 'MODIFY'
}

export const canUserModifyModule = (user, moduleId, rolesList = []) => {
  if (isFullAccessAdmin(user)) return true
  const { modules } = resolveDetailedPermissions(user, rolesList)
  const norm = normalizeModuleName(moduleId)
  const lvl = modules[norm] || modules[moduleId]
  return lvl === 'MODIFY'
}

export const canUserAccessFeature = (user, featureId, rolesList = []) => {
  if (isFullAccessAdmin(user)) return true
  const { functions } = resolveDetailedPermissions(user, rolesList)
  const lvl = functions[featureId] || functions[String(featureId).toLowerCase()]
  return lvl === 'READ' || lvl === 'MODIFY'
}

export const canUserModifyFeature = (user, featureId, rolesList = []) => {
  if (isFullAccessAdmin(user)) return true
  const { functions } = resolveDetailedPermissions(user, rolesList)
  const lvl = functions[featureId] || functions[String(featureId).toLowerCase()]
  return lvl === 'MODIFY'
}
