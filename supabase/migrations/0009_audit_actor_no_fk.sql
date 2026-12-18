-- CME Pakistan — 0009 audit_log must outlive accounts: keep the actor id as a plain value (no FK),
-- otherwise deleting an account would be blocked by (or would need to rewrite) append-only history.
alter table public.audit_log drop constraint if exists audit_log_actor_id_fkey;
