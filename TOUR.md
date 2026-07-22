# Brokerflow — Product Tour

A guided walkthrough of what this platform is, who it is for, how each role works, and how the pieces fit together.

End-to-end demo flow
Trader → Dashboard → link paper broker
Trader → Marketplace → subscribe to e.g. "RSI Mean Reversion — SPY"
Guru → Strategy Studio → strategy is already automated (seeded)
Wait ~15 min (or lower schedule_minutes in guru config) → algo evaluates market
Trader → Notifications (order filled) + Orders (strategy name) + Subscriptions (P&L)
Guru → Notifications ("Strategy signal: …")
---

## What this platform is

**Brokerflow** is a non-custodial multi-broker trading platform with a **strategy marketplace**.

In plain terms:

1. A **Trade Guru** publishes a trading strategy and sets a subscription price.
2. A **Trader** links their own brokerage account, subscribes to that strategy, and lets the platform place trades **in their account**.
3. An **Admin** keeps the marketplace healthy (moderation, disputes, users, system health).

The platform **never holds customer funds**. Trades run in the customer’s brokerage. That is the core trust promise.

Local demo UI: [http://localhost:3002](http://localhost:3002)  
API gateway: [http://localhost:3000](http://localhost:3000)

---

## Roles at a glance

| Role | Who they are | Primary goal |
|------|----------------|--------------|
| **TRADER** | Retail / self-directed investor | Follow strategies automatically without giving up account ownership |
| **GURU** | Strategy creator / signal publisher | Monetize researched rules; reach subscribers |
| **ADMIN** | Platform operator | Trust, safety, ops, and dispute resolution |

Roles are assigned at registration (Trader or Guru). **Admin cannot self-register** — it is granted by ops (see [Bootstrap admin](#bootstrap-an-admin) below). A user can hold more than one role (e.g. Guru + Admin).

---

## How it helps each user

### Trader — “I want automation without custody risk”

**Problems it solves**

- Copying trades by hand is slow and error-prone.
- Giving an API key to a black-box bot feels risky if the bot also *holds* money.
- Hard to compare strategies or trust performance claims.

**How Brokerflow helps**

| Need | What you get |
|------|----------------|
| Keep ownership of money | Link **your** broker (paper trading locally; live adapters later) |
| Hands-off execution | Subscribe → signals fan out → OMS places orders on **your** account |
| Stay safe | Risk rules (size, notional, blocked symbols) gate every order |
| Stay informed | In-app alerts for fills, risk rejects, billing |
| Choose wisely | Marketplace browse, AI recommendations & trust scores, reviews |
| See results | Portfolio sync, equity curve, CSV export |
| Get help | Support / dispute tickets |

**Typical Trader journey**

1. Register as **Trader** → sign in.
2. **Dashboard** → link Paper Trading (or a live broker when available).
3. **Marketplace** → open a strategy → subscribe (billing creates an invoice).
4. **Risk** → set max order size / notional / blocked symbols.
5. When a Guru (or signal) fires, **Orders** show OMS activity; **Alerts** notify on fills or rejects.
6. **Portfolio** → Sync to refresh balances and performance.
7. **Billing** → view subscription invoices.
8. **AI** → get strategy recommendations; optional anomaly scan.
9. **Support** → open a ticket if something looks wrong.

---

### Guru — “I want to publish and get paid for my edge”

**Problems it solves**

- Building your own distribution and billing is heavy.
- Subscribers need a clear disclosure of rules and risk.
- Performance needs a shareable, scored signal — not just a PDF.

**How Brokerflow helps**

| Need | What you get |
|------|----------------|
| Publish once | Guru console: create, edit, publish strategies |
| Transparent offer | Title, description, rules disclosure, risk level, price, tags |
| Earn recurring revenue | Monthly subscription; platform takes a commission (default **20%**); rest is yours |
| Credibility | AI scoring → Sharpe / drawdown / win rate / **trust score** on the listing |
| Operate | See subscribers; request **payouts** of unpaid guru share |
| Reach | Traders discover you via browse, ratings, and AI recommendations |

**Typical Guru journey**

1. Register as **Guru** → sign in.
2. **Guru console** → create a strategy (rules disclosure required) → **Publish**.
3. **AI** → Score & push trust metrics onto the listing.
4. Traders subscribe → you see activity; **Billing** shows guru invoices & earnings.
5. Request a **payout** when you have available balance.
6. Optionally emit trade **signals** (execution module) so subscriber OMS can fan out orders.

---

### Admin — “I need the marketplace to stay trustworthy”

**Problems it solves**

- Bad or misleading strategies damage the whole marketplace.
- Disputes between traders and gurus need a queue.
- Ops needs a single view of whether services are up.

**How Brokerflow helps**

| Need | What you get |
|------|----------------|
| Visibility | **Health dashboard** probes identity, broker, marketplace, execution, risk, billing, AI, etc. |
| Content control | **Moderation** queue: approve / reject strategy reviews |
| User safety | List users; suspend / reactivate; verify accounts |
| Customer care | Triage **dispute tickets** from Support |
| Cross-cutting access | Admin can use Guru/Trader surfaces where RBAC allows |

**Typical Admin journey**

1. Sign in with an account that has the **ADMIN** role.
2. Open **Admin** in the nav.
3. Check **Health** → investigate any `down` / `degraded` services.
4. Queue or resolve **moderation** cases.
5. Work **tickets** (in progress → resolved → closed).
6. Suspend abusive users if needed.

---

## Guided UI tour (pages)

Use this as a click-path after `make seed` (demo password: `demo12345`).

| Page | Path | Who uses it | What it shows |
|------|------|-------------|----------------|
| Sign in / Register | `/` | Everyone | Auth; demo account hint after seed |
| Dashboard | `/dashboard` | Trader (+ others) | Broker link/sync, module status, positions snapshot |
| Marketplace | `/marketplace` | Everyone | Browse published strategies |
| Strategy detail | `/marketplace/[id]` | Trader / Guru | Subscribe, reviews, performance |
| Guru console | `/guru/strategies` | Guru / Admin | Create / edit / publish strategies |
| Orders | `/orders` | Trader | Execution / OMS order history |
| Portfolio | `/portfolio` | Trader | Aggregated cash, holdings, performance, CSV |
| Risk | `/risk` | Trader | Rules, alerts, compliance log |
| Alerts | `/notifications` | Everyone | Inbox + channel preferences |
| Billing | `/billing` | Trader / Guru | Invoices, commission split, guru payouts |
| AI lab | `/ai` | Everyone | Score, backtest, recommend, anomaly flags |
| Support | `/support` | Everyone | Open / track dispute tickets |
| Admin | `/admin` | Admin only | Health, moderation, tickets, users |

---

## How the system works (end-to-end)

```text
┌─────────────┐     JWT      ┌─────────────┐
│  Next.js UI │ ───────────► │ API Gateway │
│  :3002      │              │    :3000    │
└─────────────┘              └──────┬──────┘
                                    │ routes /api/v1/*
        ┌───────────────────────────┼───────────────────────────┐
        ▼           ▼               ▼           ▼               ▼
   Identity    Broker         Marketplace   Execution        Risk
   Billing     Portfolio      Notifications AI              Admin/Ops
```

### Happy path: subscribe → trade → settle attention

1. **Identity** authenticates the user (JWT + roles).
2. **Broker** links an account (OAuth-style flow; paper adapter locally).
3. **Marketplace** records a subscription.
4. **Billing** charges the subscription (console mock locally; Stripe later), splits **platform fee** vs **guru share**.
5. Guru (or system) posts a **signal** → **Execution / OMS** fans out to subscribers.
6. Before the broker order, **Risk** approves or rejects.
7. On fill or reject, **Notifications** alert the trader.
8. Trader **syncs Portfolio** to see updated holdings and performance.
9. **AI** can score the strategy’s trust metrics for the marketplace listing.
10. If something goes wrong, **Support** tickets land in **Admin**.

### Non-custodial boundary

```text
  Platform (signals, OMS, risk, billing UI)
           │
           │  place / sync orders via broker adapter
           ▼
  Customer's brokerage account  ←── money stays here
```

---

## Modules → user value map

| # | Module | Port | Helps users by… |
|---|--------|------|------------------|
| 1 | Identity | 3001 | Secure login, roles, profiles |
| 2 | Broker | 3003 | Connecting *their* brokerage without custody |
| 3 | Marketplace | 3004 | Discovering / publishing / subscribing to strategies |
| 4 | Execution / OMS | 3005 | Turning signals into orders across subscribers |
| 5 | Portfolio | 3006 | Seeing “how am I doing?” across accounts |
| 6 | Risk | 3007 | Preventing oversized or forbidden trades |
| 7 | Notifications | 3008 | Not missing fills, breaches, or billing events |
| 8 | Billing | 3009 | Paying for strategies; paying gurus fairly |
| 9 | AI / Analytics | 3010 | Scoring, backtesting, recommending, spotting anomalies |
| 10 | Admin / Ops | 3011 | Keeping the marketplace safe and operable |

---

## Demo accounts (local)

After `make seed`:

| Role | Email | Password |
|------|-------|----------|
| Trader | `trader@demo.com` | `demo12345` |
| Guru | `guru@demo.com` | `demo12345` |
| Admin | `admin@demo.com` | `demo12345` |

Suggested walkthrough:

1. Sign in as **guru** → publish / score a strategy.
2. Sign in as **trader** → link paper broker → subscribe → set risk → browse orders/portfolio.
3. Sign in as **admin** → open Admin → health + tickets + users.

### Bootstrap an admin

If you did not use seed:

```bash
# After registering a normal user, grant ADMIN with the service key:
curl -X PATCH http://localhost:3000/api/v1/admin/users/<USER_ID> \
  -H "X-Service-Key: $EXECUTION_SERVICE_KEY" \
  -H "Content-Type: application/json" \
  -d '{"grant_admin":true}'
```

Then log in again so the JWT includes `ADMIN`.

---

## What is demo vs production-ready

This local build is a full **MVP tour** of all ten modules. Expect:

| Area | Local / demo behavior | Later upgrade |
|------|------------------------|---------------|
| Broker | Paper trading adapter | Live broker adapters (Alpaca, etc.) |
| Payments | Console mock invoices | Stripe / real PSP |
| Email / SMS / push | Logged to server console | SendGrid / Twilio / FCM |
| AI | Deterministic scoring & backtests | Real models / live returns feeds |

Architecture is already split so those swaps stay behind adapters and providers.

---

## One-line summary per audience

- **Trader:** Automate strategies on *your* broker with risk limits and clear billing.
- **Guru:** Publish, price, and earn from strategies with trust scoring and payouts.
- **Admin:** Moderate, support, and operate a multi-broker strategy marketplace.

For run commands, see [README.md](./README.md). For API tables per module, see the same README sections under each Module heading.
