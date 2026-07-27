#!/usr/bin/env bash
# Start all FastAPI backends + gateway in the background.
# Logs: .run/*.log   PIDs: .run/*.pid
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
mkdir -p .run

if [[ ! -f .venv/bin/uvicorn ]]; then
  echo "Missing .venv — run: make install" >&2
  exit 1
fi

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

free_port() {
  local port="$1"
  local name="$2"
  if ! command -v ss >/dev/null 2>&1; then
    return
  fi
  local listener
  listener="$(ss -tlnp "sport = :$port" 2>/dev/null | awk "NR>1 {print \$NF}" | head -1 || true)"
  if [[ -z "$listener" ]]; then
    return
  fi
  local pid="${listener#*pid=}"
  pid="${pid%%,*}"
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    echo "  freeing :$port for $name (stale pid $pid)" >&2
    kill "$pid" 2>/dev/null || true
    sleep 0.3
  fi
}

start_one() {
  local name="$1"
  local dir="$2"
  local port="$3"
  local pidfile=".run/${name}.pid"
  local logfile=".run/${name}.log"

  if [[ -f "$pidfile" ]] && kill -0 "$(cat "$pidfile")" 2>/dev/null; then
    echo "  $name already running (pid $(cat "$pidfile")) :$port"
    return
  fi

  free_port "$port" "$name"

  (
    cd "$dir"
    if [[ -f "$ROOT/.env" ]]; then
      set -a
      # shellcheck disable=SC1091
      source "$ROOT/.env"
      set +a
    fi
    exec "$ROOT/.venv/bin/uvicorn" app.main:app --host 0.0.0.0 --port "$port"
  ) >"$logfile" 2>&1 &
  echo $! >"$pidfile"
  echo "  started $name :$port (pid $!)"
}

echo "Starting Brokerflow services…"
start_one identity services/identity 3001
start_one broker services/broker 3003
start_one marketplace services/marketplace 3004
start_one execution services/execution 3005
start_one portfolio services/portfolio 3006
start_one risk services/risk 3007
start_one notifications services/notifications 3008
start_one billing services/billing 3009
start_one ai services/ai 3010
start_one admin services/admin 3011
start_one gateway services/gateway 3000

echo
echo "Waiting for gateway health…"
for _ in $(seq 1 30); do
  if curl -sf "http://127.0.0.1:3000/health" >/dev/null 2>&1; then
    echo "Gateway OK → http://localhost:3000"
    echo "Frontend: make web → http://localhost:3002"
    echo "Stop with: make stop-services"
    exit 0
  fi
  sleep 0.5
done

echo "Gateway did not become healthy — check .run/gateway.log" >&2
exit 1
