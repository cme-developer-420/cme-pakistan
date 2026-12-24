-- CME Pakistan — 0023 MCQs: a key point and a diagram in the explanation. Flashcards: straight under a topic.
-- Run once in the Supabase SQL editor, after 0022. Safe to run more than once and while the website is in use.
-- No question, note, card or answer is changed. The only thing removed is the empty setting "New flashcards a day".

-- ---- 1. MCQs ----
-- The explanation of every option is already stored with the option (mcq_options.explanation). New: one key point and
-- one diagram for the correct explanation. Neither is granted to the browser: like the answer, only the server reads
-- them, and it sends them after the student has answered. Questions without them simply do not show them.
alter table public.mcqs add column if not exists key_point text;
alter table public.mcqs add column if not exists explanation_image_r2_key text;
alter table public.mcqs drop constraint if exists mcqs_key_point_length;
alter table public.mcqs add constraint mcqs_key_point_length check (key_point is null or length(btrim(key_point)) between 1 and 500);

-- ---- 2. flashcards ----
-- A card belongs to a topic. Linking it to the notes or the question it comes from is now a choice, never more than one.
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.flashcards'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%num_nonnulls%' loop
    execute format('alter table public.flashcards drop constraint %I', c);
  end loop;
end $$;
alter table public.flashcards add constraint flashcards_one_source check (num_nonnulls(note_id, chapter_id, mcq_id) <= 1);

-- New cards a day are fixed per plan inside the website (lib/plans.ts), so the setting goes.
delete from public.site_settings where key = 'flashcard_new_per_day';
drop policy if exists settings_read on public.site_settings;
create policy settings_read on public.site_settings for select to authenticated using (
  key in ('contact_number','contact_hours','contact_reply','bank_details','easypaisa_details')
  or public.has_team_role('{superadmin}'));
