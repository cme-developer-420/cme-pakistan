-- CME Pakistan — 0003 content: notes, textbook chapters, MCQs, mocks, free preview.
-- Status enum (everywhere): draft / waiting_for_checking / published / hidden / removed.

create sequence public.mcq_public_seq start 1001;  -- CME-1001...; never reused, never reset

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  uploader_id uuid references public.profiles (id),
  filename text, row_count int not null default 0,
  created_at timestamptz not null default now()
);

-- Lecture / revision PDFs: a separate PDF per topic (revision topic optional).
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references public.topics (id) on delete restrict,
  kind text not null check (kind in ('lecture','revision')),
  title text not null check (length(btrim(title)) > 0),
  r2_key text,
  page_count int check (page_count is null or page_count > 0),
  extracted_text text,
  text_status text not null default 'preparing' check (text_status in ('preparing','ready','failed')),
  text_error text,
  status text not null default 'draft'
    check (status in ('draft','waiting_for_checking','published','hidden','removed')),
  plan_tag text not null default 'paid' check (plan_tag in ('free_preview','paid')),
  author_id uuid references public.profiles (id),
  reviewer_id uuid references public.profiles (id),
  review_note text,
  published_at timestamptz,
  content_version int not null default 1,
  removed_at timestamptz,
  purge_after timestamptz,
  purged_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  -- lecture notes always belong to a topic
  check (kind <> 'lecture' or topic_id is not null)
);
create index notes_topic_idx on public.notes (topic_id, kind) where status = 'published';
create index notes_status_idx on public.notes (status, created_at);
create index notes_purge_idx on public.notes (purge_after) where purged_at is null and status = 'removed';

-- Textbook chapter PDF uploaded ONCE, ticked to many topics with a page range per topic.
create table public.textbook_chapters (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) > 0),
  position int not null default 0,
  r2_key text,
  page_count int check (page_count is null or page_count > 0),
  extracted_text text,
  text_status text not null default 'preparing' check (text_status in ('preparing','ready','failed')),
  text_error text,
  status text not null default 'draft'
    check (status in ('draft','waiting_for_checking','published','hidden','removed')),
  author_id uuid references public.profiles (id),
  reviewer_id uuid references public.profiles (id),
  review_note text,
  published_at timestamptz,
  content_version int not null default 1,
  removed_at timestamptz, purge_after timestamptz, purged_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index chapters_status_idx on public.textbook_chapters (status, created_at);
create index chapters_purge_idx on public.textbook_chapters (purge_after)
  where purged_at is null and status = 'removed';

