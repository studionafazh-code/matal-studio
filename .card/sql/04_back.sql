-- Turns the wallet off in the database. Nothing is deleted: the tables stay, and 04_wallet.sql turns it on again.
drop trigger if exists wallet_card_new on public.cards; drop trigger if exists wallet_card on public.cards; drop trigger if exists wallet_shop on public.card_shops;
