import { createContext, useContext, useState } from 'react';

const RoleContext = createContext(null);

export function RoleProvider({ children }) {
  const [role, setRole] = useState('operator');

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