create table public.chapter_topics (
  chapter_id uuid not null references public.textbook_chapters (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete restrict,
  page_from int not null check (page_from >= 1),
  page_to int not null,
  primary key (chapter_id, topic_id),
  check (page_to >= page_from)
);
create index chapter_topics_topic_idx on public.chapter_topics (topic_id);

create table public.mcqs (
  id uuid primary key default gen_random_uuid(),
  public_id text unique check (public_id ~ '^CME-[0-9]{4,}$'),
  topic_id uuid not null references public.topics (id) on delete restrict,
  stem text not null check (length(btrim(stem)) > 0),
  image_r2_key text,
  difficulty text, source_tag text,
  status text not null default 'draft'
    check (status in ('draft','waiting_for_checking','published','hidden','removed')),
  plan_tag text not null default 'paid' check (plan_tag in ('free_preview','paid')),
  author_id uuid references public.profiles (id),
  reviewer_id uuid references public.profiles (id),
  review_note text,
  import_batch_id uuid references public.import_batches (id),
  stem_hash text generated always as (md5(lower(regexp_replace(btrim(stem), '\s+', ' ', 'g')))) stored,
  published_at timestamptz,
  content_version int not null default 1,
  removed_at timestamptz, purge_after timestamptz, purged_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index mcqs_topic_idx on public.mcqs (topic_id) where status = 'published';
create index mcqs_status_idx on public.mcqs (status, created_at);
create index mcqs_stem_hash_idx on public.mcqs (topic_id, stem_hash);  -- duplicate checks
create index mcqs_batch_idx on public.mcqs (import_batch_id) where import_batch_id is not null;
create index mcqs_stem_search_idx on public.mcqs using gin (to_tsvector('simple', stem));

create table public.mcq_options (
  id uuid primary key default gen_random_uuid(),
  mcq_id uuid not null references public.mcqs (id) on delete cascade,
  label text not null check (label in ('A','B','C','D','E')),
  text text not null check (length(btrim(text)) > 0),
  is_correct boolean not null default false,
  explanation text,  -- why correct / why wrong; required for every option at publish
  position int not null default 0,
  unique (mcq_id, label)
);
create index mcq_options_mcq_idx on public.mcq_options (mcq_id, position);
create unique index mcq_options_one_correct on public.mcq_options (mcq_id) where is_correct;

-- Optional override: link an MCQ to a specific note/page. Default = notes of the MCQ's topic.
create table public.mcq_note_links (
  mcq_id uuid not null references public.mcqs (id) on delete cascade,
  note_id uuid references public.notes (id) on delete cascade,
  chapter_id uuid references public.textbook_chapters (id) on delete cascade,
  page int check (page is null or page >= 1),
  check ((note_id is not null) <> (chapter_id is not null)),
  primary key (mcq_id, note_id, chapter_id)
);

create table public.mock_exams (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) > 0),
  scope jsonb not null default '{}'::jsonb,
  question_count int not null check (question_count > 0),
  time_limit_minutes int not null check (time_limit_minutes > 0),
  status text not null default 'draft'
    check (status in ('draft','waiting_for_checking','published','hidden','removed')),
  author_id uuid references public.profiles (id),
  reviewer_id uuid references public.profiles (id),
  review_note text,
  published_at timestamptz,
  content_version int not null default 1,
  removed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.mock_exam_questions (
  mock_id uuid not null references public.mock_exams (id) on delete cascade,
  mcq_id uuid not null references public.mcqs (id) on delete restrict,
  position int not null,
  primary key (mock_id, mcq_id)
);
create index mock_questions_order_idx on public.mock_exam_questions (mock_id, position);

-- Edits to PUBLISHED content wait here; students keep the old version until a reviewer publishes.
create table public.content_edits (
  id uuid primary key default gen_random_uuid(),
  target_kind text not null check (target_kind in ('mcq','note','chapter','mock')),
  target_id uuid not null,
  payload jsonb not null,
  status text not null default 'waiting_for_checking'
    check (status in ('draft','waiting_for_checking','published','sent_back')),
  author_id uuid references public.profiles (id),
  reviewer_id uuid references public.profiles (id),
  review_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (status <> 'published' or (reviewer_id is not null and reviewer_id is distinct from author_id))
);
create index content_edits_target_idx on public.content_edits (target_kind, target_id);

-- Fixed free preview: one row per item. Exactly 10 MCQs + 2 notes, set via set_free_preview().
create table public.free_preview (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('mcq','note')),
  item_id uuid not null,
  position int not null default 0,
  unique (kind, item_id)
);

create or replace function public.set_free_preview(mcq_ids uuid[], note_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(array_length(mcq_ids,1),0) <> 10 or coalesce(array_length(note_ids,1),0) <> 2 then
    raise exception 'Free preview must be exactly 10 MCQs and 2 notes';
  end if;
  if (select count(distinct id) from public.mcqs where id = any(mcq_ids) and status='published') <> 10
     or (select count(distinct id) from public.notes where id = any(note_ids) and status='published') <> 2 then
    raise exception 'Every free-preview item must be a published, distinct item';
  end if;
  delete from public.free_preview;
  insert into public.free_preview (kind, item_id, position)
    select 'mcq', x, ord from unnest(mcq_ids) with ordinality t(x, ord);
  insert into public.free_preview (kind, item_id, position)
    select 'note', x, ord from unnest(note_ids) with ordinality t(x, ord);
  update public.mcqs set plan_tag = case when id = any(mcq_ids) then 'free_preview' else 'paid' end;
  update public.notes set plan_tag = case when id = any(note_ids) then 'free_preview' else 'paid' end;
end $$;

do $$ declare t text; begin
  foreach t in array array['notes','textbook_chapters','mcqs','mock_exams','content_edits'] loop
    execute format('create trigger %I_updated before update on public.%I
      for each row execute function public.set_updated_at()', t, t);
  end loop; end $$;

-- Locked/unlocked counts and titles for the topic hub (titles/counts may show when locked;
-- never text, keys or stems).
create or replace function public.topic_resources(p_topic uuid)
returns table (kind text, id uuid, title text, locked boolean)
language sql stable security definer set search_path = public as $$
  select n.kind, n.id, n.title,
         not (public.is_paid() or exists (select 1 from public.free_preview f where f.kind='note' and f.item_id=n.id))
  from public.notes n where n.topic_id = p_topic and n.status = 'published' and auth.uid() is not null
  union all
  select 'textbook', c.id, c.title, not public.is_paid()
  from public.textbook_chapters c join public.chapter_topics ct on ct.chapter_id = c.id
  where ct.topic_id = p_topic and c.status = 'published' and auth.uid() is not null;
$$;

create or replace function public.topic_mcq_count(p_topic uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.mcqs
  where topic_id = p_topic and status = 'published' and auth.uid() is not null;
$$;
