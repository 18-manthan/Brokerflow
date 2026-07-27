"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AppNotification } from "@/lib/api";
import { ExecutionModeBadge } from "@/components/marketplace/execution-mode-toggle";
import {
  categoryAccent,
  notificationHref,
  notificationIcon,
  notificationType,
  signalNotificationAction,
  signalNotificationTradeLine,
} from "@/components/notifications/notification-utils";

export const NotificationItem = memo(function NotificationItem({
  notification: n,
  busy,
  onMarkRead,
  compact = false,
}: {
  notification: AppNotification;
  busy?: boolean;
  onMarkRead?: (id: string) => void;
  compact?: boolean;
}) {
  const router = useRouter();
  const { Icon, className: iconClass } = notificationIcon(n);
  const href = notificationHref(n);
  const type = notificationType(n);
  const signalAction = signalNotificationAction(n);
  const signalTradeLine = signalNotificationTradeLine(n);
  const executionMode =
    n.payload?.execution_mode === "live" || n.payload?.execution_mode === "paper"
      ? n.payload.execution_mode
      : null;

  function open() {
    if (!n.read) onMarkRead?.(n.id);
    router.push(href);
  }

  return (
    <div
      className={`flex gap-3 rounded-lg border border-l-4 p-4 transition-colors ${categoryAccent(n.category)} ${
        n.read ? "border-border opacity-70" : "border-primary/30 bg-primary/5"
      }`}
    >
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted ${iconClass}`}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={open}
            className="text-left font-medium hover:text-primary hover:underline"
          >
            {n.title}
          </button>
          <Badge variant="secondary">{n.category}</Badge>
          {type !== "generic" && (
            <Badge variant="outline" className="text-xs">
              {type.replace(/_/g, " ")}
            </Badge>
          )}
          {!n.read && <Badge variant="default">New</Badge>}
          {executionMode && <ExecutionModeBadge mode={executionMode} />}
          {signalAction && (
            <Badge
              variant={signalAction === "Tap to approve" ? "default" : "secondary"}
              className="text-xs"
            >
              {signalAction}
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{n.body}</p>
        {signalTradeLine && (
          <p className="text-sm font-medium">{signalTradeLine}</p>
        )}
        {!compact && (
          <p className="text-xs text-muted-foreground">
            {new Date(n.created_at).toLocaleString()}
          </p>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href={href} className="text-xs font-medium text-primary hover:underline">
            View details →
          </Link>
        </div>
      </div>
      {!n.read && onMarkRead && (
        <Button
          variant="secondary"
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => onMarkRead(n.id)}
        >
          Mark read
        </Button>
      )}
    </div>
  );
});
