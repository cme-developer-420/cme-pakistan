-- CME Pakistan — 0005 AI, audit, ops.

-- Embedding dimension is NOT fixed: the embeddings model is undecided (EMBEDDINGS_* settings).
-- ANN index is added by a later migration once the model/dimension is chosen; keyword search
-- (tsvector) works from day one.
create table public.content_chunks (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('note','chapter')),
  source_id uuid not null,
  topic_id uuid references public.topics (id) on delete cascade,
  page_from int, page_to int,
  chunk_index int not null,
  chunk_text text not null,
  embedding vector,
  content_version int not null default 1,
  tsv tsvector generated always as (to_tsvector('simple', chunk_text)) stored,
  created_at timestamptz not null default now(),
  unique (source_type, source_id, topic_id, chunk_index)
);
create index content_chunks_source_idx on public.content_chunks (source_type, source_id);
create index content_chunks_tsv_idx on public.content_chunks using gin (tsv);

create table public.ai_usage (
  student_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,                 -- PKT date
  feature text not null check (feature in ('chat','highlight','explain')),
  count int not null default 0 check (count >= 0),
  primary key (student_id, day, feature)
);

create table public.ai_cache (
  key_hash text primary key,         -- hash of the FULL exact key; never fuzzy
  answer text not null,
  sources jsonb not null default '[]'::jsonb,
  source_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index ai_cache_sources_idx on public.ai_cache using gin (source_ids);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  question text not null, answer text, sources jsonb not null default '[]'::jsonb,
  refused boolean not null default false, from_cache boolean not null default false,
  model_name text,
  created_at timestamptz not null default now()
);
create index ai_messages_conv_idx on public.ai_messages (conversation_id, created_at);

-- Audit: append-only, never pruned.
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id),
  action text not null,
  target_type text, target_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_time_idx on public.audit_log (created_at desc);
create or replace function public.audit_log_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit_log is append-only'; end $$;
create trigger audit_log_no_change before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();

-- Operational log (cleanup runs, connection checks): pruned on a schedule.
create table public.ops_log (
  id bigint generated always as identity primary key,
  kind text not null, ok boolean not null, detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index ops_log_time_idx on public.ops_log (created_at);
