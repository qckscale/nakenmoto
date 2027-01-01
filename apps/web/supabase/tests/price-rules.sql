-- The charged price, its history, and the earlier price shown during a sale
-- (Prisinformationslagen 7 a §). Changes nothing: everything is rolled back.

begin;

-- The history is written at commit. Here it must be written after each statement.
set constraints all immediate;

-- p_path is a list of steps, run in order on a new product:
--   'on' / 'off'   active or not
--   'r1000' / 'r-' regular price 1000 öre / not for sale
--   's800' / 's-'  sale price 800 öre / no sale price
--   '+10d'         10 days pass
--   '{' ... '}'    the steps between happen in one transaction
-- Returns "price/earlier price" from the catalog, or 'hidden'.
create function pg_temp.play(p_path text) returns text language plpgsql as $$
declare
  step text;
  product uuid;
  result text;
begin
  insert into public.products (sanity_id) values ('test-' || gen_random_uuid())
  returning id into product;

  foreach step in array string_to_array(p_path, ' ') loop
    case
      when step = 'on' then update public.products set active = true where id = product;
      when step = 'off' then update public.products set active = false where id = product;
      when step = 'r-' then update public.products set regular_price_ore = null where id = product;
      when step = 's-' then update public.products set sale_price_ore = null where id = product;
      when step = '{' then set constraints all deferred;
      when step = '}' then set constraints all immediate;
      when left(step, 1) = 'r' then
        update public.products set regular_price_ore = substr(step, 2)::integer where id = product;
      when left(step, 1) = 's' then
        update public.products set sale_price_ore = substr(step, 2)::integer where id = product;
      when left(step, 1) = '+' then
        -- Time passes: everything that has happened moves back.
        update public.price_history
        set valid_from = valid_from - replace(substr(step, 2), 'd', ' days')::interval
        where product_id = product;
        alter table public.products disable trigger products_sale_started_at;
        update public.products
        set sale_started_at = sale_started_at - replace(substr(step, 2), 'd', ' days')::interval
        where id = product;
        alter table public.products enable trigger products_sale_started_at;
      else raise exception 'Unknown step %', step;
    end case;
  end loop;

  select c.price_ore || '/' || coalesce(c.previous_lowest_ore::text, '-')
  into result
  from public.catalog c
  join public.products p using (sanity_id)
  where p.id = product;

  return coalesce(result, 'hidden');
end;
$$;

do $$
declare
  test record;
  actual text;
  failures integer := 0;
begin
  for test in
    select * from (values
      -- Not for sale
      ('no price',                                'on',                                      'hidden'),
      ('inactive',                                'r1000',                                   'hidden'),
      ('taken off sale',                          'r1000 on off',                            'hidden'),
      ('price removed',                           'r1000 on r-',                             'hidden'),
      ('off and on again',                        'r1000 on off on',                         '1000/-'),

      -- Ordinary prices
      ('ordinary price',                          'r1000 on',                                '1000/-'),
      ('lowered without a sale',                  'r1000 on +40d r800',                      '800/-'),

      -- A plain sale
      ('sale after a long time',                  'r1000 on +40d s800',                      '800/1000'),
      ('sale that has gone on for long',          'r1000 on +40d s800 +90d',                 '800/1000'),
      ('sale ended',                              'r1000 on +40d s800 +5d s-',               '1000/-'),
      ('regular price changed during the sale',   'r1000 on +40d s800 +5d r1500',            '800/1000'),

      -- The 30 days
      ('risen shortly before the sale',           'r800 on +100d r1000 +5d s700',            '700/800'),
      ('risen, then "reduced" to the old price',  'r800 on +100d r1000 +5d s800',            '800/-'),
      ('risen, then "reduced" above it',          'r800 on +100d r1000 +5d s900',            '900/-'),
      ('risen 29 days before',                    'r800 on +100d r1000 +29d s700',           '700/800'),
      ('risen 31 days before',                    'r800 on +100d r1000 +31d s900',           '900/1000'),
      ('in force when the 30 days began',         'r900 on +25d r1000 +10d s700',            '700/900'),
      ('only the one in force, not older ones',   'r500 on +50d r900 +35d r1000 +20d s700',  '700/900'),
      ('lowest of several',                       'r900 on +40d r700 +5d r1000 +5d s600',    '600/700'),

      -- Lowered step by step: the price before the first cut counts
      ('lowered step by step',                    'r1000 on +40d s800 +10d s600',            '600/1000'),
      ('step by step for more than 30 days',      'r1000 on +40d s800 +40d s600',            '600/1000'),
      ('sale price raised during the sale',       'r1000 on +40d s700 +5d s900',             '900/1000'),
      ('raised above the earlier price',          'r1000 on +40d s800 +5d r2000 s1500',      '1500/-'),

      -- Ended and started again
      ('again within 30 days, same price',        'r1000 on +40d s800 +5d s- +5d s800',      '800/-'),
      ('again within 30 days, lower',             'r1000 on +40d s800 +5d s- +5d s700',      '700/800'),
      ('again after more than 30 days',           'r1000 on +40d s800 +5d s- +31d s800',     '800/1000'),

      -- New on sale, and inactive for a while
      ('new, straight on sale',                   '{ r1000 s800 on }',                       '800/-'),
      ('on sale before it was first active',      'r1000 s800 +10d on',                      '800/-'),
      ('inactive for a while, then a sale',       'r1000 on +10d off +5d on +5d s800',       '800/1000'),
      ('inactive when the 30 days began',         'r500 on +50d off +40d r1000 on +5d s800', '800/1000'),
      ('inactive during the sale',                'r1000 on +40d s800 +5d off +5d on',       '800/1000'),

      -- Several changes in one transaction: only what was committed has been charged
      ('low price nobody saw',                    'r1000 on +40d { r100 r1000 } +5d s800',   '800/1000'),
      ('lowered and put on sale at once',         'r1000 on +40d { r900 s800 }',             '800/1000'),
      ('raised and put on sale at once',          'r1000 on +40d { r2000 s1500 }',           '1500/-'),
      ('sale set twice at once',                  'r1000 on +40d { s900 s800 }',             '800/1000')
    ) as t(name, path, expected)
  loop
    actual := pg_temp.play(test.path);
    if actual is distinct from test.expected then
      failures := failures + 1;
      raise warning '%: expected %, got % (%)', test.name, test.expected, actual, test.path;
    end if;
  end loop;
  if failures > 0 then
    raise exception '% price rules failed', failures;
  end if;
