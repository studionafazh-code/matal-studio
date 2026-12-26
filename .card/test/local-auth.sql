create role anon nologin; create role authenticated nologin;
create schema extensions; create extension pgcrypto schema extensions; grant usage on schema extensions to public;
create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz default now(), banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
