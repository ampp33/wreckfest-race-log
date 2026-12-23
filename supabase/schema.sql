-- =====================================================================
-- Wreckfest Race Log — Supabase schema
-- Run this in the Supabase SQL editor on a fresh project.
-- =====================================================================

-- All tables/functions below live in wf1, not public — `public` gets its
-- schema-level and table-level grants for anon/authenticated automatically
-- from Supabase's project defaults; a custom schema doesn't, so the grants
-- block at the bottom of this file spells them out explicitly.
create schema if not exists wf1;

-- Tracks: shared catalog (no user_id — same set for everyone).
create table if not exists wf1.tracks (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    slug text not null unique,
    created_at timestamptz not null default now(),
    -- the replay's land colors for this track's art, by surface: {"gravel": "#897162", ...} (land, asphalt, gravel,
    -- sand, grass, mud); a surface left out keeps the replay's default color
    palette jsonb
);

-- Track variations: routes/configurations of a track.
create table if not exists wf1.track_variations (
    id uuid primary key default gen_random_uuid(),
    track_id uuid not null references wf1.tracks(id) on delete cascade,
    name text not null,
    slug text not null,
    created_at timestamptz not null default now(),
    -- the layout's road (its AI route, which the game's minimap is drawn from) and start/finish line, for the replay
    -- viewer. Extracted from the game's files by tools/extract-track-routes.py and loaded with the SQL it writes; its
    -- shape is documented there.
    route jsonb,
    -- the land around that road (heights and surfaces on a grid), for the replay viewer's 3D landscape. Extracted by
    -- tools/extract-track-terrain.py and loaded with the SQL it writes; its shape is documented there.
    terrain jsonb,
    unique (track_id, slug)
);

-- Vehicles: shared catalog.
create table if not exists wf1.vehicles (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    class text,
    image_url text,
    created_at timestamptz not null default now()
);

-- For projects upgrading from an earlier schema version: add the columns
-- if they're missing. Safe to leave in even on a fresh install.
alter table wf1.vehicles add column if not exists image_url text;
alter table wf1.track_variations add column if not exists route jsonb;
alter table wf1.track_variations add column if not exists terrain jsonb;
alter table wf1.tracks add column if not exists palette jsonb;

-- Goals: per-user lap-time goal and notes for a track variation.
create table if not exists wf1.goals (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    track_variation_id uuid not null references wf1.track_variations(id) on delete cascade,
    goal_lap_time_ms integer check (goal_lap_time_ms is null or goal_lap_time_ms > 0),
    notes text,
    updated_at timestamptz not null default now(),
    unique (user_id, track_variation_id)
);

-- For existing installs: migrate goals table to new shape.
alter table wf1.goals alter column goal_lap_time_ms drop not null;
alter table wf1.goals add column if not exists notes text;
drop table if exists wf1.track_variation_notes;

-- Races: the core record.
-- Times stored as integer milliseconds for precise comparisons.
--
-- PUBLIC BY DEFAULT: every column on this table is readable by anyone
-- (signed in or not) for every user who hasn't opted out — see the
-- "races select own or public" policy below. Anything private to the
-- owner (notes, which API key logged it, ...) belongs in races_private,
-- never here.
create table if not exists wf1.races (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    datetime timestamptz not null default now(),
    track_variation_id uuid not null references wf1.track_variations(id) on delete cascade,
    vehicle_id uuid references wf1.vehicles(id) on delete set null,
    tuning integer,
    place text,
    lap_time_ms integer,
    total_time_ms integer,
    created_at timestamptz not null default now()
);

alter table wf1.races add column if not exists performance_index integer;

-- Number of laps in the race, and the individual lap times in milliseconds
-- stored as a JSON array ordered by lap (first entry = lap 1).
alter table wf1.races add column if not exists lap_count integer;
alter table wf1.races add column if not exists lap_times_ms jsonb;
alter table wf1.races add column if not exists results_roster jsonb;

-- Driving-assist difficulty settings in effect for the race, e.g.
-- {"shifting": "manual", "abs": "half", "traction_control": "off",
-- "stability_control": "half"}. null for races logged before this existed,
-- or where the companion tool couldn't resolve them.
alter table wf1.races add column if not exists assists jsonb;

-- Vehicle weight in kg at race time (computed from equipped performance
-- parts). null for races logged before this existed, or where the
-- companion tool couldn't resolve it.
alter table wf1.races add column if not exists vehicle_weight_kg integer;

-- Name of the online server the race was run on, raw as the game reports
-- it -- including Wreckfest's ^N / ^: color codes, kept so the site can
-- strip them or render the colors. null for offline races, races logged
-- before this existed, or where the companion tool couldn't resolve it.
alter table wf1.races add column if not exists server_name text;

-- Game mode the race was run in, as the companion plugin reports it:
-- 'race', 'team_race' or 'elimination' (the only modes it logs). In an
-- elimination race, eliminated racers' total_time_ms in results_roster is
-- when they were knocked out, not a finish time. null for races logged
-- before this existed, or entered by hand.
alter table wf1.races add column if not exists game_mode text;

-- Engine and armor upgrades on the logging player's car, as the companion
-- plugin reports them, e.g. {"engine": "sport", "engine_parts":
-- {"air_filter": "racing", ...}, "armor": {"front_bumper": {"name":
-- "Mesh Guard", "weight_kg": 45}, ...}}. Also present in that
-- player's results_roster entry; kept here so it can be queried directly.
-- null for races logged before this existed, or where it couldn't be read.
alter table wf1.races add column if not exists parts jsonb;

-- Where the race was logged from: the web UI, or the external API (see
-- races_private.api_key_id further down for which key).
alter table wf1.races add column if not exists source text not null default 'web';
alter table wf1.races drop constraint if exists races_source_check;
alter table wf1.races add constraint races_source_check check (source in ('web', 'api'));

-- PI class letter derived from performance_index, so leaderboards can
-- filter/group "best lap per track per class" with a plain .eq() and an
-- index instead of re-deriving it in every query. null when the PI is
-- unknown. Keep these thresholds in sync with src/utils/piInfo.js and
-- the roster class in get_fastest_laps_per_vehicle_on_variation().
alter table wf1.races add column if not exists pi_class text
    generated always as (
        case
            when performance_index is null then null
            when performance_index >= 235 then 'A'
            when performance_index >= 165 then 'B'
            when performance_index >= 100 then 'C'
            else 'D'
        end
    ) stored;

create index if not exists races_user_track_idx
    on wf1.races (user_id, track_variation_id, datetime desc);

create index if not exists races_user_datetime_idx
    on wf1.races (user_id, datetime desc);

-- The two indexes above both lead with user_id, so neither helps a query
-- across all users. These back the community race feed (newest first) and
-- per-track/per-class lap-time leaderboards. lap_time_ms = 0 means "no lap
-- completed", not a 0ms lap, so it's left out of the leaderboard index.
create index if not exists races_datetime_idx
    on wf1.races (datetime desc, created_at desc);

create index if not exists races_variation_class_lap_idx
    on wf1.races (track_variation_id, pi_class, lap_time_ms)
    where lap_time_ms > 0;

-- The plugin-logged races on a variation that carry a roster, for
-- get_fastest_laps_per_vehicle_on_variation() to unpack.
create index if not exists races_variation_roster_idx
    on wf1.races (track_variation_id)
    where source = 'api' and results_roster is not null;

-- Variation annotations: per-user turn notes pinned to a map image position.
create table if not exists wf1.variation_annotations (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    track_variation_id uuid not null references wf1.track_variations(id) on delete cascade,
    x numeric(6,3) not null,
    y numeric(6,3) not null,
    number integer not null default 1,
    note text,
    created_at timestamptz not null default now()
);

create index if not exists variation_annotations_user_track_idx
    on wf1.variation_annotations (user_id, track_variation_id);

-- User details: private per-user data that doesn't belong on auth.users
-- (which Supabase owns and manages via GoTrue) — account status (used for
-- bans) today, room for more later without ever touching the auth schema.
-- Public-facing profile fields live in wf1.profiles instead (below), so
-- this table never needs a public read policy or a user update policy —
-- a user who could update their own row here could unban themselves.
-- No row is required for every user: a missing row just means the
-- defaults apply (status 'active'), the same pattern
-- get_all_users_with_roles() already uses for role resolution below.
-- Defined here (ahead of user_roles/roles) since the RLS policies right
-- below need is_banned() to already exist.
create table if not exists wf1.user_details (
    user_id           uuid primary key references auth.users(id) on delete cascade,
    status            text not null default 'active',
    status_updated_at timestamptz,
    status_updated_by uuid references auth.users(id) on delete set null,
    created_at        timestamptz not null default now()
);

-- display_name used to live here but was never read or written by the
-- app; it moved to wf1.profiles.
alter table wf1.user_details drop column if exists display_name;

-- Extend this list in a future migration if a new status is ever added.
alter table wf1.user_details drop constraint if exists user_details_status_check;
alter table wf1.user_details add constraint user_details_status_check
    check (status in ('active', 'banned'));

alter table wf1.user_details enable row level security;

-- Each user can read their own details — the client uses the status to
-- force a sign-out when a banned account is (still) sitting on a session.
drop policy if exists "user_details select own" on wf1.user_details;
create policy "user_details select own"
    on wf1.user_details for select
    to authenticated
    using ((select auth.uid()) = user_id);

-- One-time migration from the earlier ban-only table, if it was ever
-- applied — preserves who was banned, and by whom, before dropping it.
do $$
begin
    if to_regclass('wf1.user_bans') is not null then
        insert into wf1.user_details (user_id, status, status_updated_at, status_updated_by)
        select user_id, 'banned', banned_at, banned_by
        from wf1.user_bans
        on conflict (user_id) do update set
            status            = excluded.status,
            status_updated_at = excluded.status_updated_at,
            status_updated_by = excluded.status_updated_by;

        drop table wf1.user_bans;
    end if;
end
$$;

create or replace function wf1.is_banned(uid uuid)
returns boolean
language sql
security definer stable set search_path = wf1
as $$
    select coalesce(
        (select status = 'banned' from wf1.user_details where user_id = uid),
        false
    )
$$;

