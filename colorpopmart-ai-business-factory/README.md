# ColorPopMart — AI Business Factory

Embedded Shopify Admin app for the ColorPopMart single-merchant store.

## Current implementation

- Shopify OAuth/session foundation and embedded App Bridge navigation.
- Neural-style command center with live Shopify shop identity, catalog count, order count and latest eight orders.
- Per-shop persistent registry for the 12 specialist agent roles.
- Persistent task queue with manual task creation, agent assignment, priority and duplicate-open-task protection.
- Owner Approval Airlock with pending requests, approve/reject decisions and decision history.
- Shop-scoped audit events for task creation and approval requests/decisions.
- Persistent workflow-machine request queue with queued run history.
- Per-shop Business Memory notes for owner-managed decisions, research and operating rules.
- Dashboard metrics for registered agents, open tasks, pending approvals and audit events.
- Safe operating model: an approval decision records authorization but does not execute the external action.

## Explicitly not active

- No AI provider is configured and no agent worker is running.
- No autonomous research, manufacturing, listing creation, marketing dispatch or customer messaging.
- Workflow submissions are queued records only; there is no worker service to execute them.
- Business Memory is stored but is not yet automatically retrieved into AI prompts.
- Approving an item does not publish products, spend ad budget, issue refunds or send customer messages.
- Finance is not reconciled. Recent order gross is the sum of the latest eight Shopify orders only; it is not all-time revenue, settled payout or profit.
- Supabase and Cloudflare are not connected in this branch. SQLite is only a local development database; move to a managed Postgres database and durable worker/queue before production deployment.

## Setup

1. Use Node.js 20.19+ or 22.12+ and Shopify CLI.
2. Copy .env.example to .env and set Shopify app credentials from Shopify Dev Dashboard. Never commit .env.
3. Set SHOPIFY_APP_URL and replace placeholder application and callback URLs in shopify.app.toml.
4. Associate the Shopify CLI config with the app created for the ColorPopMart store and verify read_products/read_orders scopes.
5. Run npm install.
6. Run npx prisma generate and npx prisma db push to create the local development schema.
7. Run npm run dev and complete Shopify authorization for the configured development store.
8. Run npm run typecheck and npm run build. The GitHub Actions workflow also runs these checks on pushes and pull requests.

## Production readiness checklist

- Replace local SQLite with managed PostgreSQL and configure backups.
- Add a durable worker/queue with retry, lease/lock, timeout and dead-letter handling.
- Configure a selected AI provider securely on the server; no provider has been chosen yet.
- Add authenticated worker execution, rate limits and per-shop isolation.
- Add action-specific approval scopes and idempotent Shopify write adapters.
- Add product assets/storage and verified finance data sources.
- Validate the app on the actual Shopify store before deployment.

## Security and data accuracy

- Shopify tokens and app secrets remain server-side.
- Read-only Shopify scopes are used initially.
- All app records are scoped by the authenticated Shopify shop.
- No sample or estimated amounts are presented as actual revenue or profit.
- Owner approval remains mandatory for high-impact actions.
