-- =============================================================================
-- 20261223200000_sites_app.sql
-- Affects: sites (first version), people (Sites contributors may add site
-- contacts), hub (Review page shows the new records).
--
--   1. sites: every sampling site, in one table, kept apart by project. The site
--      code (GAPS_AF04) is built by the database from the project, region and number.
--   2. site_contacts: which people look after a site, and since when. There is one
--      kind of contact, so there is no role column.
--   3. Contributors in Sites may add people of the kind "Site contact", pending like
--      everything contributors add.
--   4. The code of a project cannot change once it has sites, because site codes
--      (and later sample codes) start with it.
--
-- No sites are added here: they are imported or typed in the app.
-- New tables get no privileges by default, so section 5 grants them.
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

create table public.sites (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id),
  region       text,
  number       integer check (number between 1 and 9999),
  short_code   text not null check (short_code ~ '^[A-Z0-9][A-Z0-9-]*$'),
  site_code    text not null unique,
  code_gmp     text unique check (btrim(code_gmp) <> ''),
  name         text not null check (btrim(name) <> ''),
  name_gmp     text,
  country      text not null check (btrim(country) <> ''),
  iso2         text check (iso2 ~ '^[A-Z]{2}$'),
  iso3         text check (iso3 ~ '^[A-Z]{3}$'),
  latitude     double precision check (latitude between -90 and 90),
  longitude    double precision check (longitude between -180 and 180),
  altitude_m   double precision check (altitude_m between -500 and 9000),
  site_type    text,
  status       text not null default 'active',
  time_zone    text,
  notes        text,
  needs_review boolean not null default false,
  created_at   timestamptz not null default now(),
  created_by   uuid references public.people (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.people (id),
  constraint sites_position_check check ((latitude is null) = (longitude is null))
);
create index sites_project_idx on public.sites (project_id);

comment on table public.sites is 'Sampling sites of every network and project, kept apart by project. Contributors'' changes are marked as pending. Owner app: sites.';
comment on column public.sites.id is 'Internal key; other apps link to it, so codes can be corrected.';
comment on column public.sites.project_id is 'Network or project the site belongs to.';
comment on column public.sites.region is 'Vocabulary list region of the project (AF, AS, EE, GR, WE for GAPS); empty for projects without regions.';
comment on column public.sites.number is 'Number of the site within its region; empty for projects that use their own codes.';
comment on column public.sites.short_code is 'Code within the project (AF04). Built from region and number when both are given; typed otherwise.';
comment on column public.sites.site_code is 'Main code, ECCC style: project code, underscore, short code (GAPS_AF04). Always built by the database.';
comment on column public.sites.code_gmp is 'Code in the Global Monitoring Plan data; second identifier.';
comment on column public.sites.name is 'Name of the site.';
comment on column public.sites.name_gmp is 'Name in the Global Monitoring Plan data, when it has one.';
comment on column public.sites.country is 'Country or territory, in English.';
comment on column public.sites.iso2 is 'Two-letter ISO 3166 code of the country.';
comment on column public.sites.iso3 is 'Three-letter ISO 3166 code of the country.';
comment on column public.sites.latitude is 'Decimal degrees, north positive (WGS 84).';
comment on column public.sites.longitude is 'Decimal degrees, east positive (WGS 84).';
comment on column public.sites.altitude_m is 'Metres above sea level.';
comment on column public.sites.site_type is 'Vocabulary list site_type of the project (BG, RU, UR, AG, PO for GAPS).';
comment on column public.sites.status is 'Vocabulary list site_status (active, inactive, paused).';
comment on column public.sites.time_zone is 'IANA time zone (Africa/Johannesburg); deployment times are local to it.';
comment on column public.sites.notes is 'Free notes.';
comment on column public.sites.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.sites.created_at is 'Set by the database.';
comment on column public.sites.created_by is 'Set by the database.';
comment on column public.sites.updated_at is 'Set by the database.';
comment on column public.sites.updated_by is 'Set by the database.';