-- Profiles: the public face of an account — the name shown next to its
-- races on community pages, and whether its races are public at all. Kept
-- apart from user_details so this table can be publicly readable and
-- user-editable without exposing or letting anyone change their ban
-- status. Every account gets a row: handle_new_user() creates it on
-- signup and the backfill further down covers older accounts.
create table if not exists wf1.profiles (
    user_id      uuid primary key references auth.users(id) on delete cascade,
    display_name text not null,
    -- Opt-out switch: false hides every one of this user's races (and this
    -- profile) from everyone but the user themselves — see the
    -- races/profiles select policies.
    is_public    boolean not null default true,
    created_at   timestamptz not null default now()
);

-- 3–24 characters, no leading/trailing whitespace, no control characters.
-- Otherwise free-form — URLs use the user id, not the name, so it doesn't
-- need to be URL-safe.
alter table wf1.profiles drop constraint if exists profiles_display_name_format;
alter table wf1.profiles add constraint profiles_display_name_format
    check (
        char_length(display_name) between 3 and 24
        and display_name = btrim(display_name)
        and display_name !~ '[[:cntrl:]]'
    );

-- Unique ignoring case, so "Ampp33" and "ampp33" can't both exist.
create unique index if not exists profiles_display_name_lower_key
    on wf1.profiles (lower(display_name));

alter table wf1.profiles enable row level security;

drop policy if exists "profiles select public or own" on wf1.profiles;
create policy "profiles select public or own"
    on wf1.profiles for select
    to anon, authenticated
    using (is_public or (select auth.uid()) = user_id);

-- No insert or delete policy: rows are created by handle_new_user() and
-- removed by the auth.users cascade. Which columns a user may update is
-- narrowed with column grants at the bottom of this file.
drop policy if exists "profiles update own" on wf1.profiles;
create policy "profiles update own"
    on wf1.profiles for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

-- Picks the auto-assigned name for a new account: 'Driver-' plus the first
-- 6 hex chars of md5(user id), lengthened a step at a time on the rare
-- collision (with another default, or a user who chose that exact name).
-- Deterministic, so re-running the backfill below never renames anyone.
-- Never derived from the email or OAuth profile — those carry real names.
create or replace function wf1.default_display_name(uid uuid)
returns text
language plpgsql
security definer stable set search_path = wf1
as $$
declare
    h         text := md5(uid::text);
    candidate text;
begin
    for len in 6..16 loop
        candidate := 'Driver-' || substr(h, 1, len);
        if not exists (
            select 1 from wf1.profiles
            where lower(display_name) = lower(candidate) and user_id <> uid
        ) then
            return candidate;
        end if;
    end loop;
    -- 16 hex chars colliding is effectively impossible; 17 chars of the
    -- user id itself is unique by construction and still fits in 24.
    return 'Driver-' || substr(replace(uid::text, '-', ''), 1, 17);
end;
$$;

-- =====================================================================
-- Row Level Security
-- =====================================================================

alter table wf1.tracks enable row level security;
alter table wf1.track_variations enable row level security;
alter table wf1.vehicles enable row level security;
alter table wf1.races enable row level security;
alter table wf1.goals enable row level security;

-- Catalog tables: anyone can read, signed in or not — the community pages
-- are public and need track/vehicle names.
-- Postgres 15 has no `create policy if not exists`, so we drop-then-create
-- to keep this script safe to re-run.
drop policy if exists "tracks readable by authenticated" on wf1.tracks;
drop policy if exists "tracks readable by everyone" on wf1.tracks;
create policy "tracks readable by everyone"
    on wf1.tracks for select
    to anon, authenticated
    using (true);

drop policy if exists "track_variations readable by authenticated" on wf1.track_variations;
drop policy if exists "track_variations readable by everyone" on wf1.track_variations;
create policy "track_variations readable by everyone"
    on wf1.track_variations for select
    to anon, authenticated
    using (true);

drop policy if exists "vehicles readable by authenticated" on wf1.vehicles;
drop policy if exists "vehicles readable by everyone" on wf1.vehicles;
create policy "vehicles readable by everyone"
    on wf1.vehicles for select
    to anon, authenticated
    using (true);

-- Races: anyone (signed in or not) can read the races of a user who hasn't
-- opted out, and you can always read your own. Only the owner can write.
-- This means a client query is NOT scoped to the current user unless it
-- filters on user_id itself — every "my races" query in
-- src/services/raceService.js does so explicitly.
drop policy if exists "races select own" on wf1.races;
drop policy if exists "races select own or public" on wf1.races;
create policy "races select own or public"
    on wf1.races for select
    to anon, authenticated
    -- The subquery runs once per query (a hashed set of public user ids),
    -- where a per-row function call ran once per race. No profile row means
    -- not in the set, so private — the safe failure mode.
    using (
        (select auth.uid()) = user_id
        or user_id in (select p.user_id from wf1.profiles p where p.is_public)
    );
-- Was the races select policy's per-row check; dropped after the policy
-- above stops depending on it.
drop function if exists wf1.is_public_user(uuid);

drop policy if exists "races insert own" on wf1.races;
create policy "races insert own"
    on wf1.races for insert
    to authenticated
    with check ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

drop policy if exists "races update own" on wf1.races;
create policy "races update own"
    on wf1.races for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

drop policy if exists "races delete own" on wf1.races;
create policy "races delete own"
    on wf1.races for delete
    to authenticated
    using ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

-- Goals: same pattern.
drop policy if exists "goals select own" on wf1.goals;
create policy "goals select own"
    on wf1.goals for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "goals insert own" on wf1.goals;
create policy "goals insert own"
    on wf1.goals for insert
    to authenticated
    with check ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

drop policy if exists "goals update own" on wf1.goals;
create policy "goals update own"
    on wf1.goals for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

drop policy if exists "goals delete own" on wf1.goals;
create policy "goals delete own"
    on wf1.goals for delete
    to authenticated
    using ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

-- Variation annotations: same pattern as races/goals.
alter table wf1.variation_annotations enable row level security;

drop policy if exists "variation_annotations select own" on wf1.variation_annotations;
create policy "variation_annotations select own"
    on wf1.variation_annotations for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "variation_annotations insert own" on wf1.variation_annotations;
create policy "variation_annotations insert own"
    on wf1.variation_annotations for insert
    to authenticated
    with check ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

drop policy if exists "variation_annotations delete own" on wf1.variation_annotations;
create policy "variation_annotations delete own"
    on wf1.variation_annotations for delete
    to authenticated
    using ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

-- =====================================================================
-- Catalog seed (tracks, variations, vehicles) lives in supabase/seed.sql.
-- Run that file separately after this one. It is idempotent.
-- =====================================================================

-- =====================================================================
-- Admin: roles catalog and user_roles joining table
-- (No user_profiles table — email is read directly from auth.users
--  inside security definer RPCs.)
-- =====================================================================

-- Clean up previous schema versions that had user_profiles, whose
-- user_roles had a different shape. Only on such a database: this used to
-- drop user_roles on EVERY run, which demoted every admin to 'user' each
-- time this file was applied (the backfill below then re-adds 'user' rows).
do $$
begin
    if to_regclass('wf1.user_profiles') is not null then
        drop table if exists wf1.user_roles cascade;
        drop table wf1.user_profiles cascade;
    end if;
end
$$;

-- Roles catalog: the set of valid roles.
create table if not exists wf1.roles (
    id          uuid primary key default gen_random_uuid(),
    name        text not null unique,
    description text,
    created_at  timestamptz not null default now()
);

-- Seed the two built-in roles (idempotent).
insert into wf1.roles (name, description) values
    ('user',  'Standard user'),
    ('admin', 'Administrator with access to admin pages')
on conflict (name) do nothing;

alter table wf1.roles enable row level security;

drop policy if exists "roles readable by authenticated" on wf1.roles;
create policy "roles readable by authenticated"
    on wf1.roles for select
    to authenticated
    using (true);

