-- Minion Manufacturing autonomy layer (additive; does not alter existing task/approval tables).
-- Apply after migration.sql and migration_minion_runner_owner_guard.sql.
create table if not exists public.nexus_minion_memory (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  shop_domain text not null,
  agent_key text not null,
  memory_type text not null check (memory_type in ('verified_fact','owner_correction','successful_pattern','failed_pattern','preference','open_question')),
  title text not null,
  content jsonb not null default '{}'::jsonb,
  evidence_refs jsonb not null default '[]'::jsonb,
  confidence numeric(4,3) not null default 0.500 check (confidence between 0 and 1),
  verified_by_owner boolean not null default false,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_user_id, shop_domain, agent_key, memory_type, title)
);

create table if not exists public.nexus_minion_schedules (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  shop_domain text not null,
  schedule_key text not null,
  title text not null,
  cadence text not null check (cadence in ('hourly','daily','weekly','event')),
  timezone text not null default 'America/Los_Angeles',
  enabled boolean not null default true,
  requires_shopify_data boolean not null default false,
  task_template jsonb not null default '{}'::jsonb,
  next_run_at timestamptz,
  last_run_at timestamptz,
  last_run_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_user_id, shop_domain, schedule_key)
);

create table if not exists public.nexus_minion_run_history (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  shop_domain text not null,
  schedule_id uuid references public.nexus_minion_schedules(id) on delete set null,
  task_id uuid,
  agent_key text,
  run_kind text not null check (run_kind in ('scheduled','event','retry','learning_review','manual')),
  status text not null check (status in ('started','succeeded','failed','skipped','blocked')),
  attempt integer not null default 1 check (attempt > 0),
  input_snapshot jsonb not null default '{}'::jsonb,
  output_summary jsonb not null default '{}'::jsonb,
  error_message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists nexus_minion_memory_lookup_idx
  on public.nexus_minion_memory(owner_user_id, shop_domain, agent_key, updated_at desc);
create index if not exists nexus_minion_schedules_due_idx
  on public.nexus_minion_schedules(enabled, next_run_at) where enabled = true;
create index if not exists nexus_minion_runs_owner_idx
  on public.nexus_minion_run_history(owner_user_id, shop_domain, started_at desc);

alter table public.nexus_minion_memory enable row level security;
alter table public.nexus_minion_schedules enable row level security;
alter table public.nexus_minion_run_history enable row level security;

drop policy if exists "Owner reads own minion memory" on public.nexus_minion_memory;
create policy "Owner reads own minion memory" on public.nexus_minion_memory
  for select to authenticated using (auth.uid() = owner_user_id);
drop policy if exists "Owner reads own minion schedules" on public.nexus_minion_schedules;
create policy "Owner reads own minion schedules" on public.nexus_minion_schedules
  for select to authenticated using (auth.uid() = owner_user_id);
drop policy if exists "Owner reads own minion run history" on public.nexus_minion_run_history;
create policy "Owner reads own minion run history" on public.nexus_minion_run_history
  for select to authenticated using (auth.uid() = owner_user_id);

revoke all on public.nexus_minion_memory, public.nexus_minion_schedules, public.nexus_minion_run_history from anon;
grant select on public.nexus_minion_memory, public.nexus_minion_schedules, public.nexus_minion_run_history to authenticated;
grant select, insert, update, delete on public.nexus_minion_memory, public.nexus_minion_schedules, public.nexus_minion_run_history to service_role;
