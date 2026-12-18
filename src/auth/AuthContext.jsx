import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { authApi } from '../api/endpoints';
import { tokenStore } from '../api/client';
import { ACCOUNT_SUSPENDED_EVENT } from '../utils/apiErrors';

const AuthContext = createContext(null);

// Unified console (admin + branch + warehouse in one app): these four
// roles sign in through the single login page and are routed to their
// own section. Every other role is refused at login with an honest
// message and its tokens are never stored. Server-side role/permission
// enforcement already exists on every endpoint; this is defense-in-depth.
export const STAFF_ROLES = ['admin', 'branch_manager', 'employee', 'warehouse_keeper'];

export function homeRouteForRole(role) {
  switch (role) {
    case 'admin': return '#/admin/dashboard';
    case 'branch_manager': return '#/branch/trips';
    case 'employee': return '#/branch/console';
    case 'warehouse_keeper': return '#/warehouse/transfers';
    default: return '#/login';
  }
}

export function sectionForRole(role) {
  switch (role) {
    case 'admin': return '/admin';
    case 'branch_manager':
    case 'employee': return '/branch';
    case 'warehouse_keeper': return '/warehouse';
    default: return null;
  }
}

const ROLE_REFUSAL = {
  customer: 'حسابات العملاء تستخدم تطبيق «يداً بيد» للجوال، وليس لوحة التحكم هذه.',
  courier: 'حسابات الموصلين تستخدم تطبيق التوصيل للجوال، وليس لوحة التحكم هذه.',
  driver: 'حسابات السائقين تستخدم تطبيق السائق للجوال، وليس لوحة التحكم هذه.',
};
const ROLE_REFUSAL_EN = {
  customer: 'Customer accounts use the Ydan Biad mobile app, not this console.',
  courier: 'Courier accounts use the delivery mobile app, not this console.',
  driver: 'Driver accounts use the driver mobile app, not this console.',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = tokenStore.user;
    return stored && STAFF_ROLES.includes(stored.role) ? stored : null;
  });

  // The API client clears stored tokens and redirects to #/login when a
  // mid-session request reports the account suspended; drop the in-memory
  // user too, or the shell would bounce #/login straight back home.
  useEffect(() => {
    const onSuspended = () => setUser(null);
    window.addEventListener(ACCOUNT_SUSPENDED_EVENT, onSuspended);
    return () => window.removeEventListener(ACCOUNT_SUSPENDED_EVENT, onSuspended);
  }, []);

  // Confirm the stored session against the server on load so routing
  // follows the account's current role, not a stale local copy.
  useEffect(() => {
    if (!tokenStore.access) return;
    let alive = true;
    authApi.me()
      .then((data) => {
        if (!alive) return;
        const fresh = data.data || data;
        if (!STAFF_ROLES.includes(fresh?.role)) {
          tokenStore.clear();
          setUser(null);
          window.location.hash = '#/login';
          return;
        }
        tokenStore.save({ user: fresh });
        setUser(fresh);
      })
      .catch(() => {
        if (alive && !tokenStore.access) setUser(null);
      });
    return () => { alive = false; };
  }, []);

  const login = useCallback(async (phone, password) => {
    const data = await authApi.login(phone, password);
    if (!STAFF_ROLES.includes(data.user?.role)) {
      // Do not persist tokens for roles this console is not built for.
      const err = new Error(
        ROLE_REFUSAL[data.user?.role] ||
          'هذا الحساب غير مصرّح له باستخدام لوحة التحكم.',
      );
      err.messageEn =
        ROLE_REFUSAL_EN[data.user?.role] ||
        'This account is not authorized to use this console.';
      err.code = 'ROLE_NOT_ALLOWED';
      throw err;
    }
    tokenStore.save(data);
    setUser(data.user);
    return data.user;
  }, []);

  const [loggingOut, setLoggingOut] = useState(false);
  const loggingOutRef = useRef(false);
  const logout = useCallback(async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    setLoggingOut(true);
    try { await authApi.logout(); } catch { /* session may already be gone */ }
    tokenStore.clear();
    setUser(null);
    window.location.hash = '#/login';
    loggingOutRef.current = false;
    setLoggingOut(false);
  }, []);

  const refreshUser = useCallback(async () => {
    const data = await authApi.me();
    const fresh = data.data || data;
    tokenStore.save({ user: fresh });
    setUser(fresh);
    return fresh;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        logout,
        loggingOut,
        refreshUser,
        isAdmin: user?.role === 'admin',
        isBranchManager: user?.role === 'branch_manager',
        isEmployee: user?.role === 'employee',
        isKeeper: user?.role === 'warehouse_keeper',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
