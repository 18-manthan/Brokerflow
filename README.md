Main steps 

# 0. Enter project

cd /home/cis/Documents/Lucifer/Multi-Broker-Trading

# 1. Start infra (Postgres :5433, Redis, Redpanda)

make infra

# 2. Install Python packages + create .env if missing

make install

# 3. Install frontend deps (first time only)

cd apps/web && npm install && cd ../..

# 4. Start all backends + API gateway (background)

make services

# 5. Start Next.js UI (keep this terminal open)

make web

# 6. (Optional) Seed demo users + strategy

make seed

# 7. (Optional) Verify APIs

make smoke

# Brokerflow

Automated multi-broker trading & strategy marketplace platform (Python / FastAPI).

**New here?** Read the product walkthrough: [TOUR.md](./TOUR.md) — roles (Trader / Guru / Admin), user journeys, and how the modules help.

## Stack


| Layer              | Choice                                                         |
| ------------------ | -------------------------------------------------------------- |
| API services       | **FastAPI** + Uvicorn                                          |
| Auth / Identity    | JWT (python-jose), RBAC, SQLAlchemy async + PostgreSQL         |
| Broker abstraction | `hft-broker-sdk` (normalized adapters; paper adapter included) |
| Event bus          | Kafka-compatible via **Redpanda** (local)                      |
| Cache              | Redis                                                          |
| Gateway            | FastAPI reverse proxy                                          |
| Frontend           | Next.js (React)                                                |




## Repo layout

```
apps/web/                 Next.js trader / guru UI
services/identity/        Module 1 — User & Account Management
services/broker/          Module 2 — Broker Integration Layer
services/marketplace/     Module 3 — Strategy Marketplace
services/execution/       Module 4 — Automated Trade Execution / OMS
services/portfolio/       Module 5 — Portfolio Management & Analytics
services/risk/            Module 6 — Risk Management & Compliance
services/notifications/   Module 7 — Notification & Communication
services/billing/         Module 8 — Billing & Subscription Management
services/ai/              Module 9 — AI / Analytics Engine
services/admin/           Module 10 — Admin console & ops
services/gateway/         API Gateway (single client entry)
packages/hft_shared/      Shared enums / Kafka topic names
packages/hft_broker_sdk/  Broker Adapter SDK (+ paper adapter)
packages/hft_market_data_sdk/  Market data adapters (Finnhub, Alpha Vantage, Twelve Data)
infra/postgres/           DB init scripts
```



## Quick start

```bash
# 1. Infra (Postgres on host port 5433)
make infra

# 2. Python deps
make install

# 3. All backends + gateway (one command)
make services          # logs in .run/  ·  stop with: make stop-services

# 4. Frontend
cd apps/web && npm install && cd ../..
make web               # http://localhost:3002

# 5. Demo users (optional)
make seed              # trader@ / guru@ / admin@ demo.com  password: demo12345

# 6. API smoke (optional)
make smoke
```

Or run services individually in separate terminals:

```bash
set -a && source .env && set +a
make identity     # http://localhost:3001
make broker       # http://localhost:3003
make marketplace  # http://localhost:3004
make execution    # http://localhost:3005
make portfolio    # http://localhost:3006
make risk         # http://localhost:3007
make notifications  # http://localhost:3008
make billing        # http://localhost:3009
make ai             # http://localhost:3010
make admin          # http://localhost:3011
make gateway        # http://localhost:3000
```



## Billing API (Module 8, via gateway)


| Method | Path                                  | Description                                      |
| ------ | ------------------------------------- | ------------------------------------------------ |
| `POST` | `/api/v1/billing/charge-subscription` | Charge after marketplace subscribe (service key) |
| `GET`  | `/api/v1/billing/invoices`            | My (subscriber) invoices                         |
| `GET`  | `/api/v1/billing/guru/invoices`       | Invoices for my strategies                       |
| `GET`  | `/api/v1/billing/guru/earnings`       | Available / lifetime earnings                    |
| `POST` | `/api/v1/billing/guru/payouts`        | Request payout of unpaid earnings                |
| `GET`  | `/api/v1/billing/guru/payouts`        | Payout history                                   |
| `GET`  | `/api/v1/billing/report`              | Financial summary                                |


