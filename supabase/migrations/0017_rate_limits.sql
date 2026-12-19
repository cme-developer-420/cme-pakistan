-- CME Pakistan — 0017 fixed-window rate limits for abuse-prone server actions (Step 10).
-- One small row per key per window; old windows are pruned by the cleanup cron.
create table if not exists public.rate_hits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 1,
  primary key (key, window_start)
);
alter table public.rate_hits enable row level security; -- default deny: no policies, server only
revoke all on public.rate_hits from anon, authenticated;

-- Counts one hit and returns true while the key is within p_max hits in the current window.
create or replace function public.rate_hit(p_key text, p_window_seconds int, p_max int)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n int;
begin
  insert into public.rate_hits (key, window_start) values (p_key, w)
  on conflict (key, window_start) do update set hits = rate_hits.hits + 1
  returning hits into n;
  return n <= p_max;
end $$;
revoke all on function public.rate_hit(text, int, int) from public, anon, authenticated;