-- User roles: links auth.users directly to roles.
create table if not exists wf1.user_roles (
    user_id    uuid not null references auth.users(id) on delete cascade,
    role_id    uuid not null references wf1.roles(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (user_id, role_id)
);

alter table wf1.user_roles enable row level security;

-- Each user can read their own role assignments.
drop policy if exists "user_roles select own" on wf1.user_roles;
create policy "user_roles select own"
    on wf1.user_roles for select
    to authenticated
    using ((select auth.uid()) = user_id);

-- Assign the 'user' role and create the public profile (with an
-- auto-assigned display name) for new sign-ups automatically.
create or replace function wf1.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = wf1
as $$
begin
    insert into wf1.user_roles (user_id, role_id)
    select new.id, r.id from wf1.roles r where r.name = 'user'
    on conflict (user_id, role_id) do nothing;

    -- auth.users.created_at is nullable; a null here would fail the whole
    -- signup, so fall back rather than trust GoTrue to always set it.
    insert into wf1.profiles (user_id, display_name, created_at)
    values (new.id, wf1.default_display_name(new.id), coalesce(new.created_at, now()))
    on conflict (user_id) do nothing;

    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute procedure wf1.handle_new_user();

-- Backfill: assign 'user' role to any existing users without a role assignment.
insert into wf1.user_roles (user_id, role_id)
select u.id, r.id
from auth.users u
cross join wf1.roles r
where r.name = 'user'
  and not exists (
      select 1 from wf1.user_roles ur where ur.user_id = u.id
  )
on conflict (user_id, role_id) do nothing;

-- Backfill: a profile for every existing account. One insert per user, in
-- a loop, so default_display_name() sees the names already handed out in
-- this same run when it checks for collisions. created_at is copied from
-- auth.users — it's the "driver since" date, and now() would tell every
-- existing user they joined today.
do $$
declare
    u record;
begin
    for u in
        select au.id, au.created_at
        from auth.users au
        where not exists (select 1 from wf1.profiles p where p.user_id = au.id)
        order by au.created_at
    loop
        insert into wf1.profiles (user_id, display_name, created_at)
        values (u.id, wf1.default_display_name(u.id), coalesce(u.created_at, now()))
        on conflict (user_id) do nothing;
    end loop;
end
$$;

-- Second foreign key on races.user_id (alongside the auth.users one), so
-- PostgREST can embed the driver's name: races?select=*,driver:profiles(display_name).
-- auth isn't an exposed schema, so this is the only relationship it sees.
-- Added after the backfill above, which guarantees every racer has a row.
alter table wf1.races drop constraint if exists races_user_id_profile_fkey;
alter table wf1.races add constraint races_user_id_profile_fkey
    foreign key (user_id) references wf1.profiles(user_id) on delete cascade;

-- =====================================================================
-- Admin RPC functions (security definer — bypass RLS with role check)
-- =====================================================================

-- Internal helper: true if the given user holds the admin role.
create or replace function wf1.is_admin(uid uuid)
returns boolean
language sql
security definer stable set search_path = wf1
as $$
    select exists (
        select 1
        from wf1.user_roles ur
        join wf1.roles r on r.id = ur.role_id
        where ur.user_id = uid and r.name = 'admin'
    )
$$;

-- Returns all users with their current role name and activity counts,
-- sorted by total activity descending — admin only.
-- `create or replace` can't change an OUT-parameter function's return row
-- type — drop first.
drop function if exists wf1.get_all_users_with_roles();

create or replace function wf1.get_all_users_with_roles()
returns table(
    id                uuid,
    email             text,
    display_name      text,
    role              text,
    created_at        timestamptz,
    banned            boolean,
    race_count        bigint,
    goal_count        bigint,
    annotation_count  bigint,
    total_activity    bigint,
    last_race_at      timestamptz
)
language plpgsql
security definer set search_path = wf1
as $$
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    return query
    select
        u.id::uuid,
        u.email::text,
        p.display_name::text,
        coalesce(
            (select r.name
             from wf1.user_roles ur
             join wf1.roles r on r.id = ur.role_id
             where ur.user_id = u.id
             limit 1),
            'user'
        )::text as role,
        u.created_at::timestamptz,
        wf1.is_banned(u.id) as banned,
        count(distinct rc.id)  as race_count,
        count(distinct g.id)   as goal_count,
        count(distinct a.id)   as annotation_count,
        count(distinct rc.id) + count(distinct g.id) + count(distinct a.id) as total_activity,
        max(rc.datetime)      as last_race_at
    from auth.users u
    left join wf1.profiles              p  on p.user_id  = u.id
    left join wf1.races                 rc on rc.user_id = u.id
    left join wf1.goals                 g  on g.user_id  = u.id
    left join wf1.variation_annotations a  on a.user_id  = u.id
    group by u.id, u.email, u.created_at, p.display_name
    order by total_activity desc;
end;
$$;

-- Resolves a range keyword ('1d', '7d', '30d', '90d', '1y', 'all') to the
-- first day of the window. Only get_race_log_bins() needs it now, but the
-- keywords keep one definition here rather than drifting between callers.
create or replace function wf1.resolve_growth_range_start(p_range text, p_earliest date)
returns date
language plpgsql
set search_path = wf1
as $$
declare
    start_day date;
begin
    start_day := case p_range
        when '1d'  then (current_date - interval '1 day')::date
        when '7d'  then (current_date - interval '6 days')::date
        when '90d' then (current_date - interval '89 days')::date
        when '1y'  then (current_date - interval '1 year')::date
        when 'all' then p_earliest
        else (current_date - interval '29 days')::date -- '30d' and unrecognized values
    end;

    return coalesce(start_day, current_date);
end;
$$;

-- The growth charts used to be aggregated here, one row per day. They no
-- longer are: this session runs in UTC, so a database-side `::date` files a
-- race logged at 8pm Central under the next day, and the chart disagrees with
-- the timestamps in the users table right above it. Only the browser knows
-- where the viewer's midnight falls, so it now does the bucketing — user
-- growth from the created_at values get_all_users_with_roles() already
-- returns, and races from the 15-minute bins below.
drop function if exists wf1.get_user_growth();
drop function if exists wf1.get_user_growth(text);
drop function if exists wf1.get_race_log_growth(text);
-- Replaced by get_race_log_bins(): one row per race ran into PostgREST's
-- 1000-row response cap, which (oldest first) silently dropped the newest races.
drop function if exists wf1.get_race_log_times(text);

-- Race counts in the range per 15-minute UTC bin, as a jsonb array of
-- [bin start in epoch ms, count] pairs, empty bins omitted — admin only.
-- 15 minutes is the coarsest bin that still lands wholly inside one local
-- hour in every timezone (offsets come in :00, :30 and :45), so the browser
-- can regroup bins into its own hours and days. A single jsonb value rather
-- than a set of rows so the response is never truncated by the row cap.
-- The extra day on the start covers viewers east of UTC, whose first local
-- day opens before the UTC day the range resolves to; the browser trims the
-- window back to what it actually plots.
create or replace function wf1.get_race_log_bins(p_range text default '30d')
returns jsonb
language plpgsql
security definer set search_path = wf1
as $$
declare
    start_day date;
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    start_day := wf1.resolve_growth_range_start(
        p_range,
        (select min(r.created_at)::date from wf1.races r)
    ) - 1;

    return coalesce((
        select jsonb_agg(jsonb_build_array(b.bin_ms, b.race_count) order by b.bin_ms)
        from (
            select (floor(extract(epoch from r.created_at) / 900) * 900000)::bigint as bin_ms,
                   count(*) as race_count
            from wf1.races r
            where r.created_at >= start_day::timestamptz
            group by 1
        ) b
    ), '[]'::jsonb);
end;
$$;

-- Which users raced in each 15-minute UTC bin, as a jsonb array of distinct
-- [user id, bin start in epoch ms] pairs — admin only. Feeds the "Active
-- users" line (raced within the trailing 60 days), so it reaches 60 days
-- before the range plus the same extra day get_race_log_bins() takes. Keyed
-- on races.datetime to match last_race_at in get_all_users_with_roles().
create or replace function wf1.get_user_activity_bins(p_range text default '30d')
returns jsonb
language plpgsql
security definer set search_path = wf1
as $$
declare
    start_day date;
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    start_day := wf1.resolve_growth_range_start(
        p_range,
        (select min(r.datetime)::date from wf1.races r)
    ) - 61;

    return coalesce((
        select jsonb_agg(jsonb_build_array(b.user_id, b.bin_ms))
        from (
            select distinct r.user_id,
                   (floor(extract(epoch from r.datetime) / 900) * 900000)::bigint as bin_ms
            from wf1.races r
            where r.datetime >= start_day::timestamptz
        ) b
    ), '[]'::jsonb);
end;
$$;

-- Sets the role of a target user — admin only.
-- Replaces all current role assignments with the single new role.
create or replace function wf1.set_user_role(target_user_id uuid, new_role text)
returns void
language plpgsql
security definer set search_path = wf1
as $$
declare
    v_role_id uuid;
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    select id into v_role_id from wf1.roles where name = new_role;
    if v_role_id is null then
        raise exception 'Unknown role: %', new_role;
    end if;

    -- Prevent demoting the last admin.
    if new_role <> 'admin' then
        if (
            select count(*)
            from wf1.user_roles ur
            join wf1.roles r on r.id = ur.role_id
            where r.name = 'admin' and ur.user_id = target_user_id
        ) > 0 and (
            select count(*)
            from wf1.user_roles ur
            join wf1.roles r on r.id = ur.role_id
            where r.name = 'admin'
        ) = 1 then
            raise exception 'Cannot remove the last admin';
        end if;
    end if;

    delete from wf1.user_roles where user_id = target_user_id;
    insert into wf1.user_roles (user_id, role_id) values (target_user_id, v_role_id);
end;
$$;

-- Bans or unbans a target user — admin only. A banned user is blocked at
-- the RLS/RPC level from posting races, submitting feedback, issuing new
-- API keys, or using an existing API key to log races (see the policies
-- and insert_race_with_api_key_wf1 below) — effectively suspending
-- everything that requires being logged in.
create or replace function wf1.set_user_banned(target_user_id uuid, banned boolean)
returns void
language plpgsql
security definer set search_path = wf1
as $$
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    if target_user_id = auth.uid() then
        raise exception 'Cannot ban your own account';
    end if;

    insert into wf1.user_details (user_id, status, status_updated_at, status_updated_by)
    values (target_user_id, case when banned then 'banned' else 'active' end, now(), auth.uid())
    on conflict (user_id) do update set
        status            = excluded.status,
        status_updated_at = excluded.status_updated_at,
        status_updated_by = excluded.status_updated_by;
end;
$$;

-- Renames a target user — admin only (users rename themselves through the
-- "profiles update own" policy instead). The profiles constraints still
-- apply, so a bad or taken name fails with the same 23514/23505 codes the
-- profile settings page turns into messages.
create or replace function wf1.set_user_display_name(target_user_id uuid, new_display_name text)
returns void
language plpgsql
security definer set search_path = wf1
as $$
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    update wf1.profiles set display_name = new_display_name
    where user_id = target_user_id;
    if not found then
        raise exception 'No profile for user %', target_user_id;
    end if;
end;
$$;

-- =====================================================================
-- Feedback: user-submitted feedback, bugs, and suggestions.
-- Defined after is_admin so the admin select policy can reference it.
-- =====================================================================

create table if not exists wf1.feedback (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references auth.users(id) on delete cascade,
    url           text not null,
    feedback_text text not null,
    created_at    timestamptz not null default now()
);

alter table wf1.feedback enable row level security;

-- Users can insert their own feedback.
drop policy if exists "feedback insert own" on wf1.feedback;
create policy "feedback insert own"
    on wf1.feedback for insert
    to authenticated
    with check ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

-- Admins can read all feedback.
drop policy if exists "feedback select admin" on wf1.feedback;
create policy "feedback select admin"
    on wf1.feedback for select
    to authenticated
    using ((select wf1.is_admin(auth.uid())));

-- Admins can edit and delete anyone's race (the race rows show it in red).
-- Notes stay owner-only: races_private has no admin policy.
drop policy if exists "races update admin" on wf1.races;
create policy "races update admin"
    on wf1.races for update
    to authenticated
    using ((select wf1.is_admin(auth.uid())))
    with check ((select wf1.is_admin(auth.uid())));

drop policy if exists "races delete admin" on wf1.races;
create policy "races delete admin"
    on wf1.races for delete
    to authenticated
    using ((select wf1.is_admin(auth.uid())));

-- =====================================================================
-- API keys: per-user tokens for the external companion tool.
-- Raw keys are never stored — only a SHA-256 hex digest.
-- =====================================================================

create table if not exists wf1.api_keys (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid not null references auth.users(id) on delete cascade,
    key_hash     text not null unique,
    name         text not null,
    created_at   timestamptz not null default now(),
    last_used_at timestamptz
);

-- Soft-revocation: "deleting" a key from the UI sets this instead of
-- removing the row, so races_private.api_key_id (below) keeps resolving to the
-- real key/owner forever, even after the key stops working.
alter table wf1.api_keys add column if not exists revoked_at timestamptz;

-- =====================================================================
-- Races private: the owner-only half of a race. wf1.races is publicly
-- readable, so anything about a race that only its owner should see lives
-- here instead, one row per race (and only for races that have something
-- to store). Pages pull it in alongside the race with a PostgREST embed —
-- races_private(...) — which comes back null for anyone else's race.
-- Defined after api_keys since it references it.
-- =====================================================================

create table if not exists wf1.races_private (
    race_id        uuid primary key references wf1.races(id) on delete cascade,
    -- Denormalized from races.user_id so the RLS policies below are a plain
    -- column check. The insert/update policies also require the race itself
    -- to belong to auth.uid(), so a user can't claim the private row for
    -- someone else's race (which would block the owner from adding notes).
    user_id        uuid not null references auth.users(id) on delete cascade,
    notes          text,
    -- The key that logged the race, for source = 'api' rows. "on delete set
    -- null" — revoking/removing a key never deletes or orphans its races.
    api_key_id     uuid references wf1.api_keys(id) on delete set null,
    -- Version of the companion plugin that submitted the race via the API
    -- (e.g. '1.4.0'), so bad data can be traced back to a plugin release.
    -- null for web-logged races, races logged before this existed, or
    -- plugins too old to send it.
    plugin_version text
);

create index if not exists races_private_api_key_idx
    on wf1.races_private (api_key_id)
    where api_key_id is not null;

-- One-time migration for installs that predate races_private: notes,
-- api_key_id and plugin_version used to be columns on races. Copy them
-- across, then drop them from races so they can't be read publicly. Keyed
-- off the notes column (present in every earlier schema), and it adds the
-- other two first if a very old install never had them, so the copy below
-- doesn't need a variant per schema version.
do $$
begin
    if exists (
        select 1 from information_schema.columns
        where table_schema = 'wf1' and table_name = 'races' and column_name = 'notes'
    ) then
        alter table wf1.races add column if not exists api_key_id uuid;
        alter table wf1.races add column if not exists plugin_version text;

        insert into wf1.races_private (race_id, user_id, notes, api_key_id, plugin_version)
        select r.id, r.user_id, r.notes, r.api_key_id, r.plugin_version
        from wf1.races r
        where r.notes is not null or r.api_key_id is not null or r.plugin_version is not null
        on conflict (race_id) do nothing;

        alter table wf1.races
            drop column notes,
            drop column api_key_id,
            drop column plugin_version;
    end if;
end
$$;

alter table wf1.races_private enable row level security;

drop policy if exists "races_private select own" on wf1.races_private;
create policy "races_private select own"
    on wf1.races_private for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "races_private insert own" on wf1.races_private;
create policy "races_private insert own"
    on wf1.races_private for insert
    to authenticated
    with check (
        (select auth.uid()) = user_id
        and not (select wf1.is_banned(auth.uid()))
        and exists (select 1 from wf1.races r where r.id = race_id and r.user_id = (select auth.uid()))
    );

drop policy if exists "races_private update own" on wf1.races_private;
create policy "races_private update own"
    on wf1.races_private for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check (
        (select auth.uid()) = user_id
        and not (select wf1.is_banned(auth.uid()))
        and exists (select 1 from wf1.races r where r.id = race_id and r.user_id = (select auth.uid()))
    );

drop policy if exists "races_private delete own" on wf1.races_private;
create policy "races_private delete own"
    on wf1.races_private for delete
    to authenticated
    using ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

-- Race favorites: the races a user has starred. Any race they can see, not
-- just their own — so unlike races_private there's no ownership check on
-- the race, only that it's visible to them (the races select policy applies
-- inside the exists). Private to the user who starred it: nobody else can
-- see who favorited what. Goes when either the race or the user does.
create table if not exists wf1.race_favorites (
    user_id uuid not null references auth.users(id) on delete cascade,
    race_id uuid not null references wf1.races(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (user_id, race_id)
);

create index if not exists race_favorites_race_idx
    on wf1.race_favorites (race_id);

alter table wf1.race_favorites enable row level security;

drop policy if exists "race_favorites select own" on wf1.race_favorites;
create policy "race_favorites select own"
    on wf1.race_favorites for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "race_favorites insert own" on wf1.race_favorites;
create policy "race_favorites insert own"
    on wf1.race_favorites for insert
    to authenticated
    with check (
        (select auth.uid()) = user_id
        and not (select wf1.is_banned(auth.uid()))
        and exists (select 1 from wf1.races r where r.id = race_id)
    );

drop policy if exists "race_favorites delete own" on wf1.race_favorites;
create policy "race_favorites delete own"
    on wf1.race_favorites for delete
    to authenticated
    using ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

alter table wf1.api_keys enable row level security;

drop policy if exists "api_keys select own" on wf1.api_keys;
create policy "api_keys select own"
    on wf1.api_keys for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "api_keys insert own" on wf1.api_keys;
create policy "api_keys insert own"
    on wf1.api_keys for insert
    to authenticated
    with check ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

drop policy if exists "api_keys delete own" on wf1.api_keys;
create policy "api_keys delete own"
    on wf1.api_keys for delete
    to authenticated
    using ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

-- Needed so a user can soft-revoke (set revoked_at) their own key instead
-- of hard-deleting it.
drop policy if exists "api_keys update own" on wf1.api_keys;
create policy "api_keys update own"
    on wf1.api_keys for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id and not (select wf1.is_banned(auth.uid())));

