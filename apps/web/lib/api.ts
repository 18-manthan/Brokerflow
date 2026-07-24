const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

export type User = {
  id: string;
  email: string;
  full_name: string;
  roles: string[];
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
  profile?: {
    bio?: string | null;
    risk_tolerance?: string | null;
    phone?: string | null;
    timezone?: string;
  } | null;
};

export type BrokerInfo = {
  broker_id: string;
  display_name: string;
  supported: boolean;
  oauth_ready: boolean;
};

export type Balance = {
  currency: string;
  cash: number;
  buying_power: number;
  equity: number;
  portfolio_value: number;
  synced_at?: string | null;
};

export type Position = {
  symbol: string;
  quantity: number;
  average_entry_price: number;
  market_value: number;
  unrealized_pnl: number;
  side: string;
};

export type BrokerAccount = {
  id: string;
  broker_id: string;
  external_account_id: string;
  display_name?: string | null;
  status: string;
  last_sync_at?: string | null;
  last_error?: string | null;
  created_at: string;
  balance?: Balance | null;
};

export type SyncResponse = {
  account: BrokerAccount;
  positions: Position[];
};

export type RiskLevel = "low" | "medium" | "high";
export type StrategyStatus = "draft" | "published" | "archived";

export type StrategyPerformance = {
  sharpe?: number | null;
  max_drawdown?: number | null;
  win_rate?: number | null;
  trust_score?: number | null;
};

export type Strategy = {
  id: string;
  guru_user_id: string;
  guru_name?: string | null;
  title: string;
  slug: string;
  description: string;
  rules_disclosure: string;
  risk_level: RiskLevel;
  status: StrategyStatus;
  tags: string[];
  monthly_price: string | number;
  created_at: string;
  updated_at: string;
  published_at?: string | null;
  avg_rating?: number | null;
  review_count: number;
  subscriber_count: number;
  performance?: StrategyPerformance | null;
  template_id?: string | null;
  config?: Record<string, unknown>;
  automation_enabled?: boolean;
  automation_paused?: boolean;
  schedule_minutes?: number;
  last_run_at?: string | null;
};

export type StrategyTemplate = {
  id: string;
  name: string;
  description: string;
  category: string;
  params: Array<{
    key: string;
    label: string;
    type: string;
    default: unknown;
    min?: number | null;
    max?: number | null;
  }>;
};

export type StrategyBacktestResult = {
  template_id: string;
  symbol: string;
  starting_cash: number;
  ending_equity: number;
  total_return: number;
  sharpe: number;
  max_drawdown: number;
  win_rate: number;
  trade_count: number;
  equity_curve: Array<{ bar: number; equity: number }>;
  trades: Array<Record<string, unknown>>;
};

export type StrategyPnl = {
  strategy_id: string;
  strategy_title?: string | null;
  trade_count: number;
  filled_orders: number;
  buy_notional: number;
  sell_notional: number;
  realized_pnl: number;
  open_quantity: number;
  win_rate: number;
  pnl_this_month?: number;
};

export type ExecutionMode = "paper" | "live";
export type SignalMode = "auto" | "approve" | "notify_only";

export type Subscription = {
  id: string;
  strategy_id: string;
  subscriber_user_id: string;
  broker_account_id?: string | null;
  execution_mode: ExecutionMode;
  signal_mode: SignalMode;
  max_notional_per_trade?: number | null;
  max_daily_loss?: number | null;
  max_open_positions?: number | null;
  status: "active" | "cancelled";
  created_at: string;
  cancelled_at?: string | null;
  strategy_title?: string | null;
  guru_name?: string | null;
};

export type SubscriptionUpdateBody = {
  broker_account_id?: string | null;
  execution_mode?: ExecutionMode;
  signal_mode?: SignalMode;
  max_notional_per_trade?: number | null;
  max_daily_loss?: number | null;
  max_open_positions?: number | null;
};

export type SubscribeBody = SubscriptionUpdateBody & {
  broker_account_id?: string;
};

export type Review = {
  id: string;
  strategy_id: string;
  reviewer_user_id: string;
  rating: number;
  comment: string;
  created_at: string;
};

export type SignalSide = "buy" | "sell";
export type SignalOrderType = "market" | "limit";
export type SignalStatus =
  | "received"
  | "processing"
  | "routed"
  | "rejected"
  | "completed";
