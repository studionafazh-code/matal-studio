#!/bin/sh
# Everything on this machine: a fresh database, the stand-in for Supabase, the real server and the pages. http://127.0.0.1:8899
cd "$(dirname "$0")/.." && test/certs.sh && node build-wallet.mjs && test/reset-local.sh && node build-trial.mjs http://127.0.0.1:54999 test-key || exit 1
for i in 0 1 2; do node_modules/.bin/wrangler kv bulk put dist-wallet/kv-$i.json -c server/wrangler.jsonc --env trial --binding BACKUPS --local >/dev/null 2>&1 || exit 1; done
node test/fake-supabase.mjs & 
exec env HTTPS_PROXY= node_modules/.bin/wrangler dev -c server/wrangler.jsonc --env trial --port 8899 --test-scheduled --var GATE_SECRET:test-gate --var BACKUP_KEY:$(printf '0%.0s' $(seq 64)) --var SUPABASE_URL:http://127.0.0.1:54999 --var SUPABASE_KEY:test-key
