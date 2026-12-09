# NEXUS AI OS — Super Admin + Business Division 001

This is the NEXUS AI OS source bundle, extended with an owner-verified product manufacturing and commerce division. The original Shopify fleet starter files are retained; the new division is additive.

## Operating model: agents operate, owner verifies

The owner supplies a short direction, or asks the system to choose the next opportunity. NEXUS creates a product plan, catalog record, storefront listing drafts, and ten specialist work items. The owner approves the plan before production tasks are released. A separate worker then runs the ten specialist deliverables and places each result in the owner review queue. The owner can verify or request rework.

### Business Division 001 capabilities

- AI product planner: market hypotheses, customer problem, product specification, table of contents, pricing scenarios, listing copy, launch plan, risks, and verification targets.
- Ten specialist roles: Market Intelligence, Product Architect, Planner Studio, Editorial Foundry, Design Director, Pricing Analyst, Storefront Merchandiser, Growth Strategist, Revenue Controller, and Quality & Risk Sentinel.
- Product catalog: owner-scoped products, type, pricing, status, metadata, and plan linkage.
- Storefront workflow: draft listing records for Shopify, Payhip, Etsy, or other channels; owner review and approval tracking.
- Revenue ledger: imported Shopify order totals/refunds where Shopify credentials are configured, plus manual transaction entry; gross, refunds, fees, costs, and net calculations.
- Owner gates: product-plan approval before specialist production, owner verification of specialist deliverables, and approval queue before listing handoff.
- Audit log: agent task completion, owner decisions, and revenue sync activity.

## Important capability boundaries

- Agent research is a research plan and hypothesis generator unless actual sources are separately retrieved and recorded. The planner is instructed not to claim web research it did not perform.
- The specialist worker performs model-generated deliverables. They are not automatically factual or legally compliant; the owner review state remains mandatory.
- Storefront records are drafts. Approving a draft marks it approved for handoff only; it does not publish to Shopify, Payhip, Etsy, or another marketplace. No marketplace connector is included in this division.
- Shopify revenue sync imports up to 100 recent order totals and refunds if the existing Shopify Admin API credentials work. It does not infer payment fees, advertising spend, COGS, taxes, payout settlement, or profit.
- Payment processing is not connected. No PayPal or Stripe transactions are created or charged.
- No revenue, sales, supplier availability, demand, or profitability is guaranteed.

## Setup

1. **Security first.** The uploaded archive contained a private `.env` file. It has been removed from this output. Treat any credentials in the original archive as exposed if it was shared; rotate them before deployment. Never commit `.env`.
2. Create a private repository and upload this folder.
3. Set server-side environment variables from `.env.example` in your host. Do not put service-role keys or Shopify Admin tokens in browser code.
4. Apply `nexus-shopify-super-admin/supabase/migration.sql`, then `nexus-shopify-super-admin/supabase/migration_division_001.sql` in Supabase SQL Editor.
5. Configure Supabase Auth owner account and set `OWNER_USER_ID` to that user's UUID.
6. Configure `OPENAI_API_KEY`, `OPENAI_MODEL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `OWNER_USER_ID`. Configure Shopify variables only if Shopify access is intended and authorized.
7. Deploy the web service and the separate Division Worker using `render.yaml`, or run locally in two terminals:
   - `npm install`
   - `npm run typecheck`
   - API: `npm start`
   - Worker: `npm run worker`
8. Sign in as the owner. The ten specialist definitions are initialized automatically. Create a product plan, review it, and approve production to release tasks to the worker.

## Environment variables

See `nexus-shopify-super-admin/.env.example`. `SHOPIFY_STORE_DOMAIN` and `SHOPIFY_ADMIN_TOKEN` are optional until Shopify features are used. The service-role key must remain server-side.

## Project layout

- `nexus-shopify-super-admin/src/server.ts` — authenticated API, owner gates, product planning, catalog, storefront workflow, and revenue endpoints.
- `nexus-shopify-super-admin/src/businessDivision.ts` — ten specialist definitions and product-planning agent.
- `nexus-shopify-super-admin/src/divisionWorker.ts` — queue worker that runs specialist tasks and returns deliverables for owner review.
- `nexus-shopify-super-admin/supabase/migration_division_001.sql` — new division tables and owner read policies.
- `nexus-shopify-super-admin/public/index.html` — command-center UI.
- `render.yaml` — separate Render web and worker services.

## Validation status

This is a source-code implementation package, not a deployed application. Database migrations, provider credentials, host deployment, OAuth scopes, and end-to-end live tests still need to be completed in the target environment. Do not treat a successful local typecheck as proof of external integration.