export type ExecutionOrderStatus =
  | "pending"
  | "submitted"
  | "filled"
  | "rejected"
  | "cancelled";

export type ExecutionOrder = {
  id: string;
  signal_id: string;
  subscription_id: string;
  subscriber_user_id: string;
  broker_account_id: string;
  strategy_id: string;
  client_order_id: string;
  broker_order_id?: string | null;
  symbol: string;
  side: SignalSide;
  type: SignalOrderType;
  quantity: number;
  status: ExecutionOrderStatus;
  average_fill_price?: number | null;
  filled_quantity: number;
  error_message?: string | null;
  signal_price?: number | null;
  created_at: string;
  updated_at: string;
};

export type TradeSignal = {
  id: string;
  strategy_id: string;
  symbol: string;
  side: SignalSide;
  quantity: number;
  order_type: SignalOrderType;
  limit_price?: number | null;
  client_signal_id: string;
  status: SignalStatus;
  created_by_user_id: string;
  created_at: string;
  raw?: Record<string, unknown> | null;
  orders: ExecutionOrder[];
};

/** Public signal feed for strategy charts (no order fan-out details). */
export type SignalSummary = {
  id: string;
  strategy_id: string;
  symbol: string;
  side: SignalSide;
  quantity: number;
  status: SignalStatus;
  created_at: string;
  raw?: Record<string, unknown> | null;
};

export type SignalCreateBody = {
  strategy_id: string;
  symbol: string;
  side: SignalSide;
  quantity: number;
  order_type?: SignalOrderType;
  limit_price?: number;
  client_signal_id: string;
};

export type PendingSignal = {
  id: string;
  signal_id: string;
  subscription_id: string;
  subscriber_user_id: string;
  strategy_id: string;
  broker_account_id?: string | null;
  symbol: string;
  side: SignalSide;
  quantity: number;
  order_type: SignalOrderType;
  limit_price?: number | null;
  signal_price?: number | null;
  status: string;
  created_at: string;
  strategy_title?: string | null;
};

export type NotificationType =
  | "signal_emitted"
  | "signal_pending_approval"
  | "order_filled"
  | "order_failed"
  | "risk_blocked";

export type PortfolioAccountSummary = {
  id: string;
  broker_id: string;
  display_name?: string | null;
  status: string;
  cash: number;
  equity: number;
  buying_power: number;
  portfolio_value: number;
  currency: string;
  last_sync_at?: string | null;
};

export type PortfolioOverview = {
  user_id: string;
  total_equity: number;
  total_cash: number;
  total_buying_power: number;
  total_unrealized_pnl: number;
  position_count: number;
  currency: string;
  synced_at?: string | null;
  accounts: PortfolioAccountSummary[];
};

export type HoldingOut = {
  id: string;
  broker_account_id: string;
  symbol: string;
  quantity: number;
  average_entry: number;
  market_value: number;
  unrealized_pnl: number;
  side: string;
  synced_at: string;
};

export type PerformancePointOut = {
  id: string;
  as_of: string;
  equity: number;
  pnl_day: number;
  pnl_total: number;
};

export type PerformanceSummary = {
  max_equity: number;
  min_equity: number;
  current_equity: number;
  drawdown: number;
  pnl_total: number;
  point_count: number;
};

export type PerformanceResponse = {
  points: PerformancePointOut[];
  summary: PerformanceSummary;
};

export type RiskRuleType = "max_order_qty" | "max_notional" | "blocked_symbol";

export type RiskRule = {
  id: string;
  user_id: string;
  rule_type: RiskRuleType;
  value: number;
  symbol: string | null;
  enabled: boolean;
  label: string | null;
  created_at: string;
};

export type RiskRuleCreate = {
  rule_type: RiskRuleType;
  value: number;
  symbol?: string | null;
  enabled?: boolean;
  label?: string | null;
};

export type RiskRuleUpdate = {
  value?: number;
  symbol?: string | null;
  enabled?: boolean;
  label?: string | null;
};

export type RiskAlert = {
  id: string;
  user_id: string;
  severity: "info" | "warning" | "critical";
  message: string;
  rule_id: string | null;
  acknowledged: boolean;
  created_at: string;
};

