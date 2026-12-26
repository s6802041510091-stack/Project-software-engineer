-- Run after roomly-members.sql. Only verified Roomly admins may look up a booking contact.
begin;

create or replace function public.roomly_booking_contact(
  owner_id uuid default null,
  account_email text default null
)
returns table (
  user_id uuid, login_email text, full_name text, position text,
  affiliation text, phone text, email text, requester_type text
)
language plpgsql
stable
security definer
set search_path = ''
as $contact$
declare
  actor uuid := auth.uid();
  exact_email text := nullif(lower(btrim(account_email)), '');
begin
  if actor is null or not exists (
    select 1 from public.roomly_members as staff where staff.user_id = actor and staff.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Roomly administrator required';
  end if;

  if (owner_id is null) = (exact_email is null) then
    raise exception using errcode = '22023', message = 'Specify one booking owner';
  end if;

  return query
  select
    m.user_id, m.login_email, m.display_name, m.contact_position,
    m.affiliation, m.contact_phone, coalesce(nullif(m.contact_email,''),m.login_email), m.requester_type
  from public.roomly_members as m
  join auth.users as u on u.id = m.user_id
  where u.email_confirmed_at is not null
    and ((owner_id is not null and m.user_id = owner_id)
      or (exact_email is not null and m.login_email = exact_email))
  limit 2;
end;
$contact$;

revoke all on function public.roomly_booking_contact(uuid,text) from public, anon, authenticated;
grant execute on function public.roomly_booking_contact(uuid,text) to authenticated;

commit;
