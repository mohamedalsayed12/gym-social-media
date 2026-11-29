#!/usr/bin/env bash
# Vercel build step: compile the React app into frontend/dist (served by
# app/main.py) and, on production deploys only, apply database migrations.
set -euo pipefail

npm ci --prefix frontend
npm run build --prefix frontend
# Keep node_modules out of the Python function bundle.
rm -rf frontend/node_modules

if [ "${VERCEL_ENV:-}" = "production" ]; then
  python -m alembic upgrade head
else
  echo "Skipping migrations on a ${VERCEL_ENV:-local} build."
  python -m alembic --help > /dev/null
fi
