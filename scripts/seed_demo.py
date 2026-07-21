#!/usr/bin/env python3
"""Seed demo accounts + a published strategy for local demos.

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

def _wait_for_gateway() -> None:
    health_url = f"{BASE}/health"
    for _ in range(60):  # ~12s
        try:
            urllib.request.urlopen(health_url, timeout=2).read()
            return
        except Exception:
            time.sleep(0.2)
    raise SystemExit(f"Gateway not reachable at {health_url}. Run `make services` first.")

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
        "role": "TRADER",  # elevated via grant_admin after register
    },
}


def _req(method: str, path: str, body: dict | None = None, token: str | None = None, service: bool = False):
    data = None if body is None else json.dumps(body).encode()
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if service:
        headers["X-Service-Key"] = SERVICE_KEY
    req = urllib.request.Request(f"{BASE}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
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


def main() -> None:
    print(f"Seeding against {BASE}")
    _wait_for_gateway()
    trader_token, _ = ensure_user(DEMO["trader"])
    guru_token, guru_id = ensure_user(DEMO["guru"])
    admin_token, admin_id = ensure_user(DEMO["admin"])

    code, patched = _req(
        "PATCH",
        f"/api/v1/admin/users/{admin_id}",
        {"grant_admin": True, "is_verified": True},
        service=True,
    )
    if code != 200:
        raise SystemExit(f"grant_admin failed: {code} {patched}")
    # refresh admin token so JWT includes ADMIN
    _, admin_login = _req(
        "POST",
        "/api/v1/auth/login",
        {"email": DEMO["admin"]["email"], "password": DEMO["admin"]["password"]},
    )
    admin_token = admin_login["access_token"]

    code, strategies = _req("GET", "/api/v1/marketplace/me/strategies", token=guru_token)
    published = None
    if code == 200 and isinstance(strategies, list):
        for s in strategies:
            if s.get("title") == "Demo Momentum Alpha":
                published = s
                break

    if published is None:
        code, created = _req(
            "POST",
            "/api/v1/marketplace/strategies",
            {
                "title": "Demo Momentum Alpha",
                "description": "Seeded demo strategy for Brokerflow walkthroughs.",
                "rules_disclosure": "Enters on short-term momentum; exits on mean reversion.",
                "risk_level": "medium",
                "tags": ["demo", "momentum"],
                "monthly_price": "19.00",
            },
            token=guru_token,
        )
        if code not in (200, 201):
            raise SystemExit(f"create strategy failed: {code} {created}")
        sid = created["id"]
        code, published = _req(
            "POST",
            f"/api/v1/marketplace/strategies/{sid}/publish",
            token=guru_token,
        )
        if code != 200:
            raise SystemExit(f"publish failed: {code} {published}")

    # Score into marketplace trust metrics when AI is up
    code, score = _req(
        "POST",
        "/api/v1/ai/score",
        {"strategy_id": published["id"], "push_to_marketplace": True},
        token=guru_token,
    )
    score_note = f"trust={score.get('trust_score')}" if code == 200 else f"score skipped ({code})"

    print()
    print("Demo accounts ready (password for all: demo12345)")
    print(f"  trader  {DEMO['trader']['email']}")
    print(f"  guru    {DEMO['guru']['email']}")
    print(f"  admin   {DEMO['admin']['email']}  (ADMIN)")
    print(f"Strategy  {published.get('title')}  id={published.get('id')}  ({score_note})")
    print()
    print("Open http://localhost:3002 and sign in.")
    _ = (trader_token, admin_token, guru_id)


if __name__ == "__main__":
    main()
