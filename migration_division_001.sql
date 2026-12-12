-- NEXUS AI OS · Business Division 001
-- Apply after migration.sql. All records are owner-scoped; service-role API routes must verify the owner.
create table if not exists public.product_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  title text not null,
  brief text not null,
  plan jsonb not null default '{}',
  status text not null default 'owner_review' check (status in ('draft','owner_review','approved_for_production','in_production','qa_review','ready_for_listing','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_catalog (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  plan_id uuid references public.product_plans(id) on delete set null,
  title text not null,
  product_type text not null default 'digital',
  description text not null default '',
  price numeric(12,2),
  currency text not null default 'USD',
  status text not null default 'draft' check (status in ('draft','owner_review','approved','ready_to_list','listed','paused','archived')),
  sku text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.division_work_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  plan_id uuid references public.product_plans(id) on delete cascade,
  agent_name text not null,
  task_title text not null,
  instructions text not null,
  acceptance_criteria text not null default '',
  status text not null default 'queued' check (status in ('queued','in_progress','awaiting_owner_review','verified','blocked','failed')),
  result jsonb not null default '{}',
  evidence jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.storefront_drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  product_id uuid references public.product_catalog(id) on delete cascade,
  channel text not null,
  listing_title text not null,
  description text not null default '',
  tags jsonb not null default '[]',
  status text not null default 'draft' check (status in ('draft','owner_review','approved','published','blocked')),
  external_url text,
  integration_status text not null default 'not_connected',
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.revenue_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  source text not null,
  external_id text not null,
  order_date timestamptz not null,
  gross_amount numeric(12,2) not null default 0,
  refunds numeric(12,2) not null default 0,
  fees numeric(12,2) not null default 0,
  costs numeric(12,2) not null default 0,
  currency text not null default 'USD',
  status text not null default 'recorded',
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique(owner_id, source, external_id)
);

create index if not exists product_plans_owner_created_idx on public.product_plans(owner_id, created_at desc);
create index if not exists product_catalog_owner_status_idx on public.product_catalog(owner_id, status);
create index if not exists division_work_owner_status_idx on public.division_work_items(owner_id, status);
create index if not exists storefront_drafts_owner_status_idx on public.storefront_drafts(owner_id, status);
create index if not exists revenue_owner_date_idx on public.revenue_transactions(owner_id, order_date desc);

alter table public.product_plans enable row level security;
alter table public.product_catalog enable row level security;
alter table public.division_work_items enable row level security;
alter table public.storefront_drafts enable row level security;
alter table public.revenue_transactions enable row level security;

create policy "Owner read product plans" on public.product_plans for select using (auth.uid() = owner_id);
create policy "Owner read product catalog" on public.product_catalog for select using (auth.uid() = owner_id);
create policy "Owner read division work" on public.division_work_items for select using (auth.uid() = owner_id);
create policy "Owner read storefront drafts" on public.storefront_drafts for select using (auth.uid() = owner_id);
create policy "Owner read revenue transactions" on public.revenue_transactions for select using (auth.uid() = owner_id);
