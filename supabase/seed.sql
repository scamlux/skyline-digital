-- Local dev only (runs on `supabase db reset`, never on the hosted project).
-- Hosted projects were created with legacy default privileges: the Data API roles
-- get table/sequence/function grants and RLS policies do the actual gating. New local
-- stacks no longer auto-grant, so mirror the hosted privileges here.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

-- Re-apply the explicit revokes from migrations so local privileges match hosted ones.
