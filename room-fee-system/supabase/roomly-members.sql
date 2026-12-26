-- Roomly members in Supabase Table Editor → public → roomly_members.
-- Run in the Roomly project's SQL Editor. No browser key or secret is needed.
begin;

do $role$
begin
  create type public.roomly_member_role as enum (
    'requester', 'internal', 'external', 'admin', 'finance', 'executive'
  );
exception when duplicate_object then null;
end
$role$;

create table if not exists public.roomly_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  login_email text not null,
  display_name text,
  name_prefix text,
  first_name text,
  last_name text,
  contact_position text,
  affiliation text,
  contact_phone text,
  contact_email text,
  requester_type text check (requester_type in ('internal','external')),
  role public.roomly_member_role not null default 'requester',
  registered_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.roomly_members enable row level security;
revoke all on table public.roomly_members from public, anon, authenticated;

create or replace function public.roomly_upsert_member(account auth.users)
returns void
language plpgsql
security definer
set search_path = ''
as $member$
declare
  profile jsonb := account.raw_user_meta_data -> 'roomly_profile';
  saved_type text := coalesce(profile ->> 'requesterType', account.raw_user_meta_data ->> 'requester_type');
  saved_role text := account.raw_app_meta_data ->> 'roomly_role';
begin
  if account.email is null
    or not (
      coalesce(account.raw_user_meta_data @> '{"roomly_signup":true}', false)
      or coalesce(saved_role in ('admin','finance','executive','internal','external','requester'), false)
    ) then
    return;
  end if;

  insert into public.roomly_members (
    user_id, login_email, display_name, name_prefix, first_name, last_name,
    contact_position, affiliation, contact_phone, contact_email,
    requester_type, role, registered_at
  )
  values (
    account.id, lower(account.email),
    left(coalesce(profile ->> 'fullName', account.raw_user_meta_data ->> 'display_name'),120),
    left(profile ->> 'namePrefix',30),
    left(profile ->> 'firstName',50),
    left(profile ->> 'lastName',50),
    left(profile ->> 'position',120),
    left(profile ->> 'affiliation',180),
    left(profile ->> 'phone',40),
    left(profile ->> 'email',254),
    case when saved_type in ('internal','external') then saved_type end,
    case when saved_role in ('admin','finance','executive','internal','external','requester')
      then saved_role::public.roomly_member_role else 'requester'::public.roomly_member_role end,
    account.created_at
  )
  on conflict (user_id) do update set
    login_email = excluded.login_email,
    display_name = excluded.display_name,
    name_prefix = excluded.name_prefix,
    first_name = excluded.first_name,
    last_name = excluded.last_name,
    contact_position = excluded.contact_position,
    affiliation = excluded.affiliation,
    contact_phone = excluded.contact_phone,
    contact_email = excluded.contact_email,
    requester_type = excluded.requester_type,
    updated_at = now();
end
$member$;

create or replace function public.roomly_auth_to_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $member$
begin
  perform public.roomly_upsert_member(new);
  return new;
end
$member$;

create or replace function public.roomly_member_to_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $member$
begin
  if new.role is distinct from old.role then
    update auth.users as account
    set raw_app_meta_data = coalesce(account.raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('roomly_role', new.role::text)
    where account.id = old.user_id;
  end if;
  new.updated_at := now();
  return new;
end
$member$;

revoke all on function public.roomly_upsert_member(auth.users) from public, anon, authenticated;
revoke all on function public.roomly_auth_to_member() from public, anon, authenticated;
revoke all on function public.roomly_member_to_auth() from public, anon, authenticated;

drop trigger if exists roomly_auth_to_public_member on auth.users;
create trigger roomly_auth_to_public_member
after insert or update of raw_user_meta_data, email on auth.users
for each row execute function public.roomly_auth_to_member();

drop trigger if exists roomly_update_auth_role on public.roomly_members;
create trigger roomly_update_auth_role
before update of role on public.roomly_members
for each row execute function public.roomly_member_to_auth();

do $backfill$
declare
  account auth.users;
begin
  for account in
    select u.* from auth.users as u
    where u.raw_user_meta_data @> '{"roomly_signup":true}'
       or u.raw_app_meta_data ->> 'roomly_role' in ('admin','finance','executive','internal','external','requester')
  loop
    perform public.roomly_upsert_member(account);
  end loop;
end
$backfill$;

commit;

-- Optional: give a single verified account the admin role.
-- Replace the address with its actual sign-in email, then run these lines separately.
-- update public.roomly_members as m
-- set role = 'admin'
-- from auth.users as u
-- where u.id = m.user_id
--   and u.email_confirmed_at is not null
--   and m.login_email = 'person@example.com'
-- returning m.login_email, m.role;
