-- Prices in öre, price history, display order of sizes, and the public view `catalog`.
--
-- Access after this migration: anon and authenticated can read `catalog` and nothing else.
-- Everything else goes through service_role, on the server only.

-- ============================================================
-- PRODUCTS
-- ============================================================

alter table public.products
  -- null = not for sale
  add column regular_price_ore integer,
  add column sale_price_ore integer,
  -- Set by the trigger products_sale_started_at. Values written by hand are ignored.
  add column sale_started_at timestamptz;

-- Kronor to öre. The old scripts wrote price 0 for "no price yet". The old compare_at prices were
-- never charged, so they are not carried over.
update public.products
set regular_price_ore = price_sek * 100
where price_sek > 0;

-- The shop has only shown rows where active is true, so null meant hidden.
update public.products set active = false where active is null;

alter table public.products
  drop column price_sek,
  drop column price_eur,
  drop column compare_at_price_sek,
  drop column compare_at_price_eur,
  alter column active set default false,
  alter column active set not null,
  add constraint products_regular_price_positive check (regular_price_ore > 0),
  add constraint products_sale_price_positive check (sale_price_ore > 0),
  -- The null test matters: a comparison with null counts as passed in a check.
  add constraint products_sale_below_regular check (
    sale_price_ore is null
    or (regular_price_ore is not null and sale_price_ore < regular_price_ore)
  );

-- ============================================================
-- SIZES
-- ============================================================

alter table public.product_variants
  add column position integer not null default 0,
  add constraint product_variants_stock_not_negative check (stock_count >= 0);

update public.product_variants v
set position = ordered.position
from (
  select
    id,
    row_number() over (
      partition by product_id
      order by array_position(array['XS', 'S', 'M', 'L', 'XL', 'XXL'], upper(size)) nulls last, size
    ) as position
  from public.product_variants
) ordered
where ordered.id = v.id;

-- ============================================================
-- PRICE HISTORY
-- ============================================================

-- The price that was charged from valid_from until the next row. null = could not be bought.
create table public.price_history (
  product_id uuid not null references public.products(id) on delete cascade,
  price_ore integer check (price_ore > 0),
  valid_from timestamptz not null,
  primary key (product_id, valid_from)
);

alter table public.price_history enable row level security;

insert into public.price_history (product_id, price_ore, valid_from)
select id, case when active then regular_price_ore end, now()
from public.products;

-- A sale starts when the sale price goes from null to a value, goes on while the sale price only
-- changes, and ends when it is null again. clock_timestamp() and not now(): an update that waited
-- for another transaction must not start before the price which that transaction set.
create function public.set_sale_started_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.sale_price_ore is null then
    new.sale_started_at := null;
  elsif tg_op = 'UPDATE' and old.sale_price_ore is not null then
    new.sale_started_at := old.sale_started_at;
  else
    new.sale_started_at := clock_timestamp();
  end if;
  return new;
end;
$$;

create trigger products_sale_started_at
  before insert or update on public.products
  for each row execute function public.set_sale_started_at();

-- Writes a row when the charged price has changed. Runs once the transaction commits (deferred,
-- below) and reads the final state, so a price that was set and replaced within one transaction,
-- and that no customer could see, never enters the history.
--
-- security definer: nobody but the owner of the table may write to it, service_role included.
create function public.record_price_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  charged integer;
  latest public.price_history;
begin
  select case when p.active then coalesce(p.sale_price_ore, p.regular_price_ore) end
  into charged
  from public.products p
  where p.id = new.id;

  if not found then
    return null; -- deleted later in the same transaction
  end if;

  select h.* into latest
  from public.price_history h
  where h.product_id = new.id
  order by h.valid_from desc
  limit 1;

  if not found or latest.price_ore is distinct from charged then
    insert into public.price_history (product_id, price_ore, valid_from)
    values (
      new.id,
      charged,
      -- Always after the latest row, even if the clock of the server was set back.
      greatest(clock_timestamp(), latest.valid_from + interval '1 microsecond')
    );
  end if;

  return null;
end;
$$;

-- A migration that changes prices and then alters the table in the same transaction must run
-- `set constraints all immediate` in between.
create constraint trigger products_record_price_change
  after insert or update of active, regular_price_ore, sale_price_ore on public.products
  deferrable initially deferred
  for each row execute function public.record_price_change();

-- ============================================================
-- CATALOG: all that the public key can read
-- ============================================================

