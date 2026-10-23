import { ListPagination, useListPagination } from '../components/ListPagination'
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../mapping/auth';
import { Avatar, EmptyState, PageHeader, SearchBox, StatCard, StatGrid } from '../components/ui';
import { useLang } from '../mapping/i18n';
import { RoleBadge, useRoles } from '../mapping/roles';
import RoleManagementModal from '../components/RoleManagementModal';
<<<<<<< HEAD
import { SESSION_TIMEOUT_OPTIONS, sessionMinutes } from '../utils/accountSession';
import './UsersPage.css';
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278

function generateRandomPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let rand = '';
  for (let i = 0; i < 6; i++) rand += chars.charAt(Math.floor(Math.random() * chars.length));
  return `BG@${rand}`;
}

export default function UsersPage() {
  const { user: currentUser, getUsers, createUser, resetUserPassword, updateUser, deleteUser } = useAuth();
  const { t } = useLang();
  const { roles, getRole, canModifyModule, canModifyFeature, isRoleAdmin } = useRoles();

  const canModifyUsers = isRoleAdmin(currentUser?.role) || canModifyModule(currentUser?.role, 'users');
  const canCreateUser = isRoleAdmin(currentUser?.role) || canModifyFeature(currentUser?.role, 'users_create', 'users');
  const canManageRoles = isRoleAdmin(currentUser?.role) || canModifyFeature(currentUser?.role, 'users_role_manage', 'users');
  const canEditUser = isRoleAdmin(currentUser?.role) || canModifyFeature(currentUser?.role, 'users_edit', 'users');
  const canDeleteUser = isRoleAdmin(currentUser?.role) || canModifyFeature(currentUser?.role, 'users_delete', 'users');
  const canResetPwd = isRoleAdmin(currentUser?.role) || canModifyFeature(currentUser?.role, 'users_reset_password', 'users');

  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [onlyPendingPwd, setOnlyPendingPwd] = useState(false);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showRolesModal, setShowRolesModal] = useState(false);
  const [userToReset, setUserToReset] = useState(null);
  const [userToEdit, setUserToEdit] = useState(null);

  // Form states
  const [newUsername, setNewUsername] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState('SHELF_STAFF');
<<<<<<< HEAD
  const [newSessionTimeout, setNewSessionTimeout] = useState(5);
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
  const [newPassword, setNewPassword] = useState(() => generateRandomPassword());

  const [resetPwdValue, setResetPwdValue] = useState(() => generateRandomPassword());
  const [editFullName, setEditFullName] = useState('');
  const [editRole, setEditRole] = useState('SHELF_STAFF');
  const [editActive, setEditActive] = useState(true);
