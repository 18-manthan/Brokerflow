"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { LOGIN_PATH } from "@/lib/auth";

export function useRequireAuth() {
  const router = useRouter();
  const { user, token, loading, isGuru, isAdmin } = useAuth();

  useEffect(() => {
    if (!loading && !token) {
      router.replace(LOGIN_PATH);
    }
  }, [loading, token, router]);

  return { user, token, loading, isGuru, isAdmin };
}
