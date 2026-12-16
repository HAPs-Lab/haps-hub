-- =============================================================================
-- 20261216200000_people_app.sql
-- Affects: people (and hub, whose admin role it protects).
--
-- Database support for the first version of the People app:
--   * The admin can no longer lock themself out by mistake: while a person is
--     the Hub admin, their record cannot be marked as left (active = false) and
--     their login cannot be unlinked or moved. Hand over the admin role first.
--   * admin_logins(): the admin can see which logins exist, when each last signed
--     in and which person each is linked to, so the People app can link them.
--
-- No new tables, so no new table grants. The new function revokes execute from
-- public and anon and grants it to signed-in users; it refuses everyone but the
-- admin.
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. People guard: same rules as before, plus the admin's own record is protected.
-- -----------------------------------------------------------------------------

create or replace function private.guard_people()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  admin_person uuid := (select person_id from public.hub_admin);
begin
  -- Nobody (the admin included) can mark the current admin as left or take away
  -- their login: either would remove the admin role with no way back from the apps.
  if private.is_api_call() and tg_op = 'UPDATE' and old.id = admin_person
     and (not new.active or new.user_id is distinct from old.user_id) then
    raise exception 'The Hub admin cannot be marked as left or lose their login. Hand over the admin role first.'
      using errcode = '42501';
  end if;

  if not private.is_api_call() or private.is_admin() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'INSERT' and new.user_id is not null then
    raise exception 'Only the admin can link a person to a login.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    raise exception 'Only the admin can link a person to a login.' using errcode = '42501';
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.id = admin_person then
    raise exception 'Only the admin can change the admin''s own record.' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Logins, for the admin only.
-- -----------------------------------------------------------------------------

create function public.admin_logins()
returns table (
  user_id         uuid,
  email           text,
  created_at      timestamptz,
  last_sign_in_at timestamptz,
  person_id       uuid,
  person_name     text
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not private.is_admin() then
    raise exception 'Only the admin can list logins.' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at, p.id, p.full_name
    from auth.users u
    left join public.people p on p.user_id = u.id
    order by lower(u.email::text);
end;
$$;

comment on function public.admin_logins() is
  'Admin only: every login (email, created, last sign-in) and the person it is linked to. Used by the People app.';

revoke all on function public.admin_logins() from public, anon;
grant execute on function public.admin_logins() to authenticated;
