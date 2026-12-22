-- CME Pakistan — 0020 Phase 2: flashcards, students' own notes, study planner.
-- Run once in the Supabase SQL editor, after 0019. ADDS five tables, four functions and three triggers.
-- No existing table, column, row or policy is changed or removed. RLS is on for every new table.

-- ---- flashcards: written or AI-drafted by the team, published only by a second person ----
create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics (id) on delete restrict,
  kind text not null check (kind in ('qa','cloze','image','compare')),
  front text not null check (length(btrim(front)) between 1 and 1000),
  back text not null check (length(btrim(back)) between 1 and 2000),
  image_r2_key text,
  -- every card links to exactly one source
  note_id uuid references public.notes (id) on delete restrict,
  chapter_id uuid references public.textbook_chapters (id) on delete restrict,
  mcq_id uuid references public.mcqs (id) on delete restrict,
  ai_drafted boolean not null default false,
  needs_check boolean not null default false,        -- its source was edited after the card was checked
  status text not null default 'draft'
    check (status in ('draft','waiting_for_checking','published','hidden','removed')),
  author_id uuid references public.profiles (id),
  reviewer_id uuid references public.profiles (id),
  review_note text,
  published_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (num_nonnulls(note_id, chapter_id, mcq_id) = 1),
  check (kind <> 'image' or image_r2_key is not null or status in ('draft','removed'))
);
create index flashcards_topic_idx on public.flashcards (topic_id) where status = 'published';
create index flashcards_status_idx on public.flashcards (status, created_at);
create index flashcards_note_idx on public.flashcards (note_id) where note_id is not null;
create index flashcards_chapter_idx on public.flashcards (chapter_id) where chapter_id is not null;
create index flashcards_mcq_idx on public.flashcards (mcq_id) where mcq_id is not null;
create trigger flashcards_updated before update on public.flashcards for each row execute function public.set_updated_at();
-- the same rule as MCQs and notes: never created published, author is never the reviewer
create trigger flashcards_publish_rules before insert or update on public.flashcards
  for each row execute function public.enforce_publish_rules();

-- One row per student and card: the FSRS memory state, when it is due, and the student's mark.
create table public.flashcard_reviews (
  student_id uuid not null references public.profiles (id) on delete cascade,
  card_id uuid not null references public.flashcards (id) on delete cascade,
  stability real check (stability is null or stability > 0),
  difficulty real check (difficulty is null or difficulty between 1 and 10),
  reps int not null default 0, lapses int not null default 0,
  due_at timestamptz, last_at timestamptz,
  first_on date,                                     -- Pakistan day of the first review (daily new-card limit)
  marked boolean not null default false,
  primary key (student_id, card_id)
);
create index flashcard_reviews_due_idx on public.flashcard_reviews (student_id, due_at) where due_at is not null;
create index flashcard_reviews_first_idx on public.flashcard_reviews (student_id, first_on) where first_on is not null;
create index flashcard_reviews_card_idx on public.flashcard_reviews (card_id);

-- An edited source flags its cards for the team. Students keep seeing the checked card meanwhile.
create or replace function public.flag_cards_of_source() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.content_version is distinct from old.content_version
     or (old.status = 'published' and new.status in ('hidden','removed')) then
    if tg_table_name = 'notes' then
      update public.flashcards set needs_check = true where note_id = new.id and status <> 'removed';
    elsif tg_table_name = 'textbook_chapters' then
      update public.flashcards set needs_check = true where chapter_id = new.id and status <> 'removed';
    else
      update public.flashcards set needs_check = true where mcq_id = new.id and status <> 'removed';
    end if;
  end if;
  return null;
end $$;
create trigger notes_flag_cards after update on public.notes for each row execute function public.flag_cards_of_source();
create trigger chapters_flag_cards after update on public.textbook_chapters for each row execute function public.flag_cards_of_source();
create trigger mcqs_flag_cards after update on public.mcqs for each row execute function public.flag_cards_of_source();

-- Published cards per topic (server only: the website shows a student only the topics of their catalogue).
create or replace function public.flashcard_counts() returns table (topic_id uuid, n int)
language sql stable security definer set search_path = public as $$
  select topic_id, count(*)::int from public.flashcards where status = 'published' group by topic_id
$$;

-- One rating. The row lock makes a double click count once; the daily limit of new cards holds here too.
create or replace function public.save_card_review(p_student uuid, p_card uuid, p_expected timestamptz, p_stability real,
  p_difficulty real, p_lapse boolean, p_due timestamptz, p_now timestamptz, p_day date, p_new_limit int) returns text
