.PHONY: up down migrate seed test test-py test-node benchmark backup

up:
	docker compose up -d --build

down:
	docker compose down

migrate:
	./db/scripts/migrate.sh

seed:
	psql "$$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/seeds/001_synthetic_seed.sql

test: test-py test-node

test-py:
	cd services/finance-py && python3 -m unittest discover -s tests -v

test-node:
	cd services/api && node --test tests/unit/domain-invariants.test.mjs

benchmark:
	cd services/finance-py && python3 app/benchmarks/benchmark_finance.py

backup:
	./db/scripts/backup.sh
