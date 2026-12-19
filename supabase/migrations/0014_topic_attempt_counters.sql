-- CME Pakistan — 0014 incremental per-topic attempt counters (OPTIMIZATION.md §5: summaries are
-- updated incrementally, never recalculated by scanning all attempts on page load).
alter table public.topic_progress add column if not exists attempts_total int not null default 0;
alter table public.topic_progress add column if not exists attempts_correct int not null default 0;

-- Back-fill from existing attempts (attempt history itself is never pruned).
update public.topic_progress tp set attempts_total = s.n, attempts_correct = s.c
from (select student_id, topic_id, count(*)::int n, (count(*) filter (where is_correct))::int c
      from public.attempts group by student_id, topic_id) s
where tp.student_id = s.student_id and tp.topic_id = s.topic_id;

-- Atomic increment (no read-modify-write race). Server (service role) only.
create or replace function public.bump_topic_attempts(p_student uuid, p_topic uuid, p_fresh int, p_total int, p_correct int)
returns void language sql security definer set search_path = public as $$
  insert into public.topic_progress (student_id, topic_id, mcqs_attempted, attempts_total, attempts_correct, updated_at)
  values (p_student, p_topic, p_fresh, p_total, p_correct, now())
  on conflict (student_id, topic_id) do update set
    mcqs_attempted = topic_progress.mcqs_attempted + excluded.mcqs_attempted,
    attempts_total = topic_progress.attempts_total + excluded.attempts_total,
    attempts_correct = topic_progress.attempts_correct + excluded.attempts_correct,
    updated_at = now();
$$;
revoke all on function public.bump_topic_attempts(uuid, uuid, int, int, int) from public, anon, authenticated;
