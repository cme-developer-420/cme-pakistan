-- CME Pakistan — 0007 Row Level Security: DEFAULT DENY on every table, then explicit grants.
-- Writes by students are never granted: attempts, plans, payments, progress etc. go through
-- server code (service role, which bypasses RLS and is never exposed to the browser).

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;

-- RLS on EVERY table in public (a table without policies is unreadable to API roles).
do $$ declare r record; begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop; end $$;

-- Helper functions callable by signed-in users (policies need EXECUTE for the caller).
create or replace function public.my_plan() returns text
language sql stable security definer set search_path = public as $$
  select public.current_plan(auth.uid());
$$;
grant execute on function public.is_admin(), public.is_paid(), public.my_plan(),
  public.topic_resources(uuid), public.topic_mcq_count(uuid) to authenticated;

-- profiles
grant select (id, display_name, whatsapp, college, university, year, role, account_status, created_at)
  on public.profiles to authenticated;
grant update (display_name, whatsapp, college, university, year) on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- subscriptions / payments / devices: read own (admins read all); no writes from the browser
grant select on public.subscriptions to authenticated;
create policy subscriptions_read on public.subscriptions for select to authenticated
  using (student_id = auth.uid() or public.is_admin());
grant select (id, student_id, plan, amount_pkr, method, transaction_id, status, verified_at,
              reject_reason, created_at) on public.payments to authenticated;
create policy payments_read on public.payments for select to authenticated
  using (student_id = auth.uid() or public.is_admin());
grant select (id, student_id, device_class, label, created_at, last_seen_at, revoked_at)
  on public.devices to authenticated;
create policy devices_read on public.devices for select to authenticated
  using (student_id = auth.uid() or public.is_admin());

grant select on public.site_settings to authenticated;
create policy settings_read on public.site_settings for select to authenticated using (true);

-- curriculum: structure is visible to signed-in users (titles of locked content may show)
do $$ declare t text; begin
  foreach t in array array['years','blocks','modules','subjects','topics'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I_read on public.%I for select to authenticated
      using (status = ''active'' or public.is_admin())', t, t);
  end loop; end $$;

-- free preview ids (no content)
grant select on public.free_preview to authenticated;
create policy free_preview_read on public.free_preview for select to authenticated using (true);

-- notes: ONLY safe columns (never r2_key / extracted_text). Row visible only when the plan allows.
grant select (id, topic_id, kind, title, page_count, status, plan_tag, published_at, content_version)
  on public.notes to authenticated;
create policy notes_read on public.notes for select to authenticated using (
  public.is_admin() or (status = 'published' and (public.is_paid()
    or exists (select 1 from public.free_preview f where f.kind = 'note' and f.item_id = notes.id))));

grant select (id, title, position, page_count, status, published_at)
  on public.textbook_chapters to authenticated;
create policy chapters_read on public.textbook_chapters for select to authenticated
  using (public.is_admin() or (status = 'published' and public.is_paid()));
grant select on public.chapter_topics to authenticated;
create policy chapter_topics_read on public.chapter_topics for select to authenticated using (
  public.is_admin() or (public.is_paid() and exists (
    select 1 from public.textbook_chapters c where c.id = chapter_id and c.status = 'published')));

-- MCQs: stem/options only. Correctness + explanations are NOT granted (server grades).
grant select (id, public_id, topic_id, stem, difficulty, source_tag, status, plan_tag, has_image,
              published_at, content_version) on public.mcqs to authenticated;
create policy mcqs_read on public.mcqs for select to authenticated using (
  public.is_admin() or (status = 'published' and (public.is_paid()
    or exists (select 1 from public.free_preview f where f.kind = 'mcq' and f.item_id = mcqs.id))));
grant select (id, mcq_id, label, text, position) on public.mcq_options to authenticated;
create policy mcq_options_read on public.mcq_options for select to authenticated
  using (exists (select 1 from public.mcqs m where m.id = mcq_id));  -- inherits mcqs RLS

grant select (id, title, scope, question_count, time_limit_minutes, status, published_at)
  on public.mock_exams to authenticated;
create policy mocks_read on public.mock_exams for select to authenticated
  using (status = 'published' or public.is_admin());

-- student activity: read own only
do $$ declare r record; begin
  for r in select * from (values
    ('attempts','student_id'),('quiz_sessions','student_id'),('mock_sessions','student_id'),
    ('topic_progress','student_id'),('bookmarks','student_id'),('highlights','student_id'),
    ('daily_activity','student_id'),('ai_usage','student_id'),('ai_conversations','student_id'),
    ('content_reports','student_id')) as v(tbl, col) loop
    execute format('grant select on public.%I to authenticated', r.tbl);
    execute format('create policy %I_read_own on public.%I for select to authenticated
      using (%I = auth.uid())', r.tbl, r.tbl, r.col);
  end loop; end $$;
-- mock_sessions: answers belong to the student, but the key stays server-side (not stored here).
grant select on public.ai_messages to authenticated;
create policy ai_messages_read_own on public.ai_messages for select to authenticated
  using (exists (select 1 from public.ai_conversations c
                 where c.id = conversation_id and c.student_id = auth.uid()));

-- admin-readable operational tables (writes: server/triggers only)
do $$ declare t text; begin
  foreach t in array array['audit_log','ops_log','import_batches','content_edits','support_notes'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I_admin_read on public.%I for select to authenticated
      using (public.is_admin())', t, t);
  end loop; end $$;

-- NO policies / NO grants (service role only): content_chunks, ai_cache, mcq_note_links,
-- mock_exam_questions. Default deny.
