-- CME Pakistan — 0006 publish rules enforced IN THE DATABASE, public MCQ IDs, audit triggers.
-- These triggers also fire for the service role, so a server bug cannot bypass author != reviewer.

alter table public.mcqs add column has_image boolean generated always as (image_r2_key is not null) stored;

create or replace function public.setting_int(p_key text, p_default int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(value,'')::int from public.site_settings where key = p_key), p_default);
$$;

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
    if old.public_id is not null and new.public_id is distinct from old.public_id then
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
      if old.purged_at is not null then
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

do $$ declare t text; begin
  foreach t in array array['notes','textbook_chapters','mcqs','mock_exams'] loop
    execute format('create trigger %I_publish_rules before insert or update on public.%I
      for each row execute function public.enforce_publish_rules()', t, t);
  end loop; end $$;

-- A content edit can only be published by someone other than its author (same rule).
create or replace function public.enforce_edit_publish() returns trigger
language plpgsql security definer set search_path = public as $$
declare rev_role text;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    select role into rev_role from public.profiles where id = new.reviewer_id and account_status='active';
    if rev_role is null or rev_role not in ('reviewer','superadmin') or new.reviewer_id = new.author_id then
      raise exception 'Edits must be published by a different reviewer';
    end if;
  end if;
  return new;
end $$;
create trigger content_edits_publish_rules before insert or update on public.content_edits
  for each row execute function public.enforce_edit_publish();

-- Students can never change role or account_status through the API.
create or replace function public.protect_profile() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and (new.role <> old.role or new.account_status <> old.account_status) then
    raise exception 'Role and account status cannot be changed from the browser';
  end if;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile();

-- Audit trail for publish, hide/remove, plan, payment, role/status and settings changes.
create or replace function public.audit_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare actor uuid := auth.uid(); act text; detail jsonb := '{}'::jsonb;
begin
  if tg_table_name in ('notes','textbook_chapters','mcqs','mock_exams') then
    if tg_op = 'UPDATE' and new.status is distinct from old.status then
      actor := coalesce(actor, new.reviewer_id, new.author_id);
      act := 'content.' || new.status;
      detail := jsonb_build_object('from', old.status, 'to', new.status,
        'author_id', new.author_id, 'reviewer_id', new.reviewer_id);
      insert into public.audit_log (actor_id, action, target_type, target_id, detail)
        values (actor, act, tg_table_name, new.id::text, detail);
    end if;
  elsif tg_table_name = 'site_settings' then
    if new.value is distinct from old.value then
      insert into public.audit_log (actor_id, action, target_type, target_id, detail)
        values (coalesce(actor, new.updated_by), 'settings.changed', 'site_settings', new.key,
          jsonb_build_object('key', new.key));  -- value itself not logged (may hold account details)
    end if;
  elsif tg_table_name = 'payments' then
    if new.status is distinct from old.status then
      insert into public.audit_log (actor_id, action, target_type, target_id, detail)
        values (coalesce(actor, new.verified_by), 'payment.' || new.status, 'payments', new.id::text,
          jsonb_build_object('student_id', new.student_id, 'plan', new.plan, 'amount_pkr', new.amount_pkr));
    end if;
  elsif tg_table_name = 'subscriptions' then
    insert into public.audit_log (actor_id, action, target_type, target_id, detail)
      values (coalesce(actor, new.granted_by), 'plan.activated', 'subscriptions', new.id::text,
        jsonb_build_object('student_id', new.student_id, 'plan', new.plan,
          'starts_at', new.starts_at, 'ends_at', new.ends_at,
          'payment_id', new.payment_id, 'reason', new.reason));
  elsif tg_table_name = 'profiles' then
    if new.role is distinct from old.role or new.account_status is distinct from old.account_status then
      insert into public.audit_log (actor_id, action, target_type, target_id, detail)
        values (actor, 'profile.access_changed', 'profiles', new.id::text,
          jsonb_build_object('role', new.role, 'account_status', new.account_status));
    end if;
  end if;
  return new;
end $$;

create trigger notes_audit after update on public.notes for each row execute function public.audit_change();
create trigger chapters_audit after update on public.textbook_chapters for each row execute function public.audit_change();
create trigger mcqs_audit after update on public.mcqs for each row execute function public.audit_change();
create trigger mocks_audit after update on public.mock_exams for each row execute function public.audit_change();
create trigger settings_audit after update on public.site_settings for each row execute function public.audit_change();
create trigger payments_audit after update on public.payments for each row execute function public.audit_change();
create trigger subscriptions_audit after insert on public.subscriptions for each row execute function public.audit_change();
create trigger profiles_audit after update on public.profiles for each row execute function public.audit_change();
