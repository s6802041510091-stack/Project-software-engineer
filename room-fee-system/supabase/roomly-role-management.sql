-- Run after roomly-members.sql in the Roomly project's Supabase SQL Editor.
begin;

-- The members table is private. These functions grant only the actions shown in Roomly.
create or replace function public.roomly_search_members(
  search_text text default '',
  page_offset integer default 0
)
returns table (user_id uuid, display_name text, login_email text, role text)
language plpgsql
stable
security definer
set search_path = ''
as $search$
declare
  actor uuid := auth.uid();
  needle text := lower(left(btrim(coalesce(search_text, '')), 120));
begin
  if actor is null or not exists (
    select 1 from public.roomly_members as m where m.user_id = actor and m.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Roomly administrator required';
  end if;

  return query
  select m.user_id, coalesce(nullif(m.display_name, ''), m.login_email), m.login_email, m.role::text
  from public.roomly_members as m
  where m.user_id <> actor
    and (needle = '' or strpos(lower(concat_ws(' ',m.display_name,m.first_name,m.last_name,m.login_email)), needle) > 0)
  order by lower(coalesce(nullif(m.display_name, ''),m.login_email)), m.user_id
  limit 26 offset greatest(0,coalesce(page_offset,0));
end;
$search$;

create or replace function public.roomly_save_member_role(
  target_user_id uuid,
  expected_role text,
  new_role text
)
returns text
language plpgsql
security definer
set search_path = ''
as $save$
declare
  actor uuid := auth.uid();
  actor_role public.roomly_member_role;
  saved text;
begin
  select m.role into actor_role from public.roomly_members as m
  where m.user_id = actor for share;

  if actor_role is distinct from 'admin'::public.roomly_member_role then
    raise exception using errcode = '42501', message = 'Roomly administrator required';
  end if;
  if target_user_id is null or target_user_id = actor then
    raise exception using errcode = '22023', message = 'Choose another member';
  end if;
  if new_role is null or new_role not in ('requester','internal','external','admin','finance','executive') then
    raise exception using errcode = '22023', message = 'Invalid Roomly role';
  end if;

  -- The table trigger synchronizes the saved role into protected Supabase Auth app metadata.
  update public.roomly_members as m
  set role = new_role::public.roomly_member_role
  where m.user_id = target_user_id and m.role::text = expected_role
  returning m.role::text into saved;

  if not found then
    raise exception using errcode = '40001', message = 'Member role changed; reload and try again';
  end if;
  return saved;
end;
$save$;

revoke all on function public.roomly_search_members(text,integer) from public, anon, authenticated;
revoke all on function public.roomly_save_member_role(uuid,text,text) from public, anon, authenticated;
grant execute on function public.roomly_search_members(text,integer) to authenticated;
grant execute on function public.roomly_save_member_role(uuid,text,text) to authenticated;

commit;
