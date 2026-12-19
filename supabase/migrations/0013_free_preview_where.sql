-- CME Pakistan — 0013 set_free_preview: Supabase's API layer (pg_safeupdate) refuses DELETE/UPDATE
-- without a WHERE clause, so the function failed when called from the admin panel. Same logic, explicit WHERE.
-- Safe to run more than once.
create or replace function public.set_free_preview(mcq_ids uuid[], note_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(array_length(mcq_ids,1),0) <> 10 or coalesce(array_length(note_ids,1),0) <> 2 then
    raise exception 'Free preview must be exactly 10 MCQs and 2 notes';
  end if;
  if (select count(distinct id) from public.mcqs where id = any(mcq_ids) and status='published') <> 10
     or (select count(distinct id) from public.notes where id = any(note_ids) and status='published') <> 2 then
    raise exception 'Every free-preview item must be a published, distinct item';
  end if;
  delete from public.free_preview where true;
  insert into public.free_preview (kind, item_id, position)
    select 'mcq', x, ord from unnest(mcq_ids) with ordinality t(x, ord);
  insert into public.free_preview (kind, item_id, position)
    select 'note', x, ord from unnest(note_ids) with ordinality t(x, ord);
  update public.mcqs set plan_tag = case when id = any(mcq_ids) then 'free_preview' else 'paid' end
    where plan_tag is distinct from (case when id = any(mcq_ids) then 'free_preview' else 'paid' end);
  update public.notes set plan_tag = case when id = any(note_ids) then 'free_preview' else 'paid' end
    where plan_tag is distinct from (case when id = any(note_ids) then 'free_preview' else 'paid' end);
end $$;
revoke all on function public.set_free_preview(uuid[], uuid[]) from public, anon, authenticated;
