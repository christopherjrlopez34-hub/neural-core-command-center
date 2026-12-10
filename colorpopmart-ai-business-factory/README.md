# ColorPopMart — AI Business Factory

Embedded Shopify Admin app for the existing ColorPopMart NEXUS operating system.

## Existing systems reused

- Supabase project: `lydpyjdvvxdortbbfgky` (existing project, ACTIVE_HEALTHY).
- Existing Supabase Auth owner account and owner guard.
- Existing Division 001 roster in `nexus_division_agents` (12 active agent records).
- Existing `nexus_tasks`, `nexus_approvals`, `nexus_execution_ledger`, `nexus_execution_claims`, `nexus_audit_logs`, `nexus_revenue_ledger`, `nexus_missions`, and `nexus_agent_performance`.
- Existing Google Gemini draft runner: `nexus-run-simulated-task`.
- Existing safe-mode task/agent endpoint: `nexus-safe-queue`.
- Existing owner approval RPC: `nexus_decide_approval`.
- Additive owner-only read endpoint: `nexus-owner-dashboard`.

No duplicate task, approval, agent, audit, execution or revenue tables are created by this app.

## Shopify app features

- Embedded Shopify Admin shell and read-only Shopify product/order dashboard.
- Boss AI command center and neural-style visual layout.
- Existing Supabase owner sign-in, reused from the current NEXUS Auth project.
- Existing 12-agent Division 001 roster and performance history.
- Existing safe-mode task queue with specialist assignment and priority.
- Gemini draft execution through the existing Supabase Edge Function.
- Existing owner Approval Airlock using the `nexus_decide_approval` RPC.
- Existing append-only audit and execution ledgers.
- Verified-only revenue display and existing mission/goal view.
- Workflow-machine shortcuts create tasks in the existing NEXUS queue; they do not create a second workflow database.

## Safety and data accuracy

- The app is configured for `colorpopmart2.myshopify.com` and rejects a different shop.
- Shopify Admin API scopes remain read-only: `read_products,read_orders`.
- Gemini remains draft-only. Model access is not claimed verified until the existing runner successfully processes a task.
- The runner and task RPC enforce the existing Supabase owner guard, idempotency and safe-mode policies.
- Approval decisions are saved in the existing approval system. They do not directly publish products, spend advertising money, issue refunds or send customer messages.
- Revenue UI reads only rows marked verified in `nexus_revenue_ledger`. Simulated execution records are not treated as sales or profit.
- The Supabase service-role key is never sent to the browser or stored in this repository.

## Shopify OAuth session storage

An additive private-use session table was applied to the existing Supabase project:
`public."Session"` with RLS enabled and all direct `anon` / `authenticated` grants revoked.

The table stores Shopify OAuth sessions only. It does not replace or duplicate NEXUS business records. The Prisma schema intentionally models only this Shopify Session table. **Do not run `prisma db push` against the existing Supabase database**, because the existing NEXUS tables are not part of the Prisma schema.

The applied SQL is tracked at:
`supabase/migrations/20261210034114_shopify_session_storage.sql`.

## Environment setup

1. Copy `.env.example` to `.env`.
2. Set Shopify API key, secret and the deployed app URL on the server.
3. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_ANON_KEY` on the server.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the existing Supabase Auth login in the browser. These are public values; never use a service-role/secret key in a `VITE_` variable.
5. Set `DATABASE_URL` to the existing Supabase Postgres connection string for Shopify OAuth session storage. Keep the database password server-side.
6. Run `npm install`, `npx prisma generate`, `npm run typecheck`, and `npm run build`.
7. Configure the Shopify app in Dev Dashboard and install it on the ColorPopMart store after validation.

## Production readiness still required

- Configure the real Shopify app credentials and deployed app URL.
- Set the Supabase publishable/anon keys and Postgres connection string in the hosting environment.
- Run CI and resolve any compile/build errors before deployment.
- Complete Shopify OAuth installation and confirm the read-only store dashboard.
- Test existing owner login, task creation, Gemini draft execution, approval decisions and dashboard reads using the owner's authenticated account.
- Verify the configured Gemini model access with a real draft-only task before enabling any further automation.

No autonomous live Shopify mutation, advertising spend, refund or customer messaging is enabled.