Marketplace subscribe triggers a charge (console payment mock). Platform commission default **20%**; guru share credited for payout.

UI: `/billing`

## AI / Analytics API (Module 9, via gateway)


| Method | Path | Description |
| ------ | ---- | ----------- |
| `POST` | `/api/v1/ai/score` | Score strategy (Sharpe, drawdown, trust) + push to marketplace |
| `POST` | `/api/v1/ai/backtest` | Backtest on **live daily bars** (Finnhub / Alpha Vantage / Twelve Data) |
| `POST` | `/api/v1/ai/recommend` | Recommend published strategies by risk tolerance |
| `POST` | `/api/v1/ai/anomaly/check` | Flag velocity / risk / notional anomalies |
| `GET` | `/api/v1/ai/market/providers` | List market data providers + whether API keys are set |
| `GET` | `/api/v1/ai/market/quote?symbol=AAPL` | Live quote (auto-failover across providers) |
| `GET` | `/api/v1/ai/market/bars?symbol=AAPL&days=90` | Historical daily OHLCV bars |
| `GET` | `/api/v1/ai/jobs` | Your recent analytics jobs |
| `GET` | `/api/v1/ai/anomaly/flags` | Your stored anomaly flags |

**Market data (free tiers)** — add to `.env`:

```bash
FINNHUB_API_KEY=your_key          # https://finnhub.io/register
ALPHA_VANTAGE_API_KEY=your_key    # https://www.alphavantage.co/support/#api-key
TWELVE_DATA_API_KEY=your_key      # https://twelvedata.com/pricing
MARKET_DATA_PROVIDER=twelve_data
MARKET_DATA_ALLOW_SYNTHETIC=false   # true = offline fake prices when APIs fail
```

Live-only is the default. Set `MARKET_DATA_ALLOW_SYNTHETIC=true` only for offline dev without API keys.


Marketplace: `PUT /api/v1/marketplace/strategies/{id}/performance` (service key) receives AI scores.

UI: `/ai`

## Admin / Ops API (Module 10, via gateway)


| Method        | Path                                  | Description                                           |
| ------------- | ------------------------------------- | ----------------------------------------------------- |
| `GET`         | `/api/v1/ops/health-dashboard`        | Probe all module health endpoints (ADMIN)             |
| `GET`/`POST`  | `/api/v1/ops/moderation`              | List / queue strategy moderation cases                |
| `POST`        | `/api/v1/ops/moderation/{id}/resolve` | Approve or reject                                     |
| `POST`/`GET`  | `/api/v1/ops/tickets`                 | Create ticket (any user) / list (own or all if ADMIN) |
| `PATCH`       | `/api/v1/ops/tickets/{id}`            | Update ticket status (ADMIN)                          |
| `GET`/`PATCH` | `/api/v1/ops/users`                   | List / suspend / verify users via identity            |


Bootstrap an admin: register as TRADER/GURU, then with service key:

`PATCH /api/v1/admin/users/{id}` with `{"grant_admin": true}` and header `X-Service-Key`.

UI: `/admin` (ADMIN) · `/support` (tickets)

## Notifications API (Module 7, via gateway)


| Method | Path                                 | Description                            |
| ------ | ------------------------------------ | -------------------------------------- |
| `POST` | `/api/v1/notifications/dispatch`     | Create + deliver (service key or self) |
| `GET`  | `/api/v1/notifications`              | Inbox (`?unread_only=true`)            |
| `GET`  | `/api/v1/notifications/unread-count` | Unread count                           |
| `POST` | `/api/v1/notifications/{id}/read`    | Mark one read                          |
| `POST` | `/api/v1/notifications/read-all`     | Mark all read                          |
| `GET`  | `/api/v1/notifications/preferences`  | Channel preferences                    |
| `PUT`  | `/api/v1/notifications/preferences`  | Update preferences                     |


Execution dispatches trade/risk notifications after fills and risk rejections. Email/SMS/push use **console** providers locally (server logs).

UI: `/notifications`

## Risk API (Module 6, via gateway)


