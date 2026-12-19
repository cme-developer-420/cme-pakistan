-- CME Pakistan — 0012 re-create enforce_publish_rules so table-specific fields (public_id, purged_at)
-- are read through to_jsonb(old): updating notes/chapters/mock exams must never touch MCQ-only fields.
-- Safe to run more than once (create or replace only; triggers unchanged).

create or replace function public.enforce_publish_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rev_role text; n int; correct int; unexplained int; is_content_table boolean;
begin
  if tg_op = 'INSERT' then
    if new.status = 'published' then
      raise exception 'Content cannot be created as published; it must be reviewed first';
    end if;
    if tg_table_name = 'mcqs' then new.public_id := null; end if;  -- assigned on first publish only
    return new;
  end if;

  -- public MCQ ID never changes once assigned
  if tg_table_name = 'mcqs' then
    if (to_jsonb(old)->>'public_id') is not null and new.public_id is distinct from (to_jsonb(old)->>'public_id') then
      raise exception 'MCQ public ID is permanent';
    end if;
  end if;

  -- removal / restore timestamps (hide first, purge later)
  if new.status = 'removed' and old.status <> 'removed' then
    new.removed_at := now();
    if tg_table_name in ('notes','textbook_chapters','mcqs') then
      new.purge_after := now() + make_interval(days => public.setting_int('note_purge_grace_days', 7));
    end if;
  elsif old.status = 'removed' and new.status <> 'removed' then
    new.removed_at := null;
    if tg_table_name in ('notes','textbook_chapters','mcqs') then
      if (to_jsonb(old)->>'purged_at') is not null then
        raise exception 'Permanently deleted content cannot be restored';
      end if;
      new.purge_after := null;
    end if;
  end if;

  if new.status = 'published' and old.status <> 'published' then
    if old.status in ('hidden','removed') and old.reviewer_id is not null
       and old.reviewer_id is distinct from old.author_id then
      null;  -- restoring something that was already reviewed and published once
    else
      if old.status <> 'waiting_for_checking' then
        raise exception 'Only content waiting for checking can be published';
      end if;
      if new.author_id is null or new.reviewer_id is null then
        raise exception 'Publishing needs both an author and a reviewer';
      end if;
      if new.reviewer_id = new.author_id then
        raise exception 'Author cannot publish their own content';
      end if;
      select role into rev_role from public.profiles
        where id = new.reviewer_id and account_status = 'active';
      if rev_role is null or rev_role not in ('reviewer','superadmin') then
        raise exception 'Reviewer must hold the reviewer (or superadmin) role';
      end if;
      if auth.uid() is not null and auth.uid() <> new.reviewer_id then
        raise exception 'Reviewer must be the acting user';
      end if;
    end if;
    new.published_at := coalesce(new.published_at, now());

    if tg_table_name in ('notes','textbook_chapters') then
      if new.r2_key is null or new.text_status <> 'ready' then
        raise exception 'File must be uploaded and its text prepared before publishing';
      end if;
    elsif tg_table_name = 'mcqs' then
      select count(*), count(*) filter (where is_correct),
             count(*) filter (where explanation is null or btrim(explanation) = '')
        into n, correct, unexplained from public.mcq_options where mcq_id = new.id;
      if n not between 4 and 5 then raise exception 'MCQ needs 4 or 5 options'; end if;
      if correct <> 1 then raise exception 'MCQ needs exactly one correct option'; end if;
      if unexplained > 0 then raise exception 'Every option needs an explanation'; end if;
      if new.public_id is null then
        new.public_id := 'CME-' || nextval('public.mcq_public_seq');
      end if;
    elsif tg_table_name = 'mock_exams' then
      if not exists (select 1 from public.mock_exam_questions where mock_id = new.id) then
        raise exception 'Mock exam has no questions';
      end if;
    end if;
  end if;
  return new;
end $$;