create table public.site_contacts (
  id           uuid primary key default gen_random_uuid(),
  site_id      uuid not null references public.sites (id) on delete cascade,
  person_id    uuid not null references public.people (id),
  started_on   date,
  ended_on     date,
  notes        text,
  needs_review boolean not null default false,
  created_at   timestamptz not null default now(),
  created_by   uuid references public.people (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.people (id),
  constraint site_contacts_dates_check check (ended_on >= started_on)
);
-- The same person can come back later, but is a current contact only once.
create unique index site_contacts_current_key on public.site_contacts (site_id, person_id) where ended_on is null;
create index site_contacts_person_idx on public.site_contacts (person_id);

comment on table public.site_contacts is 'People who look after a site, now or in the past. Contributors'' changes are marked as pending. Owner app: sites.';
comment on column public.site_contacts.id is 'Internal key.';
comment on column public.site_contacts.site_id is 'The site.';
comment on column public.site_contacts.person_id is 'The person; name, phone and email are on their record in people.';
comment on column public.site_contacts.started_on is 'First day as contact, when known.';
comment on column public.site_contacts.ended_on is 'Last day as contact; empty while they still are.';
comment on column public.site_contacts.notes is 'Free notes.';
comment on column public.site_contacts.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.site_contacts.created_at is 'Set by the database.';
comment on column public.site_contacts.created_by is 'Set by the database.';
comment on column public.site_contacts.updated_at is 'Set by the database.';
comment on column public.site_contacts.updated_by is 'Set by the database.';

-- -----------------------------------------------------------------------------
-- 2. Rules of this app
-- -----------------------------------------------------------------------------

-- Builds the codes, and refuses time zones the database does not know: later apps
-- use them to work with local times.
create function private.prepare_site()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.region is not null and new.number is not null then
    new.short_code := new.region || lpad(new.number::text, greatest(2, length(new.number::text)), '0');
  end if;
  new.site_code := (select p.code from public.projects p where p.id = new.project_id) || '_' || new.short_code;

  if new.time_zone is not null and (tg_op = 'INSERT' or new.time_zone is distinct from old.time_zone) then
    if new.time_zone !~ '^(UTC|[A-Za-z_]+(/[A-Za-z0-9_+-]+)+)$' then
      raise exception 'Unknown time zone "%".', new.time_zone using errcode = '22023';
    end if;
    begin
      perform now() at time zone new.time_zone;
    exception when invalid_parameter_value then
      raise exception 'Unknown time zone "%".', new.time_zone using errcode = '22023';
    end;
  end if;
  return new;
end;
$$;
revoke all on function private.prepare_site() from public, anon;

create function private.guard_project_code()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.code is distinct from old.code
     and exists (select 1 from public.sites s where s.project_id = old.id) then
    raise exception 'The code of a project cannot change once it has sites, because their codes start with it.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_project_code() from public, anon;

create trigger b_guard_project_code before update on public.projects
  for each row execute function private.guard_project_code();

-- -----------------------------------------------------------------------------
-- 3. Standard triggers (run in alphabetical order)
-- -----------------------------------------------------------------------------

create trigger a_standard_columns before insert or update on public.sites
  for each row execute function private.set_standard_columns();
create trigger b_check_vocab before insert or update on public.sites
  for each row execute function private.check_vocab(
    'region:region:project_id', 'site_type:site_type:project_id', 'status:site_status');
create trigger b_prepare_site before insert or update on public.sites
  for each row execute function private.prepare_site();
create trigger c_guard_review before insert or update on public.sites
  for each row execute function private.guard_review('sites');
create trigger z_audit after insert or update or delete on public.sites
  for each row execute function private.audit_change('sites');

create trigger a_standard_columns before insert or update on public.site_contacts
  for each row execute function private.set_standard_columns();
create trigger c_guard_review before insert or update on public.site_contacts
  for each row execute function private.guard_review('sites');
create trigger z_audit after insert or update or delete on public.site_contacts
  for each row execute function private.audit_change('sites');

-- -----------------------------------------------------------------------------
-- 4. Row-level security: members read, Sites contributors add and edit, the admin
--    deletes (editors deny pending entries instead).
-- -----------------------------------------------------------------------------

alter table public.sites         enable row level security;
alter table public.site_contacts enable row level security;

create policy sites_select on public.sites for select to authenticated
  using ((select private.is_member()));
create policy sites_insert on public.sites for insert to authenticated
  with check ((select private.has_app_role('sites', 'contributor')));
create policy sites_update on public.sites for update to authenticated
  using ((select private.has_app_role('sites', 'contributor')))
  with check ((select private.has_app_role('sites', 'contributor')));
create policy sites_delete on public.sites for delete to authenticated
  using ((select private.is_admin()));

create policy site_contacts_select on public.site_contacts for select to authenticated
  using ((select private.is_member()));
create policy site_contacts_insert on public.site_contacts for insert to authenticated
  with check ((select private.has_app_role('sites', 'contributor')));
create policy site_contacts_update on public.site_contacts for update to authenticated
  using ((select private.has_app_role('sites', 'contributor')))
  with check ((select private.has_app_role('sites', 'contributor')));
create policy site_contacts_delete on public.site_contacts for delete to authenticated
  using ((select private.is_admin()));

-- A new site often comes with a new contact. Who may change people afterwards stays
-- the same: People contributors and editors.
alter policy people_insert on public.people
  with check (
    (select private.has_app_role('people', 'contributor'))
    or (kind = 'site_contact' and (select private.has_app_role('sites', 'contributor')))
  );

-- -----------------------------------------------------------------------------
-- 5. Grants
-- -----------------------------------------------------------------------------

revoke all on public.sites, public.site_contacts from anon, authenticated;
grant select, insert, update, delete on public.sites, public.site_contacts to authenticated;
