# NEXUS AI OS — Security and production checklist

## Implemented in this source bundle
- Owner identity is derived from a validated Supabase JWT and checked against `OWNER_USER_ID` on authenticated API routes.
- Division data is owner-scoped in API queries and has Supabase RLS read policies.
- The ten specialist work items are held in `blocked` until the owner approves the product plan.
- The division worker claims queued work atomically and records deliverables as `awaiting_owner_review`; it does not mark its own output verified.
- Owner verification or rework is recorded in the audit log.
- Storefront approvals authorize handoff only; no external marketplace publish action is implemented.
- Revenue imports distinguish gross and refunds from fees and costs that have not been supplied.
- The uploaded `.env` file was removed from the rebuilt bundle. `.env.example` contains placeholders only.
- New division UI output escapes dynamic text before rendering.

## Still required before production
- Rotate any real credentials that were present in the original uploaded `.env` file. Assume they were exposed if the archive was shared.
- Restrict CORS to deployed origin(s); the existing server currently uses permissive CORS and needs environment-specific allowlisting.
- Complete a security review of the original command console and every existing Shopify write path.
- Add task timeouts, retry ceilings, dead-letter handling, and operational alerts to the division worker.
- Configure a durable queue/lease model if running multiple workers; the current worker is designed for one worker service and uses a database status claim.
- Add explicit source retrieval and source citation storage before describing market hypotheses as verified research.
- Implement and test each actual marketplace, payment, and supplier integration before representing it as connected.
- Confirm Shopify API version/scopes, OAuth lifecycle, and live store authorization.
- Add verified payment processor, platform fee, ad spend, COGS, tax, refund, and payout sources before calling ledger net figures profit.
- Run dependency installation, typecheck, migration tests, owner-auth tests, approval tests, and staging end-to-end tests in the target environment.

## Known boundaries
- The new worker invokes one model run per specialist work item after plan approval. This incurs provider usage charges.
- Model-generated outputs can be incomplete or wrong. The app intentionally leaves them awaiting owner review.
- Approving a product plan releases internal specialist tasks only. It does not spend money, publish a listing, or change a live Shopify store.
- Approving a storefront draft marks it approved for handoff only. It does not publish to an external channel.
