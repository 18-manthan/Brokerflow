"use client";

import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/contexts/auth-context";
import { UnreadNotificationsProvider } from "@/contexts/unread-notifications-context";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <AuthProvider>
        <UnreadNotificationsProvider>{children}</UnreadNotificationsProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
