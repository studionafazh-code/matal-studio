#!/bin/sh
# Empties the local test database between runs, while the server stays up.
PGPASSWORD=x psql -q -h 127.0.0.1 -U postgres -d menu_test -c 'truncate auth.users cascade' -c 'truncate public.orders, public.shops, public.card_shops cascade' -c 'truncate private.creations, private.photo_use, private.pick_hits, private.app_errors, private.retired_slugs' 2>/dev/null
