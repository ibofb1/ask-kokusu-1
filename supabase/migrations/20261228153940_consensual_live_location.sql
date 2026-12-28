create extension if not exists pg_cron with schema pg_catalog;

create table public.couple_locations (
  couple_id uuid not null,
  user_id uuid not null default auth.uid(),
  share_id uuid not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy double precision not null check (accuracy between 0 and 10000000),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 seconds'),
  primary key (couple_id, user_id),
  foreign key (couple_id, user_id) references public.couple_members (couple_id, user_id) on delete cascade
);
create index couple_locations_expiry_idx on public.couple_locations (expires_at);
alter table public.couple_locations enable row level security;
revoke all on public.couple_locations from public, anon, authenticated;
grant select, insert, update, delete on public.couple_locations to authenticated;
create policy location_read on public.couple_locations for select to authenticated
  using (public.is_couple_member(couple_id) and (user_id = (select auth.uid()) or expires_at > now()));
create policy location_insert on public.couple_locations for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_couple_member(couple_id));
create policy location_update on public.couple_locations for update to authenticated
  using (user_id = (select auth.uid()) and public.is_couple_member(couple_id))
  with check (user_id = (select auth.uid()) and public.is_couple_member(couple_id));
create policy location_delete on public.couple_locations for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_couple_member(couple_id));
create function public.set_location_expiry() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := statement_timestamp();
  new.expires_at := new.updated_at + interval '90 seconds';
  return new;
end;
$$;
revoke all on function public.set_location_expiry() from public, anon, authenticated;
create trigger live_location_expiry before insert or update on public.couple_locations
  for each row execute function public.set_location_expiry();

select cron.schedule('ask-kokusu-expire-locations','* * * * *',
  $command$delete from public.couple_locations where expires_at <= now();$command$);
