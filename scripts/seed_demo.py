#!/usr/bin/env python3
"""Seed demo accounts + curated guru strategies for local demos.

Usage (gateway must be up on :3000):
  .venv/bin/python scripts/seed_demo.py
"""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request

BASE = os.environ.get("NEXT_PUBLIC_API_URL", "http://localhost:3000").rstrip("/")
SERVICE_KEY = os.environ.get("EXECUTION_SERVICE_KEY", "dev-execution-service-key-change-me")

STRATEGY_CATALOG = [
    {
        "title": "RSI Mean Reversion — SPY",
        "description": (
            "Systematic mean-reversion on SPY using RSI(14). Enters when RSI drops below 30 "
            "(oversold) and exits when RSI recovers above 55. Designed for liquid, low-spread "
            "exposure with defined risk per trade."
        ),
        "rules_disclosure": (
            "Universe: SPY. Entry: RSI(14) < 30. Exit: RSI(14) > 55. Position size: 10 shares. "
            "Daily evaluation. Stop via exit rule only."
        ),
        "risk_level": "low",
        "tags": ["mean-reversion", "etf", "systematic"],
        "monthly_price": "29.00",
        "template_id": "rsi_mean_reversion",
        "config": {"symbol": "SPY", "rsi_period": 14, "buy_below": 30, "sell_above": 55, "quantity": 10},
        "performance": {"sharpe": 1.12, "max_drawdown": 0.09, "win_rate": 0.54, "trust_score": 78.5},
    },
    {
        "title": "Golden Cross Swing — AAPL",
        "description": (
            "Trend-following swing strategy on Apple using 50/200-day moving average crossover. "
            "Captures medium-term uptrends while exiting on death cross signals."
        ),
        "rules_disclosure": (
            "Universe: AAPL. Entry: 50-day SMA crosses above 200-day SMA. Exit: 50-day SMA crosses "
            "below 200-day SMA. Position size: 5 shares."
        ),
        "risk_level": "medium",
        "tags": ["trend", "equities", "swing"],
        "monthly_price": "39.00",
        "template_id": "ma_crossover",
        "config": {"symbol": "AAPL", "fast_period": 50, "slow_period": 200, "quantity": 5},
        "performance": {"sharpe": 0.95, "max_drawdown": 0.14, "win_rate": 0.48, "trust_score": 72.0},
    },
    {
        "title": "Momentum Leaders — QQQ",
        "description": (
            "Rides short-term momentum in the Nasdaq-100 ETF. Buys when 20-day return exceeds 3% "
            "and exits when momentum turns negative beyond -2%."
        ),
        "rules_disclosure": (
            "Universe: QQQ. Entry: 20-day return > 3%. Exit: 20-day return < -2%. "
            "Position size: 8 shares. Re-evaluated every 15 minutes."
        ),
        "risk_level": "medium",
        "tags": ["momentum", "tech", "etf"],
        "monthly_price": "49.00",
        "template_id": "momentum_basket",
        "config": {
            "symbol": "QQQ",
            "lookback_days": 20,
            "entry_return": 0.03,
            "exit_return": -0.02,
            "quantity": 8,
        },
        "performance": {"sharpe": 1.05, "max_drawdown": 0.12, "win_rate": 0.51, "trust_score": 75.2},
    },
    {
        "title": "Breakout Momentum — NVDA",
        "description": (
            "Higher-beta momentum strategy on NVIDIA for traders comfortable with volatility. "
            "Uses 20-day momentum with wider thresholds to filter noise."
        ),
        "rules_disclosure": (
            "Universe: NVDA. Entry: 20-day return > 5%. Exit: 20-day return < -3%. "
            "Position size: 3 shares. High volatility — use strict portfolio risk limits."
        ),
        "risk_level": "high",
        "tags": ["momentum", "semiconductors", "high-beta"],
        "monthly_price": "59.00",
        "template_id": "momentum_basket",
        "config": {
            "symbol": "NVDA",
            "lookback_days": 20,
            "entry_return": 0.05,
            "exit_return": -0.03,
            "quantity": 3,
        },
        "performance": {"sharpe": 0.88, "max_drawdown": 0.22, "win_rate": 0.46, "trust_score": 68.4},
    },
    {
        "title": "Defensive Dividend — SCHD",
        "description": (
            "Low-volatility approach on the Schwab US Dividend Equity ETF. RSI mean reversion "
            "with conservative thresholds suited for income-focused portfolios."
        ),
        "rules_disclosure": (
            "Universe: SCHD. Entry: RSI(14) < 35. Exit: RSI(14) > 60. Position size: 15 shares."
        ),
        "risk_level": "low",
        "tags": ["dividend", "defensive", "etf"],
        "monthly_price": "19.00",
        "template_id": "rsi_mean_reversion",
        "config": {"symbol": "SCHD", "rsi_period": 14, "buy_below": 35, "sell_above": 60, "quantity": 15},
        "performance": {"sharpe": 0.82, "max_drawdown": 0.07, "win_rate": 0.56, "trust_score": 74.1},
    },
    {
        "title": "Financial Sector Rotation — XLF",
        "description": (
            "Sector rotation play on financials via XLF. Combines MA crossover signals to capture "
            "banking sector trend cycles."
        ),
        "rules_disclosure": (
            "Universe: XLF. Entry: 20/50 SMA golden cross. Exit: 20/50 SMA death cross. "
            "Position size: 20 shares."
        ),
        "risk_level": "medium",
        "tags": ["sector", "financials", "rotation"],
        "monthly_price": "35.00",
        "template_id": "ma_crossover",
        "config": {"symbol": "XLF", "fast_period": 20, "slow_period": 50, "quantity": 20},
        "performance": {"sharpe": 0.91, "max_drawdown": 0.11, "win_rate": 0.49, "trust_score": 71.3},
    },
    {
        "title": "Consumer Staples Momentum — KO",
        "description": (
            "Conservative momentum on Coca-Cola for stable large-cap exposure. Lower entry "
            "threshold than tech momentum strategies."
        ),
        "rules_disclosure": (
            "Universe: KO. Entry: 20-day return > 2%. Exit: 20-day return < -1.5%. "
            "Position size: 25 shares."
        ),
        "risk_level": "low",
        "tags": ["staples", "momentum", "large-cap"],
        "monthly_price": "25.00",
        "template_id": "momentum_basket",
        "config": {
            "symbol": "KO",
            "lookback_days": 20,
            "entry_return": 0.02,
            "exit_return": -0.015,
            "quantity": 25,
        },
        "performance": {"sharpe": 0.76, "max_drawdown": 0.08, "win_rate": 0.52, "trust_score": 70.8},
    },
    {
        "title": "Enterprise Tech Trend — MSFT",
        "description": (
            "Medium-term trend strategy on Microsoft using classic 50/200 MA crossover. "
            "Suitable for traders seeking blue-chip tech exposure with systematic rules."
        ),
        "rules_disclosure": (
            "Universe: MSFT. Entry: golden cross (50/200). Exit: death cross. Position size: 6 shares."
        ),
        "risk_level": "medium",
        "tags": ["trend", "tech", "large-cap"],
        "monthly_price": "42.00",
        "template_id": "ma_crossover",
        "config": {"symbol": "MSFT", "fast_period": 50, "slow_period": 200, "quantity": 6},
        "performance": {"sharpe": 1.01, "max_drawdown": 0.13, "win_rate": 0.50, "trust_score": 76.0},
    },
]


