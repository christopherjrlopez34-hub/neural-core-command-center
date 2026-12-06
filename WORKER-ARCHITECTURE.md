# Worker architecture

Directive API -> task planner -> durable task queue -> specialist workers -> evidence store -> verifier -> approval gate -> Shopify mutation -> audit log.

Suggested specialists: Store Ops, Profit/Pricing, Growth/SEO, Finance Analytics, QA/Security. Each worker should receive scoped tools and a task budget.

Task states: queued, leased, running, awaiting_verification, awaiting_approval, completed, failed, cancelled.

Required task fields: owner_id, task_id, idempotency_key, agent_role, directive, scope, attempt, deadline, result_summary, evidence_refs, risk, approval_id, status.

Workers should not directly perform high-impact mutations; they prepare plans and request approvals. Execution service checks authorization, policy, idempotency, and approval state server-side.
