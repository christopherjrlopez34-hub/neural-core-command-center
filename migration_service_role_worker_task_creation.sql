-- Service-role-only task creation for the ColorPopMart background worker.
-- Keeps user-authenticated task creation separate from trusted worker jobs.
create or replace function public.nexus_create_worker_task(
  p_owner_user_id uuid,
  p_shop_domain text,
  p_department text,
  p_action_type text,
  p_title text,
  p_notes text default '',
  p_priority text default 'NORMAL',
  p_agent_key text default null,
  p_mission_id uuid default null,
  p_trigger_source text default null,
  p_due_at timestamptz default null,
  p_estimated_revenue_impact numeric default null,
  p_payload jsonb default '{}'::jsonb,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_task_id uuid;
  v_key text;
  v_agent_department text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Service worker authorization required'; end if;
  if p_owner_user_id is null then raise exception 'Owner user ID is required'; end if;
  if p_shop_domain <> 'colorpopmart2.myshopify.com' then raise exception 'Worker is not authorized for this Shopify store'; end if;
  if p_department not in ('Sales','Deals','Marketing','Customer Service','Operations','Back Office','Intelligence','Product Studio','Content','Creative','Finance','Storefront','Quality') then raise exception 'Invalid NEXUS department'; end if;
  if p_action_type is null or length(trim(p_action_type)) = 0 or length(p_action_type) > 120 then raise exception 'Invalid action type'; end if;
  if p_title is null or length(trim(p_title)) < 3 or length(p_title) > 200 then raise exception 'Task title must contain 3 to 200 characters'; end if;
  if length(coalesce(p_notes,'')) > 6000 then raise exception 'Task notes exceed 6000 characters'; end if;
  if p_priority not in ('LOW','NORMAL','HIGH','CRITICAL') then raise exception 'Invalid task priority'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 16000 then raise exception 'Task payload must be a JSON object no larger than 16 KB'; end if;

  if p_agent_key is not null then
    select a.department into v_agent_department from public.nexus_division_agents a where a.agent_key = p_agent_key and a.is_active = true;
    if v_agent_department is null or lower(v_agent_department) <> lower(p_department) then raise exception 'Agent assignment is invalid, inactive, or in another department'; end if;
  end if;
  if p_mission_id is not null and not exists (
    select 1 from public.nexus_missions m where m.id = p_mission_id and m.owner_user_id = p_owner_user_id and m.shop_domain = p_shop_domain
  ) then raise exception 'Mission does not belong to this owner and store'; end if;

  v_key := coalesce(nullif(trim(p_idempotency_key),''), 'worker:' || gen_random_uuid()::text);
  if length(v_key) > 200 then raise exception 'Idempotency key too long'; end if;

  insert into public.nexus_tasks (
    mission_id, shop_domain, owner_user_id, department, agent_key, action_type,
    mode, status, requires_approval, idempotency_key, payload,
    title, notes, priority, estimated_revenue_impact, trigger_source, due_at
  ) values (
    p_mission_id, p_shop_domain, p_owner_user_id, p_department, p_agent_key, p_action_type,
    'SIMULATED', 'SIMULATED', true, v_key, p_payload,
    trim(p_title), coalesce(p_notes,''), p_priority, p_estimated_revenue_impact,
    nullif(trim(coalesce(p_trigger_source,'')),''), p_due_at
  ) on conflict (idempotency_key) do nothing returning id into v_task_id;

  if v_task_id is null then
    select t.id into v_task_id from public.nexus_tasks t
    where t.idempotency_key = v_key and t.owner_user_id = p_owner_user_id and t.shop_domain = p_shop_domain;
    if v_task_id is null then raise exception 'Idempotency key already belongs to another task'; end if;
    return v_task_id;
  end if;

  insert into public.nexus_execution_ledger (idempotency_key,task_id,shop_domain,mode,outcome_status,result_summary)
  values (v_key,v_task_id,p_shop_domain,'SIMULATED','SIMULATED',jsonb_build_object('message','Task recorded by owner-scoped worker; no Shopify mutation was attempted.','agent_key',p_agent_key))
  on conflict (idempotency_key) do nothing;

  insert into public.nexus_audit_logs (task_id,shop_domain,actor,event_type,mode,details)
  values (v_task_id,p_shop_domain,'colorpopmart-daily-worker','TASK_CREATED_SAFE_MODE','SIMULATED',
    jsonb_build_object('department',p_department,'action_type',p_action_type,'agent_key',p_agent_key,'priority',p_priority,'trigger_source',p_trigger_source,'mission_id',p_mission_id));

  if p_agent_key is not null then
    insert into public.nexus_agent_performance (owner_user_id,shop_domain,agent_key,period_start,period_end,tasks_proposed)
    values (p_owner_user_id,p_shop_domain,p_agent_key,current_date,current_date,1)
    on conflict (owner_user_id,shop_domain,agent_key,period_start,period_end)
    do update set tasks_proposed = public.nexus_agent_performance.tasks_proposed + 1;
  end if;
  return v_task_id;
end;
$function$;

revoke all on function public.nexus_create_worker_task(uuid,text,text,text,text,text,text,text,uuid,text,timestamptz,numeric,jsonb,text) from public, anon, authenticated;
grant execute on function public.nexus_create_worker_task(uuid,text,text,text,text,text,text,text,uuid,text,timestamptz,numeric,jsonb,text) to service_role;