export type ComplianceLog = {
  id: string;
  user_id: string;
  action: string;
  outcome: "approved" | "rejected";
  detail: Record<string, unknown> | null;
  created_at: string;
};

export type RegulatoryReport = {
  id: string;
  user_id: string;
  report_type: string;
  period_start: string;
  period_end: string;
  payload: Record<string, unknown>;
  created_at: string;
};

export type NotificationCategory =
  | "trade"
  | "risk"
  | "subscription"
  | "billing"
  | "system";

export type NotificationChannel = "in_app" | "email" | "sms" | "push";

export type AppNotification = {
  id: string;
  user_id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  payload: Record<string, unknown> | null;
  read: boolean;
  created_at: string;
};

export type NotificationPreference = {
  id: string;
  category: NotificationCategory;
  channel: NotificationChannel;
  enabled: boolean;
};

export type BillingInvoice = {
  id: string;
  subscriber_user_id: string;
  guru_user_id: string;
  strategy_id: string;
  marketplace_subscription_id: string;
  strategy_title: string;
  currency: string;
  amount_total: string | number;
  platform_fee: string | number;
  guru_share: string | number;
  status: string;
  payment_provider: string;
  provider_payment_id?: string | null;
  description?: string | null;
  created_at: string;
  paid_at?: string | null;
};

export type GuruEarnings = {
  available_balance: string | number;
  pending_payout: string | number;
  lifetime_earned: string | number;
  currency: string;
  unpaid_earnings: number;
};

export type BillingPayout = {
  id: string;
  guru_user_id: string;
  amount: string | number;
  currency: string;
  status: string;
  provider_ref?: string | null;
  created_at: string;
  paid_at?: string | null;
};

export type FinancialReport = {
  invoices_paid: number;
  invoices_failed: number;
  gross_revenue: string | number;
  platform_fees: string | number;
  guru_payouts_paid: string | number;
  currency: string;
};

export type AiScoreResult = {
  strategy_id: string;
  sharpe: number;
  max_drawdown: number;
  win_rate: number;
  trust_score: number;
  sample_size: number;
  pushed_to_marketplace: boolean;
  data_provider?: string | null;
  symbol?: string | null;
};

export type AiBacktestResult = {
  symbol: string;
  days: number;
  starting_cash: number;
  ending_equity: number;
  total_return_pct: number;
  max_drawdown: number;
  trades: number;
  win_rate: number;
  equity_curve: { day: number; equity: number; price: number }[];
  data_provider: string;
  bars_used: number;
  provider_errors?: string[];
};

export type MarketDataProvider = {
  id: string;
  name: string;
  configured: boolean;
  docs_url: string;
};

export type MarketQuote = {
  symbol: string;
  price: number;
  provider: string;
  as_of?: string | null;
  change_pct?: number | null;
  fallback_errors?: string[];
};

export type MarketBar = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number | null;
};

export type MarketBars = {
  symbol: string;
  provider: string;
  bars: MarketBar[];
  fallback_errors?: string[];
};

export type AiRecommendation = {
  strategy_id: string;
  title: string;
  risk_level: string;
  monthly_price: string | number;
  trust_score: number | null;
  match_score: number;
  reason: string;
};

export type AiRecommendResult = {
  risk_tolerance: string;
  recommendations: AiRecommendation[];
};

export type AiAnomalyFlag = {
  id: string;
  user_id: string;
  severity: string;
  code: string;
  message: string;
  detail: Record<string, unknown> | null;
  created_at: string;
};

export type AiAnomalyResult = {
  flagged: boolean;
  flags: AiAnomalyFlag[];
};

export type AiJob = {
  id: string;
  job_type: string;
  status: string;
  strategy_id: string | null;
  result: Record<string, unknown> | null;
  created_at: string;
};

export type HealthServiceStatus = {
  name: string;
  url: string;
  status: string;
  latency_ms?: number | null;
  detail?: string | null;
};

export type HealthDashboard = {
  overall: string;
  checked_at: string;
  services: HealthServiceStatus[];
};

export type ModerationCase = {
  id: string;
  strategy_id: string;
  strategy_title: string;
  guru_user_id: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  reviewer_note: string | null;
  created_at: string;
  resolved_at: string | null;
};

export type DisputeTicket = {
  id: string;
  created_by_user_id: string;
  subject: string;
  body: string;
  category: string;
  priority: "low" | "medium" | "high";
  status: "open" | "in_progress" | "resolved" | "closed";
  related_strategy_id: string | null;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
};