def _wait_for_gateway() -> None:
    health_url = f"{BASE}/health"
    for _ in range(60):
        try:
            urllib.request.urlopen(health_url, timeout=2).read()
            return
        except Exception:
            time.sleep(0.2)
    raise SystemExit(f"Gateway not reachable at {health_url}. Run `make services` first.")


def _marketplace_accepts_token(token: str) -> bool:
    code, _ = _req("GET", "/api/v1/marketplace/me/strategies", token=token)
    return code == 200


def _wait_for_marketplace_auth(spec: dict, max_attempts: int = 40) -> tuple[str, str]:
    """Return guru (token, user_id) once marketplace accepts the JWT."""
    last_code = 0
    last_body: dict = {}
    for attempt in range(max_attempts):
        token, _ = ensure_user(spec)
        if _marketplace_accepts_token(token):
            _, me = _req("GET", "/api/v1/auth/me", token=token)
            return token, me["id"]
        code, body = _req("GET", "/api/v1/marketplace/me/strategies", token=token)
        last_code, last_body = code, body
        time.sleep(0.5)
    raise SystemExit(
        "Marketplace rejected guru JWT "
        f"({last_code} {last_body}). "
        "Often a stale process is bound to :3004 — run `make stop-services && make services`."
    )


DEMO = {
    "trader": {
        "email": "trader@demo.com",
        "password": "demo12345",
        "full_name": "Demo Trader",
        "role": "TRADER",
    },
    "guru": {
        "email": "guru@demo.com",
        "password": "demo12345",
        "full_name": "Demo Guru",
        "role": "GURU",
    },
    "admin": {
        "email": "admin@demo.com",
        "password": "demo12345",
        "full_name": "Demo Admin",
        "role": "TRADER",
    },
}


