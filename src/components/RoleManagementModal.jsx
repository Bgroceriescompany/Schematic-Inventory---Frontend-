import { requestDeleteConfirmation } from '../utils/confirmDelete';
import React, { useState, useMemo, useRef } from 'react';
import { roleActivityAPI } from '../api/api';
import { roleChangeSummary } from '../utils/roleActivity';
import './RoleManagementModal.css';
import { useLang } from '../mapping/i18n';
import { RoleBadge, useRoles } from '../mapping/roles';
import {
  STORE_MODULES,
  PERMISSION_LEVELS,
  ROLE_PRESETS,
  createDefaultPermissions,
} from '../data/rolePrivilegesData';

const POPULAR_EMOJIS = [
  '💻', '🎨', '🛠️', '🛡️', '📊', '⚡', '', '🎧',
  '💼', '🚀', '🧪', '📱', '📦', '🚚', '👑', '📋',
  '🛒', '🏷️', '🏬', '🔑', '🎯', '⚙️', '⭐', '🤝'
];

const TONE_OPTIONS = [
  { id: 'indigo', name: 'Indigo', bg: '#e0e7ff', border: '#c7d2fe', color: '#3730a3' },
  { id: 'purple', name: 'Purple', bg: '#f3e8ff', border: '#e9d5ff', color: '#6b21a8' },
  { id: 'pink', name: 'Pink', bg: '#fce7f3', border: '#fbcfe8', color: '#9d174d' },
  { id: 'amber', name: 'Amber', bg: '#fef3c7', border: '#fde68a', color: '#92400e' },
  { id: 'green', name: 'Green', bg: '#dcfce7', border: '#bbf7d0', color: '#166534' },
  { id: 'emerald', name: 'Emerald', bg: '#d1fae5', border: '#a7f3d0', color: '#065f46' },
  { id: 'blue', name: 'Blue', bg: '#dbeafe', border: '#bfdbfe', color: '#1e40af' },
  { id: 'cyan', name: 'Cyan', bg: '#cffafe', border: '#a5f3fc', color: '#155e75' },
  { id: 'orange', name: 'Orange', bg: '#ffedd5', border: '#fed7aa', color: '#9a3412' },
  { id: 'slate', name: 'Slate', bg: '#f1f5f9', border: '#e2e8f0', color: '#334155' },
];

