-- =====================================================================
-- One-time migration: move existing objects from `public` into `wf1`.
--
-- Run this ONCE against an existing database that still has its tables in
-- `public` (local mirror first, then the linked remote project). It
-- preserves all data — `alter ... set schema` moves the object in place,
-- it does not copy rows. FK relationships, indexes, RLS policies, and
-- existing grants (e.g. `grant execute ... to anon` on the API-key RPCs)
-- move with their objects automatically.
--
-- Before running against a given database, verify the table/function list
-- below still matches what actually exists there (`\dt public.*` /
-- `\df public.*` in psql) — this script was written against
-- supabase/schema.sql as of the wf1 migration, and drift is possible.
--
-- After this runs, the exposed-schema setting also needs `wf1` added
-- (local: config.toml `[api] schemas`; remote: Dashboard → Project
-- Settings → Data API → Exposed Schemas) or PostgREST won't serve it.
--
-- IMPORTANT: `alter ... set schema` only relocates the catalog entry — it
-- does not rewrite a function's body text or its baked-in `search_path`
-- setting. Every function moved below still has "public.races"-style
-- literal references and `search_path=public` after this script runs, and
-- will fail with errors like `relation "public.races" does not exist`
-- until schema.sql (which now defines every function as `create or
-- replace function wf1....` with `search_path = wf1` and wf1-qualified
-- bodies) is re-run against the same database. Do that immediately after
-- this script, every time.
-- =====================================================================

create schema if not exists wf1;

alter table public.tracks                set schema wf1;
alter table public.track_variations      set schema wf1;
alter table public.vehicles              set schema wf1;
alter table public.goals                 set schema wf1;
alter table public.races                 set schema wf1;
alter table public.variation_annotations set schema wf1;
alter table public.user_details          set schema wf1;
alter table public.roles                 set schema wf1;
alter table public.user_roles            set schema wf1;
alter table public.feedback              set schema wf1;
alter table public.api_keys              set schema wf1;

alter function public.is_banned(uuid) set schema wf1;
alter function public.is_admin(uuid) set schema wf1;
alter function public.handle_new_user() set schema wf1;
alter function public.resolve_growth_range_start(text, date) set schema wf1;
alter function public.get_race_log_times(text) set schema wf1;
alter function public.set_user_role(uuid, text) set schema wf1;
alter function public.set_user_banned(uuid, boolean) set schema wf1;
alter function public.get_all_users_with_roles() set schema wf1;
alter function public.insert_race_with_api_key_wf1(
    text, text, text, text, integer, integer, integer, integer,
    integer, integer, integer, integer, text, integer, jsonb, jsonb, jsonb, integer
) set schema wf1;
alter function public.get_api_keys_with_counts() set schema wf1;
alter function public.get_all_api_keys() set schema wf1;
alter function public.admin_delete_api_key(uuid) set schema wf1;
alter function public.get_total_race_count() set schema wf1;
alter function public.get_all_feedback() set schema wf1;

-- `public` gets these implicitly from Supabase's project defaults; `wf1`
-- needs them spelled out. RLS still governs row-level access on top of this.
grant usage on schema wf1 to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema wf1 to anon, authenticated;
alter default privileges in schema wf1
    grant select, insert, update, delete on tables to anon, authenticated;

notify pgrst, 'reload schema';
