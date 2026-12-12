-- Allow an authenticated store owner to decide only approvals
-- attached to tasks they own. The RPC remains SECURITY INVOKER so RLS
-- remains the enforcement boundary; approval triggers timestamp and audit
-- the decision. This does not dispatch Shopify mutations.

drop policy if exists nexus_approvals_owner_update on public.nexus_approvals;
create policy nexus_approvals_owner_update
on public.nexus_approvals
for update
to authenticated
using (
  exists (
    select 1
    from public.nexus_tasks t
    where t.id = nexus_approvals.task_id
      and t.owner_user_id = (select auth.uid())
      and t.shop_domain = nexus_approvals.shop_domain
  )
)
with check (
  exists (
    select 1
    from public.nexus_tasks t
    where t.id = nexus_approvals.task_id
      and t.owner_user_id = (select auth.uid())
      and t.shop_domain = nexus_approvals.shop_domain
  )
);

grant update on table public.nexus_approvals to authenticated;

create or replace function public.nexus_decide_approval(
  p_approval_id uuid,
  p_decision text,
  p_reviewer_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_approval public.nexus_approvals;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_decision not in ('APPROVED', 'REJECTED') then
    raise exception 'Decision must be APPROVED or REJECTED';
  end if;
  if length(coalesce(p_reviewer_note, '')) > 2000 then
    raise exception 'Reviewer note exceeds 2000 characters';
  end if;

  update public.nexus_approvals a
  set decision = p_decision,
      reviewer_note = nullif(trim(coalesce(p_reviewer_note, '')), ''),
      decided_by = auth.uid()::text,
      decided_at = now()
  where a.id = p_approval_id
    and a.decision = 'PENDING'
    and a.environment = 'simulation'
    and exists (
      select 1 from public.nexus_tasks t
      where t.id = a.task_id
        and t.owner_user_id = auth.uid()
        and t.shop_domain = a.shop_domain
    )
  returning a.* into v_approval;

  if not found then
    raise exception 'Pending owner approval not found or already decided';
  end if;
  return to_jsonb(v_approval);
end;
$function$;

revoke all on function public.nexus_decide_approval(uuid, text, text) from public, anon;
grant execute on function public.nexus_decide_approval(uuid, text, text) to authenticated;
