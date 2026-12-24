-- ============================================================================
-- ShelfPulse Grocery Inventory, Expiry Tracker & Sales Analytics
-- Supabase PostgreSQL Schema + FEFO RPC + RLS Policies + Storage Setup
-- ============================================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Products Catalog
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade default auth.uid(),
  barcode text not null,
  name text not null,
  short_name text not null,
  sub_label text,
  brand text not null default 'Store Brand',
  category text not null default 'Pantry',
  pack_size text not null default '1 unit',
  mrp numeric(10, 2) not null check (mrp >= 0),
  image_url text,
  packaging_kind text not null default 'box'
    check (packaging_kind in ('bottle', 'jar', 'carton', 'can', 'pouch', 'box', 'tub', 'tin')),
  color text not null default '#f3f1ec',
  cap_color text not null default '#2b2b2b',
  label_color text not null default '#ffffff',
  ink_color text not null default '#111111',
  glass boolean not null default false,
  liquid_color text,
  ingredients text not null default '',
  storage_notes text not null default '',
  reorder_threshold integer not null default 8 check (reorder_threshold >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, barcode)
);

create index if not exists idx_products_barcode on public.products (barcode);
create index if not exists idx_products_category on public.products (category);

-- ----------------------------------------------------------------------------
-- 2. Inventory Batches (batch-level expiry tracking & FEFO source of truth)
-- ----------------------------------------------------------------------------
create table if not exists public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade default auth.uid(),
  product_id uuid not null references public.products(id) on delete cascade,
  batch_number text not null,
  mrp numeric(10, 2) not null check (mrp >= 0),
  discount_percent numeric(5, 2) not null default 0 check (discount_percent >= 0 and discount_percent <= 95),
  initial_qty integer not null check (initial_qty >= 0),
  remaining_qty integer not null check (remaining_qty >= 0),
  expiry_date date not null,
  received_at timestamptz not null default now(),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'DEPLETED', 'WRITTEN_OFF'))
);

create index if not exists idx_batches_product_fefo
  on public.inventory_batches (product_id, expiry_date asc)
  where status = 'ACTIVE' and remaining_qty > 0;

create index if not exists idx_batches_expiry on public.inventory_batches (expiry_date asc);

-- ----------------------------------------------------------------------------
-- 3. Stock Movements Ledger (immutable audit trail)
-- ----------------------------------------------------------------------------
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade default auth.uid(),
  product_id uuid not null references public.products(id) on delete cascade,
  batch_id uuid references public.inventory_batches(id) on delete set null,
  movement_type text not null
    check (movement_type in ('PURCHASE', 'SALE', 'DISCOUNT_SALE', 'WRITEOFF', 'ADJUSTMENT')),
  quantity_delta integer not null,
  unit_price numeric(10, 2) not null default 0,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_movements_created_at on public.stock_movements (created_at desc);
create index if not exists idx_movements_product on public.stock_movements (product_id);

-- ----------------------------------------------------------------------------
-- 4. Sales Log (analytics source of truth)
-- ----------------------------------------------------------------------------
create table if not exists public.sales_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade default auth.uid(),
  barcode text not null,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  batch_id uuid references public.inventory_batches(id) on delete set null,
  quantity_sold integer not null check (quantity_sold > 0),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  total_amount numeric(12, 2) generated always as (quantity_sold * unit_price) stored,
  sold_at timestamptz not null default now()
);

create index if not exists idx_sales_sold_at on public.sales_log (sold_at desc);
create index if not exists idx_sales_barcode on public.sales_log (barcode);

-- ----------------------------------------------------------------------------
-- 5. Alert Rules (per-store expiry & restock thresholds)
-- ----------------------------------------------------------------------------
create table if not exists public.alert_rules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid unique references auth.users(id) on delete cascade default auth.uid(),
  expiring_soon_days integer not null default 7 check (expiring_soon_days >= 1 and expiring_soon_days <= 60),
  watchlist_days integer not null default 30 check (watchlist_days >= 7 and watchlist_days <= 180),
  restock_cover_days integer not null default 7 check (restock_cover_days >= 1 and restock_cover_days <= 60),
  slow_mover_min_days integer not null default 14 check (slow_mover_min_days >= 3 and slow_mover_min_days <= 90),
  slow_mover_max_units integer not null default 2 check (slow_mover_max_units >= 0),
  push_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 6. Atomic FEFO Sale Deduction RPC