export default function RoleManagementModal({
  isOpen,
  onClose,
  users = [],
  onRoleCreated,
  initialTab = 'list',
}) {
  const { t, lang } = useLang();
  const isKh = lang === 'km' || lang === 'kh';
  const { roles, createRole, updateRole, deleteRole, getEffectivePermissions } = useRoles();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [editingRoleId, setEditingRoleId] = useState(null);

  // Form states
  const [formName, setFormName] = useState('');
  const [formId, setFormId] = useState('');
  const [formIcon, setFormIcon] = useState('💻');
  const [formTone, setFormTone] = useState('indigo');
  const [formIsAdmin, setFormIsAdmin] = useState(false);
  const [formDescription, setFormDescription] = useState('');
  const [formPermissions, setFormPermissions] = useState(() => createDefaultPermissions('SHELF_STAFF'));
  const [formError, setFormError] = useState(null);
  const [formSuccess, setFormSuccess] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const reportChange = async (action, role, previous) => {
    try {
      const response = await roleActivityAPI.report({ action, roleId: role.id, roleName: role.name,
        description: (role.description || '').slice(0, 255), changes: roleChangeSummary(previous, role, STORE_MODULES) });
      if (!response?.success) throw new Error(response?.message || 'Role notification was not accepted.');
    } catch (error) {
      setFormError(`Role saved locally, but the activity notification failed: ${error.message}`);
    }
  };

  // Permissions UI states
  const [expandedModules, setExpandedModules] = useState(() => new Set(['stock', 'location']));
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedModuleFilter, setSelectedModuleFilter] = useState('ALL');
  const [roleSearch, setRoleSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [roleSort, setRoleSort] = useState('name');
  const [dirty, setDirty] = useState(false);
  const assignedTo = (id) => users.filter((u) => String(u.role || '').trim().toUpperCase() === id.toUpperCase());
  const leaveForm = () => !dirty || window.confirm(isKh ? 'បោះបង់ការកែប្រែដែលមិនទាន់រក្សាទុក?' : 'Discard unsaved role changes?');
  const handleClose = () => { if (leaveForm()) { setDirty(false); setActiveTab('list'); onClose(); } };
  const showList = () => { if (leaveForm()) { setDirty(false); setActiveTab('list'); } };
  const visibleRoles = roles.filter((r) => {
    const matches = `${r.name} ${r.id} ${r.description || ''}`.toLowerCase().includes(roleSearch.trim().toLowerCase());
    return matches && (roleFilter === 'ALL' || (roleFilter === 'ADMIN' && r.isAdmin) ||
      (roleFilter === 'SYSTEM' && r.isSystem) || (roleFilter === 'CUSTOM' && !r.isSystem) ||
      (roleFilter === 'UNASSIGNED' && assignedTo(r.id).length === 0));
  }).sort((a, b) => roleSort === 'users' ? assignedTo(b.id).length - assignedTo(a.id).length || a.name.localeCompare(b.name) : a.name.localeCompare(b.name));

  const exportRoles = () => {
    const payload = { version: 1, exportedAt: new Date().toISOString(), roles: visibleRoles };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'store-role-permissions.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleStartCreate = () => {
    if (!leaveForm()) return;
    setDirty(false);
    setActiveTab('create');
    setEditingRoleId(null);
    setFormName('');
    setFormId('');
    setFormIcon('💻');
    setFormTone('indigo');
    setFormIsAdmin(false);
    setFormDescription('');
    setFormPermissions(createDefaultPermissions('SHELF_STAFF'));
    setFormError(null);
    setFormSuccess(null);
    setExpandedModules(new Set(['stock', 'location']));
    setSearchQuery('');
    setSelectedModuleFilter('ALL');
  };

  const handleStartEdit = (r) => {
    if (!leaveForm()) return;
    setDirty(false);
    setActiveTab('edit');
    setEditingRoleId(r.id);
    setFormName(r.name);
    setFormId(r.id);
    setFormIcon(r.icon || '👤');
    setFormTone(r.tone || 'slate');
    setFormIsAdmin(!!r.isAdmin);
    setFormDescription(r.description || '');

    // Load effective permissions or create fallback
    const perms = getEffectivePermissions(r.id);
    setFormPermissions(JSON.parse(JSON.stringify(perms)));
    setFormError(null);
    setFormSuccess(null);
    setExpandedModules(new Set(['stock', 'location']));
    setSearchQuery('');
    setSelectedModuleFilter('ALL');
  };

  const handleNameChange = (val) => {
    setFormName(val);
    if (activeTab === 'create') {
      const autoId = val
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_]/g, '_')
        .replace(/_+/g, '_');
      setFormId(autoId);
    }
  };

  // Toggle Admin status
  const handleAdminToggle = (isAdmin) => {
    setDirty(true);
    setFormIsAdmin(isAdmin);
    if (isAdmin) {
      setFormPermissions(createDefaultPermissions('ADMIN'));
    }
  };

  // Apply Quick Preset
  const handleApplyPreset = (presetKey) => {
    setDirty(true);
    const nextPerms = createDefaultPermissions(presetKey);
    setFormPermissions(nextPerms);
    if (presetKey === 'ADMIN') {
      setFormIsAdmin(true);
    } else {
      setFormIsAdmin(false);
    }
  };

  // Change Module-level permission
  const handleModuleLevelChange = (moduleId, level) => {
    setDirty(true);
    setFormIsAdmin(false);
    const nextPerms = { ...formPermissions };
    const nextModules = { ...(nextPerms.modules || {}) };
    const nextFeatures = { ...(nextPerms.features || {}) };

    nextModules[moduleId] = level;

    // Bulk apply to all features under this module
    const targetModule = STORE_MODULES.find((m) => m.id === moduleId);
    if (targetModule && targetModule.features) {
      targetModule.features.forEach((feat) => {
        nextFeatures[feat.id] = level;
      });
    }

    setFormPermissions({
      modules: nextModules,
      features: nextFeatures,
    });
  };

  // Change Feature-level permission
  const handleFeatureLevelChange = (moduleId, featureId, level) => {
    setDirty(true);
    if (!featureId.startsWith('stock_transfer_') && !featureId.startsWith('stock_deduct_')) setFormIsAdmin(false);
    const nextPerms = { ...formPermissions };
    const nextModules = { ...(nextPerms.modules || {}) };
    const nextFeatures = { ...(nextPerms.features || {}) };

    nextFeatures[featureId] = level;

    // Recompute module level summary
    const targetModule = STORE_MODULES.find((m) => m.id === moduleId);
    if (targetModule && targetModule.features) {
      const featureLevels = targetModule.features.map(
        (f) => (f.id === featureId ? level : nextFeatures[f.id] || PERMISSION_LEVELS.NO_ACCESS)
      );

      const allModify = featureLevels.every((l) => l === PERMISSION_LEVELS.MODIFY);
      const allRead = featureLevels.every((l) => l === PERMISSION_LEVELS.READ);
      const allNoAccess = featureLevels.every((l) => l === PERMISSION_LEVELS.NO_ACCESS);

      if (allModify) {
        nextModules[moduleId] = PERMISSION_LEVELS.MODIFY;
      } else if (allRead) {
        nextModules[moduleId] = PERMISSION_LEVELS.READ;
      } else if (allNoAccess) {
        nextModules[moduleId] = PERMISSION_LEVELS.NO_ACCESS;
      } else {
        // Mixed: if at least one modify -> module is MODIFY, else if at least one read -> READ
        if (featureLevels.includes(PERMISSION_LEVELS.MODIFY)) {
          nextModules[moduleId] = PERMISSION_LEVELS.MODIFY;
        } else if (featureLevels.includes(PERMISSION_LEVELS.READ)) {
          nextModules[moduleId] = PERMISSION_LEVELS.READ;
        } else {
          nextModules[moduleId] = PERMISSION_LEVELS.NO_ACCESS;
        }
      }
    }

    setFormPermissions({
      modules: nextModules,
      features: nextFeatures,
    });
  };

  // Toggle Accordion Module
  const toggleModuleExpand = (moduleId) => {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) next.delete(moduleId);
      else next.add(moduleId);
      return next;
    });
  };

  const handleExpandAll = () => {
    setExpandedModules(new Set(STORE_MODULES.map((m) => m.id)));
  };

  const handleCollapseAll = () => {
    setExpandedModules(new Set());
  };

  // Form Submit
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    setFormError(null);
    setFormSuccess(null);
    try {
    if (activeTab === 'create') {
      const res = createRole({
        name: formName,
        id: formId,
        icon: formIcon,
        tone: formTone,
        isAdmin: formIsAdmin,
        description: formDescription,
        permissions: formPermissions,
      });

      if (!res.success) {
        setFormError(res.error || 'Failed to create role');
        return;
      }

      setFormSuccess(t('roles.createdSuccess'));
      await reportChange('CREATE', res.role);
      if (res.role && onRoleCreated) {
        onRoleCreated(res.role.id);
      }
      setDirty(false);
      setActiveTab('list');
    } else if (activeTab === 'edit' && editingRoleId) {
      const previous = roles.find(role => role.id === editingRoleId);
      const res = updateRole(editingRoleId, {
        name: formName,
        icon: formIcon,
        tone: formTone,
        isAdmin: formIsAdmin,
        description: formDescription,
        permissions: formPermissions,
      });

      if (!res.success) {
        setFormError(res.error || 'Failed to update role');
        return;
      }

      setFormSuccess(t('roles.updatedSuccess'));
      await reportChange('UPDATE', res.role, previous);
      setDirty(false);
      setActiveTab('list');
    }
    } finally { savingRef.current = false; setIsSaving(false); }
  };

  const handleDelete = async (r) => {
    if (r.isSystem) {
      alert(t('roles.cannotDeleteSystem') || 'Cannot delete core system role');
      return;
    }

    const assignedUsers = assignedTo(r.id);
    if (assignedUsers.length > 0) {
      alert(
        t('roles.cannotDeleteInUse', { count: assignedUsers.length }) ||
          `Cannot delete role "${r.name}" because ${assignedUsers.length} user(s) are assigned to it.`
      );
      return;
    }

    if ((await requestDeleteConfirmation(t('roles.deleteConfirm', { name: r.name }) || `Delete role "${r.name}"?`))) {
      const res = deleteRole(r.id, users);
      if (!res.success) {
        alert(res.error);
      } else {
        await reportChange('DELETE', r);
        setFormSuccess(`Deleted role ${r.name}`);
      }
    }
  };

  // Filter modules and features for search query
  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return STORE_MODULES.filter((mod) => {
      if (selectedModuleFilter !== 'ALL' && mod.id !== selectedModuleFilter) {
        return false;
      }
      if (!q) return true;

      // Match module name/khName/desc
      if (
        mod.name.toLowerCase().includes(q) ||
        mod.khName.toLowerCase().includes(q) ||
        (mod.description && mod.description.toLowerCase().includes(q))
      ) {
        return true;
      }

      // Or match any child feature
      return mod.features.some(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.khName.toLowerCase().includes(q) ||
          (f.description && f.description.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedModuleFilter]);

  // Compute live statistics of permissions for current form
  const permissionStats = useMemo(() => {
    const featMap = formPermissions.features || {};
    let modifyCount = 0;
    let readCount = 0;
    let noAccessCount = 0;
    let totalFeatures = 0;

    STORE_MODULES.forEach((mod) => {
      mod.features.forEach((f) => {
        totalFeatures++;
        const lvl = featMap[f.id] || formPermissions.modules?.[mod.id] || PERMISSION_LEVELS.NO_ACCESS;
        if (lvl === PERMISSION_LEVELS.MODIFY) modifyCount++;
        else if (lvl === PERMISSION_LEVELS.READ) readCount++;
        else noAccessCount++;
      });
    });

    return { modifyCount, readCount, noAccessCount, totalFeatures };
  }, [formPermissions]);

  // Keep hooks in the same order when the dialog opens and closes.
  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop roles-modal-backdrop"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('roles.title')}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); handleClose(); } }}
    >
      <div
        className="modal-card roles-modal-card roles-modal-expanded"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="modal-header roles-modal-header">
          <div className="roles-modal-title-group">
            <span className="roles-modal-icon">🎭</span>
            <div>
              <h4>{t('roles.title')}</h4>
              <p className="modal-subtitle">{t('roles.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            className="btn-close"
            onClick={handleClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Modal Navigation Tabs */}
        <div className="roles-modal-nav">
          <button
            type="button"
            className={`roles-tab-btn ${activeTab === 'list' ? 'active' : ''}`}
            onClick={showList}
          >
            📋 {t('roles.allRoles')} ({roles.length})
          </button>
          <button
            type="button"
            className={`roles-tab-btn ${activeTab === 'create' ? 'active' : ''}`}
            onClick={handleStartCreate}
          >
            ➕ {t('roles.newRole')}
          </button>
          {activeTab === 'edit' && (
            <button
              type="button"
              className="roles-tab-btn active"
            >
              ✏️ {t('roles.editRole')}: {formName || editingRoleId}
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="modal-body roles-modal-body">
          {formSuccess && (
            <div className="notice success roles-notice">
              ✅ {formSuccess}
            </div>
          )}
          {formError && (
            <div className="notice error roles-notice">
              ⚠️ {formError}
            </div>
          )}

          {/* ========================================================
              LIST VIEW
              ======================================================== */}
          {activeTab === 'list' && (
            <div className="roles-list-view">
              <div className="roles-overview" aria-label="Role overview">
                <span><strong>{roles.length}</strong> {isKh ? 'តួនាទី' : 'roles'}</span>
                <span><strong>{roles.filter((r) => r.isAdmin).length}</strong> {isKh ? 'អ្នកគ្រប់គ្រង' : 'administrator roles'}</span>
                <span><strong>{users.length}</strong> {isKh ? 'អ្នកប្រើប្រាស់' : 'users in directory'}</span>
                <span><strong>{STORE_MODULES.reduce((n, m) => n + m.features.length, 0)}</strong> {isKh ? 'សិទ្ធិ' : 'feature permissions'}</span>
              </div>
              <div className="roles-directory-toolbar">
                <input aria-label="Search roles" placeholder={isKh ? 'ស្វែងរកតួនាទី...' : 'Search name, code or description…'} value={roleSearch} onChange={(e) => setRoleSearch(e.target.value)} />
                <select aria-label="Filter roles" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                  <option value="ALL">All roles</option><option value="ADMIN">Administrators</option><option value="SYSTEM">System roles</option><option value="CUSTOM">Custom roles</option><option value="UNASSIGNED">Unassigned roles</option>
                </select>
                <select aria-label="Sort roles" value={roleSort} onChange={(e) => setRoleSort(e.target.value)}><option value="name">Name A–Z</option><option value="users">Most assigned users</option></select>
                <button type="button" className="btn ghost" onClick={exportRoles} disabled={!visibleRoles.length}>Export {visibleRoles.length} roles</button>
              </div>
              <p className="field-hint">{visibleRoles.length} / {roles.length} roles · Settings are saved in this browser.</p>
              {!visibleRoles.length && <div className="roles-empty" role="status">No roles match your search. <button type="button" className="btn ghost" onClick={() => { setRoleSearch(''); setRoleFilter('ALL'); }}>Clear filters</button></div>}
              <div className="roles-list-grid">
                {visibleRoles.map((r) => {
                  const members = assignedTo(r.id);
                  const userCount = members.length;
                  const perms = r.permissions || getEffectivePermissions(r.id);
                  const modulesMap = perms.modules || {};

                  return (
                    <div
                      key={r.id}
                      className={`role-item-card tone-${r.tone || 'slate'} ${
                        r.isSystem ? 'is-system' : 'is-custom'
                      }`}
                    >
                      <div className="role-item-head">
                        <div className="role-item-badge-wrap">
                          <RoleBadge roleId={r.id} size="md" />
                          {r.isSystem ? (
                            <span className="role-pill-system" title="Core default role">
                              🔒 {t('roles.systemRole')}
                            </span>
                          ) : (
                            <span className="role-pill-custom" title="User created role">
                              ✨ {t('roles.customRole')}
                            </span>
                          )}
                        </div>

                        <div className="role-item-actions">
                          <button type="button" className="btn tiny ghost" title={`Duplicate ${r.name}`} onClick={() => {
                            handleStartEdit(r);
                            setActiveTab('create');
                            setEditingRoleId(null);
                            let suffix = 1;
                            while (roles.some((role) => role.id === `${r.id}_COPY_${suffix}` || role.name.toLowerCase() === `${r.name} (copy ${suffix})`.toLowerCase())) suffix++;
                            setFormName(`${r.name} (copy ${suffix})`);
                            setFormId(`${r.id}_COPY_${suffix}`);
                            setDirty(true);
                          }}>Duplicate</button>
                          <button
                            type="button"
                            className="icon-btn tiny"
                            title={t('common.edit')}
                            onClick={() => handleStartEdit(r)}
                          >
                            ✏️
                          </button>
                          {!r.isSystem && (
                            <button
                              type="button"
                              className="icon-btn tiny danger"
                              title={t('common.delete')}
                              onClick={() => handleDelete(r)}
                            >
                              🗑️
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="role-item-meta">
                        <span className="role-id-code mono">KEY: {r.id}</span>
                        {r.isAdmin ? (
                          <span className="role-admin-badge" title={t('roles.adminAccessDesc')}>
                            👑 Full Administrator
                          </span>
                        ) : (
                          <span className="role-standard-badge">
                            👤 Staff Role
                          </span>
                        )}
                      </div>

                      {r.description && (
                        <p className="role-item-desc">{r.description}</p>
                      )}

                      {/* Permissions Summary Matrix on Card */}
                      <div className="role-card-perms-summary">
                        <div className="role-card-perms-label">
                          <span>{STORE_MODULES.length} {isKh ? 'ផ្នែក' : 'Module Privileges'}:</span>
                        </div>
                        <div className="role-card-perms-chips">
                          {STORE_MODULES.map((m) => {
                            const modLvl = r.isAdmin ? PERMISSION_LEVELS.MODIFY : (modulesMap[m.id] || PERMISSION_LEVELS.NO_ACCESS);
                            const isMod = modLvl === PERMISSION_LEVELS.MODIFY;
                            const isRead = modLvl === PERMISSION_LEVELS.READ;
                            return (
                              <span
                                key={m.id}
                                className={`role-perm-chip ${
                                  isMod ? 'is-modify' : isRead ? 'is-read' : 'is-none'
                                }`}
                                title={`${m.name}: ${isMod ? 'Modify' : isRead ? 'View Only' : 'No Read'}`}
                              >
                                <span className="chip-icon">{m.icon}</span>
                                <span className="chip-name">{m.name}</span>
                                <span className="chip-status-dot" />
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {members.length > 0 && <details className="roles-members"><summary>{isKh ? 'មើលអ្នកប្រើប្រាស់' : 'View assigned users'} ({members.length})</summary><ul>{members.map((member, index) => <li key={member.id || member.username || index}><span>{member.fullName || member.username}</span><small>{member.username} · {member.active === false ? 'Inactive' : 'Active'}</small></li>)}</ul></details>}

                      <div className="role-item-foot">
                        <span className="role-user-count">
                          👥 {userCount} {userCount === 1 ? 'user' : 'users'} assigned
                        </span>
                        <button
                          type="button"
                          className="btn tiny ghost"
                          onClick={() => handleStartEdit(r)}
                        >
                          ✏️ {isKh ? 'កែសម្រួលសិទ្ធិ' : 'Edit Privileges'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="roles-list-footer-cta">
                <button
                  type="button"
                  className="btn primary full-width"
                  onClick={handleStartCreate}
                >
                  ✨ {t('roles.newRole')} (e.g. IT Dev, Designer, Floor Auditor...)
                </button>
              </div>
            </div>
          )}

          {/* ========================================================
              CREATE / EDIT FORM VIEW WITH FULL PERMISSION MATRIX
              ======================================================== */}
          {(activeTab === 'create' || activeTab === 'edit') && (
            <form onSubmit={handleSubmit} onChange={() => setDirty(true)} className="role-form-view">
              {dirty && <p className="field-hint" role="status">Unsaved changes</p>}
              {formIsAdmin && <div className="notice roles-notice">Transfer and deduction permissions apply to administrators too. Changing other permissions switches this role to custom access.</div>}
              {/* TOP SECTION: Basic Information */}
              <div className="role-section-header">
                <h5>1. {isKh ? 'ព័ត៌មានទូទៅនៃតួនាទី' : 'Basic Role Information'}</h5>
                <span className="role-section-subtitle">
                  {isKh
                    ? 'កំណត់ឈ្មោះ កូដសម្គាល់ រូបតំណាង និងពណ៌សម្រាប់តួនាទី'
                    : 'Configure role title, system code, icon, and visual tone'}
                </span>
              </div>

              <div className="role-basic-info-grid">
                {/* Role Name */}
                <label className="field">
                  <span>{t('roles.roleName')} *</span>
                  <input
                    value={formName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. Floor Auditor, Warehouse Clerk, Lead Designer"
                    required
                    autoFocus
                  />
                </label>

                {/* Role Identifier Code */}
                <label className="field">
                  <span>{t('roles.roleId')} *</span>
                  <input
                    className="mono"
                    value={formId}
                    onChange={(e) =>
                      setFormId(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))
                    }
                    placeholder="e.g. FLOOR_AUDITOR, STOCK_CLERK"
                    disabled={activeTab === 'edit'}
                    required
                  />
                  <small className="field-hint">
                    {isKh ? 'កូដសម្គាល់ប្រើប្រាស់ផ្ទៃក្នុងប្រព័ន្ធ' : 'Unique system code for mappings'}
                  </small>
                </label>

                {/* Icon Selector */}
                <div className="field">
                  <span>{t('roles.icon')} *</span>
                  <div className="role-icon-picker-wrap">
                    <div className="role-icon-preview-box">
                      <span className="selected-icon-preview">{formIcon}</span>
                      <input
                        className="role-icon-custom-input"
                        value={formIcon}
                        onChange={(e) => setFormIcon(e.target.value)}
                        placeholder="Emoji"
                        maxLength={4}
                        title="Custom emoji"
                      />
                    </div>
                    <div className="role-emoji-swatches">
                      {POPULAR_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className={`emoji-btn ${formIcon === emoji ? 'selected' : ''}`}
                          onClick={() => { setFormIcon(emoji); setDirty(true); }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Color Tone */}
                <div className="field">
                  <span>{t('roles.tone')} *</span>
                  <div className="role-tone-swatches">
                    {TONE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`tone-swatch-btn ${formTone === opt.id ? 'selected' : ''}`}
                        style={{
                          backgroundColor: opt.bg,
                          borderColor: opt.border,
                          color: opt.color,
                        }}
                        onClick={() => { setFormTone(opt.id); setDirty(true); }}
                        title={opt.name}
                      >
                        <span className="tone-swatch-dot" style={{ backgroundColor: opt.color }} />
                        <span className="tone-swatch-name">{opt.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Description */}
                <label className="field full-width">
                  <span>{t('roles.description')}</span>
                  <textarea
                    rows={2}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="e.g. Responsible for shelf inventory audits, product relocation and tag printing..."
                  />
                </label>
              </div>

              {/* Admin Permissions Toggle */}
              <div className="role-admin-toggle-card" style={{ marginTop: 12, marginBottom: 20 }}>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={formIsAdmin}
                    onChange={(e) => handleAdminToggle(e.target.checked)}
                  />
                  <span className="switch-track" />
                  <div>
                    <strong>{t('roles.adminAccess')} 👑</strong>
                    <p className="admin-toggle-desc">
                      {isKh
                        ? 'បើកសិទ្ធិអ្នកគ្រប់គ្រងជាន់ខ្ពស់ (Admin): ផ្តល់សិទ្ធិកែសម្រួល (Modify) លើគ្រប់ផ្នែកទាំងអស់ដោយស្វ័យប្រវត្តិ។'
                        : 'Full administrative control: Automatically unlocks Modify access across all modules, sub-features, and user administration.'}
                    </p>
                  </div>
                </label>
              </div>

              {/* ========================================================
                  SECTION 2: PRIVILEGE CONFIGURATOR (3 LEVELS)
                  ======================================================== */}
              <div className="role-section-header">
                <div className="role-section-title-wrap">
                  <h5>2. {t('roles.permissionsTitle')}</h5>
                  <span className="role-section-subtitle">
                    {t('roles.permissionsSubtitle')}
                  </span>
                </div>
                <div className="role-stats-summary-pills">
                  <span className="stat-pill modify">
                    ✏️ {permissionStats.modifyCount} {t('roles.modify')}
                  </span>
                  <span className="stat-pill read">
                    👁️ {permissionStats.readCount} {t('roles.viewOnly')}
                  </span>
                  <span className="stat-pill no-access">
                    🚫 {permissionStats.noAccessCount} {t('roles.noRead')}
                  </span>
                </div>
              </div>

              {/* Quick Presets Toolbar */}
              <div className="perm-presets-bar">
                <span className="presets-label">⚡ {t('roles.quickPresets')}:</span>
                <div className="presets-btn-group">
                  {ROLE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="perm-preset-btn"
                      onClick={() => handleApplyPreset(p.presetKey)}
                      title={p.desc}
                    >
                      {isKh ? p.khName : p.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div className="perm-filter-bar">
                <div className="perm-search-box">
                  <span className="search-icon"></span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      isKh
                        ? 'ស្វែងរកផ្នែក ឬមុខងារ (ឧ. stock, delete, refill, ធ្នើរ)...'
                        : 'Search module or feature (e.g. stock, refill, delete, barcodes)...'
                    }
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="search-clear-btn"
                      onClick={() => setSearchQuery('')}
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="perm-module-chips">
                  <button
                    type="button"
                    className={`perm-chip ${selectedModuleFilter === 'ALL' ? 'active' : ''}`}
                    onClick={() => setSelectedModuleFilter('ALL')}
                  >
                    {isKh ? 'គ្រប់ផ្នែកទាំងអស់' : 'All Modules'}
                  </button>
                  {STORE_MODULES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`perm-chip ${selectedModuleFilter === m.id ? 'active' : ''}`}
                      onClick={() => setSelectedModuleFilter(m.id)}
                    >
                      <span>{m.icon}</span>
                      <span>{isKh ? m.khName : m.name}</span>
                    </button>
                  ))}
                </div>

                <div className="perm-accordion-controls">
                  <button
                    type="button"
                    className="btn tiny ghost"
                    onClick={handleExpandAll}
                  >
                    ⏬ {t('roles.expandAll')}
                  </button>
                  <button
                    type="button"
                    className="btn tiny ghost"
                    onClick={handleCollapseAll}
                  >
                    ⏫ {t('roles.collapseAll')}
                  </button>
                </div>
              </div>

              {/* Accordion Module Cards */}
              <div className="perm-modules-container">
                {!filteredModules.length && <p className="roles-empty" role="status">No permissions match your search.</p>}
                {filteredModules.map((mod) => {
                  const isExpanded = expandedModules.has(mod.id) || searchQuery.trim().length > 0;
                  const currentModLevel = formPermissions.modules?.[mod.id] || PERMISSION_LEVELS.NO_ACCESS;

                  // Check child feature status
                  const childLevels = mod.features.map(
                    (f) => formPermissions.features?.[f.id] || currentModLevel
                  );
                  const isAllModify = childLevels.every((l) => l === PERMISSION_LEVELS.MODIFY);
                  const isAllRead = childLevels.every((l) => l === PERMISSION_LEVELS.READ);
                  const isAllNoAccess = childLevels.every((l) => l === PERMISSION_LEVELS.NO_ACCESS);
                  const isMixed = !isAllModify && !isAllRead && !isAllNoAccess;

                  return (
                    <div
                      key={mod.id}
                      className={`perm-module-card ${isExpanded ? 'is-expanded' : ''}`}
                    >
                      {/* Module Header */}
                      <div
                        className="perm-module-header"
                        onClick={() => toggleModuleExpand(mod.id)}
                      >
                        <div className="perm-module-info">
                          <span className="perm-mod-icon">{mod.icon}</span>
                          <div className="perm-mod-text">
                            <div className="perm-mod-title-row">
                              <strong className="perm-mod-title">{mod.name}</strong>
                              <span className="perm-mod-kh">{mod.khName}</span>
                              <span className="perm-mod-count">
                                {mod.features.length} {isKh ? 'មុខងារ' : 'features'}
                              </span>
                            </div>
                            <p className="perm-mod-desc">{mod.description}</p>
                          </div>
                        </div>

                        {/* Module Right Controls */}
                        <div
                          className="perm-module-controls"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {/* Status Badge */}
                          <div className="perm-status-indicator">
                            {isAllModify && (
                              <span className="status-badge modify">
                                ✏️ {t('roles.allModify')}
                              </span>
                            )}
                            {isAllRead && (
                              <span className="status-badge read">
                                👁️ {t('roles.allViewOnly')}
                              </span>
                            )}
                            {isAllNoAccess && (
                              <span className="status-badge no-access">
                                🚫 {t('roles.allNoRead')}
                              </span>
                            )}
                            {isMixed && (
                              <span className="status-badge mixed">
                                🔀 {t('roles.mixed')}
                              </span>
                            )}
                          </div>

                          {/* Module Level 3-Way Quick Switch */}
                          <div className="perm-tri-toggle module-toggle">
                            <button
                              type="button"
                              className={`tri-btn no-access ${
                                isAllNoAccess ? 'selected' : ''
                              }`}
                              title={isKh ? 'កំណត់គ្រប់មុខងារជា: គ្មានសិទ្ធិមើល' : 'Set all to No Read'}
                              onClick={() =>
                                handleModuleLevelChange(mod.id, PERMISSION_LEVELS.NO_ACCESS)
                              }
                            >
                              🚫 {t('roles.noRead')}
                            </button>
                            <button
                              type="button"
                              className={`tri-btn read ${
                                isAllRead ? 'selected' : ''
                              }`}
                              title={isKh ? 'កំណត់គ្រប់មុខងារជា: មើលតែប៉ុណ្ណោះ' : 'Set all to View Only'}
                              onClick={() =>
                                handleModuleLevelChange(mod.id, PERMISSION_LEVELS.READ)
                              }
                            >
                              👁️ {t('roles.viewOnly')}
                            </button>
                            <button
                              type="button"
                              className={`tri-btn modify ${
                                isAllModify ? 'selected' : ''
                              }`}
                              title={isKh ? 'កំណត់គ្រប់មុខងារជា: កែសម្រួលបាន' : 'Set all to Modify'}
                              onClick={() =>
                                handleModuleLevelChange(mod.id, PERMISSION_LEVELS.MODIFY)
                              }
                            >
                              ✏️ {t('roles.modify')}
                            </button>
                          </div>

                          {/* Chevron Toggle Button */}
                          <button
                            type="button"
                            className="perm-chevron-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleModuleExpand(mod.id);
                            }}
                            title={isExpanded ? 'Collapse' : 'Expand'}
                          >
                            {isExpanded ? '▲' : '▼'}
                          </button>
                        </div>
                      </div>

                      {/* Collapsible Features Tray */}
                      {isExpanded && (
                        <div className="perm-features-tray">
                          <div className="perm-features-intro">
                            <span>
                              {isKh
                                ? `កែសម្រួលសិទ្ធិលម្អិតសម្រាប់មុខងារនីមួយៗក្នុងផ្នែក ${mod.name}:`
                                : `Granular features under ${mod.name} module:`}
                            </span>
                          </div>

                          <div className="perm-features-list">
                            {mod.features.map((feat) => {
                              const featLevel =
                                formPermissions.features?.[feat.id] ||
                                currentModLevel ||
                                PERMISSION_LEVELS.NO_ACCESS;

                              return (
                                <div
                                  key={feat.id}
                                  className={`perm-feature-row level-${featLevel.toLowerCase()}`}
                                >
                                  <div className="perm-feat-info">
                                    <span className="perm-feat-icon">{feat.icon}</span>
                                    <div className="perm-feat-text">
                                      <div className="perm-feat-name-row">
                                        <strong className="perm-feat-name">{feat.name}</strong>
                                        <span className="perm-feat-kh">{feat.khName}</span>
                                      </div>
                                      <p className="perm-feat-desc">{feat.description}</p>
                                    </div>
                                  </div>

                                  {/* Feature Level 3-Way Segmented Control */}
                                  <div className="perm-tri-toggle feature-toggle">
                                    <button
                                      type="button"
                                      className={`tri-btn no-access ${
                                        featLevel === PERMISSION_LEVELS.NO_ACCESS ? 'selected' : ''
                                      }`}
                                      onClick={() =>
                                        handleFeatureLevelChange(
                                          mod.id,
                                          feat.id,
                                          PERMISSION_LEVELS.NO_ACCESS
                                        )
                                      }
                                      title={isKh ? 'គ្មានសិទ្ធិមើល' : 'No Read'}
                                    >
                                      🚫 <span>{t('roles.noRead')}</span>
                                    </button>
                                    <button
                                      type="button"
                                      className={`tri-btn read ${
                                        featLevel === PERMISSION_LEVELS.READ ? 'selected' : ''
                                      }`}
                                      onClick={() =>
                                        handleFeatureLevelChange(
                                          mod.id,
                                          feat.id,
                                          PERMISSION_LEVELS.READ
                                        )
                                      }
                                      title={isKh ? 'មើលតែប៉ុណ្ណោះ' : 'View Only'}
                                    >
                                      👁️ <span>{t('roles.viewOnly')}</span>
                                    </button>
                                    <button
                                      type="button"
                                      className={`tri-btn modify ${
                                        featLevel === PERMISSION_LEVELS.MODIFY ? 'selected' : ''
                                      }`}
                                      onClick={() =>
                                        handleFeatureLevelChange(
                                          mod.id,
                                          feat.id,
                                          PERMISSION_LEVELS.MODIFY
                                        )
                                      }
                                      title={isKh ? 'កែសម្រួលបាន' : 'Modify'}
                                    >
                                      ✏️ <span>{t('roles.modify')}</span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Form Footer */}
              <div className="modal-footer roles-form-footer">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={showList}
                >
                  {t('common.cancel')}
                </button>
                <button type="submit" className="btn primary" disabled={isSaving}>
                  {activeTab === 'create'
                    ? `✨ ${t('roles.newRole')}`
                    : `💾 ${t('common.save')}`}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
