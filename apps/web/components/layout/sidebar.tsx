"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  Bell,
  Brain,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  Layers,
  LifeBuoy,
  LineChart,
  LogOut,
  Shield,
  ShoppingBag,
  Sparkles,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { LOGIN_PATH, rolesFromToken, getToken, isAdminRole, isGuruRole } from "@/lib/auth";
import { useAuth } from "@/contexts/auth-context";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  signedInOnly?: boolean;
};

const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, signedInOnly: true }],
  },
  {
    title: "Trading",
    items: [
      { href: "/marketplace", label: "Marketplace", icon: ShoppingBag },
      { href: "/subscriptions", label: "Subscriptions", icon: Layers, signedInOnly: true },
      { href: "/orders", label: "Orders", icon: Activity, signedInOnly: true },
      { href: "/portfolio", label: "Portfolio", icon: Wallet, signedInOnly: true },
    ],
  },
  {
    title: "Risk & alerts",
    items: [
      { href: "/risk", label: "Risk", icon: Shield, signedInOnly: true },
      { href: "/notifications", label: "Notifications", icon: Bell, signedInOnly: true },
    ],
  },
  {
    title: "Platform",
    items: [
      { href: "/billing", label: "Billing", icon: CreditCard, signedInOnly: true },
      { href: "/ai", label: "AI Lab", icon: Brain, signedInOnly: true },
      { href: "/support", label: "Support", icon: LifeBuoy, signedInOnly: true },
    ],
  },
];

export function Sidebar({
  signedIn = true,
  showGuru,
  showAdmin,
  mobileOpen,
  onMobileClose,
}: {
  signedIn?: boolean;
  showGuru?: boolean;
  showAdmin?: boolean;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { clearSession } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [roles, setRoles] = useState<string[]>([]);
  const [resolvedSignedIn, setResolvedSignedIn] = useState(false);

  useEffect(() => {
    setResolvedSignedIn(signedIn);
  }, [signedIn]);

  useEffect(() => {
    if (resolvedSignedIn) setRoles(rolesFromToken(getToken()));
  }, [resolvedSignedIn]);

  const isGuru = showGuru ?? isGuruRole(roles);
  const isAdmin = showAdmin ?? isAdminRole(roles);

  function logout() {
    clearSession();
    router.replace(LOGIN_PATH);
  }

  const content = (
    <aside
      className={cn(
        "flex h-full flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border",
        collapsed ? "w-[72px]" : "w-64"
      )}
    >
      <div className={cn("flex h-14 items-center border-b border-sidebar-border px-4", collapsed && "justify-center px-2")}>
        {collapsed ? (
          <Link href={resolvedSignedIn ? "/dashboard" : "/"} className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
            B
          </Link>
        ) : (
          <Brand href={resolvedSignedIn ? "/dashboard" : "/"} inverted />
        )}
      </div>

      <nav className="flex-1 overflow-y-auto scrollbar-thin px-3 py-4">
        {NAV.map((group) => {
          const items = group.items.filter((item) => !item.signedInOnly || resolvedSignedIn);
          if (items.length === 0) return null;
          return (
            <div key={group.title} className="mb-6">
              {!collapsed && (
                <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-widest text-sidebar-muted">
                  {group.title}
                </p>
              )}
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onMobileClose}
                        className={cn(
                          "flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                          active
                            ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                            : "text-sidebar-foreground/80 hover:bg-white/5 hover:text-sidebar-foreground",
                          collapsed && "justify-center px-2"
                        )}
                        title={collapsed ? item.label : undefined}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden />
                        {!collapsed && <span>{item.label}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}

        {resolvedSignedIn && isGuru && (
          <div className="mb-6">
            {!collapsed && (
              <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-widest text-sidebar-muted">Guru</p>
            )}
            <Link
              href="/guru/strategies"
              onClick={onMobileClose}
              className={cn(
                "flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                pathname.startsWith("/guru")
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-white/5",
                collapsed && "justify-center"
              )}
            >
              <Sparkles className="h-4 w-4" aria-hidden />
              {!collapsed && <span>Strategies</span>}
            </Link>
          </div>
        )}

        {resolvedSignedIn && isAdmin && (
          <div className="mb-6">
            {!collapsed && (
              <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-widest text-sidebar-muted">Admin</p>
            )}
            <Link
              href="/admin"
              onClick={onMobileClose}
              className={cn(
                "flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                pathname.startsWith("/admin")
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-white/5",
                collapsed && "justify-center"
              )}
            >
              <LineChart className="h-4 w-4" aria-hidden />
              {!collapsed && <span>Operations</span>}
            </Link>
          </div>
        )}
      </nav>

      <div className="border-t border-sidebar-border p-3 space-y-1">
        <Button
          type="button"
          variant="ghost"
          size={collapsed ? "icon" : "default"}
          className={cn("w-full text-sidebar-foreground/80 hover:bg-white/5 hover:text-sidebar-foreground", !collapsed && "justify-start")}
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          {!collapsed && <span className="ml-1">Collapse</span>}
        </Button>
        {resolvedSignedIn ? (
          <Button
            type="button"
            variant="ghost"
            size={collapsed ? "icon" : "default"}
            className={cn("w-full text-sidebar-foreground/80 hover:bg-white/5 hover:text-sidebar-foreground", !collapsed && "justify-start")}
            onClick={logout}
          >
            <LogOut className="h-4 w-4" aria-hidden />
            {!collapsed && <span className="ml-2">Sign out</span>}
          </Button>
        ) : (
          <Link href={LOGIN_PATH} onClick={onMobileClose}>
            <Button
              type="button"
              variant="default"
              size={collapsed ? "icon" : "default"}
              className={cn("w-full", !collapsed && "justify-start")}
            >
              {!collapsed && "Sign in"}
            </Button>
          </Link>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          aria-label="Close navigation"
          onClick={onMobileClose}
        />
      )}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 transition-transform duration-200 lg:static lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {content}
      </div>
    </>
  );
}
