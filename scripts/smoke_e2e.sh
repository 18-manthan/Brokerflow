#!/usr/bin/env bash
# End-to-end API smoke against a running gateway (:3000).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
BASE="${NEXT_PUBLIC_API_URL:-http://127.0.0.1:3000}"
KEY="${EXECUTION_SERVICE_KEY:-dev-execution-service-key-change-me}"
PY="${ROOT}/.venv/bin/python"

fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "  OK  $*"; }

echo "Smoke → $BASE"

curl -sf "$BASE/health" >/dev/null || fail "gateway /health"
ok "gateway health"

EMAIL="smoke-$(date +%s)@example.com"
REG=$(curl -sf -X POST "$BASE/api/v1/auth/register" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"secret123\",\"full_name\":\"Smoke User\",\"role\":\"GURU\"}") \
  || fail "register"
USER_ID=$(echo "$REG" | "$PY" -c "import sys,json; print(json.load(sys.stdin)['id'])")
ok "register $EMAIL"

TOKEN=$(curl -sf -X POST "$BASE/api/v1/auth/login" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"secret123\"}" \
  | "$PY" -c "import sys,json; print(json.load(sys.stdin)['access_token'])") \
  || fail "login"
ok "login"

curl -sf -X PATCH "$BASE/api/v1/admin/users/$USER_ID" \
  -H "X-Service-Key: $KEY" -H 'Content-Type: application/json' \
  -d '{"grant_admin":true}' >/dev/null || fail "grant_admin"
TOKEN=$(curl -sf -X POST "$BASE/api/v1/auth/login" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"secret123\"}" \
  | "$PY" -c "import sys,json; print(json.load(sys.stdin)['access_token'])")
ok "grant admin + re-login"

AUTH="Authorization: Bearer $TOKEN"

STRAT=$(curl -sf -X POST "$BASE/api/v1/marketplace/strategies" \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"title":"Smoke Strat","description":"Temporary smoke-test strategy description.","rules_disclosure":"Rules for smoke test strategy execution."}') \
  || fail "create strategy"
SID=$(echo "$STRAT" | "$PY" -c "import sys,json; print(json.load(sys.stdin)['id'])")
GID=$(echo "$STRAT" | "$PY" -c "import sys,json; print(json.load(sys.stdin)['guru_user_id'])")
curl -sf -X POST "$BASE/api/v1/marketplace/strategies/$SID/publish" -H "$AUTH" >/dev/null || fail "publish"
ok "marketplace strategy $SID"

SCORE=$(curl -sf -X POST "$BASE/api/v1/ai/score" \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d "{\"strategy_id\":\"$SID\",\"push_to_marketplace\":true}") \
  || fail "ai score"
echo "$SCORE" | "$PY" -c "import sys,json; d=json.load(sys.stdin); assert d.get('pushed_to_marketplace') is True; print(d['trust_score'])" >/dev/null \
  || fail "score push"
ok "ai score → marketplace"

curl -sf -X POST "$BASE/api/v1/ai/backtest" \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"symbol":"AAPL","days":30}' >/dev/null || fail "backtest"
ok "ai backtest"

curl -sf -X POST "$BASE/api/v1/ops/tickets" \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"subject":"Smoke ticket","body":"Opened by automated smoke script."}' >/dev/null || fail "ticket"
ok "ops ticket"

CASE=$(curl -sf -X POST "$BASE/api/v1/ops/moderation" \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d "{\"strategy_id\":\"$SID\",\"strategy_title\":\"Smoke Strat\",\"guru_user_id\":\"$GID\",\"reason\":\"Smoke moderation\"}") \
  || fail "moderation create"
CID=$(echo "$CASE" | "$PY" -c "import sys,json; print(json.load(sys.stdin)['id'])")
curl -sf -X POST "$BASE/api/v1/ops/moderation/$CID/resolve" \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"status":"approved","reviewer_note":"smoke ok"}' >/dev/null || fail "moderation resolve"
ok "ops moderation"

curl -sf "$BASE/api/v1/ops/health-dashboard" -H "$AUTH" \
  | "$PY" -c "import sys,json; d=json.load(sys.stdin); assert 'services' in d and len(d['services'])>=5" \
  || fail "health dashboard"
ok "ops health dashboard"

curl -sf "$BASE/api/v1/brokers" -H "$AUTH" >/dev/null || fail "brokers list"
ok "brokers list"

curl -sf "$BASE/api/v1/billing/report" -H "$AUTH" >/dev/null || fail "billing report"
ok "billing report"

echo
echo "All smoke checks passed."
