import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  CheckCircle2,
  Radio,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { AppNotification, NotificationCategory, NotificationType } from "@/lib/api";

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

export function notificationHref(n: AppNotification): string {
  const href = n.payload?.href;
  if (typeof href === "string" && href.startsWith("/")) return href;
  const type = notificationType(n);
  if (type === "signal_pending_approval") return "/signals/pending";
  if (type === "risk_blocked") return "/orders";
  if (type === "order_filled" || type === "order_failed") {
    const orderId = n.payload?.order_id;
    if (typeof orderId === "string") return `/orders?highlight=${orderId}`;
    return "/orders";
  }
  if (type === "signal_emitted") return "/signals/pending";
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
