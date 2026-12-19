# ColorPopMart NEXUS — Command Center API + Assembly Worker

This repository contains the ColorPopMart NEXUS command-center frontend, authenticated Node.js API, and Gemini-powered background worker.

## Runtime architecture

- **Web API:** Express + TypeScript, deployed as the Render web service `colorpopmart-command-center-api`.
- **Assembly worker:** Node.js worker, deployed as the separate Render background worker `colorpopmart-command-center-worker`.
- **Database and owner identity:** Supabase Auth + Postgres. The API verifies the Supabase access token and enforces the configured `OWNER_USER_ID`.
- **AI provider:** Google Gemini, called server-side only.
- **Store:** `colorpopmart2.myshopify.com`. Shopify access is optional and read-only in this deployment.
- **Execution safety:** `EXECUTION_ENVIRONMENT=simulation` is mandatory. This build does not enable live Shopify mutations, spending, publishing, customer messages, or refunds.

## Live Assembly Pipeline API

All owner endpoints require:

```http
Authorization: Bearer <SUPABASE_AUTH_ACCESS_TOKEN>
```

Use the signed-in owner's Supabase Auth access token. **Do not use the Supabase service-role key as a browser token or paste it into the dashboard.**

- `GET /health` — public Render health check.
- `GET /api/assembly/health` — authenticated database and task-count check.
- `GET /api/assembly/tasks?limit=50` — authenticated, owner-scoped task list with agent names and status summary.
- `GET /api/nexus/state` — complete command-center state.
- `POST /api/tasks` — create an idempotent task in safe mode.
- `POST /api/nexus/approvals/:id/decide` — record an owner approval decision; this does not execute a Shopify mutation.

The assembly endpoints read actual records from `nexus_tasks` and `nexus_division_agents`. They return an empty task array when no matching records exist; they never manufacture sample tasks or revenue.

## Deploy to Render

The root `render.yaml` defines two services. In Render, create a **Blueprint** from this repository and select the `render.yaml` file. Render will provision the API and worker services. Configure each service's environment variables in Render's private Environment settings.

Required API variables:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OWNER_USER_ID`
- `GEMINI_API_KEY`
- `ALLOWED_ORIGINS` — comma-separated exact HTTPS origins for the external dashboard; keep Shopify admin and Shopify store origins enabled by the server.

Required worker variables:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OWNER_USER_ID`
- `GEMINI_API_KEY`

The Render blueprint supplies `GEMINI_MODEL=gemini-2.5-flash`, `EXECUTION_ENVIRONMENT=simulation`, and the service start/build commands. `SHOPIFY_ADMIN_TOKEN` is optional; only configure it if read-only Shopify data access is intended and the token has the required read scopes. Never place secrets in frontend files, Git commits, or chat messages.

## Local setup

1. Copy `.env.example` to `.env` and fill in the required values.
2. Install dependencies: `npm install`.
3. Validate and compile: `npm run typecheck && npm run build`.
4. Run the API: `npm start`.
5. In a second terminal, run the worker: `npm run worker`.

## Database requirements

The Supabase project must already contain the NEXUS tables and RPC functions used by the API and worker, including `nexus_tasks`, `nexus_approvals`, `nexus_division_agents`, `nexus_missions`, `nexus_execution_ledger`, `nexus_audit_logs`, `nexus_create_operational_task`, and `nexus_create_worker_task`. Apply the repository's matching migrations before expecting task creation or worker processing to succeed.

## Safety and data integrity

- The worker refuses to start unless `EXECUTION_ENVIRONMENT=simulation`.
- Worker output is a Gemini-generated proposal, stored for owner review.
- The worker writes approval, execution-ledger, and audit records; it does not dispatch external actions.
- The API enforces the configured owner UUID after validating the Supabase session.
- Shopify credentials and Supabase service-role credentials remain server-side.
- No sample tasks, fabricated sales, or placeholder revenue are inserted by the assembly endpoints.

## Project files

- `server.ts` — Express API, Supabase owner authentication, task and approval endpoints.
- `gemini.ts` — server-side Gemini client and JSON/text generation helpers.
- `nexusAgent.ts` — owner command planning.
- `chiefOrchestrator.ts` — multi-department planning.
- `worker.js` — background assembly worker.
- `render.yaml` — Render API + worker Blueprint.
- `package.json` / `tsconfig.json` — build and runtime configuration.
