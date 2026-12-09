-- Atomic per-owner rate limiting for the server-side minion runner.
create table if not exists public.nexus_minion_run_limits (
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  bucket_start timestamptz not null,
  run_count integer not null default 0 check (run_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_user_id, bucket_start)
);

alter table public.nexus_minion_run_limits enable row level security;
revoke all on table public.nexus_minion_run_limits from anon, authenticated;
grant select, insert, update on table public.nexus_minion_run_limits to service_role;

create or replace function public.nexus_consume_minion_run(p_owner_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not exists (
    select 1 from public.nexus_owner_guard
    where singleton = true and owner_user_id = p_owner_user_id
  ) then
    raise exception 'Owner authorization required';
  end if;

  insert into public.nexus_minion_run_limits(owner_user_id, bucket_start, run_count)
  values (p_owner_user_id, date_trunc('minute', now()), 1)
  on conflict (owner_user_id, bucket_start)
  do update set
    run_count = public.nexus_minion_run_limits.run_count + 1,
    updated_at = now()
  returning run_count into v_count;

  return v_count;
end;
$$;

revoke all on function public.nexus_consume_minion_run(uuid) from public, anon, authenticated;
grant execute on function public.nexus_consume_minion_run(uuid) to service_role;