| Method   | Path                           | Description                                                  |
| -------- | ------------------------------ | ------------------------------------------------------------ |
| `GET`    | `/api/v1/risk/rules`           | List your risk rules (defaults seeded on first visit)        |
| `POST`   | `/api/v1/risk/rules`           | Add rule (`max_order_qty`, `max_notional`, `blocked_symbol`) |
| `PATCH`  | `/api/v1/risk/rules/{id}`      | Update / enable / disable rule                               |
| `DELETE` | `/api/v1/risk/rules/{id}`      | Remove rule                                                  |
| `POST`   | `/api/v1/risk/check`           | Pre-trade check (execution calls with `X-Service-Key`)       |
| `GET`    | `/api/v1/risk/compliance`      | Immutable compliance ledger                                  |
| `GET`    | `/api/v1/risk/alerts`          | Breach alerts (`?unacked_only=true`)                         |
| `POST`   | `/api/v1/risk/alerts/{id}/ack` | Acknowledge alert                                            |
| `POST`   | `/api/v1/risk/reports`         | Generate regulatory summary report                           |
| `GET`    | `/api/v1/risk/reports`         | List past reports                                            |




## Portfolio API (Module 5, via gateway)


| MethodExecution calls `POST /risk/check` before each broker order. Rejected orders appear on `/orders` with a risk reason; alerts show on `/risk`.UI: `/risk` — rules, alerts, compliance log, report generation. | Path                            | Description                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- | ------------------------------------------------- |
| `GET`                                                                                                                                                                                                              | `/api/v1/portfolio`             | Aggregated overview (totals + linked accounts)    |
| `POST`                                                                                                                                                                                                             | `/api/v1/portfolio/sync`        | Pull broker balances/positions, persist snapshots |
| `GET`                                                                                                                                                                                                              | `/api/v1/portfolio/holdings`    | Latest holdings across accounts                   |
| `GET`                                                                                                                                                                                                              | `/api/v1/portfolio/performance` | Equity curve (`from`, `to`) + drawdown summary    |
| `GET`                                                                                                                                                                                                              | `/api/v1/portfolio/report`      | Full report JSON; `?format=csv` for CSV export    |


Flow: after fills, trader opens **Portfolio**, hits **Sync** — cash/holdings reflect paper (or live) broker state. Performance points append on each sync (polling MVP; websockets later).

UI: `/portfolio` page with sync, holdings, simple equity curve, CSV export.

## Execution API (Module 4, via gateway)


| Method | Path                                      | Description                                                           |
| ------ | ----------------------------------------- | --------------------------------------------------------------------- |
| `POST` | `/api/v1/execution/signals`               | Ingest trade signal (GURU / ADMIN); idempotent via `client_signal_id` |
| `GET`  | `/api/v1/execution/signals`               | List signals (own / admin)                                            |
| `GET`  | `/api/v1/execution/signals/{id}`          | Signal detail + child orders                                          |
| `GET`  | `/api/v1/execution/orders`                | Subscriber's execution orders                                         |
| `GET`  | `/api/v1/execution/orders/{id}`           | Order detail                                                          |
| `POST` | `/api/v1/execution/orders/{id}/reconcile` | Refresh one order from broker                                         |
| `POST` | `/api/v1/execution/reconcile`             | Reconcile open/submitted orders (optional `signal_id`)                |
| `GET`  | `/api/v1/execution/audit`                 | Audit trail (`entity_type`, `entity_id`)                              |


Flow: guru emits signal → marketplace lists active subscriptions → OMS creates orders → **risk pre-trade check** → broker `POST /accounts/{id}/orders` via `X-Service-Key` → paper fill → trader sees orders on `/orders`.

UI: Guru console **Emit signal**; trader **Orders** page.

## Marketplace API (Module 3, via gateway)