def _req(
    method: str,
    path: str,
    body: dict | None = None,
    token: str | None = None,
    service: bool = False,
):
    data = None if body is None else json.dumps(body).encode()
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if service:
        headers["X-Service-Key"] = SERVICE_KEY
    req = urllib.request.Request(f"{BASE}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode()
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode()
        try:
            payload = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            payload = {"detail": raw}
        return exc.code, payload


def ensure_user(spec: dict) -> tuple[str, str]:
    code, _ = _req("POST", "/api/v1/auth/register", spec)
    if code not in (200, 201, 400, 409):
        print(f"register {spec['email']}: unexpected {code}", file=sys.stderr)
    code, login = _req(
        "POST",
        "/api/v1/auth/login",
        {"email": spec["email"], "password": spec["password"]},
    )
    if code != 200 or "access_token" not in login:
        raise SystemExit(f"login failed for {spec['email']}: {code} {login}")
    code, me = _req("GET", "/api/v1/auth/me", token=login["access_token"])
    if code != 200:
        raise SystemExit(f"me failed for {spec['email']}: {code} {me}")
    return login["access_token"], me["id"]


def ensure_strategy(guru_token: str, spec: dict) -> dict:
    code, strategies = _req("GET", "/api/v1/marketplace/me/strategies", token=guru_token)
    if code == 200 and isinstance(strategies, list):
        for s in strategies:
            if s.get("title") == spec["title"]:
                return s

    code, created = _req(
        "POST",
        "/api/v1/marketplace/strategies",
        {
            "title": spec["title"],
            "description": spec["description"],
            "rules_disclosure": spec["rules_disclosure"],
            "risk_level": spec["risk_level"],
            "tags": spec["tags"],
            "monthly_price": spec["monthly_price"],
            "template_id": spec["template_id"],
            "config": spec["config"],
            "automation_enabled": True,
            "schedule_minutes": 15,
        },
        token=guru_token,
    )
    if code not in (200, 201):
        raise SystemExit(f"create strategy {spec['title']} failed: {code} {created}")
    sid = created["id"]

    _req(
        "PUT",
        f"/api/v1/marketplace/strategies/{sid}/config",
        {
            "template_id": spec["template_id"],
            "config": spec["config"],
            "automation_enabled": True,
            "schedule_minutes": 15,
        },
        token=guru_token,
    )

    code, published = _req(
        "POST",
        f"/api/v1/marketplace/strategies/{sid}/publish",
        token=guru_token,
    )
    if code != 200:
        raise SystemExit(f"publish {spec['title']} failed: {code} {published}")

    perf = spec.get("performance") or {}
    _req(
        "PUT",
        f"/api/v1/marketplace/strategies/{sid}/performance",
        perf,
        service=True,
    )

    # Try live backtest to refresh metrics when market data is available
    symbol = str(spec["config"].get("symbol", "SPY"))
    bt_code, bt = _req(
        "POST",
        "/api/v1/execution/strategies/backtest",
        {
            "template_id": spec["template_id"],
            "symbol": symbol,
            "config": spec["config"],
            "days": 252,
        },
        token=guru_token,
    )
    if bt_code == 200 and bt.get("sharpe") is not None:
        trust = min(
            100.0,
            max(0.0, (bt["sharpe"] + 0.5) * 20 + (1 - min(bt["max_drawdown"], 1)) * 30 + bt["win_rate"] * 20),
        )
        _req(
            "PUT",
            f"/api/v1/marketplace/strategies/{sid}/performance",
            {
                "sharpe": bt["sharpe"],
                "max_drawdown": bt["max_drawdown"],
                "win_rate": bt["win_rate"],
                "trust_score": round(trust, 2),
            },
            service=True,
        )

    return published


def main() -> None:
    print(f"Seeding against {BASE}")
    _wait_for_gateway()
    trader_token, _ = ensure_user(DEMO["trader"])
    guru_token, guru_id = _wait_for_marketplace_auth(DEMO["guru"])
    admin_token, admin_id = ensure_user(DEMO["admin"])

    code, patched = _req(
        "PATCH",
        f"/api/v1/admin/users/{admin_id}",
        {"grant_admin": True, "is_verified": True},
        service=True,
    )
    if code != 200:
        raise SystemExit(f"grant_admin failed: {code} {patched}")
    _, admin_login = _req(
        "POST",
        "/api/v1/auth/login",
        {"email": DEMO["admin"]["email"], "password": DEMO["admin"]["password"]},
    )
    admin_token = admin_login["access_token"]

    seeded: list[dict] = []
    for spec in STRATEGY_CATALOG:
        s = ensure_strategy(guru_token, spec)
        seeded.append(s)
        print(f"  ✓ {s.get('title')}")

    print()
    print("Demo accounts ready (password for all: demo12345)")
    print(f"  trader  {DEMO['trader']['email']}")
    print(f"  guru    {DEMO['guru']['email']}")
    print(f"  admin   {DEMO['admin']['email']}  (ADMIN)")
    print(f"Strategies seeded: {len(seeded)} (automated, with performance metrics)")
    print()

    # Link paper broker + subscribe trader to first two strategies for richer demo
    code, link = _req(
        "POST",
        "/api/v1/brokers/link/start",
        {"broker_id": "paper", "redirect_uri": "http://localhost:3002/brokers/callback"},
        token=trader_token,
    )
    if code == 200 and link.get("authorization_url"):
        from urllib.parse import parse_qs, urlparse

        parsed = urlparse(link["authorization_url"])
        qs = parse_qs(parsed.query)
        code_val = (qs.get("code") or ["paper-demo-code"])[0]
        state_val = link.get("state") or (qs.get("state") or [""])[0]
        acct_code, account = _req(
            "POST",
            "/api/v1/brokers/link/callback",
            {
                "broker_id": "paper",
                "code": code_val,
                "state": state_val,
                "redirect_uri": "http://localhost:3002/brokers/callback",
            },
            token=trader_token,
        )
        if acct_code in (200, 201):
            paper_id = account.get("id")
            for i, strat in enumerate(seeded[:2]):
                sid = strat.get("id")
                if not sid:
                    continue
                signal_mode = "approve" if i == 0 else "auto"
                sub_body = {
                    "broker_account_id": paper_id,
                    "execution_mode": "paper",
                    "signal_mode": signal_mode,
                    "max_notional_per_trade": 5000,
                }
                sub_code, sub_payload = _req(
                    "POST",
                    f"/api/v1/marketplace/strategies/{sid}/subscribe",
                    sub_body,
                    token=trader_token,
                )
                if sub_code == 409:
                    _, subs = _req("GET", "/api/v1/marketplace/me/subscriptions", token=trader_token)
                    existing = next(
                        (
                            s
                            for s in (subs if isinstance(subs, list) else [])
                            if str(s.get("strategy_id")) == str(sid) and s.get("status") == "active"
                        ),
                        None,
                    )
                    if existing:
                        sub_code, sub_payload = _req(
                            "PATCH",
                            f"/api/v1/marketplace/subscriptions/{existing['id']}",
                            sub_body,
                            token=trader_token,
                        )
                if sub_code in (200, 201):
                    print(f"  ✓ trader subscribed ({signal_mode}) → {strat.get('title')}")

    print("Open http://localhost:3002 and sign in.")
    _ = (trader_token, admin_token, guru_id)


if __name__ == "__main__":
    main()
