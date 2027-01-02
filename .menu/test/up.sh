#!/bin/sh
# Everything on this machine. Needs two files that are not in this public repo: MENU_WORKER, the server downloaded from Cloudflare, and MENU_SCHEMA, the menu's schema with __GATE__ where the gate's hash goes.
# OLD=1 runs the old rules without 01_simple.sql. http://127.0.0.1:8898/menu/matam
set -e; cd "$(dirname "$0")/.."; export PGPASSWORD=x PGHOST=127.0.0.1 PGUSER=postgres
psql -qc 'drop database if exists menu_test with (force)' -c 'create database menu_test' 2>/dev/null
psql -qc 'create role service_role nologin' 2>/dev/null || true
# the real table also has a date
sed 's/^create role.*//' ../.card/test/local-auth.sql > /tmp/menu-auth.sql; echo 'alter table auth.users add column if not exists created_at timestamptz default now();' >> /tmp/menu-auth.sql
sed "s/'__GATE__'/encode(extensions.digest('test-gate','sha256'),'hex')/" "$MENU_SCHEMA" > /tmp/menu-schema.sql
psql -q -v ON_ERROR_STOP=1 -d menu_test -f /tmp/menu-auth.sql -f /tmp/menu-schema.sql >/dev/null
[ -n "$OLD" ] || psql -q -v ON_ERROR_STOP=1 -d menu_test -f sql/01_simple.sql -f sql/01_simple.sql >/dev/null 2>&1
# the loyalty card's tables live in the same database, and a shop's record points at both
psql -q -v ON_ERROR_STOP=1 -d menu_test -f ../.card/sql/01_schema.sql >/dev/null
[ -n "$OLD" ] || psql -q -v ON_ERROR_STOP=1 -d menu_test -f sql/02_orders.sql -f sql/02_orders.sql >/dev/null 2>&1
psql -q -d menu_test -c 'grant usage on schema public,private to anon,authenticated' 
# the copy that runs now already reads photos; an older one gets that first
if grep -q readMenu "$MENU_WORKER"; then cp "$MENU_WORKER" /tmp/menu-worker.js; else node server/patch.mjs "$MENU_WORKER" /tmp/menu-worker.js; fi
node server/patch-orders.mjs /tmp/menu-worker.js server/worker.js; sed -i "s|https://generativelanguage.googleapis.com/v1beta|http://127.0.0.1:54998/v1beta|" server/worker.js # here only: the stand-in answers for the AI, never the real one
node build-trial.mjs http://127.0.0.1:54998 test-key
[ "$1" = db ] && exit 0
node test/fake.mjs &
exec env HTTPS_PROXY= ../.card/node_modules/.bin/wrangler dev -c server/wrangler.jsonc --port 8898 --var GATE_SECRET:test-gate --var AI_KEYS:AIza-test --var AI_URL:http://127.0.0.1:54998 --var SUPABASE_URL:http://127.0.0.1:54998 --var SUPABASE_KEY:test-key --var SITES:http://127.0.0.1:8898
