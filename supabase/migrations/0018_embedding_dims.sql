-- CME Pakistan — 0018 lock the passage embedding size to the chosen embeddings model.
-- Decided 19 Dec 2026: OpenAI text-embedding-3-small, 1536 dimensions (OpenAI default for this model).
-- Changing the embeddings model to another size later = a new migration + re-index (EMBEDDINGS_* settings).

-- Refuse to run if any stored embedding has another size (nothing is silently dropped).
do $$
begin
  if exists (select 1 from public.content_chunks where embedding is not null and vector_dims(embedding) <> 1536) then
    raise exception 'content_chunks has embeddings that are not 1536-dimensional; clear them before running 0018';
  end if;
end $$;

alter table public.content_chunks alter column embedding type vector(1536) using embedding::vector(1536);

-- Meaning search index (cosine, matches the <=> operator used in ai_retrieve).
create index if not exists content_chunks_embedding_idx on public.content_chunks using hnsw (embedding vector_cosine_ops);
-- Topic-scoped retrieval reads one topic's passages directly.
create index if not exists content_chunks_topic_idx on public.content_chunks (topic_id);

-- Retrieval: same rules as 0015 (published sources of active topics at the current version; textbook
-- chunks only inside the ticked range). Meaning search now uses the index: a topic question compares
-- that topic's passages; an all-topics question takes the 100 nearest passages from the index, and the
-- visibility rules are applied after. A query vector of another size is ignored (keyword search still runs).
create or replace function public.ai_retrieve(p_terms text, p_embedding vector, p_topic uuid, p_limit int default 6)
returns table (source_type text, source_id uuid, topic_id uuid, page_from int, page_to int, chunk_text text,
               content_version int, source_kind text, source_title text, topic_title text, score float8)
language sql stable security definer set search_path = public as $$
  with vis as (
    select c.* from public.content_chunks c
    join public.topics tp on tp.id = c.topic_id and tp.status = 'active'
    where (p_topic is null or c.topic_id = p_topic)
      and ((c.source_type = 'note' and exists (
              select 1 from public.notes n where n.id = c.source_id and n.status = 'published' and n.content_version = c.content_version))
        or (c.source_type = 'chapter' and exists (
              select 1 from public.textbook_chapters t join public.chapter_topics ct on ct.chapter_id = t.id and ct.topic_id = c.topic_id
              where t.id = c.source_id and t.status = 'published' and t.content_version = c.content_version
                and c.page_from >= ct.page_from and c.page_to <= ct.page_to)))
  ),
  kw as (
    select v.id, row_number() over (order by ts_rank(v.tsv, q) desc) as r
    from vis v, to_tsquery('simple', coalesce(nullif(p_terms, ''), 'x_no_terms_x')) q
    where coalesce(p_terms, '') <> '' and v.tsv @@ q
    order by r limit 40
  ),
  near as (
    select g.id from (
      select c.id from public.content_chunks c
      where p_embedding is not null and vector_dims(p_embedding) = 1536 and p_topic is null and c.embedding is not null
      order by c.embedding <=> p_embedding limit 100
    ) g
    union all
    select c.id from public.content_chunks c
    where p_embedding is not null and vector_dims(p_embedding) = 1536 and p_topic is not null
      and c.topic_id = p_topic and c.embedding is not null
  ),
  ve as (
    select v.id, row_number() over (order by v.embedding <=> p_embedding) as r
    from vis v
    where v.id in (select id from near)
    order by r limit 40
  ),
  fused as (select id, sum(1.0 / (60 + r))::float8 as s from (select * from kw union all select * from ve) x group by id)
  select v.source_type, v.source_id, v.topic_id, v.page_from, v.page_to, v.chunk_text, v.content_version,
         coalesce((select n.kind from public.notes n where n.id = v.source_id), 'textbook'),
         coalesce((select n.title from public.notes n where n.id = v.source_id),
                  (select t.title from public.textbook_chapters t where t.id = v.source_id)),
         tp.title, f.s
  from fused f join vis v on v.id = f.id join public.topics tp on tp.id = v.topic_id
  order by f.s desc
  limit greatest(1, least(coalesce(p_limit, 6), 12));
$$;
revoke all on function public.ai_retrieve(text, vector, uuid, int) from public, anon, authenticated;