export type OpsUser = {
  id: string;
  email: string;
  full_name: string;
  roles: string[];
  is_active: boolean;
  is_verified: boolean;
  created_at?: string | null;
};

export type StrategyCreateBody = {
  title: string;
  description: string;
  rules_disclosure: string;
  risk_level?: RiskLevel;
  tags?: string[];
  monthly_price?: number;
  template_id?: string;
  config?: Record<string, unknown>;
  automation_enabled?: boolean;
  schedule_minutes?: number;
};

export type StrategyConfigBody = {
  template_id: string;
  config: Record<string, unknown>;
  automation_enabled: boolean;
  schedule_minutes?: number;
};

export type StrategyUpdateBody = Partial<StrategyCreateBody> & {
  automation_paused?: boolean;
};

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(options.headers ?? {}),
  };
  if (token) {
    (headers as Record<string, string>)["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (res.status === 204) {
    return undefined as T;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = (data as { detail?: string }).detail ?? res.statusText;
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return data as T;
}

export const api = {
  register: (body: {
    email: string;
    password: string;
    full_name: string;
    role: "TRADER" | "GURU";
  }) =>
    request<User>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  login: (body: { email: string; password: string }) =>
    request<{ access_token: string; token_type: string }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  me: (token: string) => request<User>("/api/v1/auth/me", {}, token),

  listBrokers: (token: string) => request<BrokerInfo[]>("/api/v1/brokers", {}, token),

  listBrokerAccounts: (token: string) =>
    request<BrokerAccount[]>("/api/v1/brokers/accounts", {}, token),

  startBrokerLink: (
    token: string,
    body: { broker_id: string; redirect_uri?: string }
  ) =>
    request<{ broker_id: string; authorization_url: string; state: string }>(
      "/api/v1/brokers/link/start",
      { method: "POST", body: JSON.stringify(body) },
      token
    ),

  completeBrokerLink: (
    token: string,
    body: { broker_id: string; code: string; state: string; redirect_uri?: string }
  ) =>
    request<BrokerAccount>(
      "/api/v1/brokers/link/callback",
      { method: "POST", body: JSON.stringify(body) },
      token
    ),

  syncBrokerAccount: (token: string, accountId: string) =>
    request<SyncResponse>(
      `/api/v1/brokers/accounts/${accountId}/sync`,
      { method: "POST" },
      token
    ),

  getPositions: (token: string, accountId: string) =>
    request<Position[]>(`/api/v1/brokers/accounts/${accountId}/positions`, {}, token),

  unlinkBrokerAccount: (token: string, accountId: string) =>
    request<void>(`/api/v1/brokers/accounts/${accountId}`, { method: "DELETE" }, token),

  listMarketplaceStrategies: (params?: {
    q?: string;
    risk_level?: RiskLevel;
    sort?: "newest" | "rating" | "price";
    tag?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set("q", params.q);
    if (params?.risk_level) sp.set("risk_level", params.risk_level);
    if (params?.sort) sp.set("sort", params.sort);
    if (params?.tag) sp.set("tag", params.tag);
    const qs = sp.toString();
    return request<Strategy[]>(`/api/v1/marketplace/strategies${qs ? `?${qs}` : ""}`);
  },

  getMarketplaceStrategy: (id: string) =>
    request<Strategy>(`/api/v1/marketplace/strategies/${id}`),

  createStrategy: (token: string, body: StrategyCreateBody) =>
    request<Strategy>("/api/v1/marketplace/strategies", {
      method: "POST",
      body: JSON.stringify(body),
    }, token),

  updateStrategy: (token: string, id: string, body: StrategyUpdateBody) =>
    request<Strategy>(`/api/v1/marketplace/strategies/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, token),

  publishStrategy: (token: string, id: string) =>
    request<Strategy>(`/api/v1/marketplace/strategies/${id}/publish`, { method: "POST" }, token),

  listStrategyTemplates: () =>
    request<StrategyTemplate[]>("/api/v1/marketplace/templates"),

  updateStrategyConfig: (token: string, id: string, body: StrategyConfigBody) =>
    request<Strategy>(`/api/v1/marketplace/strategies/${id}/config`, {
      method: "PUT",
      body: JSON.stringify(body),
    }, token),

  pauseStrategyAutomation: (token: string, id: string) =>
    request<Strategy>(`/api/v1/marketplace/strategies/${id}/pause`, { method: "POST" }, token),

  resumeStrategyAutomation: (token: string, id: string) =>
    request<Strategy>(`/api/v1/marketplace/strategies/${id}/resume`, { method: "POST" }, token),

  backtestStrategy: (
    token: string,
    body: {
      template_id: string;
      symbol: string;
      config?: Record<string, unknown>;
      days?: number;
      starting_cash?: number;
    }
  ) =>
    request<StrategyBacktestResult>("/api/v1/execution/strategies/backtest", {
      method: "POST",
      body: JSON.stringify(body),
    }, token),

  listMyStrategyPnl: (token: string) =>
    request<StrategyPnl[]>("/api/v1/execution/me/strategy-pnl", {}, token),

  listMyStrategies: (token: string) =>
    request<Strategy[]>("/api/v1/marketplace/me/strategies", {}, token),

  subscribeToStrategy: (
    token: string,
    id: string,
    body?: SubscribeBody
  ) =>
    request<Subscription>(
      `/api/v1/marketplace/strategies/${id}/subscribe`,
      {
        method: "POST",
        body: JSON.stringify(body ?? {}),
      },
      token
    ),

  updateSubscription: (token: string, subscriptionId: string, body: SubscriptionUpdateBody) =>
    request<Subscription>(
      `/api/v1/marketplace/subscriptions/${subscriptionId}`,
      { method: "PATCH", body: JSON.stringify(body) },
      token
    ),

  cancelSubscription: (token: string, subscriptionId: string) =>
    request<void>(
      `/api/v1/marketplace/subscriptions/${subscriptionId}`,
      { method: "DELETE" },
      token
    ),

  listMySubscriptions: (token: string) =>
    request<Subscription[]>("/api/v1/marketplace/me/subscriptions", {}, token),

  listStrategyReviews: (id: string) =>
    request<Review[]>(`/api/v1/marketplace/strategies/${id}/reviews`),

  createStrategyReview: (
    token: string,
    id: string,
    body: { rating: number; comment: string }
  ) =>
    request<Review>(
      `/api/v1/marketplace/strategies/${id}/reviews`,
      { method: "POST", body: JSON.stringify(body) },
      token
    ),

  emitSignal: (token: string, body: SignalCreateBody) =>
    request<TradeSignal>("/api/v1/execution/signals", {
      method: "POST",
      body: JSON.stringify(body),
    }, token),

  listSignals: (token: string) =>
    request<TradeSignal[]>("/api/v1/execution/signals", {}, token),

  listStrategySignals: (strategyId: string, limit = 30) =>
    request<SignalSummary[]>(
      `/api/v1/execution/strategies/${strategyId}/signals?limit=${limit}`
    ),

  getSignal: (token: string, id: string) =>
    request<TradeSignal>(`/api/v1/execution/signals/${id}`, {}, token),

  listMyOrders: (token: string) =>
    request<ExecutionOrder[]>("/api/v1/execution/orders", {}, token),

  listPendingSignals: (token: string) =>
    request<PendingSignal[]>("/api/v1/execution/signals/pending", {}, token),

  approvePendingSignal: (token: string, pendingId: string) =>
    request<ExecutionOrder>(
      `/api/v1/execution/signals/pending/${pendingId}/approve`,
      { method: "POST" },
      token
    ),

  skipPendingSignal: (token: string, pendingId: string) =>
    request<PendingSignal>(
      `/api/v1/execution/signals/pending/${pendingId}/skip`,
      { method: "POST" },
      token
    ),

  getOrder: (token: string, id: string) =>
    request<ExecutionOrder>(`/api/v1/execution/orders/${id}`, {}, token),

  reconcile: (token: string, signal_id?: string) =>
    request<{ id: string; status: string; summary?: Record<string, unknown> | null }>(
      "/api/v1/execution/reconcile",
      {
        method: "POST",
        body: JSON.stringify(signal_id ? { signal_id } : {}),
      },
      token
    ),

  getPortfolio: (token: string) =>
    request<PortfolioOverview>("/api/v1/portfolio", {}, token),

  syncPortfolio: (token: string) =>
    request<PortfolioOverview>("/api/v1/portfolio/sync", { method: "POST" }, token),

  getPortfolioHoldings: (token: string) =>
    request<HoldingOut[]>("/api/v1/portfolio/holdings", {}, token),

  getPortfolioPerformance: (token: string, params?: { from?: string; to?: string }) => {
    const sp = new URLSearchParams();
    if (params?.from) sp.set("from", params.from);
    if (params?.to) sp.set("to", params.to);
    const qs = sp.toString();
    return request<PerformanceResponse>(
      `/api/v1/portfolio/performance${qs ? `?${qs}` : ""}`,
      {},
      token
    );
  },

  downloadPortfolioReportCsv: async (token: string) => {
    const res = await fetch(`${API_URL}/api/v1/portfolio/report?format=csv`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const detail = (data as { detail?: string }).detail ?? res.statusText;
      throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
    }
    return res.blob();
  },

  listRiskRules: (token: string) =>
    request<RiskRule[]>("/api/v1/risk/rules", {}, token),

  createRiskRule: (token: string, body: RiskRuleCreate) =>
    request<RiskRule>("/api/v1/risk/rules", { method: "POST", body: JSON.stringify(body) }, token),

  updateRiskRule: (token: string, ruleId: string, body: RiskRuleUpdate) =>
    request<RiskRule>(`/api/v1/risk/rules/${ruleId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, token),

  deleteRiskRule: (token: string, ruleId: string) =>
    request<void>(`/api/v1/risk/rules/${ruleId}`, { method: "DELETE" }, token),

  listRiskAlerts: (token: string, unackedOnly = false) =>
    request<RiskAlert[]>(
      `/api/v1/risk/alerts${unackedOnly ? "?unacked_only=true" : ""}`,
      {},
      token
    ),

  ackRiskAlert: (token: string, alertId: string) =>
    request<RiskAlert>(`/api/v1/risk/alerts/${alertId}/ack`, { method: "POST" }, token),

  listComplianceLogs: (token: string) =>
    request<ComplianceLog[]>("/api/v1/risk/compliance", {}, token),

  generateRiskReport: (token: string, days = 30) =>
    request<RegulatoryReport>("/api/v1/risk/reports", {
      method: "POST",
      body: JSON.stringify({ report_type: "compliance_summary", days }),
    }, token),

  listRiskReports: (token: string) =>
    request<RegulatoryReport[]>("/api/v1/risk/reports", {}, token),

  listNotifications: (token: string, unreadOnly = false) =>
    request<AppNotification[]>(
      `/api/v1/notifications${unreadOnly ? "?unread_only=true" : ""}`,
      {},
      token
    ),

  notificationUnreadCount: (token: string) =>
    request<{ unread: number }>("/api/v1/notifications/unread-count", {}, token),

  markNotificationRead: (token: string, id: string) =>
    request<AppNotification>(`/api/v1/notifications/${id}/read`, { method: "POST" }, token),

  markAllNotificationsRead: (token: string) =>
    request<{ unread: number }>("/api/v1/notifications/read-all", { method: "POST" }, token),

  listNotificationPreferences: (token: string) =>
    request<NotificationPreference[]>("/api/v1/notifications/preferences", {}, token),

  updateNotificationPreferences: (
    token: string,
    preferences: { category: string; channel: string; enabled: boolean }[]
  ) =>
    request<NotificationPreference[]>("/api/v1/notifications/preferences", {
      method: "PUT",
      body: JSON.stringify({ preferences }),
    }, token),

  listBillingInvoices: (token: string) =>
    request<BillingInvoice[]>("/api/v1/billing/invoices", {}, token),

  listGuruInvoices: (token: string) =>
    request<BillingInvoice[]>("/api/v1/billing/guru/invoices", {}, token),

  getGuruEarnings: (token: string) =>
    request<GuruEarnings>("/api/v1/billing/guru/earnings", {}, token),

  requestGuruPayout: (token: string) =>
    request<BillingPayout>("/api/v1/billing/guru/payouts", { method: "POST" }, token),

  listGuruPayouts: (token: string) =>
    request<BillingPayout[]>("/api/v1/billing/guru/payouts", {}, token),

  getBillingReport: (token: string) =>
    request<FinancialReport>("/api/v1/billing/report", {}, token),

  scoreStrategy: (
    token: string,
    body: {
      strategy_id: string;
      returns?: number[];
      symbol?: string;
      days?: number;
      provider?: string;
      push_to_marketplace?: boolean;
    }
  ) =>
    request<AiScoreResult>("/api/v1/ai/score", {
      method: "POST",
      body: JSON.stringify(body),
    }, token),

  runBacktest: (
    token: string,
    body: {
      strategy_id?: string;
      symbol?: string;
      days?: number;
      starting_cash?: number;
      entry_threshold?: number;
      exit_threshold?: number;
      seed?: number;
      provider?: string;
    }
  ) =>
    request<AiBacktestResult>("/api/v1/ai/backtest", {
      method: "POST",
      body: JSON.stringify(body),
    }, token),

  listMarketDataProviders: (token: string) =>
    request<MarketDataProvider[]>("/api/v1/ai/market/providers", {}, token),

  getMarketQuote: (token: string, symbol: string, provider?: string) => {
    const sp = new URLSearchParams({ symbol });
    if (provider) sp.set("provider", provider);
    return request<MarketQuote>(`/api/v1/ai/market/quote?${sp}`, {}, token);
  },

  getMarketBars: (token: string, symbol: string, days = 90, provider?: string) => {
    const sp = new URLSearchParams({ symbol, days: String(days) });
    if (provider) sp.set("provider", provider);
    return request<MarketBars>(`/api/v1/ai/market/bars?${sp}`, {}, token);
  },

  recommendStrategies: (
    token: string,
    body: { risk_tolerance?: string; limit?: number } = {}
  ) =>
    request<AiRecommendResult>("/api/v1/ai/recommend", {
      method: "POST",
      body: JSON.stringify(body),
    }, token),

  checkAnomalies: (
    token: string,
    body: {
      user_id: string;
      recent_order_notional?: number[];
      order_count_1h?: number;
      failed_risk_checks_1h?: number;
    }
  ) =>
    request<AiAnomalyResult>("/api/v1/ai/anomaly/check", {
      method: "POST",
      body: JSON.stringify(body),
    }, token),

  listAiJobs: (token: string) =>
    request<AiJob[]>("/api/v1/ai/jobs", {}, token),

  listAnomalyFlags: (token: string) =>
    request<AiAnomalyFlag[]>("/api/v1/ai/anomaly/flags", {}, token),

  getHealthDashboard: (token: string) =>
    request<HealthDashboard>("/api/v1/ops/health-dashboard", {}, token),

  listModeration: (token: string, status?: string) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return request<ModerationCase[]>(`/api/v1/ops/moderation${qs}`, {}, token);
  },

  createModeration: (
    token: string,
    body: {
      strategy_id: string;
      strategy_title: string;
      guru_user_id: string;
      reason: string;
    }
  ) =>
    request<ModerationCase>("/api/v1/ops/moderation", {
      method: "POST",
      body: JSON.stringify(body),
    }, token),

  resolveModeration: (
    token: string,
    caseId: string,
    body: { status: "approved" | "rejected"; reviewer_note?: string }
  ) =>
    request<ModerationCase>(`/api/v1/ops/moderation/${caseId}/resolve`, {
      method: "POST",
      body: JSON.stringify(body),
    }, token),

  listTickets: (token: string, status?: string) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return request<DisputeTicket[]>(`/api/v1/ops/tickets${qs}`, {}, token);
  },

  createTicket: (
    token: string,
    body: {
      subject: string;
      body: string;
      category?: string;
      priority?: string;
      related_strategy_id?: string;
    }
  ) =>
    request<DisputeTicket>("/api/v1/ops/tickets", {
      method: "POST",
      body: JSON.stringify(body),
    }, token),

  updateTicket: (
    token: string,
    ticketId: string,
    body: { status?: string; priority?: string; admin_note?: string }
  ) =>
    request<DisputeTicket>(`/api/v1/ops/tickets/${ticketId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, token),

  listOpsUsers: (token: string) =>
    request<OpsUser[]>("/api/v1/ops/users", {}, token),

  updateOpsUser: (
    token: string,
    userId: string,
    body: { is_active?: boolean; is_verified?: boolean; grant_admin?: boolean }
  ) =>
    request<OpsUser>(`/api/v1/ops/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }, token),
};
