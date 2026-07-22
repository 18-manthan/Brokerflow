.PHONY: infra up-infra down-infra venv install identity gateway broker marketplace execution portfolio risk notifications billing ai admin web services stop-services seed smoke help

help:
	@echo "Brokerflow (Python / FastAPI)"
	@echo ""
	@echo "  make infra           Start Postgres, Redis, Redpanda"
	@echo "  make install         Create venv and install packages"
	@echo "  make services        Start all backends + gateway (background)"
	@echo "  make stop-services   Stop background backends"
	@echo "  make seed            Seed demo trader/guru/admin + strategy"
	@echo "  make smoke           API end-to-end smoke checks"
	@echo "  make web             Next.js frontend :3002"
	@echo ""
	@echo "  Individual services: identity broker marketplace execution"
	@echo "    portfolio risk notifications billing ai admin gateway"

infra up-infra:
	docker compose up -d

down-infra:
	docker compose down

venv:
	python3 -m venv .venv
	.venv/bin/pip install --upgrade pip

install: venv
	.venv/bin/pip install -e packages/hft_shared
	.venv/bin/pip install -e packages/hft_broker_sdk
	.venv/bin/pip install -e packages/hft_market_data_sdk
	.venv/bin/pip install -e packages/hft_strategy_engine
	.venv/bin/pip install -e services/identity
	.venv/bin/pip install -e services/broker
	.venv/bin/pip install -e services/marketplace
	.venv/bin/pip install -e services/execution
	.venv/bin/pip install -e services/portfolio
	.venv/bin/pip install -e services/risk
	.venv/bin/pip install -e services/notifications
	.venv/bin/pip install -e services/billing
	.venv/bin/pip install -e services/ai
	.venv/bin/pip install -e services/admin
	.venv/bin/pip install -e services/gateway
	@test -f .env || cp .env.example .env

identity:
	cd services/identity && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3001

broker:
	cd services/broker && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3003

marketplace:
	cd services/marketplace && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3004

execution:
	cd services/execution && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3005

portfolio:
	cd services/portfolio && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3006

risk:
	cd services/risk && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3007

notifications:
	cd services/notifications && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3008

billing:
	cd services/billing && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3009

ai:
	cd services/ai && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3010

admin:
	cd services/admin && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3011

gateway:
	cd services/gateway && set -a && [ -f ../../.env ] && . ../../.env; set +a && ../../.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 3000

web:
	cd apps/web && npm run dev -- --port 3002

services:
	bash scripts/start_services.sh

stop-services:
	bash scripts/stop_services.sh

seed:
	set -a && [ -f .env ] && . ./.env; set +a && .venv/bin/python scripts/seed_demo.py

smoke:
	set -a && [ -f .env ] && . ./.env; set +a && bash scripts/smoke_e2e.sh
