-- The old pages and the old server work with 01_simple.sql in place, so going back needs no database change.
-- This only puts back the one rule they had: a phone for every new restaurant is asked by the old page itself, and the address locks at publishing.
update public.restaurants set slug_open=false where slug_open;
