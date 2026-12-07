-- NEXUS additive agentic memory + retrieval foundation
-- Safe to apply after review. Does not alter or delete existing nexus_* tables.
-- Retrieval v1 uses PostgreSQL full-text search; vector embeddings are intentionally deferred.

begin;

create table if not exists public.nexus_agent_memory (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  division_key text not null default 'colorpopmart',
  shop_domain text,
  agent_key text,
  memory_type text not null default 'working'
    check (memory_type in ('working','episodic','semantic','preference','procedure')),
  memory_text text not null check (length(btrim(memory_text)) > 0),
  source_refs jsonb not null default '[]'::jsonb
    check (jsonb_typeof(source_refs) = 'array'),
  confidence numeric(4,3) check (confidence is null or confidence between 0 and 1),
  importance smallint not null default 3 check (importance between 1 and 5),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists nexus_agent_memory_owner_scope_idx
  on public.nexus_agent_memory (owner_user_id, division_key, shop_domain, agent_key);
create index if not exists nexus_agent_memory_expiry_idx
  on public.nexus_agent_memory (expires_at) where expires_at is not null;

create table if not exists public.nexus_knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  division_key text not null,
  shop_domain text,
  title text not null check (length(btrim(title)) > 0),
  source_type text not null,
  source_uri text,
  source_version text,
  content_sha256 text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  ingestion_status text not null default 'pending'
    check (ingestion_status in ('pending','processing','indexed','failed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_user_id)
);

create index if not exists nexus_knowledge_documents_owner_scope_idx
  on public.nexus_knowledge_documents (owner_user_id, division_key, shop_domain);
create index if not exists nexus_knowledge_documents_status_idx
  on public.nexus_knowledge_documents (ingestion_status, created_at desc);

create table if not exists public.nexus_knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  content text not null check (length(btrim(content)) > 0),
  token_count integer check (token_count is null or token_count >= 0),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  search_vector tsvector generated always as
    (to_tsvector('english'::regconfig, coalesce(content, ''))) stored,
  created_at timestamptz not null default now(),
  constraint nexus_knowledge_chunks_document_owner_fk
    foreign key (document_id, owner_user_id)
    references public.nexus_knowledge_documents(id, owner_user_id)
    on delete cascade,
  unique (document_id, chunk_index)
);

create index if not exists nexus_knowledge_chunks_owner_idx
  on public.nexus_knowledge_chunks (owner_user_id, document_id);
create index if not exists nexus_knowledge_chunks_search_idx
  on public.nexus_knowledge_chunks using gin (search_vector);

alter table public.nexus_agent_memory enable row level security;
alter table public.nexus_knowledge_documents enable row level security;
alter table public.nexus_knowledge_chunks enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nexus_agent_memory' and policyname='nexus_agent_memory_owner_all') then
    create policy nexus_agent_memory_owner_all on public.nexus_agent_memory
      for all to authenticated
      using (owner_user_id = (select auth.uid()))
      with check (owner_user_id = (select auth.uid()));
  end if;

  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nexus_knowledge_documents' and policyname='nexus_knowledge_documents_owner_all') then
    create policy nexus_knowledge_documents_owner_all on public.nexus_knowledge_documents
      for all to authenticated
      using (owner_user_id = (select auth.uid()))
      with check (owner_user_id = (select auth.uid()));
  end if;

  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nexus_knowledge_chunks' and policyname='nexus_knowledge_chunks_owner_all') then
    create policy nexus_knowledge_chunks_owner_all on public.nexus_knowledge_chunks
      for all to authenticated
      using (owner_user_id = (select auth.uid()))
      with check (
        owner_user_id = (select auth.uid())
        and exists (
          select 1 from public.nexus_knowledge_documents d
          where d.id = document_id
            and d.owner_user_id = (select auth.uid())
        )
      );
  end if;
end
$$;

grant select, insert, update, delete on public.nexus_agent_memory to authenticated;
grant select, insert, update, delete on public.nexus_knowledge_documents to authenticated;
grant select, insert, update, delete on public.nexus_knowledge_chunks to authenticated;

comment on table public.nexus_agent_memory is
  'Owner-scoped persistent agent memory. Never store API keys, credentials, or payment secrets here.';
comment on table public.nexus_knowledge_documents is
  'Owner-scoped source registry for RAG. Keep source provenance and version metadata.';
comment on table public.nexus_knowledge_chunks is
  'Owner-scoped searchable chunks for PostgreSQL full-text retrieval; embeddings may be added in a later migration.';

commit;
