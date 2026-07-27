import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  CheckCircle2,
  Radio,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { AppNotification, NotificationCategory, NotificationType, SignalMode } from "@/lib/api";

export function notificationType(n: AppNotification): NotificationType | "generic" {
  const raw = n.payload?.notification_type;
  if (typeof raw === "string") return raw as NotificationType;
  if (n.category === "risk") return "risk_blocked";
  if (n.title.toLowerCase().includes("failed")) return "order_failed";
  if (n.title.toLowerCase().includes("filled")) return "order_filled";
  if (n.title.toLowerCase().includes("signal")) return "signal_emitted";
  return "generic";
}

export function notificationIcon(
  n: AppNotification
): { Icon: LucideIcon; className: string } {
  const type = notificationType(n);
  switch (type) {
    case "signal_emitted":
      return { Icon: Radio, className: "text-sky-500" };
    case "signal_pending_approval":
      return { Icon: Bell, className: "text-amber-500" };
    case "order_filled":
      return { Icon: CheckCircle2, className: "text-emerald-500" };
    case "order_failed":
      return { Icon: XCircle, className: "text-red-500" };
    case "risk_blocked":
      return { Icon: AlertTriangle, className: "text-orange-500" };
    default:
      if (n.category === "trade") return { Icon: ArrowLeftRight, className: "text-primary" };
      if (n.category === "risk") return { Icon: AlertTriangle, className: "text-orange-500" };
      return { Icon: Bell, className: "text-muted-foreground" };
  }
}

export function signalNotificationHref(n: AppNotification): string {
  const p = n.payload ?? {};
  const signalId = p.signal_id;
  const signalMode = p.signal_mode as SignalMode | undefined;
  const requiresApproval =
    p.requires_approval === true ||
    signalMode === "approve" ||
    p.status === "pending_approval";

  if (requiresApproval) {
    if (typeof signalId === "string") return `/signals/pending?signal_id=${signalId}`;
    return "/signals/pending";
  }

  if (signalMode === "notify_only") {
    const strategyId = p.strategy_id;
    if (typeof strategyId === "string") return `/marketplace/${strategyId}`;
  }

  const orderId = p.order_id;
  if (typeof orderId === "string") return `/orders?highlight=${orderId}`;
  return "/orders";
}

export function signalNotificationAction(n: AppNotification): string | null {
  const type = notificationType(n);
  if (type !== "signal_emitted" && type !== "signal_pending_approval") return null;

  const p = n.payload ?? {};
  const signalMode = p.signal_mode as SignalMode | undefined;
  if (
    p.requires_approval === true ||
    signalMode === "approve" ||
    p.status === "pending_approval" ||
    type === "signal_pending_approval"
  ) {
    return "Tap to approve";
  }
  if (signalMode === "notify_only") return "View strategy";
  return "Auto-executed";
}

export function signalNotificationTradeLine(n: AppNotification): string | null {
  const type = notificationType(n);
  if (type !== "signal_emitted" && type !== "signal_pending_approval") return null;

  const p = n.payload ?? {};
  const symbol = typeof p.symbol === "string" ? p.symbol : null;
  const side = typeof p.side === "string" ? p.side.toUpperCase() : null;
  const qty = p.quantity;
  if (!symbol || !side || qty == null) return null;

  let line = `${side} ${qty} ${symbol}`;
  const price = p.signal_price;
  if (typeof price === "number") line += ` @ $${price}`;
  return line;
}

export function notificationHref(n: AppNotification): string {
  const type = notificationType(n);
  if (type === "signal_pending_approval" || type === "signal_emitted") {
    return signalNotificationHref(n);
  }
  const href = n.payload?.href;
  if (typeof href === "string" && href.startsWith("/")) return href;
  if (type === "risk_blocked") return "/orders";
  if (type === "order_filled" || type === "order_failed") {
    const orderId = n.payload?.order_id;
    if (typeof orderId === "string") return `/orders?highlight=${orderId}`;
    return "/orders";
  }
  if (n.category === "subscription") return "/subscriptions";
  if (n.category === "billing") return "/billing";
  return "/notifications";
}

export function categoryAccent(category: NotificationCategory): string {
  switch (category) {
    case "trade":
      return "border-l-sky-500";
    case "risk":
      return "border-l-orange-500";
    case "subscription":
      return "border-l-violet-500";
    case "billing":
      return "border-l-emerald-500";
    default:
      return "border-l-muted-foreground";
  }
}
