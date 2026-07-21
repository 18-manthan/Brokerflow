"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type AppNavProps = {
  /** Force-show Guru console (also auto-detected from JWT). */
  showGuru?: boolean;
  /** Force-show Admin console (also auto-detected from JWT). */
  showAdmin?: boolean;
  /** When false, hide signed-in-only links and show Sign in. Default true. */
  signedIn?: boolean;
};

function rolesFromToken(): string[] {
  if (typeof window === "undefined") return [];
  const token = localStorage.getItem("hft_token");
  if (!token) return [];
  try {
    const payload = JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/")));
    return Array.isArray(payload.roles) ? payload.roles.map(String) : [];
  } catch {
    return [];
  }
}

export function AppNav({ showGuru = false, showAdmin = false, signedIn = true }: AppNavProps) {
  const router = useRouter();
  const [roles, setRoles] = useState<string[]>([]);

  useEffect(() => {
    if (signedIn) setRoles(rolesFromToken());
  }, [signedIn]);

  const isGuru =
    showGuru || roles.includes("GURU") || roles.includes("ADMIN");
  const isAdmin = showAdmin || roles.includes("ADMIN");

  function logout() {
    localStorage.removeItem("hft_token");
    router.replace("/");
  }

  return (
    <div className="nav">
      <Link href={signedIn ? "/dashboard" : "/"} className="brand">
        Broker<span>flow</span>
      </Link>
      <div className="row">
        {signedIn && (
          <Link className="nav-link" href="/dashboard">
            Dashboard
          </Link>
        )}
        <Link className="nav-link" href="/marketplace">
          Marketplace
        </Link>
        {signedIn && (
          <>
            <Link className="nav-link" href="/orders">
              Orders
            </Link>
            <Link className="nav-link" href="/portfolio">
              Portfolio
            </Link>
            <Link className="nav-link" href="/risk">
              Risk
            </Link>
            <Link className="nav-link" href="/notifications">
              Alerts
            </Link>
            <Link className="nav-link" href="/billing">
              Billing
            </Link>
            <Link className="nav-link" href="/ai">
              AI
            </Link>
            <Link className="nav-link" href="/support">
              Support
            </Link>
          </>
        )}
        {signedIn && isGuru && (
          <Link className="nav-link" href="/guru/strategies">
            Guru console
          </Link>
        )}
        {signedIn && isAdmin && (
          <Link className="nav-link" href="/admin">
            Admin
          </Link>
        )}
        {signedIn ? (
          <button type="button" className="btn secondary" onClick={logout}>
            Sign out
          </button>
        ) : (
          <Link className="btn secondary" href="/">
            Sign in
          </Link>
        )}
      </div>
    </div>
  );
}
