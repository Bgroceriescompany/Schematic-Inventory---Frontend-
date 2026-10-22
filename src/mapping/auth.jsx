import { createContext, useContext, useEffect, useState } from 'react';
import { api, setToken, getToken } from './api';

const Ctx = createContext(null);
const USER_KEY = 'store_mapping_user';
const LOCAL_USERS_KEY = 'store_mapping_local_users';
const ALLOW_OFFLINE_LOGIN = import.meta.env.DEV;

const INITIAL_LOCAL_USERS = [
  { id: 1, username: 'admin', password: 'admin123', fullName: 'Store Manager', role: 'STORE_MANAGER', active: true, mustChangePassword: false },
  { id: 2, username: 'staff', password: 'staff123', fullName: 'Shelf Staff', role: 'SHELF_STAFF', active: true, mustChangePassword: false },
  { id: 3, username: 'stock', password: 'stock123', fullName: 'Stock Controller', role: 'STOCK_CONTROLLER', active: true, mustChangePassword: false },
  { id: 4, username: 'itdev', password: 'dev123', fullName: 'Alex Chen (IT Dev)', role: 'IT_DEV', active: true, mustChangePassword: false },
  { id: 5, username: 'designer', password: 'design123', fullName: 'Sarah Miller (Designer)', role: 'DESIGNER', active: true, mustChangePassword: false },
];

function getStoredLocalUsers() {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    if (!raw) {
      localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(INITIAL_LOCAL_USERS));
      return INITIAL_LOCAL_USERS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('Invalid local user directory');
    return parsed;
  } catch {
    return INITIAL_LOCAL_USERS;
  }
}

