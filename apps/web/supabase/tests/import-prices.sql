-- import_prices: all or nothing. Changes nothing: everything is rolled back.

begin;

set constraints all immediate;

insert into public.products (sanity_id, regular_price_ore, active) values
  ('test-a', 1000, true), ('test-b', 2000, true), ('test-c', null, false);

set local role service_role;

do $$
declare
  changed integer;
  payload text;
  prices text;
begin
  changed := public.import_prices('[
    {"sanity_id": "test-a", "regular_price_ore": 1000, "sale_price_ore": 900},
    {"sanity_id": "test-b", "regular_price_ore": 2000, "sale_price_ore": null},
    {"sanity_id": "test-c", "regular_price_ore": 3000, "sale_price_ore": null}
  ]');
  if changed <> 2 then
    raise exception 'Expected 2 changed products, got %', changed;
  end if;
  if public.import_prices('[]') <> 0 then
    raise exception 'An empty list must change nothing';
  end if;

  -- The import writes history like any other change.
  select string_agg(h.price_ore::text, ' ' order by h.valid_from) into prices
  from public.price_history h join public.products p on p.id = h.product_id
  where p.sanity_id = 'test-a';
  if prices is distinct from '1000 900' then
    raise exception 'History after the import: %', prices;
  end if;

  -- Each list has a valid change of test-b first, which must not be kept.
  foreach payload in array array[
    '{"sanity_id": "test-nope", "regular_price_ore": 1, "sale_price_ore": null}',
    '{"sanity_id": "test-b", "regular_price_ore": 1, "sale_price_ore": null}',
    '{"sanity_id": "test-a", "regular_price_ore": 500, "sale_price_ore": 500}',
    '{"sanity_id": "test-a", "regular_price_ore": null, "sale_price_ore": 500}',
    '{"sanity_id": "test-a", "regular_price_ore": 0, "sale_price_ore": null}',
    '{"sanity_id": "test-a", "regular_price_ore": 10.5, "sale_price_ore": null}',
    '{"sanity_id": "test-a", "regular_price_ore": "500", "sale_price_ore": null}',
    '{"sanity_id": "test-a", "regular_price_ore": 99999999999, "sale_price_ore": null}',
    '{"sanity_id": "test-a", "regular_price_ore": 500}',
    '{"sanity_id": "test-a", "sale_price_ore": null}',
    '{"sanity_id": null, "regular_price_ore": 500, "sale_price_ore": null}',
    '{"regular_price_ore": 500, "sale_price_ore": null}',
    '"test-a"'
  ] loop
    begin
      perform public.import_prices(
        ('[{"sanity_id": "test-b", "regular_price_ore": 7777, "sale_price_ore": null},' || payload || ']')::jsonb
      );
      raise exception using errcode = 'assert_failure', message = 'Was accepted: ' || payload;
    exception
      when assert_failure then raise;
      when others then null;
    end;
  end loop;

  foreach payload in array array['{}', 'null', '"x"'] loop
    begin
      perform public.import_prices(payload::jsonb);
      raise exception using errcode = 'assert_failure', message = 'Was accepted: ' || payload;
    exception
      when assert_failure then raise;
      when others then null;
    end;
  end loop;

  if (select regular_price_ore from public.products where sanity_id = 'test-b') <> 2000 then
    raise exception 'A failed import left changes behind';
  end if;
end;
$$;

rollback;
