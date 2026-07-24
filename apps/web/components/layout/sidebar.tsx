"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { memo, useCallback, useState } from "react";
import {
  Activity,
  Bell,
  Brain,
  GitCompare,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  Layers,
  LifeBuoy,
  LineChart,
  LogOut,
  Shield,
  Radio,
  ShoppingBag,
  Sparkles,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { LOGIN_PATH } from "@/lib/auth";
import { useAuth } from "@/contexts/auth-context";
import { useUnreadNotifications } from "@/hooks/use-unread-notifications";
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
      { href: "/marketplace/compare", label: "Compare", icon: GitCompare },
      { href: "/subscriptions", label: "Subscriptions", icon: Layers, signedInOnly: true },
      { href: "/signals/pending", label: "Pending signals", icon: Radio, signedInOnly: true },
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

const SidebarNavLink = memo(function SidebarNavLink({
  href,
  label,
  icon: Icon,
  active,
  collapsed,
  showUnreadDot,
  unreadCount,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  collapsed: boolean;
  showUnreadDot?: boolean;
  unreadCount?: number;
  onNavigate?: () => void;
}) {
  return (
    <li>
      <Link
        href={href}
        prefetch
        onClick={onNavigate}
        className={cn(
          "flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
          active
            ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
            : "text-sidebar-foreground/80 hover:bg-white/5 hover:text-sidebar-foreground",
          collapsed && "justify-center px-2"
        )}
        title={
          collapsed
            ? `${label}${showUnreadDot && unreadCount ? ` (${unreadCount} unread)` : ""}`
            : undefined
        }
        aria-label={
          showUnreadDot && unreadCount ? `${label}, ${unreadCount} unread` : label
        }
      >
        <span className="relative shrink-0">
          <Icon className="h-4 w-4" aria-hidden />
          {showUnreadDot && (
            <span
              className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-destructive ring-2 ring-sidebar"
              aria-hidden
            />
          )}
        </span>
        {!collapsed && <span>{label}</span>}
      </Link>
    </li>
  );
});

function SidebarNav({
  collapsed,
  resolvedSignedIn,
  isGuru,
  isAdmin,
  unreadNotifications,
  onNavigate,
}: {
  collapsed: boolean;
  resolvedSignedIn: boolean;
  isGuru: boolean;
  isAdmin: boolean;
  unreadNotifications: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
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
                const showUnreadDot = item.href === "/notifications" && unreadNotifications > 0;
                return (
                  <SidebarNavLink
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    icon={item.icon}
                    active={active}
                    collapsed={collapsed}
                    showUnreadDot={showUnreadDot}
                    unreadCount={unreadNotifications}
                    onNavigate={onNavigate}
                  />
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
          <SidebarNavLink
            href="/guru/strategies"
            label="Strategies"
            icon={Sparkles}
            active={pathname.startsWith("/guru")}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        </div>
      )}

      {resolvedSignedIn && isAdmin && (
        <div className="mb-6">
          {!collapsed && (
            <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-widest text-sidebar-muted">Admin</p>
          )}
          <SidebarNavLink
            href="/admin"
            label="Operations"
            icon={LineChart}
            active={pathname.startsWith("/admin")}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        </div>
      )}
    </nav>
  );
}

function SidebarInner({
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
  const router = useRouter();
  const { clearSession, isGuru: authGuru, isAdmin: authAdmin, user, loading: authLoading } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const { unread: unreadNotifications } = useUnreadNotifications();

  const resolvedSignedIn = signedIn && (authLoading || Boolean(user));
  const isGuru = showGuru ?? authGuru;
  const isAdmin = showAdmin ?? authAdmin;

  const logout = useCallback(() => {
    clearSession();
    router.replace(LOGIN_PATH);
  }, [clearSession, router]);

  const content = (
    <aside
      className={cn(
        "flex h-full flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border",
        collapsed ? "w-[72px]" : "w-64"
      )}
    >
      <div className={cn("flex h-14 items-center border-b border-sidebar-border px-4", collapsed && "justify-center px-2")}>
        {collapsed ? (
          <Link href={resolvedSignedIn ? "/dashboard" : "/"} prefetch className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
            B
          </Link>
        ) : (
          <Brand href={resolvedSignedIn ? "/dashboard" : "/"} inverted />
        )}
      </div>

      <SidebarNav
        collapsed={collapsed}
        resolvedSignedIn={resolvedSignedIn}
        isGuru={isGuru}
        isAdmin={isAdmin}
        unreadNotifications={unreadNotifications}
        onNavigate={onMobileClose}
      />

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
          <Link href={LOGIN_PATH} prefetch onClick={onMobileClose}>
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

export const Sidebar = memo(SidebarInner);