end;
$$;

-- The history has one row per change of the charged price, and no others.
do $$
declare
  product uuid;
  started timestamptz;
  prices text;
begin
  insert into public.products (sanity_id, regular_price_ore, active)
  values ('test-history', 1000, true) returning id into product;

  update public.products set regular_price_ore = 1000 where id = product;   -- no change
  update public.products set sale_price_ore = 800 where id = product;
  select sale_started_at into started from public.products where id = product;
  update public.products set regular_price_ore = 1100 where id = product;   -- hidden by the sale
  update public.products set sale_price_ore = 700 where id = product;
  update public.products set active = false where id = product;
  update public.products set regular_price_ore = 1200 where id = product;   -- inactive
  update public.products set active = true where id = product;

  select string_agg(coalesce(price_ore::text, 'null'), ' ' order by valid_from) into prices
  from public.price_history where product_id = product;
  if prices is distinct from '1000 800 700 null 700' then
    raise exception 'History: %', prices;
  end if;

  -- The start of the sale is kept, and cannot be set by hand.
  update public.products set sale_started_at = now() - interval '1 year' where id = product;
  if (select sale_started_at from public.products where id = product) is distinct from started then
    raise exception 'sale_started_at changed during the sale';
  end if;
  update public.products set sale_price_ore = null, sale_started_at = now() where id = product;
  if (select sale_started_at from public.products where id = product) is not null then
    raise exception 'sale_started_at was not cleared';
  end if;

  delete from public.products where id = product;
  if exists (select from public.price_history where product_id = product) then
    raise exception 'History left behind for a deleted product';
  end if;

  -- A clock that was set back does not put a new price before the old one.
  insert into public.products (sanity_id, regular_price_ore, active)
  values ('test-clock', 1000, true) returning id into product;
  update public.price_history set valid_from = now() + interval '1 hour' where product_id = product;
  update public.products set regular_price_ore = 1100 where id = product;
  if (select price_ore from public.price_history where product_id = product
      order by valid_from desc limit 1) is distinct from 1100 then
    raise exception 'The newest price is not last in the history';
  end if;

  -- Created and deleted in one transaction.
  set constraints all deferred;
  insert into public.products (sanity_id, regular_price_ore) values ('test-gone', 1000);
  delete from public.products where sanity_id = 'test-gone';
  set constraints all immediate;
end;
$$;

-- Prices and stock that must be refused.
do $$
declare
  statement text;
begin
  insert into public.products (sanity_id, regular_price_ore) values ('test-check', 1000);
  foreach statement in array array[
    $q$update public.products set regular_price_ore = 0 where sanity_id = 'test-check'$q$,
    $q$update public.products set regular_price_ore = -1 where sanity_id = 'test-check'$q$,
    $q$update public.products set sale_price_ore = 0 where sanity_id = 'test-check'$q$,
    $q$update public.products set sale_price_ore = 1000 where sanity_id = 'test-check'$q$,
    $q$update public.products set regular_price_ore = null, sale_price_ore = 500 where sanity_id = 'test-check'$q$,
    $q$insert into public.product_variants (product_id, size, stock_count)
       select id, 'M', -1 from public.products where sanity_id = 'test-check'$q$
  ] loop
    begin
      execute statement;
      raise exception 'Was accepted: %', statement;
    exception when check_violation then null;
    end;
  end loop;

  if (select active from public.products where sanity_id = 'test-check') is distinct from false then
    raise exception 'A new product must be inactive';
  end if;
end;
$$;

-- Sizes in the catalog: by position, then in the usual order.
do $$
declare
  product uuid;
  variants jsonb;
begin
  insert into public.products (sanity_id, regular_price_ore, active)
  values ('test-sizes', 1000, true) returning id into product;
  if (select c.variants from public.catalog c where sanity_id = 'test-sizes') <> '[]'::jsonb then
    raise exception 'No sizes must give []';
  end if;

  insert into public.product_variants (product_id, size, sku, stock_count, position) values
    (product, 'XL', null, 0, 0), (product, 'S', 'TEST-S', 3, 0), (product, 'One size', null, 1, 0),
    (product, 'M', null, 2, 0), (product, 'XS', null, 4, 9);
  select c.variants into variants from public.catalog c where sanity_id = 'test-sizes';
  if variants is distinct from
    '[{"size":"S","sku":"TEST-S","stock":3},{"size":"M","sku":null,"stock":2},
      {"size":"XL","sku":null,"stock":0},{"size":"One size","sku":null,"stock":1},
      {"size":"XS","sku":null,"stock":4}]'::jsonb then
    raise exception 'Sizes: %', variants;
  end if;
end;
$$;

rollback;