| Method   | Path                                                | Description                                                    |
| -------- | --------------------------------------------------- | -------------------------------------------------------------- |
| `GET`    | `/api/v1/marketplace/strategies`                    | Browse published strategies (`q`, `risk_level`, `sort`, `tag`) |
| `GET`    | `/api/v1/marketplace/strategies/{id}`               | Strategy detail + rating summary                               |
| `POST`   | `/api/v1/marketplace/strategies`                    | Create strategy (GURU / ADMIN)                                 |
| `PATCH`  | `/api/v1/marketplace/strategies/{id}`               | Update own strategy                                            |
| `POST`   | `/api/v1/marketplace/strategies/{id}/publish`       | Publish own strategy                                           |
| `GET`    | `/api/v1/marketplace/me/strategies`                 | Guru's strategies                                              |
| `POST`   | `/api/v1/marketplace/strategies/{id}/subscribe`     | Subscribe (optional `broker_account_id`)                       |
| `GET`    | `/api/v1/marketplace/strategies/{id}/subscriptions` | Active subscriptions (owner / admin / execution service)       |
| `DELETE` | `/api/v1/marketplace/subscriptions/{id}`            | Cancel subscription                                            |
| `GET`    | `/api/v1/marketplace/me/subscriptions`              | My subscriptions                                               |
| `POST`   | `/api/v1/marketplace/strategies/{id}/reviews`       | Add review (active subscriber)                                 |
| `GET`    | `/api/v1/marketplace/strategies/{id}/reviews`       | List reviews                                                   |


UI: `/marketplace` browse, `/marketplace/[id]` detail/subscribe/reviews, `/guru/strategies` publishing console.

## Broker API (Module 2, via gateway)


| Method   | Path                                                     | Description                                   |
| -------- | -------------------------------------------------------- | --------------------------------------------- |
| `GET`    | `/api/v1/brokers`                                        | List supported brokers                        |
| `POST`   | `/api/v1/brokers/link/start`                             | Start OAuth account linking                   |
| `POST`   | `/api/v1/brokers/link/callback`                          | Complete OAuth callback                       |
| `GET`    | `/api/v1/brokers/accounts`                               | Linked accounts (+ balance snapshot)          |
| `POST`   | `/api/v1/brokers/accounts/{id}/sync`                     | Refresh balance & positions                   |
| `GET`    | `/api/v1/brokers/accounts/{id}/positions`                | Cached positions                              |
| `POST`   | `/api/v1/brokers/accounts/{id}/orders`                   | Place order (owner / ADMIN / `X-Service-Key`) |
| `GET`    | `/api/v1/brokers/accounts/{id}/orders/{broker_order_id}` | Get order status                              |
| `DELETE` | `/api/v1/brokers/accounts/{id}`                          | Unlink account                                |


Paper trading is live; Alpaca / IBKR / Zerodha / Tradier show as coming soon.

Service-to-service: set the same `EXECUTION_SERVICE_KEY` on execution, broker, marketplace, and risk.

## Identity API (via gateway)


| Method  | Path                    | Description                 |
| ------- | ----------------------- | --------------------------- |
| `POST`  | `/api/v1/auth/register` | Register trader or guru     |
| `POST`  | `/api/v1/auth/login`    | Get JWT                     |
| `GET`   | `/api/v1/auth/me`       | Current user (Bearer token) |
| `PATCH` | `/api/v1/auth/me`       | Update profile              |


Example:

```bash
curl -s http://localhost:3000/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"raj@example.com","password":"secret123","full_name":"Raj","role":"TRADER"}'

curl -s http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"raj@example.com","password":"secret123"}'
```



## Build roadmap (from RUD)

1. **Module 1** — Identity ✓
2. **Module 2** — Broker Integration ✓ (paper adapter + OAuth link/sync)
3. **Module 3** — Strategy Marketplace ✓ (publish, browse, subscribe, reviews)
4. **Module 4** — Execution / OMS ✓ (signals, OMS fan-out, reconciliation, audit)
5. **Module 5** — Portfolio Management & Analytics ✓ (aggregation, performance, CSV report)
6. **Module 6** — Risk Management & Compliance ✓ (pre-trade gates, alerts, compliance ledger)
7. **Module 7** — Notification & Communication ✓ (inbox, preferences, console email/SMS/push)
8. **Module 8** — Billing & Subscription Management ✓ (invoices, commission, payouts)
9. **Module 9** — AI / Analytics ✓ (scoring, backtest, recommend, anomaly)
10. **Module 10** — Admin ✓ (health, moderation, tickets, users)



## Phase 2 (DX / demo)

- `make services` / `make stop-services` — run all backends in background
- `make seed` — demo trader / guru / admin + published strategy
- `make smoke` — cross-module API checks via gateway



## Assumptions

- Platform does **not** custody funds; trades run in the customer's own brokerage account.
- New brokers are added only via adapters — Execution / Risk / Portfolio stay untouched.

