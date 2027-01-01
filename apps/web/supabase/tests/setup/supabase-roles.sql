-- Gives a plain Postgres the roles and default privileges that every Supabase project has, so that
-- the migrations run and the tests notice a table that was left open. Never run it on Supabase.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

grant usage on schema public to anon, authenticated, service_role;

-- Supabase opens everything that is created in public. Migrations must close it again.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
