-- CME Pakistan — 0015 AI retrieval + usage accounting (server / service role only).

-- Hybrid retrieval: keyword (tsvector) + meaning (pgvector, only when embeddings exist and match
-- the query dimension), fused by reciprocal rank. ONLY published sources of active topics at their
-- current content version; textbook chunks only inside the topic's ticked page range. The caller
-- (server) has already checked the student's plan before calling this.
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
  ve as (
    select v.id, row_number() over (order by v.embedding <=> p_embedding) as r
    from vis v
    where p_embedding is not null and v.embedding is not null and vector_dims(v.embedding) = vector_dims(p_embedding)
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

-- Atomic usage take: monthly limit is HARD (refused at the cap); the daily limit is reported back
-- so the server can apply the soft daily rule. Days/months are Pakistan time.
create or replace function public.ai_take(p_student uuid, p_feature text, p_monthly int)
returns table (allowed boolean, day_used int, month_used int)
language plpgsql security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Asia/Karachi')::date;
  m date := date_trunc('month', (now() at time zone 'Asia/Karachi'))::date;
  used_m int; used_d int;
begin
  perform pg_advisory_xact_lock(hashtext('ai_take:' || p_student::text));
  select coalesce(sum(count), 0) into used_m from public.ai_usage where student_id = p_student and day >= m;
  select coalesce(sum(count), 0) into used_d from public.ai_usage where student_id = p_student and day = d;
  if used_m >= p_monthly then
    return query select false, used_d, used_m; return;
  end if;
  insert into public.ai_usage (student_id, day, feature, count) values (p_student, d, p_feature, 1)
  on conflict (student_id, day, feature) do update set count = ai_usage.count + 1;
  return query select true, used_d + 1, used_m + 1;
end $$;
revoke all on function public.ai_take(uuid, text, int) from public, anon, authenticated;

-- Give back a take when the provider failed (no answer was produced).
create or replace function public.ai_refund(p_student uuid, p_feature text)
returns void language sql security definer set search_path = public as $$
  update public.ai_usage set count = count - 1
  where student_id = p_student and feature = p_feature and day = (now() at time zone 'Asia/Karachi')::date and count > 0;
$$;
revoke all on function public.ai_refund(uuid, text) from public, anon, authenticated;

-- Which sources already have AI passages, and at which version (for the self-healing indexer).
create or replace function public.indexed_sources()
returns table (source_id uuid, content_version int)
language sql stable security definer set search_path = public as $$
  select distinct source_id, content_version from public.content_chunks;
$$;
revoke all on function public.indexed_sources() from public, anon, authenticated;
