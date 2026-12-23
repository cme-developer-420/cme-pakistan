-- CME Pakistan — 0021 two kinds of notes (Master, Revision), notes that follow their topic, and MFA inside the database.
-- Run once in the Supabase SQL editor, after 0020. NOTHING IS DELETED except AI passages and cached answers, which are
-- rebuilt from the notes. Existing lecture notes become Master Notes; revision notes stay as they are. Textbook chapter
-- rows, their page ranges and files stay in the database, closed to students: the website turns each chapter and topic
-- into one Master Note right after this file has run.

-- ---- 1. Master and Revision only; every note belongs to exactly one topic ----
alter table public.notes drop constraint if exists notes_kind_check;
alter table public.notes drop constraint if exists notes_check;
update public.notes set kind = 'master' where kind = 'lecture';
alter table public.notes add constraint notes_kind_check check (kind in ('master','revision'));
alter table public.notes alter column topic_id set not null;

-- ---- 2. a topic is open when it and everything above it is shown ----
create or replace function public.open_topics() returns setof uuid
language sql stable security definer set search_path = public as $$
  select t.id from public.topics t
    join public.subjects s on s.id = t.subject_id and s.status = 'active'
    join public.modules m on m.id = s.module_id and m.status = 'active'
    join public.blocks b on b.id = m.block_id and b.status = 'active'
    join public.years y on y.id = b.year_id and y.status = 'active'
  where t.status = 'active';
$$;
revoke all on function public.open_topics() from public, anon;
grant execute on function public.open_topics() to authenticated, service_role;

-- ---- 3. what a student can list, open, search and ask: published notes of open topics, both kinds, no chapters ----
drop policy if exists notes_read on public.notes;
create policy notes_read on public.notes for select to authenticated using (
  public.is_admin() or (status = 'published' and topic_id in (select public.open_topics()) and (public.is_paid()
    or exists (select 1 from public.free_preview f where f.kind = 'note' and f.item_id = notes.id))));
drop policy if exists chapters_read on public.textbook_chapters;
drop policy if exists chapter_topics_read on public.chapter_topics;
revoke all on public.textbook_chapters, public.chapter_topics from anon, authenticated;

drop function if exists public.catalog_counts();
create function public.catalog_counts() returns table (topic_id uuid, mcqs int, masters int, revisions int)
language sql stable security definer set search_path = public as $$
  select t.id,
    (select count(*)::int from public.mcqs m where m.topic_id = t.id and m.status = 'published'),
    (select count(*)::int from public.notes n where n.topic_id = t.id and n.kind = 'master' and n.status = 'published'),
    (select count(*)::int from public.notes n where n.topic_id = t.id and n.kind = 'revision' and n.status = 'published')
  from public.topics t where t.id in (select public.open_topics()) and auth.uid() is not null;
$$;

create or replace function public.notes_catalog() returns table (kind text, id uuid, title text, topic_id uuid, locked boolean)
language sql stable security definer set search_path = public as $$
  select n.kind, n.id, n.title, n.topic_id,
    not (public.is_paid() or exists (select 1 from public.free_preview f where f.kind = 'note' and f.item_id = n.id))
  from public.notes n where n.status = 'published' and n.topic_id in (select public.open_topics()) and auth.uid() is not null;
$$;

create or replace function public.topic_resources(p_topic uuid) returns table (kind text, id uuid, title text, locked boolean)
language sql stable security definer set search_path = public as $$
  select c.kind, c.id, c.title, c.locked from public.notes_catalog() c where c.topic_id = p_topic;
$$;

create or replace function public.search_content(q text)
returns table (kind text, id uuid, title text, topic_id uuid, locked boolean, snippet text)
language sql stable security definer set search_path = public as $$
  with p as (select '%' || replace(replace(replace(btrim(q), '\', ''), '%', ''), '_', '') || '%' as pat, length(btrim(q)) as len),
  mine as (select c.* from public.notes_catalog() c)
  select 'topic'::text, t.id, t.title, t.id, false, null::text
    from public.topics t, p where auth.uid() is not null and p.len >= 2 and t.id in (select public.open_topics()) and t.title ilike p.pat
  union all
  select c.kind, c.id, c.title, c.topic_id, c.locked, null::text from mine c, p where p.len >= 2 and c.title ilike p.pat
  union all
  select 'text'::text, n.id, n.title, n.topic_id, false,
    substr(n.extracted_text, greatest(1, position(lower(btrim(q)) in lower(n.extracted_text)) - 60), 200)
    from mine c join public.notes n on n.id = c.id, p
    where p.len >= 3 and not c.locked and n.extracted_text ilike p.pat
  limit 40;
$$;
revoke all on function public.catalog_counts() from public, anon;
grant execute on function public.catalog_counts() to authenticated, service_role;

-- AI: only passages of a published note, at its current version, still in the topic the note is in, and that topic open.
create or replace function public.ai_retrieve(p_terms text, p_embedding vector, p_topic uuid, p_limit int default 6)
returns table (source_type text, source_id uuid, topic_id uuid, page_from int, page_to int, chunk_text text,
               content_version int, source_kind text, source_title text, topic_title text, score float8)
language sql stable security definer set search_path = public as $$
  with vis as (
    select c.*, n.kind, n.title from public.content_chunks c
    join public.notes n on n.id = c.source_id and n.status = 'published' and n.content_version = c.content_version and n.topic_id = c.topic_id
    where c.source_type = 'note' and (p_topic is null or c.topic_id = p_topic) and c.topic_id in (select public.open_topics())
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
  select v.source_type, v.source_id, v.topic_id, v.page_from, v.page_to, v.chunk_text, v.content_version, v.kind, v.title, tp.title, f.s
  from fused f join vis v on v.id = f.id join public.topics tp on tp.id = v.topic_id
  order by f.s desc
  limit greatest(1, least(coalesce(p_limit, 6), 12));
$$;
revoke all on function public.ai_retrieve(text, vector, uuid, int) from public, anon, authenticated;
grant execute on function public.ai_retrieve(text, vector, uuid, int) to service_role;

-- Derived data only: passages of whole chapters, and cached answers that name the old kinds.
delete from public.content_chunks where source_type = 'chapter';
delete from public.ai_cache where created_at <= now();

-- ---- 4. admin reads need the second factor inside the database too ----
-- Until now a team password alone (without the authenticator code) passed the row policies when the database was asked
-- directly, past the website. Every admin policy uses this one function.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.account_status = 'active'
      and p.role in ('author','reviewer','operations','superadmin'));
$$;

-- Students read only the settings their own screens show; the team's settings and who changed them stay with the team.
drop policy if exists settings_read on public.site_settings;
revoke select on public.site_settings from authenticated;
grant select (key, value) on public.site_settings to authenticated;
create policy settings_read on public.site_settings for select to authenticated using (
  key in ('contact_number','contact_hours','contact_reply','bank_details','easypaisa_details','flashcard_new_per_day') or public.is_admin());
