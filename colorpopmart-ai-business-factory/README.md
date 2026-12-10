# ColorPopMart — AI Business Factory

Embedded Shopify Admin app for the ColorPopMart store.

## Implemented in this first upgrade slice

- Shopify React Router app structure, OAuth/session storage and embedded App Bridge provider.
- Owner-controlled command center UI.
- Live Shopify shop identity, product count, all-time order count and latest eight orders via the Admin GraphQL API.
- Boss AI operating policy, twelve specialist role cards and eight business-machine cards.
- Clear separation between actual Shopify data and planned agent/workflow capabilities.

## Not yet active

The agent cards and machine cards are configuration/UI, not autonomous workers. Product creation, manufacturing, campaign dispatch, customer messaging, persistent approvals, finance reconciliation and the Profit Ledger need backend services and database migrations before they can be called operational. The latest-order gross figure is only the sum of the latest eight orders; it is not all-time revenue, settled payouts, or profit.

## Setup

1. Install Node.js 20.19+ and Shopify CLI.
2. Copy .env.example to .env and enter app credentials from Shopify Dev Dashboard. Never commit .env.
3. Set SHOPIFY_APP_URL and replace placeholder application and callback URLs in shopify.app.toml.
4. Create the app in Shopify Dev Dashboard, associate this config with its app, and confirm read_products and read_orders scopes.
5. Run npm install, npx prisma generate, npx prisma db push, npm run dev.
6. Complete Shopify's install/authorization flow for colorpopmart2.myshopify.com.
7. Run npm run typecheck and npm run build before deployment.

## Security and accuracy

- Shopify Admin API tokens and app secrets stay server-side.
- Start with read-only scopes. Add write scopes only when owner-approved product and workflow mutations are implemented.
- Do not display estimated or sample values as actual revenue or profit.
- High-impact actions remain owner-approved.
- Use a production database (Postgres recommended) and durable worker queue before enabling continuous agent execution.