<<<<<<< HEAD
  const [editSessionTimeout, setEditSessionTimeout] = useState(5);
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278

  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const loadUsers = async () => {
    setIsLoading(true);
    try {
      const data = await getUsers();
      setUsers(data);
    } catch (err) {
      setNotice({ kind: 'error', text: err.message || 'Failed to load users' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice({ kind: 'error', text: 'Copy is unavailable. Select and copy the password manually.' });
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setNotice(null);
    try {
      await createUser({
        username: newUsername,
        password: newPassword,
        fullName: newFullName,
        role: newRole,
<<<<<<< HEAD
        sessionTimeoutMinutes: newSessionTimeout,
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
      });
      setNotice({ kind: 'success', text: t('users.createdSuccess') });
      setShowCreateModal(false);
      setNewUsername('');
      setNewFullName('');
<<<<<<< HEAD
      setNewSessionTimeout(5);
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
      setNewPassword(generateRandomPassword());
      loadUsers();
    } catch (err) {
      setNotice({ kind: 'error', text: err.message || 'Failed to create user' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (!userToReset || isSaving) return;
    setIsSaving(true);
    setNotice(null);
    try {
      await resetUserPassword(userToReset.id, resetPwdValue);
      setNotice({
        kind: 'success',
        text: t('users.resetSuccess', { name: userToReset.fullName || userToReset.username }),
      });
      setUserToReset(null);
      setResetPwdValue(generateRandomPassword());
      loadUsers();
    } catch (err) {
      setNotice({ kind: 'error', text: err.message || 'Failed to reset password' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!userToEdit || isSaving) return;
    setIsSaving(true);
    setNotice(null);
    try {
      await updateUser(userToEdit.id, {
        fullName: editFullName,
        role: editRole,
        active: editActive,
<<<<<<< HEAD
        sessionTimeoutMinutes: editSessionTimeout,
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
      });
      setNotice({ kind: 'success', text: t('users.updatedSuccess') });
      setUserToEdit(null);
      loadUsers();
    } catch (err) {
      setNotice({ kind: 'error', text: err.message || 'Failed to update user' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (u) => {
    if (window.confirm(t('users.confirmDelete', { name: u.fullName || u.username }))) {
      try {
        await deleteUser(u.id);
        setNotice({ kind: 'success', text: t('users.deletedSuccess') });
        loadUsers();
      } catch (err) {
        setNotice({ kind: 'error', text: err.message || 'Failed to delete user' });
      }
    }
  };

  // Filtered users
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (onlyPendingPwd && !u.mustChangePassword) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          u.username.toLowerCase().includes(q) ||
          (u.fullName && u.fullName.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [users, search, roleFilter, onlyPendingPwd]);

  const pagination = useListPagination(filteredUsers, JSON.stringify([search, roleFilter, onlyPendingPwd]))

  // KPIs
  const totalUsers = users.length;
  const activeCount = users.filter((u) => u.active !== false).length;
  const pendingPwdCount = users.filter((u) => u.mustChangePassword).length;
  const rolesCount = roles.length;

  return (
    <div className="page">
      <PageHeader
        icon="shield"
        eyebrow={t('users.adminModule')}
        title={t('users.title')}
        desc={t('users.pageDesc')}
        actions={
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {canManageRoles && (
              <button
                className="btn ghost lg"
                onClick={() => setShowRolesModal(true)}
                title={t('roles.manageRoles')}
              >
                🎭 {t('roles.manageRoles')} <span className="count-pill">{roles.length}</span>
              </button>
            )}
            {canCreateUser && (
              <button
                className="btn primary lg"
                onClick={() => {
                  setNotice(null);
                  setNewPassword(generateRandomPassword());
                  setShowCreateModal(true);
                }}
              >
                ➕ {t('users.newUser')}
              </button>
            )}
            {!canModifyUsers && (
              <span className="badge info" style={{ padding: '6px 12px', fontSize: 13 }}>
                👁️ View Only Mode
              </span>
            )}
          </div>
        }
      />

      <StatGrid>
        <StatCard icon="shield" tone="green" label={t('users.statTotal')} value={totalUsers} />
        <StatCard
          icon="tick"
          tone="blue"
          label={t('users.statActive')}
          value={activeCount}
          progress={totalUsers ? (activeCount / totalUsers) * 100 : 100}
        />
        <StatCard
          icon="lock"
          tone="orange"
          label={t('users.statPendingPwd')}
          value={pendingPwdCount}
          hint={pendingPwdCount > 0 ? '⚠️ Action Required' : '✅ All Set'}
          progress={totalUsers ? (pendingPwdCount / totalUsers) * 100 : 0}
        />
        <StatCard icon="target" tone="purple" label={t('users.statRoles')} value={rolesCount} />
      </StatGrid>

      {notice && <div className={`notice ${notice.kind}`}>{notice.text}</div>}

      <div className="filter-bar card no-print">
        <div className="zone-chips user-role-filters">
          <button
            className={`chip ${roleFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setRoleFilter('ALL')}
          >
            {t('roles.allRoles')} ({users.length})
          </button>
          {roles.map((r) => {
            const count = users.filter((u) => u.role === r.id).length;
            return (
              <button
                key={r.id}
                className={`chip ${roleFilter === r.id ? 'active' : ''}`}
                onClick={() => setRoleFilter(r.id)}
              >
                {r.icon} {t(`role.${r.id}`) || r.name} {count > 0 && <span className="chip-count">({count})</span>}
              </button>
            );
          })}
          <button
            className="chip ghost add-role-chip"
            onClick={() => setShowRolesModal(true)}
            title={t('roles.newRole')}
          >
            ➕ {t('roles.newRole')}
          </button>
        </div>

        <span className="spacer" />

        <label className="switch">
          <input
            type="checkbox"
            checked={onlyPendingPwd}
            onChange={(e) => setOnlyPendingPwd(e.target.checked)}
          />
          <span className="switch-track" />
          <span>{t('users.mustChange')}</span>
        </label>

        <SearchBox value={search} onChange={setSearch} placeholder={t('ui.search')} />
      </div>

      <section className="card list-card">
        <div className="card-head">
          <h3>
            👥 {t('users.title')} <span className="count-pill">{filteredUsers.length}</span>
          </h3>
        </div>

        {isLoading ? (
          <div className="loading-state">
            <span className="spinner" /> {t('users.loading')}
          </div>
        ) : filteredUsers.length === 0 ? (
          <EmptyState
            icon="shield"
            title={users.length === 0 ? t('common.empty') : t('ui.noResults')}
            desc={users.length === 0 ? t('users.pageDesc') : t('ui.tryAgain')}
            action={
              users.length === 0 ? (
                <button className="btn primary" onClick={() => setShowCreateModal(true)}>
                  ➕ {t('users.newUser')}
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap">
<<<<<<< HEAD
            <table className="grid users-accounts-table">
=======
            <table className="grid">
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
              <thead>
                <tr>
                  <th>{t('users.userCol')}</th>
                  <th>{t('users.role')}</th>
                  <th>{t('users.status')}</th>
                  <th>{t('users.security')}</th>
<<<<<<< HEAD
                  <th>{t('session.timeout')}</th>
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
                  <th style={{ textAlign: 'right' }}>{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {pagination.items.map((u) => {
                  const isCurrent = currentUser?.id === u.id || currentUser?.username === u.username;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="product-cell">
                          <Avatar text={u.fullName || u.username} seed={u.username} />
                          <div>
                            <strong>
                              {u.fullName || u.username} {isCurrent && <span className="you-pill">(You)</span>}
                            </strong>
                            <span className="mono text-muted">@{u.username}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <RoleBadge roleId={u.role} showAdminBadge={true} />
                      </td>
                      <td>
                        <span className={`status-badge ${u.active !== false ? 'active' : 'inactive'}`}>
                          <i className={`dot ${u.active !== false ? 'mapped' : 'empty'}`} />
                          {u.active !== false ? t('users.active') : t('users.inactive')}
                        </span>
                      </td>
                      <td>
                        {u.mustChangePassword ? (
                          <span className="badge warning" title={t('users.tempPasswordHint')}>
                            ⚠️ {t('users.mustChange')}
                          </span>
                        ) : (
                          <span className="badge strong" title="Password configured">
                            🛡️ {t('users.secure')}
                          </span>
                        )}
                      </td>
<<<<<<< HEAD
                      <td>{t('session.minutes', { count: sessionMinutes(u.sessionTimeoutMinutes) })}</td>
                      <td className="users-actions-cell">
                        <div className="users-row-actions">
=======
                      <td className="actions end">
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
                        {canResetPwd && (
                          <button
                            className="btn small"
                            title="Reset user password"
                            onClick={() => {
                              setNotice(null);
                              setUserToReset(u);
                              setResetPwdValue(generateRandomPassword());
                            }}
                          >
                            🔑 {t('users.resetPassword')}
                          </button>
                        )}
                        {canEditUser && (
                          <button
                            className="icon-btn"
                            title={t('common.edit')}
                            onClick={() => {
                              setNotice(null);
                              setUserToEdit(u);
                              setEditFullName(u.fullName || '');
                              setEditRole(u.role || 'SHELF_STAFF');
                              setEditActive(u.active !== false);
<<<<<<< HEAD
                              setEditSessionTimeout(sessionMinutes(u.sessionTimeoutMinutes));
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
                            }}
                          >
                            ✏️
                          </button>
                        )}
                        {canDeleteUser && (
                          <button
                            className="icon-btn danger"
                            disabled={u.username === 'admin'}
                            title={u.username === 'admin' ? 'Primary admin cannot be deleted' : t('common.delete')}
                            onClick={() => handleDelete(u)}
                          >
                            🗑️
                          </button>
                        )}
                        {!canModifyUsers && (
                          <span className="text-muted" style={{ fontSize: 12 }}>
                            👁️ {t('roles.viewOnly')}
                          </span>
                        )}
<<<<<<< HEAD
                        </div>
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
              <ListPagination pagination={pagination} />
          </div>
        )}
      </section>

      {/* ---------- CREATE USER MODAL ---------- */}
      {showCreateModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h4>➕ {t('users.newUser')}</h4>
              <button
                type="button"
                className="btn-close"
                onClick={() => setShowCreateModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateSubmit}>
              {notice?.kind === 'error' && <div className="notice error" role="alert">{notice.text}</div>}
              <div className="modal-body stack">
                <label className="field">
                  <span>{t('users.username')} *</span>
                  <input
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                    placeholder="e.g. jonsnow"
                    required
                    autoFocus
                  />
                </label>

                <label className="field">
                  <span>{t('users.fullName')} *</span>
                  <input
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="e.g. Jon Snow"
                    required
                  />
                </label>

                <label className="field">
                  <span>{t('users.role')} *</span>
                  <select value={newRole} onChange={(e) => setNewRole(e.target.value)}>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.icon} {t(`role.${r.id}`) || r.name} {r.isAdmin ? '👑 [Admin]' : ''}
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const selectedDef = getRole(newRole);
                    return (
                      <div className="role-select-helper">
                        <RoleBadge roleId={newRole} showAdminBadge={true} size="sm" />
                        <span className="role-helper-desc">
                          {selectedDef?.description || (selectedDef?.isAdmin ? 'Has administrator permissions' : 'Standard member access')}
                        </span>
                      </div>
                    );
                  })()}
                </label>

<<<<<<< HEAD
                <label className="field">
                  <span>{t('session.timeout')}</span>
                  <select value={newSessionTimeout} onChange={e => setNewSessionTimeout(Number(e.target.value))}>
                    {SESSION_TIMEOUT_OPTIONS.map(minutes => <option key={minutes} value={minutes}>{t('session.minutes', { count: minutes })}</option>)}
                  </select>
                  <small>{t('session.hint')}</small>
                </label>

=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
                <div className="temp-pwd-box">
                  <div className="temp-pwd-head">
                    <label className="field" style={{ flex: 1 }}>
                      <span>{t('users.tempPassword')} *</span>
                      <div className="input-with-copy">
                        <input
                          className="mono"
                          value={newPassword}
                          minLength={4}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                        />
                        <button
                          type="button"
                          className="btn small ghost"
                          onClick={() => setNewPassword(generateRandomPassword())}
                          title="Generate new random"
                        >
                          🎲
                        </button>
                        <button
                          type="button"
                          className="btn small primary"
                          onClick={() => handleCopy(newPassword)}
                        >
                          {copied ? '✅' : '📋'}
                        </button>
                      </div>
                    </label>
                  </div>
                  <p className="field-hint">
                    ℹ️ <strong>{t('users.tempPasswordHint')}</strong>
                  </p>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setShowCreateModal(false)}
                >
                  {t('common.cancel')}
                </button>
                <button type="submit" className="btn primary" disabled={isSaving}>
                  ✨ {t('users.addUser')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------- RESET PASSWORD MODAL ---------- */}
      {userToReset && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h4>🔑 {t('users.resetPassword')}</h4>
              <button type="button" className="btn-close" onClick={() => setUserToReset(null)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleResetSubmit}>
              {notice?.kind === 'error' && <div className="notice error" role="alert">{notice.text}</div>}
              <div className="modal-body stack">
                <div className="user-summary-card">
                  <Avatar text={userToReset.fullName || userToReset.username} seed={userToReset.username} />
                  <div>
                    <strong>{userToReset.fullName}</strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                      <span className="mono text-muted">@{userToReset.username}</span>
                      <RoleBadge roleId={userToReset.role} size="sm" showAdminBadge={true} />
                    </div>
                  </div>
                </div>

                <div className="temp-pwd-box">
                  <label className="field">
                    <span>{t('users.tempPassword')} *</span>
                    <div className="input-with-copy">
                      <input
                        className="mono"
                        value={resetPwdValue}
                        onChange={(e) => setResetPwdValue(e.target.value)}
                        required
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn small ghost"
                        onClick={() => setResetPwdValue(generateRandomPassword())}
                        title="Generate random password"
                      >
                        🎲
                      </button>
                      <button
                        type="button"
                        className="btn small primary"
                        onClick={() => handleCopy(resetPwdValue)}
                      >
                        {copied ? '✅ Copied' : '📋 Copy'}
                      </button>
                    </div>
                  </label>
                  <p className="field-hint alert-hint">
                    ⚠️ <strong>{t('users.tempPasswordHint')}</strong>
                  </p>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn ghost" onClick={() => setUserToReset(null)}>
                  {t('common.cancel')}
                </button>
                <button type="submit" className="btn primary" disabled={isSaving}>
                  🔑 {t('users.saveForce')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------- EDIT USER MODAL ---------- */}
      {userToEdit && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h4>✏️ {t('users.editUser')}</h4>
              <button type="button" className="btn-close" onClick={() => setUserToEdit(null)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleEditSubmit}>
              {notice?.kind === 'error' && <div className="notice error" role="alert">{notice.text}</div>}
              <div className="modal-body stack">
                <label className="field">
                  <span>{t('users.username')}</span>
                  <input className="mono" value={userToEdit.username} disabled />
                </label>

                <label className="field">
                  <span>{t('users.fullName')}</span>
                  <input
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    required
                    autoFocus
                  />
                </label>

                <label className="field">
                  <span>{t('users.role')}</span>
                  <select value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.icon} {t(`role.${r.id}`) || r.name} {r.isAdmin ? '👑 [Admin]' : ''}
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const selectedDef = getRole(editRole);
                    return (
                      <div className="role-select-helper">
                        <RoleBadge roleId={editRole} showAdminBadge={true} size="sm" />
                        <span className="role-helper-desc">
                          {selectedDef?.description || (selectedDef?.isAdmin ? 'Has administrator permissions' : 'Standard member access')}
                        </span>
                      </div>
                    );
                  })()}
                </label>

<<<<<<< HEAD
                <label className="field">
                  <span>{t('session.timeout')}</span>
                  <select value={editSessionTimeout} onChange={e => setEditSessionTimeout(Number(e.target.value))}>
                    {SESSION_TIMEOUT_OPTIONS.map(minutes => <option key={minutes} value={minutes}>{t('session.minutes', { count: minutes })}</option>)}
                  </select>
                  <small>{t('session.hint')}</small>
                </label>

=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
                <label className="checkbox-label" style={{ marginTop: 6 }}>
                  <input
                    type="checkbox"
                    checked={editActive}
                    onChange={(e) => setEditActive(e.target.checked)}
                  />
                  <span>{t('users.accountActive')}</span>
                </label>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn ghost" onClick={() => setUserToEdit(null)}>
                  {t('common.cancel')}
                </button>
                <button type="submit" className="btn primary" disabled={isSaving}>
                  💾 {t('common.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------- ROLE MANAGEMENT MODAL ---------- */}
      <RoleManagementModal
        isOpen={showRolesModal}
        onClose={() => setShowRolesModal(false)}
        users={users}
        onRoleCreated={(newRoleId) => {
          setNewRole(newRoleId);
        }}
      />
    </div>
  );
}
