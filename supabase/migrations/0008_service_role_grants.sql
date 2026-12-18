-- CME Pakistan — 0008 the server (service_role) must keep full access; browser roles stay denied.
-- Needed because 0001/0007 revoke defaults; run after 0007. Safe to re-run.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on functions to service_role;
