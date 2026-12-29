import { schemaSql } from './schema'
import { tradeInValues } from '../../data/tradeInValues'

/** The two calls the setup and the query builder need, so tests can use an in-memory PostgreSQL instead of pg. */
export type Runner = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>
  exec: (sql: string) => Promise<void>
}

// Append new entries for later schema changes; never edit an applied one.
const MIGRATIONS = [
  { version: '001_initial', sql: schemaSql },
  // The Add-phone form saves unconfirmed phones as hidden drafts; the public views already hide them,
  // and publishing still requires confirmed specs (create_inventory), so this gate only blocked drafts.
  { version: '002_allow_unconfirmed_drafts', sql: 'drop trigger if exists phone_models_review_gate on public.phone_models' },
  // The owner can paste an exact Google Maps link for the shop, and add a second shop with its own link.
  {
    version: '003_shop_locations',
    sql: `alter table public.shop_settings add column map_url text not null default '', add column address_2 text not null default '', add column map_url_2 text not null default '';
      create or replace view public.public_shop_settings with (security_barrier = true) as
      select name, currency, phone, whatsapp, telegram, email, address, hours, map_url, address_2, map_url_2 from public.shop_settings where id = 1;`,
  },
  // Restock from a sale: adds stock back to the same new-phone line, or adds a new used phone copied from the sold one
  // (without IMEI, cost or private notes, which belong to the old phone). The sale itself stays recorded.
  {
    version: '004_restock_from_sale',
    sql: `create function public.restock_from_sale(p_sale_id uuid, p_quantity integer default 1)
      returns uuid language plpgsql security definer set search_path = '' as $fn$
      declare
        sale public.sales%rowtype;
        unit public.used_units%rowtype;
        new_id uuid;
      begin
        if not public.is_staff_or_owner() then raise exception 'Not authorized'; end if;
        if p_quantity is null or p_quantity < 1 or p_quantity > 1000 then raise exception 'Restock quantity must be between 1 and 1000'; end if;
        select * into sale from public.sales where id = p_sale_id;
        if not found then raise exception 'Sale not found'; end if;
        if sale.kind = 'new' then
          update public.variants set stock_count = stock_count + p_quantity where id = sale.variant_id returning id into new_id;
          if new_id is null then raise exception 'This phone is no longer in the inventory'; end if;
          return new_id;
        end if;
        if p_quantity <> 1 then raise exception 'A used phone is restocked one at a time'; end if;
        select * into unit from public.used_units where id = sale.unit_id;
        if not found then raise exception 'This phone is no longer in the inventory'; end if;
        insert into public.used_units(model_id, ram_gb, storage_gb, color_name, grade, battery_health_pct, accessories, warranty_months, price, status, is_published, created_by)
        values (unit.model_id, unit.ram_gb, unit.storage_gb, unit.color_name, unit.grade, unit.battery_health_pct, unit.accessories, unit.warranty_months, unit.price, 'available', unit.is_published, public.current_actor())
        returning id into new_id;
        return new_id;
      end;
      $fn$;`,
  },
  // Deleting a phone that has been sold hides it instead, so its sales history keeps pointing at it.
  // Hidden phones leave Inventory and the shop; Restock or Undo on one of their sales brings them back.
  {
    version: '005_hidden_stock',
    sql: `alter table public.variants add column if not exists hidden_at timestamptz;
      alter table public.used_units add column if not exists hidden_at timestamptz;

      create or replace view public.public_variants with (security_barrier = true) as
      select v.id, v.model_id, v.ram_gb, v.storage_gb, v.color_name, v.color_hex, v.price, v.old_price,
             greatest(v.stock_count, 0) as stock_count, v.low_stock_threshold,
             case when v.stock_count = 0 then 'out_of_stock'
                  when v.stock_count <= v.low_stock_threshold then 'low_stock'
                  else 'in_stock' end as stock_status
      from public.variants v
      join public.phone_models m on m.id = v.model_id
      where v.is_published = true and v.hidden_at is null and m.status = 'available' and m.specs_reviewed = true;

      create or replace view public.public_used_units with (security_barrier = true) as
      select u.id, u.model_id, u.ram_gb, u.storage_gb, u.color_name, u.grade,
             u.battery_health_pct, u.accessories, u.warranty_months, u.price,
             case when u.status = 'sold' then 'sold'
                  when u.status = 'reserved' and u.reserved_until > now() then 'reserved'
                  else 'available' end as display_status,
             u.sold_at,
             coalesce((select jsonb_agg(jsonb_build_object('path', p.path, 'alt_text', p.alt_text, 'sort_order', p.sort_order) order by p.sort_order)
                       from public.used_unit_photos p where p.unit_id = u.id), '[]'::jsonb) as photos
      from public.used_units u
      join public.phone_models m on m.id = u.model_id
      cross join public.shop_settings settings
      where u.is_published = true and u.hidden_at is null and m.status = 'available' and m.specs_reviewed = true
        and (u.status in ('available','reserved')
             or (u.status = 'sold' and u.sold_at > now() - make_interval(days => settings.sold_badge_days)));

      create or replace function public.undo_sale(p_sale_id uuid)
      returns void language plpgsql security definer set search_path = '' as $fn$
      declare
        item public.sales%rowtype;
      begin
        if not public.is_staff_or_owner() then raise exception 'Not authorized'; end if;
        select * into item from public.sales where id = p_sale_id and undone_at is null for update;
        if not found then raise exception 'Sale not found or already undone'; end if;
        if item.sold_at < now() - interval '24 hours' and not public.is_owner() then raise exception 'Only an owner can undo a sale after 24 hours'; end if;
        if item.kind = 'new' then
          update public.variants set stock_count = stock_count + item.quantity, hidden_at = null where id = item.variant_id;
        else
          update public.used_units set status = 'available', sold_at = null, hidden_at = null where id = item.unit_id and status = 'sold';
        end if;
        update public.sales set undone_at = now() where id = item.id;
      end;
      $fn$;

      create or replace function public.restock_from_sale(p_sale_id uuid, p_quantity integer default 1)
      returns uuid language plpgsql security definer set search_path = '' as $fn$
      declare
        sale public.sales%rowtype;
        unit public.used_units%rowtype;
        new_id uuid;
      begin
        if not public.is_staff_or_owner() then raise exception 'Not authorized'; end if;
        if p_quantity is null or p_quantity < 1 or p_quantity > 1000 then raise exception 'Restock quantity must be between 1 and 1000'; end if;
        select * into sale from public.sales where id = p_sale_id;
        if not found then raise exception 'Sale not found'; end if;
        if sale.kind = 'new' then
          update public.variants set stock_count = stock_count + p_quantity, hidden_at = null where id = sale.variant_id returning id into new_id;
          if new_id is null then raise exception 'This phone is no longer in the inventory'; end if;
          return new_id;
        end if;
        if p_quantity <> 1 then raise exception 'A used phone is restocked one at a time'; end if;
        select * into unit from public.used_units where id = sale.unit_id;
        if not found then raise exception 'This phone is no longer in the inventory'; end if;
        insert into public.used_units(model_id, ram_gb, storage_gb, color_name, grade, battery_health_pct, accessories, warranty_months, price, status, is_published, created_by)
        values (unit.model_id, unit.ram_gb, unit.storage_gb, unit.color_name, unit.grade, unit.battery_health_pct, unit.accessories, unit.warranty_months, unit.price, 'available', unit.is_published, public.current_actor())
        returning id into new_id;
        return new_id;
      end;
      $fn$;`,
  },
  // Profit on sales: new phones get an owner-only "bought for" price like used phones already have, and every sale
  // keeps a copy of the cost per phone at the moment it was sold, so later cost edits never change past profit.
  // sale_price is the price of one phone; a sale of several phones earns sale_price × quantity.
  {
    version: '006_sale_profit',
    sql: `alter table public.variants add column cost_price numeric(12,2) check (cost_price is null or cost_price >= 0);
      alter table public.sales add column unit_cost numeric(12,2) check (unit_cost is null or unit_cost >= 0);

      -- Used-phone sales made before this change take the cost saved on the phone.
      update public.sales s set unit_cost = u.cost_price from public.used_units u where s.unit_id = u.id and s.unit_cost is null;

      create function public.protect_variant_cost() returns trigger
      language plpgsql set search_path = '' as $fn$
      begin
        if not public.is_owner() then
          if tg_op = 'INSERT' and new.cost_price is not null then raise exception 'Only an owner can set the bought-for price'; end if;
          if tg_op = 'UPDATE' and new.cost_price is distinct from old.cost_price then raise exception 'Only an owner can change the bought-for price'; end if;
        end if;
        return new;
      end;
      $fn$;
      create trigger variants_private_cost before insert or update on public.variants for each row execute procedure public.protect_variant_cost();

      create function public.protect_sale_cost() returns trigger
      language plpgsql set search_path = '' as $fn$
      begin
        -- The selling functions copy the cost for everyone; only an owner may change it afterwards.
        if tg_op = 'UPDATE' and new.unit_cost is distinct from old.unit_cost and not public.is_owner() then
          raise exception 'Only an owner can change the cost of a sale';
        end if;
        return new;
      end;
      $fn$;
      create trigger sales_private_cost before update on public.sales for each row execute procedure public.protect_sale_cost();

      create view public.admin_variant_costs with (security_barrier = true) as
      select v.id, case when public.is_owner() then v.cost_price end as cost_price from public.variants v;

      create view public.admin_sale_costs with (security_barrier = true) as
      select s.id, case when public.is_owner() then s.unit_cost end as unit_cost from public.sales s;

      create or replace function public.sell_variant(p_variant_id uuid, p_quantity integer, p_sale_price numeric, p_buyer_note text default null)
      returns uuid language plpgsql security definer set search_path = '' as $fn$
      declare
        item public.variants%rowtype;
        sale_id uuid;
      begin
        if not public.is_staff_or_owner() then raise exception 'Not authorized'; end if;
        if p_quantity is null or p_quantity < 1 or p_sale_price is null or p_sale_price <= 0 then raise exception 'Invalid sale'; end if;
        select * into item from public.variants where id = p_variant_id for update;
        if not found then raise exception 'Variant not found'; end if;
        if item.stock_count < p_quantity then raise exception 'Not enough stock'; end if;
        update public.variants set stock_count = stock_count - p_quantity where id = item.id;
        insert into public.sales(kind, variant_id, quantity, sale_price, unit_cost, sold_by, buyer_note)
        values ('new', item.id, p_quantity, p_sale_price, item.cost_price, public.current_actor(), p_buyer_note)
        returning id into sale_id;
        return sale_id;
      end;
      $fn$;

      create or replace function public.sell_used_unit(p_unit_id uuid, p_sale_price numeric, p_buyer_note text default null)
      returns uuid language plpgsql security definer set search_path = '' as $fn$
      declare
        item public.used_units%rowtype;
        sale_id uuid;
      begin
        if not public.is_staff_or_owner() then raise exception 'Not authorized'; end if;
        if p_sale_price is null or p_sale_price <= 0 then raise exception 'Invalid sale price'; end if;
        select * into item from public.used_units where id = p_unit_id for update;
        if not found then raise exception 'Unit not found'; end if;
        if item.status = 'sold' then raise exception 'Unit is already sold'; end if;
        if item.status = 'hidden' then raise exception 'Hidden units cannot be sold'; end if;
        update public.used_units set status = 'sold', sold_at = now() where id = item.id;
        insert into public.sales(kind, unit_id, quantity, sale_price, unit_cost, sold_by, buyer_note)
        values ('used', item.id, 1, p_sale_price, item.cost_price, public.current_actor(), p_buyer_note)
        returning id into sale_id;
        return sale_id;
      end;
      $fn$;

      create or replace function public.create_inventory(p_model jsonb, p_kind text, p_variant jsonb default null, p_unit jsonb default null)
      returns jsonb language plpgsql security definer set search_path = '' as $fn$
      declare
        new_brand_id uuid;
        new_model_id uuid;
        new_unit_id uuid;
      begin
        if not public.is_staff_or_owner() then raise exception 'Not authorized'; end if;
        if p_kind not in ('new', 'used', 'upcoming') then raise exception 'Invalid inventory type'; end if;
        if coalesce(p_model ->> 'brand', '') = '' or coalesce(p_model ->> 'name', '') = '' then raise exception 'Brand and model are required'; end if;
        if coalesce(p_model ->> 'slug', '') = '' then raise exception 'Model slug is required'; end if;
        if coalesce((p_model ->> 'published')::boolean, false) and not coalesce((p_model ->> 'specsReviewed')::boolean, false) then
          raise exception 'Confirm model specifications before publishing';
        end if;

        select b.id into new_brand_id from public.brands b where b.name = p_model ->> 'brand';
        if new_brand_id is null then
          insert into public.brands(name, slug)
          values (p_model ->> 'brand', trim(both '-' from regexp_replace(lower(p_model ->> 'brand'), '[^a-z0-9]+', '-', 'g')))
          on conflict (name) do update set name = excluded.name
          returning id into new_brand_id;
        end if;

        insert into public.phone_models(brand_id, name, slug, status, expected_date, expected_price_range, tagline, specs, spec_meta, specs_reviewed, created_by)
        values (
          new_brand_id, p_model ->> 'name', p_model ->> 'slug',
          case when p_kind = 'upcoming' then 'upcoming'::public.model_status else (p_model ->> 'status')::public.model_status end,
          nullif(p_model ->> 'expectedDate', ''), nullif(p_model ->> 'expectedPriceRange', ''), coalesce(p_model ->> 'tagline', ''),
          coalesce(p_model -> 'specs', '{}'::jsonb), coalesce(p_model -> 'specMeta', '{}'::jsonb),
          coalesce((p_model ->> 'specsReviewed')::boolean, false), public.current_actor()
        )
        returning id into new_model_id;

        if p_kind = 'new' then
          if p_variant is null then raise exception 'New-phone variant details are required'; end if;
          insert into public.variants(model_id, ram_gb, storage_gb, color_name, color_hex, price, old_price, cost_price, stock_count, low_stock_threshold, is_published)
          values (
            new_model_id, (p_variant ->> 'ramGb')::integer, (p_variant ->> 'storageGb')::integer,
            p_variant ->> 'colorName', coalesce(p_variant ->> 'colorHex', '#777777'),
            (p_variant ->> 'price')::numeric, nullif(p_variant ->> 'oldPrice', '')::numeric, nullif(p_variant ->> 'costPrice', '')::numeric,
            (p_variant ->> 'stockCount')::integer, coalesce((p_variant ->> 'lowStockThreshold')::integer, 2),
            coalesce((p_model ->> 'published')::boolean, false)
          );
        elsif p_kind = 'used' then
          if p_unit is null then raise exception 'Used-unit details are required'; end if;
          insert into public.used_units(model_id, ram_gb, storage_gb, color_name, grade, battery_health_pct, accessories, warranty_months, price, cost_price, imei, notes_internal, is_published, created_by)
          values (
            new_model_id, (p_unit ->> 'ramGb')::integer, (p_unit ->> 'storageGb')::integer, p_unit ->> 'colorName',
            (p_unit ->> 'grade')::public.unit_grade, nullif(p_unit ->> 'batteryHealthPct', '')::integer,
            coalesce(p_unit ->> 'accessories', 'Phone only'), coalesce((p_unit ->> 'warrantyMonths')::integer, 0),
            (p_unit ->> 'price')::numeric, nullif(p_unit ->> 'costPrice', '')::numeric,
            nullif(p_unit ->> 'imei', ''), coalesce(p_unit ->> 'notesInternal', ''),
            coalesce((p_model ->> 'published')::boolean, false), public.current_actor()
          ) returning id into new_unit_id;
        end if;
        return jsonb_build_object('modelId', new_model_id, 'unitId', new_unit_id);
      end;
      $fn$;`,
  },
  // Staff choose which part of the shop a product belongs to. Everything saved before this is a phone.
  // Laptops hold more memory than phones, and a case or a controller has none: 0 means "does not apply".
  {
    version: '007_product_category',
    sql: `alter table public.phone_models add column category text not null default 'phones'
        check (category in ('phones', 'tablets', 'laptops', 'wearables', 'games', 'phone-accessories', 'computer-accessories'));

      alter table public.variants drop constraint variants_ram_gb_check, drop constraint variants_storage_gb_check,
        add constraint variants_ram_gb_check check (ram_gb between 0 and 256), add constraint variants_storage_gb_check check (storage_gb between 0 and 16384);
      alter table public.used_units drop constraint used_units_ram_gb_check, drop constraint used_units_storage_gb_check,
        add constraint used_units_ram_gb_check check (ram_gb between 0 and 256), add constraint used_units_storage_gb_check check (storage_gb between 0 and 16384);

      create or replace view public.public_models with (security_barrier = true) as
      select m.id, b.name as brand, b.slug as brand_slug, m.name, m.slug, m.status, m.expected_date, m.expected_price_range, m.tagline,
             m.hero_image_path, m.specs, m.specs_reviewed, m.created_at, m.updated_at, m.category
      from public.phone_models m join public.brands b on b.id = m.brand_id
      where m.status in ('available', 'upcoming') and m.specs_reviewed = true;

      create or replace function public.create_inventory(p_model jsonb, p_kind text, p_variant jsonb default null, p_unit jsonb default null)
      returns jsonb language plpgsql security definer set search_path = '' as $fn$
      declare
        new_brand_id uuid;
        new_model_id uuid;
        new_unit_id uuid;
      begin
        if not public.is_staff_or_owner() then raise exception 'Not authorized'; end if;
        if p_kind not in ('new', 'used', 'upcoming') then raise exception 'Invalid inventory type'; end if;
        if coalesce(p_model ->> 'brand', '') = '' or coalesce(p_model ->> 'name', '') = '' then raise exception 'Brand and model are required'; end if;
        if coalesce(p_model ->> 'slug', '') = '' then raise exception 'Model slug is required'; end if;
        if coalesce((p_model ->> 'published')::boolean, false) and not coalesce((p_model ->> 'specsReviewed')::boolean, false) then
          raise exception 'Confirm model specifications before publishing';
        end if;

        select b.id into new_brand_id from public.brands b where b.name = p_model ->> 'brand';
        if new_brand_id is null then
          insert into public.brands(name, slug)
          values (p_model ->> 'brand', trim(both '-' from regexp_replace(lower(p_model ->> 'brand'), '[^a-z0-9]+', '-', 'g')))
          on conflict (name) do update set name = excluded.name
          returning id into new_brand_id;
        end if;

        insert into public.phone_models(brand_id, name, slug, category, status, expected_date, expected_price_range, tagline, specs, spec_meta, specs_reviewed, created_by)
        values (
          new_brand_id, p_model ->> 'name', p_model ->> 'slug', coalesce(p_model ->> 'category', 'phones'),
          case when p_kind = 'upcoming' then 'upcoming'::public.model_status else (p_model ->> 'status')::public.model_status end,
          nullif(p_model ->> 'expectedDate', ''), nullif(p_model ->> 'expectedPriceRange', ''), coalesce(p_model ->> 'tagline', ''),
          coalesce(p_model -> 'specs', '{}'::jsonb), coalesce(p_model -> 'specMeta', '{}'::jsonb),
          coalesce((p_model ->> 'specsReviewed')::boolean, false), public.current_actor()
        )
        returning id into new_model_id;

        if p_kind = 'new' then
          if p_variant is null then raise exception 'New-phone variant details are required'; end if;
          insert into public.variants(model_id, ram_gb, storage_gb, color_name, color_hex, price, old_price, cost_price, stock_count, low_stock_threshold, is_published)
          values (
            new_model_id, (p_variant ->> 'ramGb')::integer, (p_variant ->> 'storageGb')::integer,
            p_variant ->> 'colorName', coalesce(p_variant ->> 'colorHex', '#777777'),
            (p_variant ->> 'price')::numeric, nullif(p_variant ->> 'oldPrice', '')::numeric, nullif(p_variant ->> 'costPrice', '')::numeric,
            (p_variant ->> 'stockCount')::integer, coalesce((p_variant ->> 'lowStockThreshold')::integer, 2),
            coalesce((p_model ->> 'published')::boolean, false)
          );
        elsif p_kind = 'used' then
          if p_unit is null then raise exception 'Used-unit details are required'; end if;
          insert into public.used_units(model_id, ram_gb, storage_gb, color_name, grade, battery_health_pct, accessories, warranty_months, price, cost_price, imei, notes_internal, is_published, created_by)
          values (
            new_model_id, (p_unit ->> 'ramGb')::integer, (p_unit ->> 'storageGb')::integer, p_unit ->> 'colorName',
            (p_unit ->> 'grade')::public.unit_grade, nullif(p_unit ->> 'batteryHealthPct', '')::integer,
            coalesce(p_unit ->> 'accessories', 'Phone only'), coalesce((p_unit ->> 'warrantyMonths')::integer, 0),
            (p_unit ->> 'price')::numeric, nullif(p_unit ->> 'costPrice', '')::numeric,
            nullif(p_unit ->> 'imei', ''), coalesce(p_unit ->> 'notesInternal', ''),
            coalesce((p_model ->> 'published')::boolean, false), public.current_actor()
          ) returning id into new_unit_id;
        end if;
        return jsonb_build_object('modelId', new_model_id, 'unitId', new_unit_id);
      end;
      $fn$;`,
  },
  // The shop is now called Siaab Tech. A name the owner typed in Settings stays.
  {
    version: '008_siaab_tech',
    sql: `alter table public.shop_settings alter column name set default 'Siaab Tech';
      update public.shop_settings set name = 'Siaab Tech' where name = 'Siaab Mobile';`,
  },
]
const LOCK_ID = 727_001

