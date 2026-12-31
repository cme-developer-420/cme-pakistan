-- CME Pakistan — 0027: formatting from Word, the Student Review role (Operations is gone), and the superadmin's student preview.
-- Run once in the Supabase SQL editor, after 0026. NOTHING IS DELETED. Safe to run more than once and while the website is in use.

-- ---- 1. formatting of an imported question ----
-- Bold, colour, lists and tables as they stood in the Word file. The plain text stays where it was. Students are not granted
-- this column (0007 grants them named columns only): the server hands out each part when the student may see it.
alter table public.mcqs add column if not exists formatted jsonb;

-- ---- 2. team roles: Operations goes, Student Review comes ----
-- Stops with an error, changing nothing, if an account still has the Operations role.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('student','author','reviewer','student_review','superadmin'));

-- What a Student Review account reports about an item. Read and written by the website's server only.
create table if not exists public.review_reports (
  id uuid primary key default gen_random_uuid(),
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('mcq','note','card')),
  item_id uuid not null,
  is_correct boolean not null,
  comment text,
  status text not null default 'open' check (status in ('open','done')),
  handled_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint review_reports_says_what check (is_correct or length(btrim(coalesce(comment, ''))) > 0)
);
create index if not exists review_reports_open_idx on public.review_reports (status, created_at);
create index if not exists review_reports_item_idx on public.review_reports (item_id);
alter table public.review_reports enable row level security;
revoke all on public.review_reports from anon, authenticated;
grant all on public.review_reports to service_role;

-- ---- 3. student preview for the superadmin ----
-- The website sends the header x-cme-preview with its database reads while a superadmin previews. It only ever takes rights
-- away: for that request the database treats the superadmin as a student on that plan. Anyone else who sends it is ignored.
create or replace function public.preview_plan() returns text
language sql stable security definer set search_path = public as $$
  select case
    when h is null or h not in ('free','monthly','yearly') then null
    when exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'superadmin' and p.account_status = 'active') then h
  end from (select nullif(current_setting('request.headers', true), '')::json ->> 'x-cme-preview' as h) x;
$$;
revoke all on function public.preview_plan() from public, anon;
grant execute on function public.preview_plan() to authenticated, service_role;

create or replace function public.current_plan(uid uuid default auth.uid()) returns text
language sql stable security definer set search_path = public as $$
  -- Derived on the server from stored rows; expiry drops to 'free' automatically.
  select coalesce(
    case when uid = auth.uid() then public.preview_plan() end,
    (select s.plan from public.subscriptions s
       join public.profiles p on p.id = s.student_id and p.account_status = 'active'
      where s.student_id = uid and s.status = 'active' and s.plan <> 'free' and s.starts_at <= now() and s.ends_at > now()
      order by (s.plan = 'yearly') desc, s.ends_at desc limit 1),
    'free');
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and public.preview_plan() is null and exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.account_status = 'active' and p.role in ('author','reviewer','superadmin'));
$$;

create or replace function public.has_team_role(roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and public.preview_plan() is null and exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.account_status = 'active' and p.role <> 'student' and p.role = any (roles));
$$;