-- One row per product that is active and has a price.
--
-- previous_lowest_ore is the earlier price that Prisinformationslagen 7 a § asks for next to a
-- reduced price: the lowest price charged during the 30 days before the sale started. The price in
-- force when those 30 days began counts. Further cuts during a sale do not move its start, so the
-- price before the first cut still counts. It is null when there is no such price, or when it is
-- not higher than the price now. The shop then shows an ordinary price.
--
-- The view reads the tables with the rights of its owner (security_invoker = false), on purpose.
-- With security_invoker = true, anon would need select and policies on products, product_variants
-- and price_history, and could then read them directly: inactive products, coming prices and the
-- whole history. Now the columns and the where clause below are the whole public surface. The
-- Supabase linter reports such views ("security definer view"); this one is intended.
-- security_barrier: conditions in a request are never tried on rows that the view leaves out.
create view public.catalog
with (security_invoker = false, security_barrier = true)
as
select
  p.sanity_id,
  coalesce(p.sale_price_ore, p.regular_price_ore) as price_ore,
  case when earlier.lowest_ore > p.sale_price_ore then earlier.lowest_ore end as previous_lowest_ore,
  sizes.variants
from public.products p
cross join lateral (
  select min(h.price_ore) as lowest_ore
  from public.price_history h
  where h.product_id = p.id
    and h.valid_from < p.sale_started_at
    and h.valid_from >= coalesce(
      -- the row in force when the 30 days began
      (
        select max(b.valid_from)
        from public.price_history b
        where b.product_id = p.id
          and b.valid_from <= p.sale_started_at - interval '30 days'
      ),
      '-infinity'
    )
) earlier
cross join lateral (
  select coalesce(
    jsonb_agg(
      jsonb_build_object('size', v.size, 'sku', v.sku, 'stock', v.stock_count)
      -- Rows added by hand often keep position 0; the usual order of sizes then decides.
      order by
        v.position,
        array_position(array['XS', 'S', 'M', 'L', 'XL', 'XXL'], upper(v.size)) nulls last,
        v.size
    ),
    '[]'::jsonb
  ) as variants
  from public.product_variants v
  where v.product_id = p.id
) sizes
where p.active
  and p.regular_price_ore is not null;

-- ============================================================
-- BULK IMPORT OF PRICES
-- ============================================================

-- rows = [{"sanity_id": "...", "regular_price_ore": 109900, "sale_price_ore": null}, ...]
-- All or nothing. Returns the number of products whose prices changed.
create function public.import_prices(rows jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  problem text;
  changed integer;
begin
  if jsonb_typeof(rows) is distinct from 'array' then
    raise exception 'rows must be a JSON array' using errcode = '22023';
  end if;

  -- A missing key is an error and not a null: null takes the product off sale.
  select string_agg(r.value::text, ', ')
  into problem
  from jsonb_array_elements(rows) r
  where jsonb_typeof(r.value) <> 'object'
    or jsonb_typeof(r.value -> 'sanity_id') is distinct from 'string'
    or coalesce(jsonb_typeof(r.value -> 'regular_price_ore'), 'missing') not in ('number', 'null')
    or coalesce(jsonb_typeof(r.value -> 'sale_price_ore'), 'missing') not in ('number', 'null');
  if problem is not null then
    raise exception 'Each row needs sanity_id, regular_price_ore and sale_price_ore: %', problem
      using errcode = '22023';
  end if;

  select string_agg(d.sanity_id, ', ' order by d.sanity_id)
  into problem
  from (
    select r.value ->> 'sanity_id' as sanity_id
    from jsonb_array_elements(rows) r
    group by 1
    having count(*) > 1
  ) d;
  if problem is not null then
    raise exception 'Duplicate sanity_id: %', problem using errcode = '22023';
  end if;

  select string_agg(r.value ->> 'sanity_id', ', ' order by r.value ->> 'sanity_id')
  into problem
  from jsonb_array_elements(rows) r
  where not exists (
    select from public.products p where p.sanity_id = r.value ->> 'sanity_id'
  );
  if problem is not null then
    raise exception 'Unknown sanity_id: %', problem using errcode = '22023';
  end if;

  update public.products p
  set regular_price_ore = r.regular_price_ore,
      sale_price_ore = r.sale_price_ore
  from jsonb_to_recordset(rows)
    as r(sanity_id text, regular_price_ore integer, sale_price_ore integer)
  where p.sanity_id = r.sanity_id
    and (p.regular_price_ore, p.sale_price_ore)
      is distinct from (r.regular_price_ore, r.sale_price_ore);

  get diagnostics changed = row_count;
  return changed;
end;
$$;

-- ============================================================
-- ACCESS
-- ============================================================

alter function public.update_updated_at() set search_path = '';

-- Supabase may grant everything on new objects in public to anon, authenticated and service_role.
-- Start from nothing, and then name each right, service_role's too.
revoke all on
  public.products,
  public.product_variants,
  public.price_history,
  public.orders,
  public.order_items,
  public.catalog
from public, anon, authenticated, service_role;

revoke all on function
  public.update_updated_at(),
  public.set_sale_started_at(),
  public.record_price_change(),
  public.import_prices(jsonb)
from public, anon, authenticated, service_role;

grant select on public.catalog to anon, authenticated, service_role;

grant select, insert, update, delete on
  public.products,
  public.product_variants,
  public.orders,
  public.order_items
to service_role;

-- Read only: the history is evidence, and only the trigger writes it.
grant select on public.price_history to service_role;

grant execute on function public.import_prices(jsonb) to service_role;