-- RPC called by the external companion tool: validates the raw API key,
-- resolves track/variation by exact display-name match and vehicle by
-- name (case-insensitive), reconstructs the tuning code from the four
-- dial positions, and inserts a race for the key's owning user.
-- SECURITY DEFINER bypasses RLS so it can write on behalf of any user
-- without exposing the service role key.
-- Named "_wf1" since a sibling project (Wreckfest 2 Race Log) exposes
-- the equivalent RPC for Wreckfest 2 as insert_race_with_api_key_wf2.
--
-- Adding parameters changes the signature, so old overloads have to be
-- dropped explicitly — `create or replace` would leave them in place and
-- PostgREST could no longer resolve which to call.
-- Drop the pre-lap_count/lap_times_ms version (13 params).
drop function if exists wf1.insert_race_with_api_key_wf1(
    text, text, text, text, integer, integer, integer, integer,
    integer, integer, integer, integer, text
);
-- Drop the pre-results_roster version (15 params).
drop function if exists wf1.insert_race_with_api_key_wf1(
    text, text, text, text, integer, integer, integer, integer,
    integer, integer, integer, integer, text, integer, jsonb
);
-- Drop the pre-vehicle_weight_kg version (16 params).
drop function if exists wf1.insert_race_with_api_key_wf1(
    text, text, text, text, integer, integer, integer, integer,
    integer, integer, integer, integer, text, integer, jsonb, jsonb
);
-- Drop the pre-server_name version (18 params).
drop function if exists wf1.insert_race_with_api_key_wf1(
    text, text, text, text, integer, integer, integer, integer,
    integer, integer, integer, integer, text, integer, jsonb, jsonb, jsonb, integer
);
-- Drop the pre-plugin_version version (19 params).
drop function if exists wf1.insert_race_with_api_key_wf1(
    text, text, text, text, integer, integer, integer, integer,
    integer, integer, integer, integer, text, integer, jsonb, jsonb, jsonb, integer, text
);
-- Drop the pre-parts version (20 params).
drop function if exists wf1.insert_race_with_api_key_wf1(
    text, text, text, text, integer, integer, integer, integer,
    integer, integer, integer, integer, text, integer, jsonb, jsonb, jsonb, integer, text, text
);
-- Drop the pre-game_mode version (21 params).
drop function if exists wf1.insert_race_with_api_key_wf1(
    text, text, text, text, integer, integer, integer, integer,
    integer, integer, integer, integer, text, integer, jsonb, jsonb, jsonb, integer, text, text, jsonb
);
-- Drop the pre-replay version (22 params).
drop function if exists wf1.insert_race_with_api_key_wf1(
    text, text, text, text, integer, integer, integer, integer,
    integer, integer, integer, integer, text, integer, jsonb, jsonb, jsonb, integer, text, text, jsonb, text
);
create or replace function wf1.insert_race_with_api_key_wf1(
    api_key            text,
    track              text,
    variant            text,
    vehicle            text,
    performance_index  integer,
    place              integer,
    lap_time_ms        integer,
    total_time_ms      integer,
    suspension         integer default null,
    gear_ratio         integer default null,
    differential       integer default null,
    brake_balance      integer default null,
    notes              text default null,
    lap_count          integer default null,
    lap_times_ms       jsonb default null,
    results_roster     jsonb default null,
    assists            jsonb default null,
    vehicle_weight_kg  integer default null,
    server_name        text default null,
    plugin_version     text default null,
    parts              jsonb default null,
    game_mode          text default null,
    replay             text default null   -- base64 of the gzipped replay JSON
)
returns json
language plpgsql
security definer set search_path = wf1
as $$
declare
    v_user_id            uuid;
    v_key_id             uuid;
    v_key_hash           text;
    v_track_id           uuid;
    v_track_variation_id uuid;
    v_vehicle_id         uuid;
    v_tuning             integer;
    v_race_id            uuid;
    v_lap_count          integer;
    v_replay             bytea;
