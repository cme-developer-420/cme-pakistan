-- CME Pakistan — 0001 identity, plans, payments, devices, settings, helpers.
-- Default deny: nothing is granted to anon/authenticated unless 0007 grants it.

create extension if not exists vector;

-- Future tables created by migrations must NOT be readable/writable by API roles by default.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- profiles: one row per auth user. Signup fields: name, whatsapp, college, university, year.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  whatsapp text not null check (length(btrim(whatsapp)) between 7 and 20),
  college text not null check (length(btrim(college)) between 1 and 160),
  university text not null check (length(btrim(university)) between 1 and 160),
  year text not null check (length(btrim(year)) between 1 and 40),
  role text not null default 'student'
    check (role in ('student','author','reviewer','operations','superadmin')),
  account_status text not null default 'active' check (account_status in ('active','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- New auth user -> profile. Role is ALWAYS student here; metadata can never set a role.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, display_name, whatsapp, college, university, year)
  values (
    new.id,
    coalesce(nullif(btrim(m->>'name'), ''), 'Student'),
    coalesce(nullif(btrim(m->>'whatsapp'), ''), '0000000'),
    coalesce(nullif(btrim(m->>'college'), ''), 'Not given'),
    coalesce(nullif(btrim(m->>'university'), ''), 'Not given'),
    coalesce(nullif(btrim(m->>'year'), ''), 'Not given')
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete restrict,
  plan text not null check (plan in ('monthly','yearly')),
  amount_pkr integer not null check (amount_pkr > 0),
  method text not null check (method in ('bank','easypaisa')),
  transaction_id text not null check (length(btrim(transaction_id)) >= 4),
  screenshot_r2_key text,
  screenshot_purge_after timestamptz,
  screenshot_purged_at timestamptz,
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  verified_by uuid references public.profiles (id),
  verified_at timestamptz,
  reject_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'rejected' or reject_reason is not null)
);
-- Idempotency: one payment row per transaction id (case/space-insensitive), never activates twice.
create unique index payments_txn_unique on public.payments (lower(btrim(transaction_id)));
create index payments_student_idx on public.payments (student_id, created_at desc);
create index payments_status_idx on public.payments (status, created_at);
create index payments_purge_idx on public.payments (screenshot_purge_after)
  where screenshot_r2_key is not null;
create trigger payments_updated before update on public.payments
  for each row execute function public.set_updated_at();

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  plan text not null check (plan in ('free','monthly','yearly')),
  status text not null default 'active' check (status in ('active','cancelled')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  payment_id uuid references public.payments (id),
  granted_by uuid references public.profiles (id),
  reason text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
-- A payment can activate at most one subscription.
create unique index subscriptions_payment_unique on public.subscriptions (payment_id)
  where payment_id is not null;
create index subscriptions_student_idx on public.subscriptions (student_id, ends_at desc);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  device_class text not null check (device_class in ('laptop','mobile')),
  fingerprint_hash text not null,
  label text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);
-- DB-level device limit: at most ONE active laptop and ONE active mobile/iPad per student.
create unique index devices_one_active_per_class on public.devices (student_id, device_class)
  where revoked_at is null;
create unique index devices_fingerprint_unique on public.devices (student_id, fingerprint_hash)
  where revoked_at is null;

create table public.site_settings (
  key text primary key,
  value text not null default '',
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
-- Empty value = not supplied. Never invent values.
insert into public.site_settings (key, value) values
  ('contact_number', ''),
  ('bank_details', ''),
  ('easypaisa_details', ''),
  ('free_bookmark_limit', '20'),         -- to-confirm (config default)
  ('payment_screenshot_retention_days', '30'),  -- to-confirm
  ('note_purge_grace_days', '7'),
  ('mock_default_question_count', '50'), -- default, admin-configurable per mock
  ('mock_default_minutes', '60');        -- default, admin-configurable per mock

-- ---- helper functions (security definer, fixed search_path) ----
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.account_status = 'active'
      and p.role in ('author','reviewer','operations','superadmin'));
$$;

create or replace function public.current_plan(uid uuid default auth.uid()) returns text
language sql stable security definer set search_path = public as $$
  -- Derived on the server from stored rows; expiry drops to 'free' automatically.
  select coalesce((
    select s.plan from public.subscriptions s
    join public.profiles p on p.id = s.student_id and p.account_status = 'active'
    where s.student_id = uid and s.status = 'active' and s.plan <> 'free'
      and s.starts_at <= now() and s.ends_at > now()
    order by (s.plan = 'yearly') desc, s.ends_at desc limit 1), 'free');
$$;

create or replace function public.is_paid() returns boolean
language sql stable security definer set search_path = public as $$
  select public.current_plan(auth.uid()) in ('monthly','yearly');
$$;
