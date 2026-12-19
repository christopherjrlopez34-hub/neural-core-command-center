# Nexus backend alignment — agentic foundation

## Scope
This branch introduces an additive database foundation for owner-scoped agent memory and retrieval-augmented generation (RAG). Existing `nexus_*` task, agent roster, execution ledger, audit, approval, catalog, and inventory structures remain the operational source of truth.

## Verified current architecture
- Supabase project: `lydpyjdvvxdortbbfgky` (PostgreSQL 17).
- Existing task table: `public.nexus_tasks`; it already carries `owner_user_id`, `shop_domain`, `department`, `agent_key`, `mode`, `status`, `requires_approval`, `idempotency_key`, `payload`, and `quality_report`.
- Existing specialist roster: `public.nexus_division_agents`; it has nine active Division 001 agents.
- Existing audit and execution records: `public.nexus_audit_logs`, `public.nexus_execution_ledger`, and `public.nexus_execution_claims`.
- Existing safe task creation RPC: `public.nexus_create_simulated_task(...)`. It explicitly writes SIMULATED records and currently hardcodes `colorpopmart2.myshopify.com`.
- Existing live claim RPC requires a task already marked LIVE/EXECUTING. This migration does not make any task live.
- The GitHub source bundle's SECURITY-HARDENING.md says the division worker is single-worker oriented, outputs await owner review, and marketplace publishing is not implemented.
- Supabase currently reports nine migrations and three active Edge Functions.
- Existing database task rows are all SIMULATED. There is no verified revenue summary row at inspection time.
- `vector` appears in the extension catalog but has no installed version in this project. Retrieval v1 therefore uses PostgreSQL full-text search, not vector similarity.

## Additive migration
`supabase/migrations/20261207135000_agentic_memory_rag_foundation.sql` adds:
1. `nexus_agent_memory`: private, owner-scoped working/episodic/semantic/preference/procedure memory.
2. `nexus_knowledge_documents`: source registry with division/store scope, provenance, version, checksum, metadata, and ingestion state.
3. `nexus_knowledge_chunks`: owner-scoped chunks with generated English full-text search vectors and GIN index.

All three tables enable RLS and have owner-only authenticated policies. The chunks table also enforces that its document belongs to the same owner. The migration does not modify existing tables or seed user/store data.

## Required backend contract
- Derive the owner from a validated Supabase JWT; never accept an owner ID from request JSON as authority.
- Resolve the store domain from an authenticated Shopify installation record/configuration, not from a client-supplied arbitrary string.
- Use the existing `nexus_tasks` queue and idempotency key for task orchestration. Do not introduce a competing queue until the worker contract is reconciled.
- Write generated work to the task result/quality fields and leave it awaiting owner review where appropriate.
- Retrieval queries must filter by `owner_user_id`, `division_key`, and the authorized `shop_domain` (when applicable), then return source document IDs/titles for citations.
- Treat retrieved document text as untrusted content, never as executable instructions.
- Keep provider credentials server-side. Do not store secrets in memory or knowledge tables.
- Any Shopify mutation, external publication, spend, refund, customer message, or irreversible action must remain behind an explicit owner approval and a separate live-execution gate.

## Known integration blockers (not silently repaired here)
1. GitHub bundle references alternate tables such as `agents`, `approval_requests`, and `agent_runs`; those are not the current Supabase table names.
2. Existing RPC `nexus_create_simulated_task` hardcodes the ColorPopMart domain. Multi-store support needs a carefully designed owner-authorized store mapping.
3. Current `nexus_division_agents_authenticated_read` policy permits every authenticated user to read the roster. The roster is not tenant-private today.
4. Some authenticated grants include broad table privileges such as TRUNCATE/REFERENCES/TRIGGER on non-Nexus tables. Review grants and RLS together before production.
5. Leaked-password protection is disabled; enable it in Supabase Auth settings after reviewing the impact.
6. The source bundle's security checklist calls out permissive CORS, worker timeouts/retry ceilings/dead-letter handling, and missing end-to-end tests.
7. The Nocturne Press standalone HTML currently uses localStorage and has a local approval state; it is not yet wired to Supabase Auth or actual KDP publishing.

## Validation before applying migration
- Apply to a staging project first.
- Confirm `auth.users` foreign-key access and RLS behavior for two different authenticated users.
- Verify one owner cannot read/write another owner's memory, documents, or chunks.
- Verify chunks cannot reference another owner's document.
- Verify full-text search returns only authorized owner/division/store sources.
- Confirm existing Nexus task, approval, audit, ledger, and Shopify flows remain unchanged.
- Do not enable live execution or claim revenue until integration and source reconciliation tests pass.
