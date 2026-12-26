/**
 * Global authentication state and role helpers.
 *
 * On initial mount, attempts a silent token refresh via the HttpOnly refresh
 * cookie so users stay signed in across page reloads without storing tokens in
 * localStorage.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  requestTokenRefresh,
  setAccessToken,
  setUnauthorizedHandler,
} from "../services/api";
import { authApi } from "../services/endpoints";
import { resolveRoleName } from "../utils/format";

const AuthContext = createContext(null);

export function AuthProvider({ children, skipInitialRefresh = false }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!skipInitialRefresh);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  // Register global 401 fallback when a token refresh fails mid-session.
  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  // Restore session silently on app boot using the HttpOnly refresh cookie.
  useEffect(() => {
    if (skipInitialRefresh) return undefined;

    let active = true;

    async function bootstrapSession() {
      try {
        await requestTokenRefresh();
        const profile = await authApi.me();
        if (active) setUser(profile);
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setLoading(false);
      }
    }

    bootstrapSession();
    return () => {
      active = false;
    };
  }, [clearSession, skipInitialRefresh]);

  const login = useCallback(async (email, password) => {
    const tokens = await authApi.login({ email, password });
    setAccessToken(tokens.access_token);
    const profile = await authApi.me();
    setUser(profile);
    return profile;
  }, []);

  const register = useCallback(async (name, email, password) => {
    return authApi.register({ name, email, password });
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session even if the cookie was already expired or revoked.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshProfile = useCallback(async () => {
    const profile = await authApi.me();
    setUser(profile);
    return profile;
  }, []);

  const value = useMemo(() => {
    const roleName = user ? resolveRoleName(user) : null;
    return {
      user,
      roleName,
      loading,
      isAuthenticated: Boolean(user),
      isAdmin: roleName === "Admin",
      isResearcherOrAdmin: roleName === "Admin" || roleName === "Researcher",
      login,
      register,
      logout,
      refreshProfile,
      setUser,
    };
  }, [user, loading, login, register, logout, refreshProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