begin
    v_key_hash := encode(sha256(api_key::bytea), 'hex');

    -- Validate key by hash. A revoked key resolves to no user, same as an
    -- unrecognized one, but the row itself is left in place (see
    -- api_keys.revoked_at) so past races still resolve back to it.
    select id, user_id into v_key_id, v_user_id
    from wf1.api_keys
    where key_hash = v_key_hash and revoked_at is null;

    if v_user_id is null then
        return json_build_object('success', false, 'error', 'Invalid API key');
    end if;

    -- A banned user can't log races through the companion tool either —
    -- this RPC is security definer and bypasses the "races insert own" RLS
    -- check above, so the ban has to be enforced here too.
    if wf1.is_banned(v_user_id) then
        return json_build_object('success', false, 'error', 'Account suspended');
    end if;

    if performance_index is not null and performance_index < 0 then
        return json_build_object('success', false, 'error', 'performance_index must be >= 0');
    end if;

    if lap_times_ms is not null and jsonb_typeof(lap_times_ms) <> 'array' then
        return json_build_object('success', false, 'error', 'lap_times_ms must be a JSON array');
    end if;

    if results_roster is not null and jsonb_typeof(results_roster) <> 'array' then
        return json_build_object('success', false, 'error', 'results_roster must be a JSON array');
    end if;

    if assists is not null and jsonb_typeof(assists) <> 'object' then
        return json_build_object('success', false, 'error', 'assists must be a JSON object');
    end if;

    if parts is not null and jsonb_typeof(parts) <> 'object' then
        return json_build_object('success', false, 'error', 'parts must be a JSON object');
    end if;

    if lap_count is not null and lap_count < 0 then
        return json_build_object('success', false, 'error', 'lap_count must be >= 0');
    end if;

    if vehicle_weight_kg is not null and vehicle_weight_kg < 0 then
        return json_build_object('success', false, 'error', 'vehicle_weight_kg must be >= 0');
    end if;

    if server_name is not null and length(server_name) > 256 then
        return json_build_object('success', false, 'error', 'server_name must be at most 256 characters');
    end if;

    if plugin_version is not null and length(plugin_version) > 64 then
        return json_build_object('success', false, 'error', 'plugin_version must be at most 64 characters');
    end if;

    if game_mode is not null and length(game_mode) > 32 then
        return json_build_object('success', false, 'error', 'game_mode must be at most 32 characters');
    end if;

    if replay is not null and replay <> '' then
        begin
            v_replay := decode(replay, 'base64');
        exception when others then
            return json_build_object('success', false, 'error', 'replay must be base64');
        end;
        -- gzip only (magic bytes 1f 8b): R2 serves it as Content-Encoding: gzip, which browsers unpack
        if length(v_replay) < 18 or substring(v_replay from 1 for 2) <> '\x1f8b'::bytea then
            return json_build_object('success', false, 'error', 'replay must be gzip data');
        end if;
        if length(v_replay) > 2 * 1024 * 1024 then
            return json_build_object('success', false, 'error', 'replay must be at most 2 MB');
        end if;
    end if;

    -- Fall back to the length of the lap array when lap_count isn't sent.
    v_lap_count := coalesce(lap_count, jsonb_array_length(lap_times_ms));

    -- Stamp last-used.
    update wf1.api_keys
    set last_used_at = now()
    where key_hash = v_key_hash;

    -- Resolve track, then variation scoped to that track — both by exact
    -- case-insensitive name match.
    select t.id into v_track_id
    from wf1.tracks t
    where lower(t.name) = lower(track);

    if v_track_id is not null then
        select tv.id into v_track_variation_id
        from wf1.track_variations tv
        where tv.track_id = v_track_id and lower(tv.name) = lower(variant);
    end if;

    if v_track_variation_id is null then
        return json_build_object(
            'success', false,
            'error', 'Track/variant not found: ' || track || '/' || variant
        );
    end if;

    -- Resolve vehicle (optional — null is fine).
    if vehicle is not null and vehicle <> '' then
        select id into v_vehicle_id
        from wf1.vehicles
        where lower(name) = lower(vehicle);
    end if;

    -- Reconstruct the combined tuning code from the four dial positions.
    if suspension is not null and gear_ratio is not null
       and differential is not null and brake_balance is not null then
        v_tuning := suspension * 1000 + gear_ratio * 100 + differential * 10 + brake_balance;
    end if;

    -- Insert race bypassing RLS (security definer). The public half goes
    -- to races, the owner-only half (notes, key, plugin version) to
    -- races_private — both in this one transaction.
    insert into wf1.races (
        user_id, track_variation_id, vehicle_id,
        place, lap_time_ms, total_time_ms, datetime,
        performance_index, tuning, lap_count, lap_times_ms, results_roster,
        assists, vehicle_weight_kg, server_name, parts, game_mode, source
    ) values (
        v_user_id, v_track_variation_id, v_vehicle_id,
        place::text, lap_time_ms, total_time_ms, now(),
        performance_index, v_tuning, v_lap_count, lap_times_ms, results_roster,
        assists, vehicle_weight_kg, nullif(server_name, ''), parts, nullif(game_mode, ''), 'api'
    )
    returning id into v_race_id;

    insert into wf1.races_private (race_id, user_id, notes, api_key_id, plugin_version)
    values (v_race_id, v_user_id, nullif(notes, ''), v_key_id, nullif(plugin_version, ''));

    if v_replay is not null then
        insert into wf1.replays (race_id, raw, size_bytes) values (v_race_id, v_replay, length(v_replay));
    end if;

    return json_build_object('success', true, 'race_id', v_race_id);
end;
$$;

-- Allow the anon key (used by the external tool) to call this function.
-- Identity is verified inside via the API key hash — no session needed.
grant execute on function wf1.insert_race_with_api_key_wf1 to anon, authenticated;

-- Returns the current user's own active (non-revoked) API keys along with
-- how many races each has logged. A plain select() from the client can't
-- do the count/join, so this RPC does it — security definer so it can
-- read races_private by api_key_id across the user's races in one query,
-- but scoped to auth.uid() so it never exposes another user's keys.
create or replace function wf1.get_api_keys_with_counts()
returns table(
    id           uuid,
    name         text,
    created_at   timestamptz,
    last_used_at timestamptz,
    race_count   bigint
)
language plpgsql
security definer set search_path = wf1
as $$
begin
    return query
    select
        k.id,
        k.name,
        k.created_at,
        k.last_used_at,
        count(r.race_id) as race_count
    from wf1.api_keys k
    left join wf1.races_private r on r.api_key_id = k.id
    where k.user_id = auth.uid() and k.revoked_at is null
    group by k.id, k.name, k.created_at, k.last_used_at
    order by k.created_at desc;
end;
$$;

grant execute on function wf1.get_api_keys_with_counts to authenticated;

-- =====================================================================
-- Admin RPCs: API keys and feedback overview.
-- Raw key values are never stored (see api_keys above), so the admin
-- listing exposes id/name/timestamps/issuer only — never a key value.
-- =====================================================================

-- Returns every issued API key with its issuing user's email and the
-- number of races logged with it — admin only. Adding revoked_at/race_count
-- changes the returned row type, which `create or replace` can't do for
-- OUT-parameter functions — drop first.
drop function if exists wf1.get_all_api_keys();

create or replace function wf1.get_all_api_keys()
returns table(
    id           uuid,
    name         text,
    created_at   timestamptz,
    last_used_at timestamptz,
    revoked_at   timestamptz,
    user_id      uuid,
    user_email   text,
    user_display_name text,
    race_count   bigint
)
language plpgsql
security definer set search_path = wf1
as $$
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    return query
    select
        k.id,
        k.name,
        k.created_at,
        k.last_used_at,
        k.revoked_at,
        k.user_id,
        u.email::text as user_email,
        p.display_name::text as user_display_name,
        count(r.race_id) as race_count
    from wf1.api_keys k
    join auth.users u on u.id = k.user_id
    left join wf1.profiles p on p.user_id = k.user_id
    left join wf1.races_private r on r.api_key_id = k.id
    group by k.id, k.name, k.created_at, k.last_used_at, k.revoked_at, k.user_id, u.email, p.display_name
    order by k.created_at desc;
end;
$$;

-- Revokes any user's API key by id — admin only. The regular
-- "api_keys update own" RLS policy only lets a user revoke their own
-- key, so admin revocation needs a security-definer RPC. This sets
-- revoked_at rather than deleting the row, so races logged with the key
-- keep resolving back to it (see races_private.api_key_id).
create or replace function wf1.admin_delete_api_key(key_id uuid)
returns void
language plpgsql
security definer set search_path = wf1
as $$
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    update wf1.api_keys set revoked_at = now()
    where id = key_id and revoked_at is null;
end;
$$;

-- Returns the total number of races logged, site-wide — intentionally
-- PUBLIC (no is_admin check, granted to anon). Security definer so the
-- count includes races from users who opted out of public visibility —
-- it reveals how many races exist, never whose or what they were.
create or replace function wf1.get_total_race_count()
returns bigint
language sql
security definer stable set search_path = wf1
as $$
    select count(*) from wf1.races
$$;

grant execute on function wf1.get_total_race_count to anon, authenticated;

create or replace function wf1.get_total_user_count()
returns bigint
language sql
security definer stable set search_path = wf1
as $$
    select count(*) from auth.users
$$;

grant execute on function wf1.get_total_user_count to anon, authenticated;

-- =====================================================================
-- Community leaderboards. Plain SQL over races, run as the caller (security
-- invoker, the default) rather than as definer: the "races select own or
-- public" policy then decides whose races count, so users who opted out are
-- left out for everyone but themselves — no second copy of that rule here.
-- Functions rather than client queries because PostgREST can't do the
-- group by / distinct on these need. Only races logged by the telemetry
-- plugin (source = 'api') count, so hand-entered web races stay off the boards.
-- =====================================================================

-- The drivers with the most races logged, most first — across every PI
-- class, or just one ('A'..'D', see races.pi_class).
drop function if exists wf1.get_most_races_leaderboard(integer);
drop function if exists wf1.get_most_races_leaderboard(integer, text);
create or replace function wf1.get_most_races_leaderboard(p_limit integer default 25, p_pi_class text default null)
returns table(
    user_id      uuid,
    display_name text,
    race_count   bigint
)
language sql
stable set search_path = wf1
as $$
    select r.user_id, p.display_name, count(*) as race_count
    from wf1.races r
    left join wf1.profiles p on p.user_id = r.user_id
    where r.source = 'api'
      and (p_pi_class is null or r.pi_class = p_pi_class)
    group by r.user_id, p.display_name
    order by race_count desc, p.display_name
    limit least(greatest(coalesce(p_limit, 25), 1), 100)
$$;

grant execute on function wf1.get_most_races_leaderboard to anon, authenticated;

-- Every driver with a few stats, for the community Users page. Runs as the
-- caller, so the profiles/races select policies hide private drivers.
create or replace function wf1.get_public_users()
returns table(
    user_id        uuid,
    display_name   text,
    joined_at      timestamptz,
    race_count     bigint,
    last_race_at   timestamptz,
    top_server     text
)
language sql
stable set search_path = wf1
as $$
    select p.user_id, p.display_name, p.created_at,
           count(r.id),
           max(r.datetime),
           mode() within group (order by r.server_name) filter (where r.server_name is not null)
    from wf1.profiles p
    left join wf1.races r on r.user_id = p.user_id
    group by p.user_id, p.display_name, p.created_at
    order by lower(p.display_name)
