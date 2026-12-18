-- CME Pakistan — 0004 student activity. Lean rows: IDs + small numbers only.

create table public.attempts (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.profiles (id) on delete cascade,
  mcq_id uuid not null references public.mcqs (id) on delete restrict,
  topic_id uuid not null references public.topics (id) on delete restrict,
  chosen_option_id uuid references public.mcq_options (id) on delete set null,
  is_correct boolean not null,
  seconds smallint check (seconds is null or seconds >= 0),
  confidence smallint check (confidence is null or confidence between 1 and 3),
  assisted boolean not null default false,
  mode text not null check (mode in ('tutor','practice','mock')),
  area text not null check (area in ('qbank','quiz_builder','mock')),
  session_id uuid,
  created_at timestamptz not null default now()
);
create index attempts_student_time_idx on public.attempts (student_id, created_at desc);
create index attempts_student_topic_idx on public.attempts (student_id, topic_id);
create index attempts_student_mcq_idx on public.attempts (student_id, mcq_id);
create index attempts_session_idx on public.attempts (session_id) where session_id is not null;

create table public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  area text not null check (area in ('qbank','quiz_builder')),
  mode text not null check (mode in ('tutor','practice')),
  config jsonb not null default '{}'::jsonb,
  question_ids uuid[] not null,
  answers jsonb not null default '{}'::jsonb,   -- mcq_id -> option_id (practice: hidden until end)
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index quiz_sessions_student_idx on public.quiz_sessions (student_id, started_at desc);

create table public.mock_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  mock_id uuid not null references public.mock_exams (id) on delete restrict,
  question_ids uuid[] not null,
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,   -- SERVER deadline; device clock is irrelevant
  answers jsonb not null default '{}'::jsonb,
  flagged uuid[] not null default '{}',
  submitted_at timestamptz,
  score int, total int
);
create index mock_sessions_student_idx on public.mock_sessions (student_id, started_at desc);
create unique index mock_one_open_per_mock on public.mock_sessions (student_id, mock_id)
  where submitted_at is null;

create table public.topic_progress (
  student_id uuid not null references public.profiles (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  notes_done boolean not null default false,
  mcqs_done boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (student_id, topic_id)
);

create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('mcq','note','chapter')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  unique (student_id, target_type, target_id)
);

create table public.highlights (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  note_id uuid references public.notes (id) on delete cascade,
  chapter_id uuid references public.textbook_chapters (id) on delete cascade,
  selected_text text not null check (length(selected_text) <= 2000),
  page int check (page is null or page >= 1),
  created_at timestamptz not null default now(),
  check ((note_id is not null) <> (chapter_id is not null))
);
create index highlights_student_idx on public.highlights (student_id, created_at desc);

create table public.daily_activity (
  student_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,                 -- Pakistan (PKT) calendar date
  mcqs_answered int not null default 0,
  notes_opened int not null default 0,
  primary key (student_id, day)
);

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  mcq_id uuid references public.mcqs (id) on delete set null,
  public_id text,                    -- e.g. CME-1042, kept even if the MCQ row changes
  reason text not null check (length(btrim(reason)) between 1 and 1000),
  status text not null default 'open' check (status in ('open','done','not_an_error')),
  handled_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index content_reports_status_idx on public.content_reports (status, created_at);

create table public.support_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  author_id uuid references public.profiles (id),
  note text not null,
  created_at timestamptz not null default now()
);
