#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/hospitality}"
WEB_ROOT="${WEB_ROOT:-/var/www/apro.web.id}"

echo "=== [1/5] Pull update terbaru dari Git ==="
cd "${APP_DIR}"
git pull --ff-only origin main

echo "=== [2/5] Install dependencies & Build ==="
export NODE_OPTIONS="--max-old-space-size=1536"
pnpm install --frozen-lockfile
pnpm --filter @hospitality/shared-types build
pnpm --filter @hospitality/database build
pnpm --filter @hospitality/api build
NEXT_PUBLIC_API_URL="/api/v1" pnpm --filter @hospitality/web build

echo "=== [3/5] Update file static Web (${WEB_ROOT}) ==="
mkdir -p "${WEB_ROOT}"
rm -rf "${WEB_ROOT:?}"/*
cp -r "${APP_DIR}/apps/web/out/"* "${WEB_ROOT}/"
chown -R www-data:www-data "${WEB_ROOT}"
chmod -R a+rX "${WEB_ROOT}"

echo "=== [4/5] Sync Schema Database (Prisma) ==="
set -a
# shellcheck disable=SC1091
source "${APP_DIR}/.env"
set +a
(cd "${APP_DIR}/packages/database" && npx prisma db push)

echo "=== [5/5] Restart Backend API (PM2) ==="
pm2 restart hospitality-api

echo "=== Deploy selesai! Silakan refresh browser. ==="
