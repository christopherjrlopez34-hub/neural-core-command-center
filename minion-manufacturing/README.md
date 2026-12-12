# Minion Manufacturing — Autonomy Upgrade

This upgrade is additive to the existing Neural Core Command Center. It does not replace the dashboard, departments, current task queue, approvals, Shopify connector, or revenue ledger.

## Current verified foundation

- The repository already has a Gemini-backed worker that polls the NEXUS task queue.
- The worker is intentionally locked to the `simulation` environment.
- It creates draft proposals and owner approvals; it does not perform Shopify writes.
- The worker has a daily store snapshot/briefing path. Shopify data is read-only and requires a valid Admin API token.
- The existing command center and 13 named factory agents remain in place.

## New autonomy data layer

Apply `migration_minion_manufacturing_autonomy.sql` after the existing NEXUS migrations. It adds:

- `nexus_minion_memory`: persistent, attributable learnings, owner corrections, verified facts, successful/failed patterns and open questions.
- `nexus_minion_schedules`: owner-controlled recurring/event schedule definitions with timezone and next-run state.
- `nexus_minion_run_history`: execution history, attempts, outcomes, snapshots and failure details.

These tables are deliberately additive. The worker must not write a learning as a verified fact unless it has evidence or an owner verification record. Expired or low-confidence memories should not silently steer high-impact actions.

## Continuous-work policy

The worker can remain online as a separately hosted background service. "Always on" means it polls while the worker process and host are healthy; it does not mean uninterrupted availability. Configure host health alerts, restart policy, bounded retries, a dead-letter/review state, and a daily cost ceiling before increasing autonomy.

Recommended loop:
1. Poll for eligible tasks and due schedules.
2. Claim each task atomically with a lease.
3. Load only relevant agent memory and current verified data.
4. Produce a proposal or artifact.
5. Run quality checks and record evidence.
6. Place consequential work in the owner approval queue.
7. Record outcome and learn only from verified results.
8. Retry transient failures with exponential backoff and a finite ceiling; stop and alert on permanent failures.

## Non-negotiable owner gates

No unattended publishing, price changes, discounts, paid ads, purchases, inventory mutations, customer messages, refunds, payment capture, or contractual/supplier commitments. These remain disabled until a separate live execution service has server-side allowlists, idempotency, authorization, explicit approval, audit evidence, and staging tests.

## Apply and verify

1. Back up the Supabase project.
2. Apply the SQL migration in Supabase SQL Editor.
3. Confirm the three new tables exist and RLS is enabled.
4. Do not enable new schedules until the worker has been upgraded to consume them and write run history.
5. Run the worker in simulation and verify queue claims, retry ceilings, audit entries, and owner approvals.
6. Verify Shopify read-only access separately; do not infer connection from environment variables alone.

## Product factory acceptance criteria

For the 2027 planner, the production pipeline is not complete until it creates actual US Letter, A4 and fillable PDFs, guide, preview images and license; validates page count, fonts, form fields, print margins and download integrity; stores file checksums and versions; and routes all files to owner review. A generated plan or design brief is not a finished product.
