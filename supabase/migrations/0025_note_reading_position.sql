-- CME Pakistan — 0025 Notes open where the student stopped reading (Faizan, 24 Dec 2026).
-- Run once in the Supabase SQL editor, after 0024. Safe to run more than once and while the website is in use.
-- ADDS one small table. No note, question, answer, plan or other row is read or changed.

-- One row per student and note: the page, and how far down that page (0 = its top, 1 = its end). A share of the page,
-- not a number of pixels, so a laptop and a phone mean the same line. A new position replaces the old one.
create table if not exists public.note_positions (
  student_id uuid not null references public.profiles (id) on delete cascade,
  note_id uuid not null references public.notes (id) on delete cascade,
  page int not null check (page between 1 and 5000),
  part real not null default 0 check (part >= 0 and part <= 1),
  updated_at timestamptz not null default now(),
  primary key (student_id, note_id)
);
create index if not exists note_positions_note_idx on public.note_positions (note_id);

-- Default deny; a student reads only their own rows, and only the server writes (after it has checked the note is open to them).
alter table public.note_positions enable row level security;
revoke all on public.note_positions from anon, authenticated;
grant select on public.note_positions to authenticated;
drop policy if exists note_positions_read_own on public.note_positions;
create policy note_positions_read_own on public.note_positions for select to authenticated using (student_id = auth.uid());
grant all on public.note_positions to service_role;
