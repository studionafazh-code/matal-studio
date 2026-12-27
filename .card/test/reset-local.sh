#!/bin/sh
# Fresh local database "card_test" with the whole schema.
set -e; cd "$(dirname "$0")/.."; export PGPASSWORD=x PGHOST=127.0.0.1 PGUSER=postgres
psql -qc 'drop database if exists card_test' -c 'drop database if exists card_back' -c 'create database card_test' 2>/dev/null
psql -q -c 'drop role if exists anon' -c 'drop role if exists authenticated' 2>/dev/null || true
psql -q -v ON_ERROR_STOP=1 -d card_test -f test/local-auth.sql -f test/stub.sql -f sql/01_schema.sql -f sql/02_functions.sql -f sql/03_simple.sql -c "insert into card_private.config values('gate_sha256',encode(extensions.digest('test-gate','sha256'),'hex'))" >/dev/null
