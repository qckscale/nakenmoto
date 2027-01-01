-- Products, prices and stock for local development. Never run this in production: the price
-- history below is made up.
--
-- Runs on `supabase db reset`, and can be run again at any time. Prices are in öre.
-- Products that exist in Sanity but not here are "not for sale"; `npm run products:sync` adds them.

-- ============================================================
-- PRODUCTS
-- ============================================================

insert into products (sanity_id, regular_price_ore, sale_price_ore, active)
values
  ('0b054f66-3c79-4e8e-8563-74efb5113ef8', 79900, null, true),
  ('ce14b1b7-f9dc-493a-9dbb-96bc2f82889d', 59900, null, true),
  ('c210b10d-7682-4bf4-98fe-10187d585950', 129900, 109900, true)
on conflict (sanity_id) do update set
  regular_price_ore = excluded.regular_price_ore,
  sale_price_ore = excluded.sale_price_ore,
  active = excluded.active;

-- The product on sale: 1 299 kr for 60 days, then reduced to 1 099 kr.
delete from price_history
where product_id = (select id from products where sanity_id = 'c210b10d-7682-4bf4-98fe-10187d585950');

insert into price_history (product_id, price_ore, valid_from)
select p.id, h.price_ore, p.sale_started_at - h.age
from products p
cross join (values (129900, interval '60 days'), (109900, interval '0')) as h(price_ore, age)
where p.sanity_id = 'c210b10d-7682-4bf4-98fe-10187d585950';

-- ============================================================
-- SIZES AND STOCK, with one size sold out and one almost sold out
-- ============================================================

insert into product_variants (product_id, size, sku, stock_count, position)
select p.id, v.size, v.sku, v.stock_count, v.position
from (values
  ('0b054f66-3c79-4e8e-8563-74efb5113ef8', 'S', '0B054F66-S', 8, 1),
  ('0b054f66-3c79-4e8e-8563-74efb5113ef8', 'M', '0B054F66-M', 14, 2),
  ('0b054f66-3c79-4e8e-8563-74efb5113ef8', 'L', '0B054F66-L', 12, 3),
  ('0b054f66-3c79-4e8e-8563-74efb5113ef8', 'XL', '0B054F66-XL', 6, 4),
  ('ce14b1b7-f9dc-493a-9dbb-96bc2f82889d', 'S', 'CE14B1B7-S', 0, 1),
  ('ce14b1b7-f9dc-493a-9dbb-96bc2f82889d', 'M', 'CE14B1B7-M', 10, 2),
  ('ce14b1b7-f9dc-493a-9dbb-96bc2f82889d', 'L', 'CE14B1B7-L', 9, 3),
  ('ce14b1b7-f9dc-493a-9dbb-96bc2f82889d', 'XL', 'CE14B1B7-XL', 5, 4),
  ('c210b10d-7682-4bf4-98fe-10187d585950', 'S', 'C210B10D-S', 7, 1),
  ('c210b10d-7682-4bf4-98fe-10187d585950', 'M', 'C210B10D-M', 1, 2),
  ('c210b10d-7682-4bf4-98fe-10187d585950', 'L', 'C210B10D-L', 11, 3),
  ('c210b10d-7682-4bf4-98fe-10187d585950', 'XL', 'C210B10D-XL', 5, 4)
) as v(sanity_id, size, sku, stock_count, position)
join products p on p.sanity_id = v.sanity_id
on conflict (product_id, size) do update set
  sku = excluded.sku,
  stock_count = excluded.stock_count,
  position = excluded.position;