function saveStoredLocalUsers(users) {
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
}

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(() => {
    const saved = getToken();
    return !ALLOW_OFFLINE_LOGIN && saved === 'offline-demo-token' ? null : saved;
  });
  const [user, setUser] = useState(() => {
    if (!ALLOW_OFFLINE_LOGIN && getToken() === 'offline-demo-token') return null;
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (token && token !== 'offline-demo-token') {
      api.getMe()
        .then((userData) => {
          setUser(userData);
          localStorage.setItem(USER_KEY, JSON.stringify(userData));
        })
        .catch(() => {
          // Token expired or invalid
          if (!user) {
            logout();
          }
        });
    }
  }, [token]);

  const login = async (username, password) => {
    setIsLoading(true);
    const cleanUser = username.trim().toLowerCase();

    try {
      const res = await api.login(cleanUser, password);
      setTokenState(res.token);
      setToken(res.token);
      setUser(res.user);
      localStorage.setItem(USER_KEY, JSON.stringify(res.user));
      setIsLoading(false);
      return { success: true };
    } catch (err) {
      setIsLoading(false);
      // Fallback demo/local logins if backend is unreachable
      if (ALLOW_OFFLINE_LOGIN && err.message && (err.message.includes('Failed to fetch') || err.message.includes('NetworkError'))) {
        const localList = getStoredLocalUsers();
        const found = localList.find((u) => u.username.toLowerCase() === cleanUser && u.password === password);

        if (found) {
          if (!found.active) {
            return { success: false, error: 'User account is inactive' };
          }
          const sessionUser = {
            id: found.id,
            username: found.username,
            fullName: found.fullName,
            role: found.role,
            active: found.active,
            mustChangePassword: found.mustChangePassword,
          };
          const fakeToken = 'offline-demo-token';
          setTokenState(fakeToken);
          setToken(fakeToken);
          setUser(sessionUser);
          localStorage.setItem(USER_KEY, JSON.stringify(sessionUser));
          return { success: true };
        }
      }
      return { success: false, error: err.message || 'Login failed' };
    }
  };

  const logout = () => {
    setTokenState(null);
    setToken(null);
    setUser(null);
    localStorage.removeItem(USER_KEY);
  };

  const changePassword = async (currentPassword, newPassword) => {
    setIsLoading(true);
    if (!user) {
      setIsLoading(false);
      return { success: false, error: 'User not authenticated' };
    }

    try {
      await api.changePassword(currentPassword, newPassword, user.username);
      // Update session state
      const updatedUser = {
        ...user,
        mustChangePassword: false,
      };
      setUser(updatedUser);
      localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
      setIsLoading(false);
      return { success: true };
    } catch (err) {
      // Local fallback
      if (ALLOW_OFFLINE_LOGIN && (token === 'offline-demo-token' || (err.message && err.message.includes('Failed to fetch')))) {
        const localList = getStoredLocalUsers();
        const idx = localList.findIndex((u) => u.id === user.id || u.username === user.username);
        if (idx !== -1) {
          if (currentPassword && localList[idx].password !== currentPassword) {
            setIsLoading(false);
            return { success: false, error: 'Current password is incorrect' };
          }
          localList[idx].password = newPassword;
          localList[idx].mustChangePassword = false;
          saveStoredLocalUsers(localList);

          const updatedUser = {
            ...user,
            mustChangePassword: false,
          };
          setUser(updatedUser);
          localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
          setIsLoading(false);
          return { success: true };
        }
      }
      setIsLoading(false);
      return { success: false, error: err.message || 'Failed to change password' };
    }
  };

  const getUsers = async () => {
    if (token !== 'offline-demo-token') {
      return await api.getUsers();
    } else {
      // Return local stored users
      const list = getStoredLocalUsers();
      return list.map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        role: u.role,
        active: u.active,
        mustChangePassword: u.mustChangePassword,
      }));
    }
  };

  const createUser = async (data) => {
    if (token !== 'offline-demo-token') {
      return await api.createUser(data);
    } else {
      // Local fallback
      const list = getStoredLocalUsers();
      const cleanU = data.username.trim().toLowerCase();
      if (!cleanU || !data.fullName?.trim()) throw new Error('Username and full name are required');
      if (!data.password || data.password.trim().length < 4) throw new Error('Initial password must be at least 4 characters');
      if (list.some((u) => u.username.toLowerCase() === cleanU)) {
        throw new Error(`Username "${cleanU}" already exists`);
      }
      const newRec = {
        id: Date.now(),
        username: cleanU,
        password: data.password,
        fullName: data.fullName.trim(),
        role: data.role.toUpperCase(),
        active: true,
        mustChangePassword: true, // Required password change on first login!
      };
      list.push(newRec);
      saveStoredLocalUsers(list);
      return {
        id: newRec.id,
        username: newRec.username,
        fullName: newRec.fullName,
        role: newRec.role,
        active: newRec.active,
        mustChangePassword: newRec.mustChangePassword,
      };
    }
  };

  const resetUserPassword = async (userId, newPassword) => {
    if (token !== 'offline-demo-token') {
      const updated = await api.resetPassword(userId, newPassword);
      if (user && String(user.id) === String(userId)) {
        setUser(updated);
        localStorage.setItem(USER_KEY, JSON.stringify(updated));
      }
      return updated;
    } else {
      // Local fallback
      const list = getStoredLocalUsers();
      if (!newPassword || newPassword.trim().length < 4) throw new Error('New password must be at least 4 characters');
      const idx = list.findIndex((u) => u.id === userId);
      if (idx === -1) throw new Error('User not found');
      list[idx].password = newPassword;
      list[idx].mustChangePassword = true; // Mark that user must change password!
      saveStoredLocalUsers(list);

      // If resetting the currently logged in user, also update session
      if (user && user.id === userId) {
        const updated = { ...user, mustChangePassword: true };
        setUser(updated);
        localStorage.setItem(USER_KEY, JSON.stringify(updated));
      }

      return {
        id: list[idx].id,
        username: list[idx].username,
        fullName: list[idx].fullName,
        role: list[idx].role,
        active: list[idx].active,
        mustChangePassword: list[idx].mustChangePassword,
      };
    }
  };

  const updateUser = async (userId, data) => {
    if (token !== 'offline-demo-token') {
      const updated = await api.updateUser(userId, data);
      if (user && String(user.id) === String(userId)) {
        setUser(updated);
        localStorage.setItem(USER_KEY, JSON.stringify(updated));
      }
      return updated;
    } else {
      // Local fallback
      const list = getStoredLocalUsers();
      const idx = list.findIndex((u) => u.id === userId);
      if (idx === -1) throw new Error('User not found');
      if (data.fullName !== undefined) list[idx].fullName = data.fullName;
      if (data.role !== undefined) list[idx].role = data.role;
      if (data.active !== undefined) list[idx].active = data.active;
      saveStoredLocalUsers(list);

      if (user && user.id === userId) {
        const updated = {
          ...user,
          fullName: list[idx].fullName,
          role: list[idx].role,
          active: list[idx].active,
        };
        setUser(updated);
        localStorage.setItem(USER_KEY, JSON.stringify(updated));
      }

      return {
        id: list[idx].id,
        username: list[idx].username,
        fullName: list[idx].fullName,
        role: list[idx].role,
        active: list[idx].active,
        mustChangePassword: list[idx].mustChangePassword,
      };
    }
  };

  const deleteUser = async (userId) => {
    if (token !== 'offline-demo-token') {
      await api.deleteUser(userId);
    } else {
      const list = getStoredLocalUsers();
      const target = list.find((u) => u.id === userId);
      if (target && target.username.toLowerCase() === 'admin') {
        throw new Error('Cannot delete default admin user');
      }
      const filtered = list.filter((u) => u.id !== userId);
      saveStoredLocalUsers(filtered);
    }
  };

  return (
    <Ctx.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        mustChangePassword: !!user?.mustChangePassword,
        isLoading,
        login,
        logout,
        changePassword,
        getUsers,
        createUser,
        resetUserPassword,
        updateUser,
        deleteUser,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used within AuthProvider');
  return c;
}
