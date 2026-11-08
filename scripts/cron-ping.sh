#!/usr/bin/env bash
# Ping the standalone acquisition cron endpoint (free-tier keepalive / agent jobs).
# Usage:
#   CRON_SECRET=... BASE_URL=https://carrie-vendor-acquisition.onrender.com ./scripts/cron-ping.sh
set -euo pipefail
BASE_URL="${BASE_URL:-https://carrie-vendor-acquisition.onrender.com}"
: "${CRON_SECRET:?CRON_SECRET is required}"
curl -fsS -X POST "${BASE_URL%/}/api/cron/run" \
  -H "Authorization: Bearer ${CRON_SECRET}" \
  -H "Content-Type: application/json" \
  -d '{}'
echo
