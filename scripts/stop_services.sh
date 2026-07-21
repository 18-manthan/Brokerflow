#!/usr/bin/env bash
# Stop backends started by scripts/start_services.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ ! -d .run ]]; then
  echo "Nothing to stop (.run missing)"
  exit 0
fi

stopped=0
for pidfile in .run/*.pid; do
  [[ -f "$pidfile" ]] || continue
  name="$(basename "$pidfile" .pid)"
  pid="$(cat "$pidfile" 2>/dev/null || true)"
  if [[ -n "${pid:-}" ]] && kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    echo "  stopped $name (pid $pid)"
    stopped=$((stopped + 1))
  else
    echo "  $name not running"
  fi
  rm -f "$pidfile"
done

echo "Stopped $stopped process(es)."
