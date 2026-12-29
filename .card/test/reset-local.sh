#!/bin/sh
# Fresh local database "card_test" (or $DB) with the whole schema.
D=${DB:-card_test}; set -e; cd "$(dirname "$0")/.."; export PGPASSWORD=x PGHOST=127.0.0.1 PGUSER=postgres
psql -qc "drop database if exists $D" -c "create database $D" 2>/dev/null
psql -q -v ON_ERROR_STOP=1 -d $D -f test/local-auth.sql -f test/stub.sql -f sql/01_schema.sql -f sql/02_functions.sql -f sql/03_simple.sql -f sql/04_wallet.sql -f sql/05_remove.sql -f sql/06_admin.sql -f sql/06_admin.sql -c "insert into card_private.config values('gate_sha256',encode(extensions.digest('test-gate','sha256'),'hex')),('admin_code',extensions.crypt('246810',extensions.gen_salt('bf',10)))" >/dev/null