/** Creates the tables on first start and fills the trade-in price list. Safe to call from several processes at once. */
export async function migrate(runner: Runner): Promise<void> {
  await runner.query('select pg_advisory_lock($1)', [LOCK_ID])
  try {
    await runner.exec('create table if not exists public.schema_migrations (version text primary key, applied_at timestamptz not null default now())')
    const { rows } = await runner.query('select version from public.schema_migrations')
    const applied = new Set(rows.map((row) => String(row.version)))
    for (const migration of MIGRATIONS) {
      if (applied.has(migration.version)) continue
      await runner.exec('begin')
      try {
        await runner.exec(migration.sql)
        await runner.query('insert into public.schema_migrations(version) values ($1)', [migration.version])
        await runner.exec('commit')
      } catch (error) {
        await runner.exec('rollback')
        throw error
      }
    }
    const { rows: [count] } = await runner.query('select count(*)::int as n from public.trade_in_values')
    if (Number(count?.n) === 0 && tradeInValues.length) {
      const params: unknown[] = []
      const values = tradeInValues.map((item, index) => {
        params.push(item.brand, item.model, item.storageGb, item.baseValue)
        const at = index * 4
        return `($${at + 1}, $${at + 2}, $${at + 3}, $${at + 4})`
      })
      await runner.query(`insert into public.trade_in_values(brand_text, model_text, storage_gb, base_value) values ${values.join(', ')} on conflict do nothing`, params)
    }
  } finally {
    await runner.query('select pg_advisory_unlock($1)', [LOCK_ID])
  }
}