$$;

grant execute on function wf1.get_public_users to anon, authenticated;

-- Plugin heartbeat: the telemetry plugin pings heartbeat_wf1 every ~30s
-- while the game runs, so "online now" doesn't have to wait for a race to
-- finish. Only the time is kept — no server or location — so it says
-- "playing" and nothing more. Kept on the profile, so the profiles select
-- policy (is_public) applies to it for free.
alter table wf1.profiles add column if not exists heartbeat_at timestamptz;

create index if not exists profiles_heartbeat_idx on wf1.profiles (heartbeat_at);

create or replace function wf1.heartbeat_wf1(api_key text)
returns json
language plpgsql
security definer set search_path = wf1
as $$
declare
    v_user_id uuid;
begin
    select k.user_id into v_user_id
    from wf1.api_keys k
    where k.key_hash = encode(sha256(api_key::bytea), 'hex') and k.revoked_at is null;

    if v_user_id is null then
        return json_build_object('success', false, 'error', 'Invalid API key');
    end if;
    if wf1.is_banned(v_user_id) then
        return json_build_object('success', false, 'error', 'Account suspended');
    end if;

    update wf1.profiles
    set heartbeat_at = now()
    where user_id = v_user_id;

    return json_build_object('success', true);
end;
$$;

grant execute on function wf1.heartbeat_wf1 to anon, authenticated;