-- Deducts from earliest-expiring non-expired active batches in one transaction.
-- ----------------------------------------------------------------------------
create or replace function public.record_fefo_sale(
  p_product_id uuid,
  p_quantity integer,
  p_discount_percent numeric default 0
)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_product public.products%rowtype;
  v_batch public.inventory_batches%rowtype;
  v_remaining integer := p_quantity;
  v_take integer;
  v_unit_price numeric(10, 2);
  v_eff_discount numeric(5, 2);
  v_deductions jsonb := '[]'::jsonb;
begin
  if p_quantity <= 0 then
    raise exception 'Quantity must be positive';
  end if;

  select * into v_product from public.products where id = p_product_id;
  if not found then
    raise exception 'Product not found';
  end if;

  for v_batch in
    select *
    from public.inventory_batches
    where product_id = p_product_id
      and status = 'ACTIVE'
      and remaining_qty > 0
      and expiry_date >= current_date
    order by expiry_date asc, received_at asc
    for update
  loop
    exit when v_remaining <= 0;

    v_take := least(v_batch.remaining_qty, v_remaining);
    v_eff_discount := greatest(coalesce(p_discount_percent, 0), v_batch.discount_percent);
    v_unit_price := round(v_batch.mrp * (1 - v_eff_discount / 100.0), 2);

    update public.inventory_batches
    set remaining_qty = remaining_qty - v_take,
        status = case when remaining_qty - v_take = 0 then 'DEPLETED' else 'ACTIVE' end
    where id = v_batch.id;

    insert into public.stock_movements (
      product_id, batch_id, movement_type, quantity_delta, unit_price, reason
    ) values (
      p_product_id,
      v_batch.id,
      case when v_eff_discount > 0 then 'DISCOUNT_SALE' else 'SALE' end,
      -v_take,
      v_unit_price,
      case when v_eff_discount > 0 then format('Clearance checkout (%s%% off)', v_eff_discount) else 'FEFO checkout' end
    );

    insert into public.sales_log (
      barcode, product_id, product_name, batch_id, quantity_sold, unit_price
    ) values (
      v_product.barcode, v_product.id, v_product.name, v_batch.id, v_take, v_unit_price
    );

    v_deductions := v_deductions || jsonb_build_object(
      'batch_id', v_batch.id,
      'batch_number', v_batch.batch_number,
      'quantity', v_take,
      'unit_price', v_unit_price
    );
    v_remaining := v_remaining - v_take;
  end loop;

  if v_remaining > 0 then
    raise exception 'Insufficient non-expired stock (% short)', v_remaining;
  end if;

  return jsonb_build_object('product_id', p_product_id, 'deductions', v_deductions);
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.inventory_batches enable row level security;
alter table public.stock_movements enable row level security;
alter table public.sales_log enable row level security;
alter table public.alert_rules enable row level security;

create policy "Users manage own products" on public.products
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "Users manage own batches" on public.inventory_batches
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "Users manage own movements" on public.stock_movements
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "Users manage own sales" on public.sales_log
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "Users manage own alert rules" on public.alert_rules
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- ----------------------------------------------------------------------------
-- 8. Storage Bucket for Product Photos (optional)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "Public read product images" on storage.objects
  for select using (bucket_id = 'product-images');

create policy "Authenticated upload product images" on storage.objects
  for insert with check (bucket_id = 'product-images' and auth.role() = 'authenticated');

-- ----------------------------------------------------------------------------
-- 9. Invoices (generated on every sale checkout)
-- ----------------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade default auth.uid(),
  invoice_number text not null unique,
  issued_at timestamptz not null default now(),
  customer_name text not null default 'Walk-in Customer',
  customer_phone text not null default '',
  payment_method text not null default 'CASH'
    check (payment_method in ('CASH', 'UPI', 'CARD')),
  items jsonb not null default '[]'::jsonb,
  subtotal_mrp numeric(12, 2) not null default 0,
  total_discount numeric(12, 2) not null default 0,
  grand_total numeric(12, 2) not null default 0,
  total_units integer not null default 0,
  store_snapshot jsonb not null default '{}'::jsonb
);

create index if not exists idx_invoices_issued_at on public.invoices (issued_at desc);

alter table public.invoices enable row level security;

create policy "Users manage own invoices" on public.invoices
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
