-- CME Pakistan — 0019 promo codes + admin student list (plan filter / CSV).
-- Run once in the Supabase SQL editor, after 0018. Server / service role only, except students
-- reading their OWN redemptions (payment history).

-- ---- promo codes (admin-managed) ----
create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[A-Z0-9_-]{3,32}$'),          -- stored upper-case
  discount_percent int not null check (discount_percent between 0 and 100),
  applies_to text not null check (applies_to in ('monthly','yearly','both')),
  max_uses int not null check (max_uses between 1 and 100000),
  used_count int not null default 0,
  expires_at timestamptz not null,
  disabled_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- the total-use limit holds in the database itself, whatever the code does
  check (used_count >= 0 and used_count <= max_uses)
);
create unique index promo_codes_code_unique on public.promo_codes (upper(code));
create trigger promo_codes_updated before update on public.promo_codes
  for each row execute function public.set_updated_at();

-- Every redemption: student, code, discount, plan, date. 'pending' = waiting for the payment check,
-- 'applied' = plan given, 'released' = the payment was rejected (the use is given back).
create table public.promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_id uuid not null references public.promo_codes (id) on delete restrict,
  student_id uuid not null references public.profiles (id) on delete cascade,
  code text not null,
  discount_percent int not null,
  plan text not null check (plan in ('monthly','yearly')),
  list_price_pkr int not null check (list_price_pkr > 0),
  amount_pkr int not null check (amount_pkr >= 0),
  payment_id uuid references public.payments (id),
  subscription_id uuid references public.subscriptions (id),
  status text not null check (status in ('pending','applied','released')),
  created_at timestamptz not null default now(),
  released_at timestamptz
);
-- One student redeems the same code once (a rejected payment releases it).
create unique index promo_redemptions_once on public.promo_redemptions (promo_id, student_id)
  where status <> 'released';
create unique index promo_redemptions_payment on public.promo_redemptions (payment_id) where payment_id is not null;
create index promo_redemptions_student_idx on public.promo_redemptions (student_id, created_at desc);
create index promo_redemptions_promo_idx on public.promo_redemptions (promo_id, created_at desc);

alter table public.promo_codes enable row level security;          -- no policies: students never list codes
alter table public.promo_redemptions enable row level security;
grant select (id, student_id, code, discount_percent, plan, list_price_pkr, amount_pkr, payment_id, status, created_at)
  on public.promo_redemptions to authenticated;
create policy promo_redemptions_read on public.promo_redemptions for select to authenticated
  using (student_id = auth.uid() or public.is_admin());
grant all on public.promo_codes, public.promo_redemptions to service_role;

-- ---- checks shared by quote + redeem (read-only) ----
create or replace function public.promo_problem(c public.promo_codes, p_student uuid, p_plan text)
returns text language sql stable security definer set search_path = public as $$
  select case
    when c.id is null then 'not_found'
    when c.disabled_at is not null then 'disabled'
    when c.expires_at <= now() then 'expired'
    when c.applies_to <> 'both' and c.applies_to <> p_plan then 'wrong_plan'
    when exists (select 1 from public.promo_redemptions r
                 where r.promo_id = c.id and r.student_id = p_student and r.status <> 'released') then 'already_used'
    when c.used_count >= c.max_uses then 'used_up'
    else null end;
$$;

create or replace function public.promo_price(p_list int, p_percent int) returns int
language sql immutable as $$ select round(p_list * (100 - p_percent) / 100.0)::int $$;

-- Quote for the buy page: result 'ok' + discount + amount to pay, or the reason it fails.
create or replace function public.promo_quote(p_student uuid, p_code text, p_plan text, p_list_price int)
returns table (result text, discount_percent int, amount_pkr int)
language plpgsql stable security definer set search_path = public as $$
declare c public.promo_codes; why text;
begin
  if p_plan not in ('monthly','yearly') then return query select 'wrong_plan'::text, 0, p_list_price; return; end if;
  select * into c from public.promo_codes where upper(code) = upper(btrim(p_code));
  why := public.promo_problem(c, p_student, p_plan);
  if why is not null then return query select why, 0, p_list_price; return; end if;
  return query select 'ok'::text, c.discount_percent, public.promo_price(p_list_price, c.discount_percent);
