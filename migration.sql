create extension if not exists pgcrypto;

create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  name text not null,
  role text not null,
  instructions text not null,
  status text not null default 'draft'
    check (status in ('draft','active','paused','archived')),
  tools_allowlist jsonb not null default '[]',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.app_settings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  setting_key text not null,
  setting_value jsonb not null,
  updated_at timestamptz default now(),
  unique(owner_id, setting_key)
);

create table if not exists public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  title text not null,
  action_type text not null,
  payload jsonb not null default '{}',
  risk_level text not null default 'low',
  status text not null default 'pending',
  created_at timestamptz default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id)
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id),
  actor text not null,
  action text not null,
  details jsonb not null default '{}',
  created_at timestamptz default now()
);

create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id),
  role text not null,
  content text not null,
  created_at timestamptz default now()
);

create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  agent_id uuid references public.agents(id),
  status text not null,
  input jsonb default '{}',
  result jsonb default '{}',
  started_at timestamptz default now(),
  finished_at timestamptz
);

alter table public.agents enable row level security;
alter table public.app_settings enable row level security;
alter table public.approval_requests enable row level security;
alter table public.audit_log enable row level security;
alter table public.chat_messages enable row level security;
alter table public.agent_runs enable row level security;

create policy "Owner read agents" on public.agents for select using (auth.uid() = owner_id);
create policy "Owner read app_settings" on public.app_settings for select using (auth.uid() = owner_id);
create policy "Owner read approval_requests" on public.approval_requests for select using (auth.uid() = owner_id);
create policy "Owner read audit_log" on public.audit_log for select using (auth.uid() = owner_id);
create policy "Owner read chat_messages" on public.chat_messages for select using (auth.uid() = owner_id);
create policy "Owner read agent_runs" on public.agent_runs for select using (auth.uid() = owner_id);
