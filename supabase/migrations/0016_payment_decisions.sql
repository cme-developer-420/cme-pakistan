-- CME Pakistan — 0016 payment decisions (server / service role only; called after the admin role + MFA check).

-- Verify = activate in ONE transaction. A payment can be decided once (row lock + status check) and can
-- activate at most one subscription (unique payment_id); the same transaction ID can never be entered twice
-- (payments_txn_unique). Renewing the SAME plan early stacks after the current end; a different plan starts now.
create or replace function public.verify_payment(p_payment uuid, p_admin uuid, p_retention_days int)
returns text language plpgsql security definer set search_path = public as $$
declare p public.payments%rowtype; cur_end timestamptz; start_at timestamptz;
begin
  select * into p from public.payments where id = p_payment for update;
  if not found then return 'not_found'; end if;
  if p.status <> 'pending' then return 'already_' || p.status; end if;
  select max(ends_at) into cur_end from public.subscriptions
    where student_id = p.student_id and status = 'active' and plan = p.plan and ends_at > now();
  start_at := greatest(now(), coalesce(cur_end, now()));
  update public.payments set status = 'verified', verified_by = p_admin, verified_at = now(),
    screenshot_purge_after = now() + make_interval(days => greatest(p_retention_days, 0))
  where id = p_payment;
  insert into public.subscriptions (student_id, plan, starts_at, ends_at, payment_id, granted_by, reason)
  values (p.student_id, p.plan, start_at,
          start_at + case when p.plan = 'yearly' then interval '1 year' else interval '1 month' end,
          p_payment, p_admin, 'Payment verified');
  return 'ok';
end $$;
revoke all on function public.verify_payment(uuid, uuid, int) from public, anon, authenticated;

create or replace function public.reject_payment(p_payment uuid, p_admin uuid, p_reason text, p_retention_days int)
returns text language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if length(btrim(coalesce(p_reason, ''))) < 3 then return 'reason_required'; end if;
  select status into st from public.payments where id = p_payment for update;
  if not found then return 'not_found'; end if;
  if st <> 'pending' then return 'already_' || st; end if;
  update public.payments set status = 'rejected', verified_by = p_admin, verified_at = now(), reject_reason = left(btrim(p_reason), 300),
    screenshot_purge_after = now() + make_interval(days => greatest(p_retention_days, 0))
  where id = p_payment;
  return 'ok';
end $$;
revoke all on function public.reject_payment(uuid, uuid, text, int) from public, anon, authenticated;
