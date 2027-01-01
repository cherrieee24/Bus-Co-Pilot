import { createContext, useContext, useState, type ReactNode } from 'react';

/**
 * Role and active-bus selector stored in React context + localStorage.
 * Allows Drivers to pick which bus they are operating without login.
 */
export type UserRole = 'driver' | 'mechanic' | 'manager' | 'route_planner';

interface RoleContextValue {
  role: UserRole | null;
  setRole: (role: UserRole | null) => void;
  selectedBusId: string | null;
  setSelectedBusId: (busId: string | null) => void;
}

const ROLE_KEY = 'fleet-user-role';
const BUS_KEY = 'fleet-driver-bus-id';

const RoleContext = createContext<RoleContextValue | null>(null);

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<UserRole | null>(() => {
    const saved = window.localStorage.getItem(ROLE_KEY);
    if (
      saved === 'driver' ||
      saved === 'mechanic' ||
      saved === 'manager' ||
      saved === 'route_planner'
    ) {
      return saved;
    }
    return null;
  });

  const [selectedBusId, setSelectedBusIdState] = useState<string | null>(() => {
    return window.localStorage.getItem(BUS_KEY);
  });

  const setRole = (next: UserRole | null) => {
    setRoleState(next);
    if (next) {
      window.localStorage.setItem(ROLE_KEY, next);
    } else {
      window.localStorage.removeItem(ROLE_KEY);
    }
  };

  const setSelectedBusId = (busId: string | null) => {
    setSelectedBusIdState(busId);
    if (busId) {
      window.localStorage.setItem(BUS_KEY, busId);
    } else {
      window.localStorage.removeItem(BUS_KEY);
    }
  };

  return (
    <RoleContext.Provider value={{ role, setRole, selectedBusId, setSelectedBusId }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error('useRole must be used within RoleProvider');
  }
  return ctx;
}
