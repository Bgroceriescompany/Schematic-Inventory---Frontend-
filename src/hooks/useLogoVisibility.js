import { useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '../mapping/auth';
import { useRoles } from '../mapping/roles';

const changed = 'bg-logo-visibility-changed';
const memory = new Map();
const loginKey = 'bg-login-hide-logo';
function subscribe(listener) {
  window.addEventListener(changed, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener('storage', listener);
  };
}

// Admin account preference plus the last admin's choice for the signed-out screen.
export function useLogoVisibility() {
  const { user } = useAuth();
  const { formatRole, isRoleAdmin } = useRoles();
  const isAdmin = Boolean(user && (formatRole(user.role)?.isAdmin || isRoleAdmin(user.role)));
  const key = user ? `bg-hide-logo:${user.id ?? user.username}` : loginKey;
  const read = () => {
    try { return localStorage.getItem(key) === 'true'; }
    catch { return memory.get(key) === true; }
  };
  const hidden = useSyncExternalStore(subscribe, read, () => false);
  useEffect(() => {
    if (!isAdmin) return;
    memory.set(loginKey, hidden);
    try { localStorage.setItem(loginKey, String(hidden)); } catch { /* Session fallback. */ }
  }, [isAdmin, hidden, key]);
  return {
    isAdmin,
    logoHidden: (!user || isAdmin) && hidden,
    toggleLogo: () => {
      if (!isAdmin) return;
      const next = !read();
      memory.set(key, next);
      memory.set(loginKey, next);
      try {
        localStorage.setItem(key, String(next));
        localStorage.setItem(loginKey, String(next));
      } catch { /* Session fallback. */ }
      window.dispatchEvent(new Event(changed));
    },
  };
}
