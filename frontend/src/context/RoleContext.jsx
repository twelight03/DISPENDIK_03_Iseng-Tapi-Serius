import { createContext, useContext, useState } from 'react';

const RoleContext = createContext(null);

export function RoleProvider({ children }) {
  const [role, setRoleState] = useState(() => {
    try {
      return window.sessionStorage.getItem('lentera_role') || 'operator';
    } catch {
      return 'operator';
    }
  });

  const setRole = (nextRole) => {
    setRoleState(nextRole);
    try {
      window.sessionStorage.setItem('lentera_role', nextRole);
    } catch {
      // Abaikan jika sessionStorage tidak tersedia
    }
  };

  return (
    <RoleContext.Provider
      value={{
        role,
        setRole,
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
