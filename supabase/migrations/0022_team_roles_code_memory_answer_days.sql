-- CME Pakistan — 0022 each team role reads only its own part of the database, "Remember this device for 30 days"
-- for the admin code, and one source for every answer number a student sees.
-- Run once in the Supabase SQL editor, after 0021. NOTHING IS DELETED. Safe to run while the website is in use.

-- ---- 1. team roles inside the database ----
-- Until now any team account with its code could read every table that "the team" may read when it asked the database
-- directly: an author could read payments. The website already refused; now the database refuses too.
create or replace function public.has_team_role(roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.account_status = 'active' and p.role <> 'student' and p.role = any (roles));
$$;
revoke all on function public.has_team_role(text[]) from public, anon;
grant execute on function public.has_team_role(text[]) to authenticated, service_role;

-- students, payments, plans, devices, promo codes used, notes about a student: Operations and Superadmin
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_team_role('{operations,superadmin}'));
drop policy if exists subscriptions_read on public.subscriptions;
create policy subscriptions_read on public.subscriptions for select to authenticated
  using (student_id = auth.uid() or public.has_team_role('{operations,superadmin}'));
drop policy if exists payments_read on public.payments;
create policy payments_read on public.payments for select to authenticated
  using (student_id = auth.uid() or public.has_team_role('{operations,superadmin}'));
drop policy if exists devices_read on public.devices;
create policy devices_read on public.devices for select to authenticated
  using (student_id = auth.uid() or public.has_team_role('{operations,superadmin}'));
drop policy if exists promo_redemptions_read on public.promo_redemptions;
create policy promo_redemptions_read on public.promo_redemptions for select to authenticated
  using (student_id = auth.uid() or public.has_team_role('{operations,superadmin}'));
drop policy if exists support_notes_admin_read on public.support_notes;
create policy support_notes_admin_read on public.support_notes for select to authenticated
  using (public.has_team_role('{operations,superadmin}'));