-- Drivers "online" now: everyone with a plugin heartbeat in the last 90
-- seconds (3 missed 30s pings), sorted by display name. Vehicle, track
-- and server come from their latest plugin race (already public), not from
-- the heartbeat, and only if that race is under 10 minutes old (otherwise
-- they're blank, since that activity is no longer current).
create or replace function wf1.get_online_drivers()
returns table(
    user_id        uuid,
    display_name   text,
    vehicle_name   text,
    track_name     text,
    variation_name text,
    server_name    text,
    datetime       timestamptz
)
language sql
stable set search_path = wf1
as $$
    select p.user_id, p.display_name, v.name, t.name, tv.name, last.server_name, p.heartbeat_at
    from wf1.profiles p
    left join lateral (
        select r.vehicle_id, r.track_variation_id, r.server_name
        from wf1.races r
        where r.user_id = p.user_id
          and r.source = 'api'
          and r.datetime > now() - interval '10 minutes'
        order by r.datetime desc
        limit 1
    ) last on true
    left join wf1.vehicles v on v.id = last.vehicle_id
    left join wf1.track_variations tv on tv.id = last.track_variation_id
    left join wf1.tracks t on t.id = tv.track_id
    where p.heartbeat_at > now() - interval '90 seconds'
    order by lower(p.display_name), p.user_id
$$;

grant execute on function wf1.get_online_drivers to anon, authenticated;

-- The fastest lap ever logged on each track variation, one row per
-- variation, ordered by track then variation name — optionally only laps in
-- one PI class ('A'..'D', see races.pi_class) and/or in one vehicle, and
-- optionally leaving out some vehicles (the "meta" cars).
-- lap_time_ms = 0 means no lap was completed, so it's never a record. On a
-- tie the earlier race wins. Each added parameter changed the signature, so
-- the old overloads go too.
drop function if exists wf1.get_fastest_laps();
drop function if exists wf1.get_fastest_laps(text);
drop function if exists wf1.get_fastest_laps(text, uuid);
drop function if exists wf1.get_fastest_laps(text, uuid, uuid[]);
create or replace function wf1.get_fastest_laps(p_pi_class text default null, p_vehicle_id uuid default null, p_exclude_vehicle_ids uuid[] default null)
returns table(
    race_id            uuid,
    track_variation_id uuid,
    track_name         text,
    track_slug         text,
    variation_name     text,
    variation_slug     text,
    user_id            uuid,
    display_name       text,
    lap_time_ms        integer,
    vehicle_id         uuid,
    vehicle_name       text,
    performance_index  integer,
    tuning             integer,
    assists            jsonb,
    datetime           timestamptz
)
language sql
stable set search_path = wf1
as $$
    select
        best.id, best.track_variation_id,
        t.name, t.slug, tv.name, tv.slug,
        best.user_id, p.display_name,
        best.lap_time_ms, best.vehicle_id, v.name,
        best.performance_index, best.tuning, best.assists, best.datetime
    from (
        select distinct on (r.track_variation_id) r.*
        from wf1.races r
        where r.lap_time_ms > 0
          and r.source = 'api'
          and (p_pi_class is null or r.pi_class = p_pi_class)
          and (p_vehicle_id is null or r.vehicle_id = p_vehicle_id)
          -- No vehicle_id means a modded car or an invalid race.
          and r.vehicle_id is not null
          and (p_exclude_vehicle_ids is null or r.vehicle_id <> all(p_exclude_vehicle_ids))
        order by r.track_variation_id, r.lap_time_ms, r.datetime
    ) best
    join wf1.track_variations tv on tv.id = best.track_variation_id
    join wf1.tracks t on t.id = tv.track_id
    left join wf1.vehicles v on v.id = best.vehicle_id
    left join wf1.profiles p on p.user_id = best.user_id
    order by t.name, tv.name
$$;

grant execute on function wf1.get_fastest_laps to anon, authenticated;

-- The quickest lap on one variation for each PI class + vehicle pair,
-- quickest first. Laps come from both the races themselves and every entry
-- in their results rosters, so other drivers in a logged race count too. A
-- roster entry names its car rather than giving an id, so it's matched to
-- wf1.vehicles by name; one that doesn't match keeps its name with a null
-- vehicle_id. Rosters carry no weight, so vehicle_weight_kg is null on those
-- laps — on a tie the race row (the logging driver's own roster entry) wins,
-- so it keeps its weight. tuning is the same four-digit code races.tuning
-- stores. Dropped under its first name, get_prep_race_laps, too.
drop function if exists wf1.get_prep_race_laps(uuid);
create or replace function wf1.get_fastest_laps_per_vehicle_on_variation(p_variation_id uuid)
returns table(
    vehicle_id        uuid,
    vehicle_name      text,
    tuning            integer,
    parts             jsonb,
    performance_index integer,
    pi_class          text,
    vehicle_weight_kg integer,
    lap_time_ms       integer
)
language sql
stable set search_path = wf1
as $$
    with laps as (
        select
            r.vehicle_id, v.name as vehicle_name, r.tuning, r.parts,
            r.performance_index, r.pi_class, r.vehicle_weight_kg,
            r.lap_time_ms, 0 as source_rank
        from wf1.races r
        left join wf1.vehicles v on v.id = r.vehicle_id
        where r.source = 'api'
          and r.track_variation_id = p_variation_id
          and r.vehicle_id is not null
          and r.lap_time_ms > 0
          and r.pi_class is not null

        union all

        select
            v.id, coalesce(v.name, e.entry->>'car'),
            case when e.entry->'tuning'->>'suspension' ~ '^\d$'
                  and e.entry->'tuning'->>'gear_ratio' ~ '^\d$'
                  and e.entry->'tuning'->>'differential' ~ '^\d$'
                  and e.entry->'tuning'->>'brake_balance' ~ '^\d$'
                then (e.entry->'tuning'->>'suspension')::int * 1000
                   + (e.entry->'tuning'->>'gear_ratio')::int * 100
                   + (e.entry->'tuning'->>'differential')::int * 10
                   + (e.entry->'tuning'->>'brake_balance')::int
            end,
            e.entry->'parts',
            case when e.rating ~ '^\d{1,6}$' then e.rating::int end,
            c.pi_class, null::integer,
            (e.entry->>'best_lap_ms')::int, 1
        from wf1.races r
        cross join lateral (
            select x as entry,
                   split_part(btrim(x->>'class'), ' ', 1) as letter,
                   split_part(btrim(x->>'class'), ' ', 2) as rating
            from jsonb_array_elements(r.results_roster) x
            where jsonb_typeof(x) = 'object'
        ) e
        -- Class from the PI number, with the same thresholds as
        -- races.pi_class, so a roster lap lands in the same class as its
        -- PI badge. The game's own letter can disagree with those
        -- thresholds, so it's only the fallback when there's no number.
        cross join lateral (
            select case
                when e.rating !~ '^\d{1,6}$' then
                    case when e.letter in ('A', 'B', 'C', 'D') then e.letter end
                when e.rating::int >= 235 then 'A'
                when e.rating::int >= 165 then 'B'
                when e.rating::int >= 100 then 'C'
                else 'D'
            end as pi_class
        ) c
        left join wf1.vehicles v on lower(v.name) = lower(e.entry->>'car')
        where r.source = 'api'
          and r.track_variation_id = p_variation_id
          -- Skip modded-car / invalid races (no vehicle_id), rosters included.
          and r.vehicle_id is not null
          and r.results_roster is not null
          and jsonb_typeof(r.results_roster) = 'array'
          and c.pi_class is not null
          and case when e.entry->>'best_lap_ms' ~ '^\d{1,9}$'
                   then (e.entry->>'best_lap_ms')::int > 0 end
    )
    select vehicle_id, vehicle_name, tuning, parts, performance_index,
           pi_class, vehicle_weight_kg, lap_time_ms
    from (
        select distinct on (pi_class, lower(vehicle_name)) *
        from laps
        order by pi_class, lower(vehicle_name), lap_time_ms, source_rank
    ) best
    order by lap_time_ms, source_rank
$$;

grant execute on function wf1.get_fastest_laps_per_vehicle_on_variation to anon, authenticated;

-- Each vehicle a driver has raced with a known PI, and the PI from their
-- latest race in it — Quick Add's default PI. Runs as the caller, so the
-- races select policy still applies.
create or replace function wf1.get_vehicle_pi_map(p_user_id uuid)
returns table(vehicle_id uuid, performance_index integer)
language sql
stable set search_path = wf1
as $$
    select distinct on (r.vehicle_id) r.vehicle_id, r.performance_index
    from wf1.races r
    where r.user_id = p_user_id
      and r.vehicle_id is not null
      and r.performance_index is not null
    order by r.vehicle_id, r.datetime desc
$$;

grant execute on function wf1.get_vehicle_pi_map to authenticated;

-- Returns all feedback entries with the submitting user's email, newest
-- first — admin only. The "feedback select admin" RLS policy already
-- lets an admin select these rows directly, but a plain select() from
-- the client can't join auth.users, so this RPC does the join.
-- Changing the returned row type needs a drop first.
drop function if exists wf1.get_all_feedback();

create or replace function wf1.get_all_feedback()
returns table(
    id            uuid,
    url           text,
    feedback_text text,
    created_at    timestamptz,
    user_id       uuid,
    user_email    text,
    user_display_name text
)
language plpgsql
security definer set search_path = wf1
as $$
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    return query
    select
        f.id,
        f.url,
        f.feedback_text,
        f.created_at,
        f.user_id,
        u.email::text as user_email,
        p.display_name::text as user_display_name
    from wf1.feedback f
    join auth.users u on u.id = f.user_id
    left join wf1.profiles p on p.user_id = f.user_id
    order by f.created_at desc;
end;
$$;

-- =====================================================================
-- Notifications: announcements written by admins, surfaced through the bullhorn
-- in the nav bar. Inbox model: create_notification() writes one notification_recipients
-- row per recipient (every current user, or a chosen few), and that row
-- carries the read state — so who a notification went to, who has seen it, and
-- who hasn't are all one table. Users who sign up later never get earlier
-- notifications. Read state is per notification (not a single "last seen" timestamp) so
-- previewing the newest few in the popover doesn't silently mark older
-- unseen ones as read too.
-- =====================================================================

-- This feature was first called "alerts". Rename those objects in place so
-- an existing database keeps its notifications and read state; on a fresh
-- database (or once renamed) this does nothing.
do $$
begin
    if to_regclass('wf1.alerts') is not null and to_regclass('wf1.notifications') is null then
        alter table wf1.alerts rename to notifications;
        alter table wf1.notifications rename constraint alerts_pkey to notifications_pkey;
        alter index if exists wf1.alerts_created_at_idx rename to notifications_created_at_idx;
        alter table wf1.notifications rename constraint alerts_created_by_fkey to notifications_created_by_fkey;
        alter table wf1.notifications drop constraint if exists alerts_link_check;
        alter table wf1.notifications drop constraint if exists alerts_link_text_length_check;
        alter table wf1.notifications drop constraint if exists alerts_title_length_check;
        drop policy if exists "alerts readable by authenticated" on wf1.notifications;
        drop policy if exists "alerts select recipient or admin" on wf1.notifications;
        drop policy if exists "alerts insert admin" on wf1.notifications;
        drop policy if exists "alerts update admin" on wf1.notifications;
        drop policy if exists "alerts delete admin" on wf1.notifications;
    end if;
    if to_regclass('wf1.alert_recipients') is not null and to_regclass('wf1.notification_recipients') is null then
        alter table wf1.alert_recipients rename to notification_recipients;
        alter table wf1.notification_recipients rename column alert_id to notification_id;
        alter table wf1.notification_recipients rename constraint alert_recipients_pkey to notification_recipients_pkey;
        alter table wf1.notification_recipients rename constraint alert_recipients_alert_id_fkey to notification_recipients_notification_id_fkey;
        alter table wf1.notification_recipients rename constraint alert_recipients_user_id_fkey to notification_recipients_user_id_fkey;
        alter index if exists wf1.alert_recipients_alert_id_idx rename to notification_recipients_notification_id_idx;
        drop policy if exists "alert_recipients select own or admin" on wf1.notification_recipients;
        drop policy if exists "alert_recipients update own" on wf1.notification_recipients;
    end if;
end;
$$;

drop function if exists wf1.create_alert(text, text, text, uuid[]);
drop function if exists wf1.create_alert(text, text, text, uuid[], text);
drop function if exists wf1.get_alerts(boolean);
drop function if exists wf1.get_admin_alerts();
drop function if exists wf1.get_alert_recipients(uuid);

create table if not exists wf1.notifications (
    id         uuid primary key default gen_random_uuid(),
    title      text not null,
    body       text not null,
    -- Optional "read more" target: an in-app path ('/news') or a full URL.
    link       text,
    created_at timestamptz not null default now(),
    created_by uuid references auth.users(id) on delete set null
);

create index if not exists notifications_created_at_idx on wf1.notifications (created_at desc);

-- Links are rendered as hrefs, so only allow in-app paths and http(s) URLs
-- (no javascript: etc.). Mirrored client-side in AdminNotificationsPage.
alter table wf1.notifications drop constraint if exists notifications_link_check;
alter table wf1.notifications add constraint notifications_link_check
    check (link is null or link ~ '^/($|[^/])' or link ~* '^https?://');

-- Label for the link; null shows the default "Read more".
alter table wf1.notifications add column if not exists link_text text;

alter table wf1.notifications drop constraint if exists notifications_link_text_length_check;
alter table wf1.notifications add constraint notifications_link_text_length_check
    check (link_text is null or char_length(link_text) between 1 and 40);

alter table wf1.notifications drop constraint if exists notifications_title_length_check;
alter table wf1.notifications add constraint notifications_title_length_check
    check (char_length(title) between 1 and 120);

-- Replaced by per-recipient read_at before notifications went live.
drop table if exists wf1.alert_reads;

create table if not exists wf1.notification_recipients (
    notification_id uuid not null references wf1.notifications(id) on delete cascade,
    user_id  uuid not null references auth.users(id) on delete cascade,
    read_at  timestamptz, -- null = unread
    primary key (user_id, notification_id)
);

-- For the admin page's per-notification counts and recipient list.
create index if not exists notification_recipients_notification_id_idx on wf1.notification_recipients (notification_id);

alter table wf1.notifications enable row level security;
alter table wf1.notification_recipients enable row level security;

drop policy if exists "notifications readable by authenticated" on wf1.notifications;
drop policy if exists "notifications select recipient or admin" on wf1.notifications;
create policy "notifications select recipient or admin"
    on wf1.notifications for select
    to authenticated
    using (
        wf1.is_admin(auth.uid())
        or exists (
            select 1 from wf1.notification_recipients r
            where r.notification_id = notifications.id and r.user_id = auth.uid()
        )
    );

drop policy if exists "notifications insert admin" on wf1.notifications;
create policy "notifications insert admin"
    on wf1.notifications for insert
    to authenticated
    with check (wf1.is_admin(auth.uid()));

drop policy if exists "notifications update admin" on wf1.notifications;
create policy "notifications update admin"
    on wf1.notifications for update
    to authenticated
    using (wf1.is_admin(auth.uid()))
    with check (wf1.is_admin(auth.uid()));

drop policy if exists "notifications delete admin" on wf1.notifications;
create policy "notifications delete admin"
    on wf1.notifications for delete
    to authenticated
    using (wf1.is_admin(auth.uid()));

drop policy if exists "notification_recipients select own or admin" on wf1.notification_recipients;
create policy "notification_recipients select own or admin"
    on wf1.notification_recipients for select
    to authenticated
    using (auth.uid() = user_id or wf1.is_admin(auth.uid()));

-- Marking read is the only write a user makes here, and the column grant
-- after the schema-level grants below limits it to read_at. Rows are
-- created only by create_notification() and removed by the notification's cascade.
drop policy if exists "notification_recipients update own" on wf1.notification_recipients;
create policy "notification_recipients update own"
    on wf1.notification_recipients for update
    to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id and not wf1.is_banned(auth.uid()));

-- Posts a notification to p_user_ids, or to every current user when that's null,
-- in one transaction so a notification never exists without its recipients.
drop function if exists wf1.create_notification(text, text, text, uuid[]);

create or replace function wf1.create_notification(
    p_title     text,
    p_body      text,
    p_link      text default null,
    p_user_ids  uuid[] default null,
    p_link_text text default null
)
returns uuid
language plpgsql
security definer set search_path = wf1
as $$
declare
    v_id uuid;
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;
    if p_user_ids is not null and cardinality(p_user_ids) = 0 then
        raise exception 'Pick at least one recipient';
    end if;

    insert into wf1.notifications (title, body, link, link_text, created_by)
    values (p_title, p_body, nullif(p_link, ''), nullif(p_link_text, ''), auth.uid())
    returning id into v_id;

    insert into wf1.notification_recipients (notification_id, user_id)
    select v_id, u.id
    from auth.users u
    where p_user_ids is null or u.id = any(p_user_ids);

    return v_id;
end;
$$;

-- The caller's notifications with their read state, newest first; pass
-- p_unread_only => true for just the unread ones (the nav bar bell).
-- Plain invoker function: RLS already scopes notification_recipients to the caller.
drop function if exists wf1.get_notifications(boolean);

create or replace function wf1.get_notifications(p_unread_only boolean default false)
returns table(
    id         uuid,
    title      text,
    body       text,
    link       text,
    link_text  text,
    created_at timestamptz,
    is_read    boolean
)
language sql
stable set search_path = wf1
as $$
    select a.id, a.title, a.body, a.link, a.link_text, a.created_at, r.read_at is not null
    from wf1.notifications a
    join wf1.notification_recipients r on r.notification_id = a.id and r.user_id = auth.uid()
    where not (p_unread_only and r.read_at is not null)
    order by a.created_at desc
$$;

-- Admin page list: every notification with how many it went to and how many have
-- seen it.
drop function if exists wf1.get_admin_notifications();

create or replace function wf1.get_admin_notifications()
returns table(
    id              uuid,
    title           text,
    body            text,
    link            text,
    link_text       text,
    created_at      timestamptz,
    recipient_count bigint,
    read_count      bigint
)
language plpgsql
security definer stable set search_path = wf1
as $$
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    return query
    select a.id, a.title, a.body, a.link, a.link_text, a.created_at,
           count(r.user_id), count(r.read_at)
    from wf1.notifications a
    left join wf1.notification_recipients r on r.notification_id = a.id
    group by a.id
    order by a.created_at desc;
end;
$$;

-- Who a notification went to and when each of them saw it (null = not yet),
-- unseen first. Security definer so private profiles' names still show.
drop function if exists wf1.get_notification_recipients(uuid);

create or replace function wf1.get_notification_recipients(p_notification_id uuid)
returns table(
    user_id      uuid,
    display_name text,
    read_at      timestamptz
)
language plpgsql
security definer stable set search_path = wf1
as $$
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    return query
    select r.user_id, coalesce(p.display_name, u.email::text), r.read_at
    from wf1.notification_recipients r
    join auth.users u on u.id = r.user_id
    left join wf1.profiles p on p.user_id = r.user_id
    where r.notification_id = p_notification_id
    order by r.read_at nulls first, 2;
end;
$$;

-- =====================================================================
-- Race replays: the plugin's per-second telemetry for a race (see
-- docs/external-api.md, `replay`). Uploaded gzipped into `raw` as
-- 'pending'; the move-replays Edge Function (supabase/functions) copies it
-- to the public Cloudflare R2 bucket, sets storage_url, marks it 'stored'
-- and clears raw, so the database only holds a replay for a few seconds.
-- The site reads replays straight from R2 at storage_url.
-- =====================================================================

