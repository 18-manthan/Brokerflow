"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { type User } from "@/lib/api";
import { fetchMeCached, getCachedMe, invalidateMeCache } from "@/lib/auth-me-cache";
import { clearToken, getToken, isAdminRole, isGuruRole, setToken } from "@/lib/auth";

type AuthContextValue = {
  user: User | null;
  token: string | null;
  loading: boolean;
  isGuru: boolean;
  isAdmin: boolean;
  setSession: (accessToken: string, user?: User) => Promise<void>;
  clearSession: () => void;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const authToken = getToken();
    if (!authToken) {
      setTokenState(null);
      setUser(null);
      return;
    }
    setTokenState(authToken);
    const me = await fetchMeCached(authToken, { force: true });
    setUser(me);
  }, []);

  const setSession = useCallback(async (accessToken: string, nextUser?: User) => {
    setToken(accessToken);
    setTokenState(accessToken);
    invalidateMeCache();
    if (nextUser) {
      setUser(nextUser);
      return;
    }
    const me = await fetchMeCached(accessToken);
    setUser(me);
  }, []);

  const clearSession = useCallback(() => {
    clearToken();
    invalidateMeCache();
    setTokenState(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const authToken = getToken();
    if (!authToken) {
      setLoading(false);
      return;
    }
    setTokenState(authToken);

    const cachedUser = getCachedMe(authToken);
    if (cachedUser) {
      setUser(cachedUser);
      setLoading(false);
      fetchMeCached(authToken)
        .then(setUser)
        .catch(() => {
          clearToken();
          invalidateMeCache();
          setTokenState(null);
          setUser(null);
        });
      return;
    }

    fetchMeCached(authToken)
      .then(setUser)
      .catch(() => {
        clearToken();
        invalidateMeCache();
        setTokenState(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isGuru: isGuruRole(user?.roles ?? []),
      isAdmin: isAdminRole(user?.roles ?? []),
      setSession,
      clearSession,
      refreshUser,
    }),
    [user, token, loading, setSession, clearSession, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