-- content and structure that is not published: Author, Reviewer and Superadmin
do $$ declare t text; begin
  foreach t in array array['years','blocks','modules','subjects','topics'] loop
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select to authenticated
      using (status = ''active'' or public.has_team_role(''{author,reviewer,superadmin}''))', t, t);
  end loop;
  foreach t in array array['import_batches','content_edits'] loop
    execute format('drop policy if exists %I_admin_read on public.%I', t, t);
    execute format('create policy %I_admin_read on public.%I for select to authenticated
      using (public.has_team_role(''{author,reviewer,superadmin}''))', t, t);
  end loop;
end $$;
drop policy if exists notes_read on public.notes;
create policy notes_read on public.notes for select to authenticated using (
  public.has_team_role('{author,reviewer,superadmin}') or (status = 'published' and topic_id in (select public.open_topics()) and (public.is_paid()
    or exists (select 1 from public.free_preview f where f.kind = 'note' and f.item_id = notes.id))));
drop policy if exists mcqs_read on public.mcqs;
create policy mcqs_read on public.mcqs for select to authenticated using (
  public.has_team_role('{author,reviewer,superadmin}') or (status = 'published' and (public.is_paid()
    or exists (select 1 from public.free_preview f where f.kind = 'mcq' and f.item_id = mcqs.id))));
drop policy if exists mocks_read on public.mock_exams;
create policy mocks_read on public.mock_exams for select to authenticated
  using (status = 'published' or public.has_team_role('{author,reviewer,superadmin}'));

-- the team's own settings, the activity log and the clean-up log: Superadmin only
do $$ declare t text; begin
  foreach t in array array['audit_log','ops_log'] loop
    execute format('drop policy if exists %I_admin_read on public.%I', t, t);
    execute format('create policy %I_admin_read on public.%I for select to authenticated
      using (public.has_team_role(''{superadmin}''))', t, t);
  end loop;
end $$;
drop policy if exists settings_read on public.site_settings;
create policy settings_read on public.site_settings for select to authenticated using (
  key in ('contact_number','contact_hours','contact_reply','bank_details','easypaisa_details','flashcard_new_per_day')
  or public.has_team_role('{superadmin}'));

-- ---- 2. "Remember this device for 30 days" for the admin code ----
-- Kept on the device row the website already checks on every request (a random httpOnly cookie, stored hashed). Not granted
-- to the browser. Signing the device out, a new password, a new role or a suspended account forgets it at once.
alter table public.devices add column if not exists code_remembered_until timestamptz;

create or replace function public.forget_admin_codes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.devices set code_remembered_until = null where student_id = new.id and code_remembered_until is not null;
  return new;
end $$;
revoke all on function public.forget_admin_codes() from public, anon, authenticated;
drop trigger if exists profiles_forget_admin_codes on public.profiles;
create trigger profiles_forget_admin_codes after update of role, account_status on public.profiles
  for each row when (old.role is distinct from new.role or old.account_status is distinct from new.account_status)
  execute function public.forget_admin_codes();
drop trigger if exists users_forget_admin_codes on auth.users;
create trigger users_forget_admin_codes after update of encrypted_password on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.forget_admin_codes();

-- ---- 3. one source for every answer number ----
-- Answers per student, Pakistan day and topic, written by the database itself together with the answers. Today's questions,
-- accuracy, the 14-day lines, the streak and Analytics all read from these rows, so they cannot disagree.
create table if not exists public.answer_days (
  student_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  topic_id uuid not null references public.topics (id) on delete cascade,
  answered int not null default 0,
  correct int not null default 0,
  seconds int not null default 0,
  primary key (student_id, day, topic_id)
);
alter table public.answer_days enable row level security;
revoke all on public.answer_days from anon, authenticated;
grant select on public.answer_days to authenticated;
grant all on public.answer_days to service_role;
drop policy if exists answer_days_read_own on public.answer_days;
create policy answer_days_read_own on public.answer_days for select to authenticated using (student_id = auth.uid());

create or replace function public.count_answers() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.answer_days as d (student_id, day, topic_id, answered, correct, seconds)
  select student_id, (created_at at time zone 'Asia/Karachi')::date, topic_id, count(*), count(*) filter (where is_correct), coalesce(sum(seconds), 0)
    from added group by 1, 2, 3 order by 1, 2, 3
  on conflict (student_id, day, topic_id) do update set
    answered = d.answered + excluded.answered, correct = d.correct + excluded.correct, seconds = d.seconds + excluded.seconds;

  insert into public.topic_progress as p (student_id, topic_id, mcqs_attempted, attempts_total, attempts_correct, updated_at)
  select a.student_id, a.topic_id,
      count(distinct a.mcq_id) filter (where not exists (select 1 from public.attempts o
        where o.student_id = a.student_id and o.mcq_id = a.mcq_id and o.id not in (select id from added))),
      count(*), count(*) filter (where a.is_correct), now()
    from added a group by 1, 2 order by 1, 2
  on conflict (student_id, topic_id) do update set
    mcqs_attempted = p.mcqs_attempted + excluded.mcqs_attempted, attempts_total = p.attempts_total + excluded.attempts_total,
    attempts_correct = p.attempts_correct + excluded.attempts_correct, updated_at = now();
  return null;
end $$;
revoke all on function public.count_answers() from public, anon, authenticated;

-- The website version that is live while this runs still calls this; it must not count the same answers twice.
create or replace function public.bump_topic_attempts(p_student uuid, p_topic uuid, p_fresh int, p_total int, p_correct int)
returns void language sql security definer set search_path = public as $$ select null::void $$;
revoke all on function public.bump_topic_attempts(uuid, uuid, int, int, int) from public, anon, authenticated;

drop trigger if exists attempts_count on public.attempts;
create trigger attempts_count after insert on public.attempts
  referencing new table as added for each statement execute function public.count_answers();

-- Everything answered so far, counted again from the answers themselves.
delete from public.answer_days;
insert into public.answer_days (student_id, day, topic_id, answered, correct, seconds)
select student_id, (created_at at time zone 'Asia/Karachi')::date, topic_id, count(*), count(*) filter (where is_correct), coalesce(sum(seconds), 0)
  from public.attempts group by 1, 2, 3;
insert into public.topic_progress as p (student_id, topic_id, mcqs_attempted, attempts_total, attempts_correct)
select student_id, topic_id, count(distinct mcq_id), count(*), count(*) filter (where is_correct) from public.attempts group by 1, 2
on conflict (student_id, topic_id) do update set
  mcqs_attempted = excluded.mcqs_attempted, attempts_total = excluded.attempts_total, attempts_correct = excluded.attempts_correct;
update public.topic_progress p set mcqs_attempted = 0, attempts_total = 0, attempts_correct = 0
 where attempts_total > 0 and not exists (select 1 from public.attempts a where a.student_id = p.student_id and a.topic_id = p.topic_id);
