-- Secure the minion runner to the existing ColorPopMart owner account.
create table if not exists public.nexus_owner_guard (
  singleton boolean primary key default true check (singleton is true),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  updated_at timestamptz not null default now()
);

alter table public.nexus_owner_guard enable row level security;
revoke all on table public.nexus_owner_guard from anon, authenticated;
grant select on table public.nexus_owner_guard to service_role;

do $$
declare
  v_owner_id uuid;
begin
  select owner_user_id
    into v_owner_id
  from public.nexus_tasks
  where owner_user_id is not null
  group by owner_user_id
  order by count(*) desc
  limit 1;

  if v_owner_id is null then
    raise exception 'Cannot initialize ColorPopMart owner guard: no existing task owner was found.';
  end if;

  insert into public.nexus_owner_guard(singleton, owner_user_id)
  values (true, v_owner_id)
  on conflict (singleton)
  do update set owner_user_id = excluded.owner_user_id, updated_at = now();
end $$;

insert into public.nexus_division_agents
  (agent_key, division_key, agent_name, role_title, department, mission, sort_order, is_active)
values
  ('customer_support','division_001','Customer Support Minion','Customer Support Specialist','Customer Service',
   'Draft customer support replies, classify issues, and recommend policy-compliant resolutions. Never send messages, issue refunds, or make promises.',11,true),
  ('executive_supervisor','division_001','Executive Supervisor Minion','Executive Operations Supervisor','Operations',
   'Coordinate specialist work, review deliverables against acceptance criteria, identify blockers, and prepare owner decision briefs. Never approve its own work or perform external actions.',12,true)
on conflict (agent_key) do update set
  division_key = excluded.division_key,
  agent_name = excluded.agent_name,
  role_title = excluded.role_title,
  department = excluded.department,
  mission = excluded.mission,
  sort_order = excluded.sort_order,
  is_active = true;

create or replace function public.nexus_enforce_owner_task_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not exists (
    select 1 from public.nexus_owner_guard
    where singleton = true and owner_user_id = auth.uid()
  ) then
    raise exception 'Owner authorization required';
  end if;
  return new;
end;
$$;

drop trigger if exists nexus_tasks_owner_guard_insert on public.nexus_tasks;
create trigger nexus_tasks_owner_guard_insert
before insert on public.nexus_tasks
for each row execute function public.nexus_enforce_owner_task_insert();

create or replace function public.nexus_enforce_owner_approval_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not exists (
    select 1 from public.nexus_owner_guard
    where singleton = true and owner_user_id = auth.uid()
  ) then
    raise exception 'Owner authorization required';
  end if;
  return new;
end;
$$;

drop trigger if exists nexus_approvals_owner_guard_update on public.nexus_approvals;
create trigger nexus_approvals_owner_guard_update
before update on public.nexus_approvals
for each row execute function public.nexus_enforce_owner_approval_update();