create table if not exists wf1.replays (
    race_id     uuid primary key references wf1.races(id) on delete cascade,
    raw         bytea,                       -- gzipped replay JSON while pending; null once stored
    status      text not null default 'pending' check (status in ('pending', 'stored')),
    storage_url text,                        -- public R2 URL once stored
    size_bytes  integer not null,            -- gzipped size
    attempts    integer not null default 0,  -- failed moves; the mover gives up after 5
    last_error  text,
    created_at  timestamptz not null default now(),
    stored_at   timestamptz
);
-- the mover's lookup: only the few rows still waiting
create index if not exists replays_pending_idx on wf1.replays (created_at) where status = 'pending';

-- Readable wherever its race is (the races policy applies inside the
-- subquery, so opted-out drivers' replays stay hidden). Only the service
-- role writes; raw is never readable through the API (column grants at the
-- end of this file).
alter table wf1.replays enable row level security;
drop policy if exists "replays select where race visible" on wf1.replays;
create policy "replays select where race visible" on wf1.replays
    for select using (exists (select 1 from wf1.races r where r.id = race_id));

-- R2 files to delete: a replay row going away (its race deleted, via the
-- cascade) queues its storage_url here, and the move-replays mover deletes
-- the R2 object and the row. Service role only (RLS on, no policies).
create table if not exists wf1.replay_deletions (
    storage_url text primary key,
    attempts    integer not null default 0,  -- failed deletes; the mover gives up after 5
    last_error  text,
    created_at  timestamptz not null default now()
);
alter table wf1.replay_deletions enable row level security;

create or replace function wf1.queue_replay_deletion()
returns trigger
language plpgsql
security definer set search_path = wf1
as $$
begin
    if old.storage_url is not null then
        insert into wf1.replay_deletions (storage_url) values (old.storage_url)
        on conflict do nothing;
    end if;
    return old;
end;
$$;
revoke execute on function wf1.queue_replay_deletion() from public, anon, authenticated;

drop trigger if exists replays_queue_r2_deletion on wf1.replays;
create trigger replays_queue_r2_deletion
    after delete on wf1.replays
    for each row execute function wf1.queue_replay_deletion();

-- pg_cron runs this every 10 seconds; it only calls the Edge Function when
-- something is waiting, so idle time costs no function invocations. Needs
-- the project URL in Vault once:
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function wf1.run_replay_mover()
returns void
language plpgsql
security definer set search_path = wf1
as $$
begin
    if exists (select 1 from wf1.replays where status = 'pending' and attempts < 5)
       or exists (select 1 from wf1.replay_deletions where attempts < 5) then
        perform net.http_post(
            url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
                   || '/functions/v1/move-replays',
            body := '{}'::jsonb,
            timeout_milliseconds := 30000
        );
    end if;
end;
$$;
revoke execute on function wf1.run_replay_mover() from public, anon, authenticated;

-- named, so re-running this file updates the job instead of adding another
select cron.schedule('move-replays', '10 seconds', 'select wf1.run_replay_mover()');

-- =====================================================================
-- Admin race editor (src/pages/AdminRaceEditPage.vue): read and change
-- every column of a race, its races_private row and its replay, for any
-- driver. Admin only; bypasses the owner-only RLS policies above.
-- =====================================================================

-- [{name, type, generated}] for wf1.<p_table>'s columns, in table order,
-- minus p_skip — so the editor can render a field per column.
create or replace function wf1.admin_columns(p_table text, p_skip text[] default '{}')
returns jsonb
language sql stable set search_path = wf1
as $$
    select jsonb_agg(jsonb_build_object(
               'name', a.attname,
               'type', format_type(a.atttypid, a.atttypmod),
               'generated', a.attgenerated <> ''
           ) order by a.attnum)
    from pg_attribute a
    where a.attrelid = format('wf1.%I', p_table)::regclass
      and a.attnum > 0 and not a.attisdropped
      and a.attname <> all (p_skip)
$$;

-- "col = n.col, ..." for the writable columns of wf1.<p_table> that
-- p_patch names, minus p_skip; null when it names none. Column names come
-- from the catalog, never from the patch, so the dynamic SQL is safe.
create or replace function wf1.admin_patch_set_list(p_table text, p_patch jsonb, p_skip text[])
returns text
language sql stable set search_path = wf1
as $$
    select string_agg(format('%I = n.%I', a.attname, a.attname), ', ')
    from pg_attribute a
    where a.attrelid = format('wf1.%I', p_table)::regclass
      and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
      and a.attname <> all (p_skip)
      and a.attname in (select jsonb_object_keys(p_patch))
$$;

revoke execute on function wf1.admin_columns(text, text[]) from public, anon, authenticated;
revoke execute on function wf1.admin_patch_set_list(text, jsonb, text[]) from public, anon, authenticated;

-- The race, its private row (all nulls when it has none yet) and its
-- replay row (null when none; never raw), plus each table's columns.
create or replace function wf1.admin_get_race(p_race_id uuid)
returns jsonb
language plpgsql
security definer stable set search_path = wf1
as $$
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;

    return (
        select jsonb_build_object(
            'race', to_jsonb(r),
            'private', coalesce(
                (select to_jsonb(p) from wf1.races_private p where p.race_id = r.id),
                to_jsonb(jsonb_populate_record(null::wf1.races_private, '{}'))
            ),
            'replay', (select to_jsonb(x) - 'raw' from wf1.replays x where x.race_id = r.id),
            'columns', jsonb_build_object(
                'races', wf1.admin_columns('races'),
                'races_private', wf1.admin_columns('races_private'),
                'replays', wf1.admin_columns('replays', array['raw'])
            )
        )
        from wf1.races r
        where r.id = p_race_id
    );
end;
$$;

-- Applies only the columns each patch names (null patch = leave that table
-- alone). p_replay_raw (base64 gzipped replay JSON) replaces the replay
-- file: the row goes back to 'pending' and the move-replays mover uploads
-- it over the old R2 object. Primary keys and generated columns can't change.
create or replace function wf1.admin_update_race(
    p_race_id    uuid,
    p_race       jsonb default null,
    p_private    jsonb default null,
    p_replay     jsonb default null,
    p_replay_raw text  default null
)
returns void
language plpgsql
security definer set search_path = wf1
as $$
declare
    v_set text;
    v_raw bytea;
begin
    if not wf1.is_admin(auth.uid()) then
        raise exception 'Unauthorized: admin access required';
    end if;
    if not exists (select 1 from wf1.races where id = p_race_id) then
        raise exception 'Race not found';
    end if;

    v_set := wf1.admin_patch_set_list('races', p_race, array['id']);
    if v_set is not null then
        execute format('update wf1.races t set %s from jsonb_populate_record(null::wf1.races, $1) n where t.id = $2', v_set)
            using p_race, p_race_id;
        -- races_private.user_id is denormalized from races.user_id
        update wf1.races_private p set user_id = r.user_id
        from wf1.races r
        where r.id = p.race_id and p.race_id = p_race_id;
    end if;

    v_set := wf1.admin_patch_set_list('races_private', p_private, array['race_id']);
    if v_set is not null then
        insert into wf1.races_private (race_id, user_id)
        select id, user_id from wf1.races where id = p_race_id
        on conflict (race_id) do nothing;
        execute format('update wf1.races_private t set %s from jsonb_populate_record(null::wf1.races_private, $1) n where t.race_id = $2', v_set)
            using p_private, p_race_id;
    end if;

    v_set := wf1.admin_patch_set_list('replays', p_replay, array['race_id', 'raw']);
    if v_set is not null then
        execute format('update wf1.replays t set %s from jsonb_populate_record(null::wf1.replays, $1) n where t.race_id = $2', v_set)
            using p_replay, p_race_id;
    end if;

    -- After the row patch, so a new file always ends up pending.
    if p_replay_raw is not null then
        v_raw := decode(p_replay_raw, 'base64');
        if length(v_raw) < 18 or substring(v_raw from 1 for 2) <> '\x1f8b'::bytea then
            raise exception 'replay must be gzip data';
        end if;
        if length(v_raw) > 2 * 1024 * 1024 then
            raise exception 'replay must be at most 2 MB gzipped';
        end if;
        insert into wf1.replays (race_id, raw, size_bytes)
        values (p_race_id, v_raw, length(v_raw))
        on conflict (race_id) do update
            set raw = excluded.raw, size_bytes = excluded.size_bytes, status = 'pending',
                attempts = 0, last_error = null, stored_at = null;
    end if;
end;
$$;

-- =====================================================================
-- Schema-level grants: `public` gets these from Supabase's project
-- defaults, but `wf1` is a custom schema and needs them explicitly. RLS
-- policies (above) still govern row-level access on top of this — these
-- grants only make the schema/tables reachable at all.
-- =====================================================================

grant usage on schema wf1 to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema wf1 to anon, authenticated;
alter default privileges in schema wf1
    grant select, insert, update, delete on tables to anon, authenticated;

-- Column-level narrowing, after the blanket grant above (which would
-- otherwise re-grant it on every run): a user may change their own
-- profile's name and visibility, never its user_id or created_at.
revoke update on wf1.profiles from anon, authenticated;
grant update (display_name, is_public) on wf1.profiles to authenticated;

-- Likewise a recipient may only stamp read_at on their own notification rows.
revoke update on wf1.notification_recipients from anon, authenticated;
grant update (read_at) on wf1.notification_recipients to authenticated;

-- Replays: anyone may see that a visible race has one and where it lives,
-- never the raw upload, and nobody but the service role (the mover) writes.
revoke all on wf1.replays from anon, authenticated;
grant select (race_id, status, storage_url, size_bytes, created_at, stored_at) on wf1.replays to anon, authenticated;
grant select, update on wf1.replays to service_role;
revoke all on wf1.replay_deletions from anon, authenticated;
grant select, update, delete on wf1.replay_deletions to service_role;
