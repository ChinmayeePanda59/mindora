import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/authApi.js';
import {
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../api/client.js';

const AuthContext = createContext(null);

export const ROLE_HOME_ROUTES = {
  student: '/student',
  mentor: '/mentor',
  counsellor: '/counsellor',
  admin: '/admin',
};

export function getHomePathForRole(role) {
  return ROLE_HOME_ROUTES[role] || '/login';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [isBootstrapping, setIsBootstrapping] = useState(() => Boolean(getStoredToken()));
  const [authError, setAuthError] = useState(null);
  const [sessionNotice, setSessionNotice] = useState(null);

  const logout = useCallback((notice = null) => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setAuthError(null);
    setSessionNotice(notice);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((apiError) => {
      logout(apiError?.message || 'Your session expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const verifySession = useCallback(async () => {
    const existingToken = getStoredToken();
    if (!existingToken) {
      setIsBootstrapping(false);
      return;
    }

    setIsBootstrapping(true);
    try {
      const { user: profile } = await authApi.getMe();
      setUser(profile);
      setToken(existingToken);
      setSessionNotice(null);
    } catch (err) {
      // If 401, interceptor already cleared session; if network/503, keep error visible
      if (err?.status === 401) {
        setStoredToken(null);
        setToken(null);
        setUser(null);
      } else {
        setAuthError(err?.message || 'Could not verify current session.');
      }
    } finally {
      setIsBootstrapping(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession]);

  const login = useCallback(async ({ email, password }) => {
    setAuthError(null);
    setSessionNotice(null);
    const data = await authApi.login({ email, password });
    setStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    setAuthError(null);
    setSessionNotice(null);
    const data = await authApi.register(payload);
    setStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setSessionNotice(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      isBootstrapping,
      authError,
      sessionNotice,
      login,
      register,
      logout,
      clearAuthError,
      refreshProfile: verifySession,
    }),
    [
      user,
      token,
      isBootstrapping,
      authError,
      sessionNotice,
      login,
      register,
      logout,
      clearAuthError,
      verifySession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