language plpgsql security definer set search_path = public as $$
declare cur public.flashcard_reviews; fresh int;
begin
  perform pg_advisory_xact_lock(hashtextextended('cards:' || p_student::text, 0));
  if not exists (select 1 from public.flashcards where id = p_card and status = 'published') then return 'gone'; end if;
  select * into cur from public.flashcard_reviews where student_id = p_student and card_id = p_card;
  if cur.last_at is distinct from p_expected then return 'already'; end if;
  if cur.last_at is null then
    select count(*) into fresh from public.flashcard_reviews where student_id = p_student and first_on = p_day;
    if fresh >= p_new_limit then return 'limit'; end if;
  end if;
  insert into public.flashcard_reviews as r (student_id, card_id, stability, difficulty, reps, lapses, due_at, last_at, first_on)
    values (p_student, p_card, p_stability, p_difficulty, 1, 0, p_due, p_now, p_day)
  on conflict (student_id, card_id) do update set stability = excluded.stability, difficulty = excluded.difficulty,
    reps = r.reps + 1, lapses = r.lapses + (case when p_lapse and r.last_at is not null then 1 else 0 end),
    due_at = excluded.due_at, last_at = excluded.last_at, first_on = coalesce(r.first_on, excluded.first_on);
  return 'ok';
end $$;

-- ---- students' own notes: private, attached to a topic, kept after a plan ends ----
create table public.own_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete restrict,
  body text not null check (length(btrim(body)) between 1 and 5000),
  quote text check (quote is null or length(quote) <= 2000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index own_notes_student_idx on public.own_notes (student_id, updated_at desc);
create index own_notes_topic_idx on public.own_notes (student_id, topic_id);

-- ---- study planner: one plan per student ----
create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.profiles (id) on delete cascade,
  label text not null check (length(btrim(label)) between 1 and 80),
  starts_on date not null, ends_on date not null,
  day_type text not null check (day_type in ('mixed','single')),
  off_dates date[] not null default '{}',
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on < 365)
);
create table public.study_plan_items (
  plan_id uuid not null references public.study_plans (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  day date not null,
  position int not null default 0,
  primary key (plan_id, topic_id)
);
create index study_plan_items_day_idx on public.study_plan_items (plan_id, day, position);

-- Replaces a student's plan in one step: either the whole new plan is there or the old one stays.
create or replace function public.save_study_plan(p_student uuid, p_label text, p_start date, p_end date, p_type text, p_off date[], p_items jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  delete from public.study_plans where student_id = p_student;
  insert into public.study_plans (student_id, label, starts_on, ends_on, day_type, off_dates)
    values (p_student, p_label, p_start, p_end, p_type, coalesce(p_off, '{}')) returning id into pid;
  insert into public.study_plan_items (plan_id, topic_id, day, position)
    select pid, x.topic_id, x.day, x.position from jsonb_to_recordset(p_items) as x(topic_id uuid, day date, position int);
  return pid;
end $$;

-- ---- access: default deny; students read only their own rows and never write directly ----
alter table public.flashcards enable row level security;          -- no policy: cards reach a student one at a time through the server
alter table public.flashcard_reviews enable row level security;
alter table public.own_notes enable row level security;
alter table public.study_plans enable row level security;
alter table public.study_plan_items enable row level security;
revoke all on public.flashcards, public.flashcard_reviews, public.own_notes, public.study_plans, public.study_plan_items from anon, authenticated;
grant select on public.flashcard_reviews, public.own_notes, public.study_plans, public.study_plan_items to authenticated;
create policy flashcard_reviews_read_own on public.flashcard_reviews for select to authenticated using (student_id = auth.uid());
create policy own_notes_read_own on public.own_notes for select to authenticated using (student_id = auth.uid());
create policy study_plans_read_own on public.study_plans for select to authenticated using (student_id = auth.uid());
create policy study_plan_items_read_own on public.study_plan_items for select to authenticated
  using (exists (select 1 from public.study_plans p where p.id = plan_id and p.student_id = auth.uid()));
grant all on public.flashcards, public.flashcard_reviews, public.own_notes, public.study_plans, public.study_plan_items to service_role;
revoke all on function public.flashcard_counts(), public.flag_cards_of_source(),
  public.save_card_review(uuid, uuid, timestamptz, real, real, boolean, timestamptz, timestamptz, date, int),
  public.save_study_plan(uuid, text, date, date, text, date[], jsonb) from public, anon, authenticated;
grant execute on function public.flashcard_counts(),
  public.save_card_review(uuid, uuid, timestamptz, real, real, boolean, timestamptz, timestamptz, date, int),
  public.save_study_plan(uuid, text, date, date, text, date[], jsonb) to service_role;
