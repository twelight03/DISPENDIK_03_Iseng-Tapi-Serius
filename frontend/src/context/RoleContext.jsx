import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearAuthSession,
  fetchCurrentUser,
  getStoredToken,
  getStoredUser,
  isApiConfigured,
  login as apiLogin,
} from '../services/lenteraApi';

const RoleContext = createContext(null);

export function RoleProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [token, setToken] = useState(() => getStoredToken());
  const [role, setRoleState] = useState(() => {
    const storedUser = getStoredUser();
    if (storedUser?.role) return String(storedUser.role).toLowerCase();
    try {
      return window.sessionStorage.getItem('lentera_role') || 'operator';
    } catch {
      return 'operator';
    }
  });

  useEffect(() => {
    if (!token || !isApiConfigured()) return;
    let active = true;
    fetchCurrentUser()
      .then((res) => {
        if (!active || !res?.data) return;
        setUser(res.data);
        const nextRole = String(res.data.role || 'operator').toLowerCase();
        setRoleState(nextRole);
        try {
          window.sessionStorage.setItem('lentera_user', JSON.stringify(res.data));
          window.sessionStorage.setItem('lentera_role', nextRole);
        } catch {
          // Abaikan
        }
      })
      .catch(() => {
        if (!active) return;
        clearAuthSession();
        setToken('');
        setUser(null);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const setRole = useCallback((nextRole) => {
    setRoleState(nextRole);
    try {
      window.sessionStorage.setItem('lentera_role', nextRole);
    } catch {
      // Abaikan jika sessionStorage tidak tersedia
    }
  }, []);

  const loginUser = useCallback(async (username, password) => {
    const res = await apiLogin(username, password);
    const nextToken = res?.data?.accessToken || '';
    const nextUser = res?.data?.user || null;
    const nextRole = String(nextUser?.role || 'operator').toLowerCase();
    setToken(nextToken);
    setUser(nextUser);
    setRoleState(nextRole);
    return nextUser;
  }, []);

  const logoutUser = useCallback(() => {
    clearAuthSession();
    setToken('');
    setUser(null);
  }, []);

  return (
    <RoleContext.Provider
      value={{
        role,
        setRole,
        user,
        token,
        isAuthenticated: Boolean(token && user),
        loginUser,
        logoutUser,
        isOperator: role === 'operator',
        isPimpinan: role === 'pimpinan',
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error('useRole harus digunakan di dalam RoleProvider');
  }
  return ctx;
}
