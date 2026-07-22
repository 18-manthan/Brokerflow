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
import { api, type User } from "@/lib/api";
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
    const me = await api.me(authToken);
    setUser(me);
  }, []);

  const setSession = useCallback(async (accessToken: string, nextUser?: User) => {
    setToken(accessToken);
    setTokenState(accessToken);
    if (nextUser) {
      setUser(nextUser);
      return;
    }
    const me = await api.me(accessToken);
    setUser(me);
  }, []);

  const clearSession = useCallback(() => {
    clearToken();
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
    api
      .me(authToken)
      .then(setUser)
      .catch(() => {
        clearToken();
        setTokenState(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const roles = user?.roles ?? [];
  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isGuru: isGuruRole(roles),
      isAdmin: isAdminRole(roles),
      setSession,
      clearSession,
      refreshUser,
    }),
    [user, token, loading, roles, setSession, clearSession, refreshUser]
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