end $$;

-- 100% code: plan given immediately, no payment. Row lock on the code = the total-use limit holds
-- even when two students redeem at the same moment (the second waits, then sees the new count).
create or replace function public.promo_redeem_free(p_student uuid, p_code text, p_plan text, p_list_price int)
returns table (result text, subscription_id uuid, ends_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare c public.promo_codes; why text; cur_end timestamptz; start_at timestamptz; sub_id uuid; sub_end timestamptz;
begin
  if p_plan not in ('monthly','yearly') then return query select 'wrong_plan'::text, null::uuid, null::timestamptz; return; end if;
  select * into c from public.promo_codes where upper(code) = upper(btrim(p_code)) for update;
  why := public.promo_problem(c, p_student, p_plan);
  if why is null and c.discount_percent <> 100 then why := 'not_free'; end if;
  if why is not null then return query select why, null::uuid, null::timestamptz; return; end if;
  update public.promo_codes set used_count = used_count + 1 where id = c.id;
  -- same rule as verify_payment: the same plan early stacks after the current end; a different plan starts now
  select max(s.ends_at) into cur_end from public.subscriptions s
    where s.student_id = p_student and s.status = 'active' and s.plan = p_plan and s.ends_at > now();
  start_at := greatest(now(), coalesce(cur_end, now()));
  insert into public.subscriptions (student_id, plan, starts_at, ends_at, granted_by, reason)
  values (p_student, p_plan, start_at,
          start_at + case when p_plan = 'yearly' then interval '1 year' else interval '1 month' end,
          null, 'Promo code ' || c.code || ' (100%)')
  returning id, subscriptions.ends_at into sub_id, sub_end;
  insert into public.promo_redemptions (promo_id, student_id, code, discount_percent, plan, list_price_pkr, amount_pkr, subscription_id, status)
  values (c.id, p_student, c.code, 100, p_plan, p_list_price, 0, sub_id, 'applied');
  return query select 'ok'::text, sub_id, sub_end;
end $$;

-- Partial code: the payment row (discounted amount) and the redemption are written in ONE transaction.
-- The team still verifies the payment; a duplicate transaction ID rolls everything back.
create or replace function public.promo_submit_payment(p_student uuid, p_code text, p_plan text, p_list_price int,
  p_method text, p_txn text, p_key text)
returns table (result text, payment_id uuid, amount_pkr int)
language plpgsql security definer set search_path = public as $$
declare c public.promo_codes; why text; amt int; pay_id uuid;
begin
  if p_plan not in ('monthly','yearly') then return query select 'wrong_plan'::text, null::uuid, 0; return; end if;
  select * into c from public.promo_codes where upper(code) = upper(btrim(p_code)) for update;
  why := public.promo_problem(c, p_student, p_plan);
  if why is null and c.discount_percent = 100 then why := 'is_free'; end if;
  if why is not null then return query select why, null::uuid, 0; return; end if;
  amt := public.promo_price(p_list_price, c.discount_percent);
  begin
    insert into public.payments (student_id, plan, amount_pkr, method, transaction_id, screenshot_r2_key)
    values (p_student, p_plan, amt, p_method, p_txn, p_key) returning id into pay_id;
  exception when unique_violation then
    return query select 'duplicate_txn'::text, null::uuid, 0; return;
  end;
  update public.promo_codes set used_count = used_count + 1 where id = c.id;
  insert into public.promo_redemptions (promo_id, student_id, code, discount_percent, plan, list_price_pkr, amount_pkr, payment_id, status)
  values (c.id, p_student, c.code, c.discount_percent, p_plan, p_list_price, amt, pay_id, 'pending');
  return query select 'ok'::text, pay_id, amt;
end $$;

-- Payment decided → redemption follows: verified = applied (+ the subscription), rejected = use given back.
create or replace function public.promo_follow_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.promo_redemptions;
begin
  if old.status <> 'pending' or new.status = 'pending' then return new; end if;
  select * into r from public.promo_redemptions where payment_id = new.id and status = 'pending' for update;
  if not found then return new; end if;
  if new.status = 'verified' then
    update public.promo_redemptions set status = 'applied' where id = r.id;
  elsif new.status = 'rejected' then
    update public.promo_redemptions set status = 'released', released_at = now() where id = r.id;
    update public.promo_codes set used_count = greatest(used_count - 1, 0) where id = r.promo_id;
  end if;
  return new;
end $$;
create trigger payments_promo_follow after update of status on public.payments
  for each row execute function public.promo_follow_payment();

-- verify_payment inserts the subscription after the payment update: link it to the redemption here.
create or replace function public.promo_link_subscription() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.payment_id is not null then
    update public.promo_redemptions set subscription_id = new.id
    where payment_id = new.payment_id and subscription_id is null;
  end if;
  return new;
end $$;
create trigger subscriptions_promo_link after insert on public.subscriptions
  for each row execute function public.promo_link_subscription();

revoke all on function public.promo_problem(public.promo_codes, uuid, text), public.promo_price(int, int),
  public.promo_quote(uuid, text, text, int), public.promo_redeem_free(uuid, text, text, int),
  public.promo_submit_payment(uuid, text, text, int, text, text, text),
  public.promo_follow_payment(), public.promo_link_subscription() from public, anon, authenticated;
grant execute on function public.promo_problem(public.promo_codes, uuid, text), public.promo_price(int, int),
  public.promo_quote(uuid, text, text, int), public.promo_redeem_free(uuid, text, text, int),
  public.promo_submit_payment(uuid, text, text, int, text, text, text) to service_role;

-- ---- admin student list: plan filter + email + plan start/end (also feeds the CSV) ----
create or replace function public.admin_students(p_plan text default null, p_q text default null,
  p_limit int default 25, p_offset int default 0)
returns table (id uuid, display_name text, email text, whatsapp text, college text, university text, year text,
  account_status text, created_at timestamptz, plan text, plan_starts_at timestamptz, plan_ends_at timestamptz, total bigint)
language sql stable security definer set search_path = public as $$
  with base as (
    select p.id, p.display_name, u.email::text as email, p.whatsapp, p.college, p.university, p.year,
           p.account_status, p.created_at, public.current_plan(p.id) as plan
    from public.profiles p join auth.users u on u.id = p.id
    where p.role = 'student'
      and (coalesce(btrim(p_q), '') = '' or p.display_name ilike '%' || btrim(p_q) || '%'
           or u.email ilike '%' || btrim(p_q) || '%' or p.college ilike '%' || btrim(p_q) || '%'
           or p.university ilike '%' || btrim(p_q) || '%' or p.whatsapp ilike '%' || btrim(p_q) || '%')
  )
  select b.id, b.display_name, b.email, b.whatsapp, b.college, b.university, b.year, b.account_status, b.created_at,
         b.plan, s.starts, s.ends, count(*) over ()
  from base b
  left join lateral (
    select min(x.starts_at) as starts, max(x.ends_at) as ends from public.subscriptions x
    where x.student_id = b.id and x.status = 'active' and x.plan = b.plan and b.plan <> 'free' and x.ends_at > now()
  ) s on true
  where p_plan is null or b.plan = p_plan
  order by b.created_at desc
  limit least(greatest(p_limit, 1), 5000) offset greatest(p_offset, 0);
$$;
revoke all on function public.admin_students(text, text, int, int) from public, anon, authenticated;
grant execute on function public.admin_students(text, text, int, int) to service_role;
