-- CME Pakistan — 0010 student-facing catalog functions. Titles/counts are visible when locked;
-- text, keys and stems are not. Plan checks happen inside the database (is_paid()).

create or replace function public.catalog_counts()
returns table (topic_id uuid, mcqs int, lectures int, textbooks int)
language sql stable security definer set search_path = public as $$
  select t.id,
    (select count(*)::int from public.mcqs m where m.topic_id = t.id and m.status = 'published'),
    (select count(*)::int from public.notes n where n.topic_id = t.id and n.kind = 'lecture' and n.status = 'published'),
    (select count(*)::int from public.chapter_topics ct join public.textbook_chapters c on c.id = ct.chapter_id
      where ct.topic_id = t.id and c.status = 'published')
  from public.topics t where t.status = 'active' and auth.uid() is not null;
$$;

create or replace function public.notes_catalog()
returns table (kind text, id uuid, title text, topic_id uuid, locked boolean)
language sql stable security definer set search_path = public as $$
  select n.kind, n.id, n.title, n.topic_id,
    not (public.is_paid() or exists (select 1 from public.free_preview f where f.kind = 'note' and f.item_id = n.id))
  from public.notes n where n.status = 'published' and auth.uid() is not null
  union all
  select 'textbook', c.id, c.title, ct.topic_id, not public.is_paid()
  from public.textbook_chapters c join public.chapter_topics ct on ct.chapter_id = c.id
  where c.status = 'published' and auth.uid() is not null;
$$;

-- Search: topic and note TITLES always; note TEXT only inside notes the caller may read.
create or replace function public.search_content(q text)
returns table (kind text, id uuid, title text, topic_id uuid, locked boolean, snippet text)
language sql stable security definer set search_path = public as $$
  with p as (select '%' || replace(replace(replace(btrim(q), '\', ''), '%', ''), '_', '') || '%' as pat, length(btrim(q)) as len)
  select 'topic'::text, t.id, t.title, t.id, false, null::text
    from public.topics t, p where auth.uid() is not null and p.len >= 2 and t.status = 'active' and t.title ilike p.pat
  union all
  select n.kind, n.id, n.title, n.topic_id,
    not (public.is_paid() or exists (select 1 from public.free_preview f where f.kind = 'note' and f.item_id = n.id)),
    null::text
    from public.notes n, p where auth.uid() is not null and p.len >= 2 and n.status = 'published' and n.title ilike p.pat
  union all
  select 'text'::text, n.id, n.title, n.topic_id, false,
    substr(n.extracted_text, greatest(1, position(lower(btrim(q)) in lower(n.extracted_text)) - 60), 200)
    from public.notes n, p
    where auth.uid() is not null and p.len >= 3 and n.status = 'published' and n.extracted_text ilike p.pat
      and (public.is_paid() or exists (select 1 from public.free_preview f where f.kind = 'note' and f.item_id = n.id))
  limit 40;
$$;

grant execute on function public.catalog_counts(), public.notes_catalog(), public.search_content(text) to authenticated;
