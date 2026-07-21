"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type User } from "@/lib/api";
import { clearToken, getToken, isAdminRole, isGuruRole, LOGIN_PATH } from "@/lib/auth";

export function useRequireAuth() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const authToken = getToken();
    if (!authToken) {
      router.replace(LOGIN_PATH);
      return;
    }
    setToken(authToken);
    api
      .me(authToken)
      .then(setUser)
      .catch(() => {
        clearToken();
        router.replace(LOGIN_PATH);
      })
      .finally(() => setLoading(false));
  }, [router]);

  const roles = user?.roles ?? [];

  return {
    user,
    token,
    loading,
    isGuru: isGuruRole(roles),
    isAdmin: isAdminRole(roles),
  };
}
