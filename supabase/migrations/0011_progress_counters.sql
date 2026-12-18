-- CME Pakistan — 0011 incremental progress counters (no scanning of all attempts per page load).
alter table public.topic_progress add column if not exists mcqs_attempted int not null default 0;
alter table public.daily_activity add column if not exists notes_done int not null default 0;
