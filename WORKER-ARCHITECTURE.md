# Worker architecture

Directive API -> task planner -> durable task queue -> specialist workers -> evidence store -> verifier -> approval gate -> Shopify mutation -> audit log.

Suggested specialists: Store Ops, Profit/Pricing, Growth/SEO, Finance Analytics, QA/Security. Each worker should receive scoped tools and a task budget.

Task states: queued, leased, running, awaiting_verification, awaiting_approval, completed, failed, cancelled.

Required task fields: owner_id, task_id, idempotency_key, agent_role, directive, scope, attempt, deadline, result_summary, evidence_refs, risk, approval_id, status.

Workers should not directly perform high-impact mutations; they prepare plans and request approvals. Execution service checks authorization, policy, idempotency, and approval state server-side.


## ColorPopMart minion execution

- The dashboard authenticates with Supabase Auth and uses the publishable client key only; service-role and Gemini credentials never enter browser code.
- Manual dashboard tasks are tagged `trigger_source = dashboard_manual`. The background worker explicitly skips these to avoid duplicate claims.
- The Run button invokes the existing `nexus-run-simulated-task` Supabase Edge Function with `{ task_id }`. The function validates the JWT and owner guard, claims the task, selects a registered persona by `agent_key`, calls Gemini using a strict JSON schema, and persists the result and audit record.
- Structured output contains `summary`, `deliverable`, `next_steps`, `needs_approval`, and `approval_reason`.
- When approval is required, the function creates an `AI_DRAFT_REVIEW` item in `nexus_approvals`. Owner decisions are review records only; they do not trigger Shopify mutations.
- The GET health route verifies owner access and Supabase/Gemini configuration. A successful health ping does not prove that the selected Gemini model is callable; the first task run verifies model access.
- The Edge Function applies a five-run-per-minute owner rate limit and uses an owner-only guard row in `nexus_owner_guard`.
