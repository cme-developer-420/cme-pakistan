-- CME Pakistan — 0028: a hidden topic closes its questions too.
-- Notes, search, counts and AI already left out hidden topics (open_topics(), 0021); the rule for MCQs never asked.
-- Run once in the Supabase SQL editor, after 0027. It changes one rule; no data is touched. Safe with the site running.
drop policy if exists mcqs_read on public.mcqs;
create policy mcqs_read on public.mcqs for select to authenticated using (
  public.has_team_role('{author,reviewer,superadmin}') or (status = 'published' and topic_id in (select public.open_topics())
    and (public.is_paid() or exists (select 1 from public.free_preview f where f.kind = 'mcq' and f.item_id = mcqs.id))));
