-- CME Pakistan — 0026 No character limits on what the team writes (key point, flashcard front and back).
-- Run once in the Supabase SQL editor, after 0025. Safe to run more than once and while the website is in use.
-- No row is changed: only the upper limits go. An empty value is still refused.

alter table public.mcqs drop constraint if exists mcqs_key_point_length;
alter table public.mcqs add constraint mcqs_key_point_length check (key_point is null or length(btrim(key_point)) > 0);

alter table public.flashcards drop constraint if exists flashcards_front_check;
alter table public.flashcards add constraint flashcards_front_check check (length(btrim(front)) > 0);

alter table public.flashcards drop constraint if exists flashcards_back_check;
alter table public.flashcards add constraint flashcards_back_check check (length(btrim(back)) > 0);
