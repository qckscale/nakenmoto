-- What the public key may do: read `catalog`, and nothing else. Changes nothing.

begin;

-- Every object in public, also those of later migrations.
do $$
declare
  problems text;
begin
  select string_agg(format('%s: %s on %s', r.role, x.privilege, c.relname), E'\n') into problems
  from pg_class c
  cross join (values ('anon'), ('authenticated')) as r(role)
  cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('REFERENCES'),
                     ('DELETE'), ('TRUNCATE'), ('TRIGGER'), ('MAINTAIN')) as x(privilege)
  where c.relnamespace = 'public'::regnamespace
    and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and not (c.relname = 'catalog' and x.privilege = 'SELECT')
    and case
      when x.privilege in ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES')
        then has_any_column_privilege(r.role, c.oid, x.privilege)
      else has_table_privilege(r.role, c.oid, x.privilege)
    end;
  if problems is not null then
    raise exception E'Open to the public key:\n%', problems;
  end if;

  select string_agg(format('%s: %s', r.role, c.relname), E'\n') into problems
  from pg_class c
  cross join (values ('anon'), ('authenticated')) as r(role)
  where c.relnamespace = 'public'::regnamespace
    and c.relkind = 'S'
    and has_sequence_privilege(r.role, c.oid, 'USAGE, SELECT, UPDATE');
  if problems is not null then
    raise exception E'Sequences open to the public key:\n%', problems;
  end if;

  select string_agg(format('%s: %s', r.role, p.oid::regprocedure), E'\n') into problems
  from pg_proc p
  cross join (values ('anon'), ('authenticated')) as r(role)
  where p.pronamespace = 'public'::regnamespace
    and has_function_privilege(r.role, p.oid, 'EXECUTE');
  if problems is not null then
    raise exception E'Functions open to the public key:\n%', problems;
  end if;

  select string_agg(c.relname, ', ') into problems
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if problems is not null then
    raise exception 'Row level security is off: %', problems;
  end if;

  select string_agg(p.oid::regprocedure::text, ', ') into problems
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and not exists (select from unnest(p.proconfig) s where s like 'search_path=%');
  if problems is not null then
    raise exception 'No fixed search_path: %', problems;
  end if;
end;
$$;

insert into public.products (sanity_id, regular_price_ore, active) values
  ('test-shown', 1000, true), ('test-inactive', 1000, false), ('test-no-price', null, true);

-- Runs each statement as the current role and expects "permission denied".
create function pg_temp.expect_denied(statements text[]) returns void language plpgsql as $$
declare
  statement text;
begin
  foreach statement in array statements loop
    begin
      execute statement;
      raise exception using errcode = 'assert_failure',
        message = format('%s was allowed to: %s', current_user, statement);
    exception when insufficient_privilege then null;
    end;
  end loop;
end;
$$;

create function pg_temp.check_public_role() returns void language plpgsql as $$
begin
  if (select string_agg(sanity_id, ' ') from public.catalog where sanity_id like 'test-%')
    is distinct from 'test-shown' then
    raise exception '% does not see exactly the products for sale', current_user;
  end if;
  perform pg_temp.expect_denied(array[
    'select * from public.products',
    'select * from public.product_variants',
    'select * from public.price_history',
    'select * from public.orders',
    'select * from public.order_items',
    'insert into public.orders default values',
    'update public.orders set status = ''paid''',
    'delete from public.order_items',
    'update public.products set regular_price_ore = 1',
    'update public.product_variants set stock_count = 1',
    'insert into public.price_history (product_id, valid_from) values (gen_random_uuid(), now())',
    'select public.import_prices(''[]'')'
  ]);
end;
$$;

set local role anon;
select pg_temp.check_public_role();
set local role authenticated;
select pg_temp.check_public_role();

set local role service_role;
select pg_temp.expect_denied(array[
  'insert into public.price_history (product_id, valid_from) values (gen_random_uuid(), now())',
  'update public.price_history set price_ore = 1',
  'delete from public.price_history',
  'truncate public.products cascade'
]);

-- service_role cannot write history, but its price changes do.
update public.products set regular_price_ore = 1200 where sanity_id = 'test-shown';
set constraints all immediate;
do $$
begin
  if (select h.price_ore from public.price_history h join public.products p on p.id = h.product_id
      where p.sanity_id = 'test-shown' order by h.valid_from desc limit 1) is distinct from 1200 then
    raise exception 'A price change by service_role is missing in the history';
  end if;
end;
$$;

rollback;
