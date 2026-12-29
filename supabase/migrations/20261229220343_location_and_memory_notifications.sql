-- A photo creates one durable notification for the paired partner.
alter table public.couple_notifications drop constraint couple_notifications_kind_check;
alter table public.couple_notifications add constraint couple_notifications_kind_check
  check (kind in ('miss','activity','memory'));
alter table public.couple_notifications add column memory_id uuid references public.memories(id) on delete set null;
alter table public.couple_notifications add column memory_delivery_attempted_at timestamptz;
create unique index couple_notifications_memory_recipient_unique
  on public.couple_notifications(memory_id,recipient_id) where memory_id is not null;

create schema if not exists ask_kokusu_private;
revoke all on schema ask_kokusu_private from public, anon, authenticated;
create or replace function ask_kokusu_private.notify_memory_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sender uuid := auth.uid();
        sender_name text;
begin
  if new.photo_path is null or sender is null then return new; end if;
  if not exists(select 1 from public.couple_members where user_id=sender and couple_id=new.couple_id) then return new; end if;
  select left(nullif(trim(username),''),60) into sender_name from public.profiles where user_id=sender;
  insert into public.couple_notifications(couple_id,sender_id,recipient_id,kind,title,body,memory_id)
    select new.couple_id,sender,m.user_id,'memory','Özel Date 💜',
           coalesce(sender_name,'Sevgilin')||' yeni bir anı fotoğrafı ekledi.',new.id
    from public.couple_members m where m.couple_id=new.couple_id and m.user_id<>sender
    on conflict (memory_id,recipient_id) where memory_id is not null do nothing;
  return new;
end;
$$;
revoke all on function ask_kokusu_private.notify_memory_photo() from public, anon, authenticated;
create trigger memory_photo_notification after insert on public.memories
  for each row execute function ask_kokusu_private.notify_memory_photo();

-- Only server-mediated, user-initiated Android location sessions. No location history.
create table public.android_location_sessions (
  token_hash text primary key check(token_hash ~ '^[0-9a-f]{64}$'),
  couple_id uuid not null,
  user_id uuid not null,
  share_id uuid not null unique,
  expires_at timestamptz not null default now()+interval '24 hours',
  unique(couple_id,user_id),
  foreign key(couple_id,user_id) references public.couple_members(couple_id,user_id) on delete cascade
);
alter table public.android_location_sessions enable row level security;
revoke all on public.android_location_sessions from public,anon,authenticated;
grant select,insert,update,delete on public.android_location_sessions to service_role;
create index android_location_session_expiry on public.android_location_sessions(expires_at);

create function public.start_android_location(p_user uuid,p_couple uuid,p_share uuid,p_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.couple_members where user_id=p_user and couple_id=p_couple for update;
  if not found then return false; end if;
  delete from public.android_location_sessions where user_id=p_user and couple_id=p_couple;
  delete from public.couple_locations where user_id=p_user and couple_id=p_couple;
  insert into public.android_location_sessions(token_hash,user_id,couple_id,share_id)
    values(p_hash,p_user,p_couple,p_share);
  return true;
end;
$$;
create function public.update_android_location(p_hash text,p_lat double precision,p_lon double precision,p_accuracy double precision)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare s public.android_location_sessions%rowtype;
begin
  select * into s from public.android_location_sessions where token_hash=p_hash for update;
  if not found or s.expires_at<=now() then return false; end if;
  insert into public.couple_locations as loc(couple_id,user_id,share_id,latitude,longitude,accuracy)
    values(s.couple_id,s.user_id,s.share_id,p_lat,p_lon,p_accuracy)
    on conflict(couple_id,user_id) do update set latitude=excluded.latitude,longitude=excluded.longitude,accuracy=excluded.accuracy
    where loc.share_id=excluded.share_id;
  if not found then
    delete from public.android_location_sessions where token_hash=p_hash;
    return false;
  end if;
  return true;
end;
$$;
create function public.stop_android_location(p_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare s public.android_location_sessions%rowtype;
begin
  select * into s from public.android_location_sessions where token_hash=p_hash for update;
  if not found then return false; end if;
  delete from public.couple_locations where couple_id=s.couple_id and user_id=s.user_id and share_id=s.share_id;
  delete from public.android_location_sessions where token_hash=p_hash;
  return true;
end;
$$;
revoke all on function public.start_android_location(uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.update_android_location(text,double precision,double precision,double precision) from public,anon,authenticated;
revoke all on function public.stop_android_location(text) from public,anon,authenticated;
grant execute on function public.start_android_location(uuid,uuid,uuid,text) to service_role;
grant execute on function public.update_android_location(text,double precision,double precision,double precision) to service_role;
grant execute on function public.stop_android_location(text) to service_role;
grant select,insert,update,delete on public.couple_locations to service_role;
select cron.schedule('ask-kokusu-expire-native-location','* * * * *',
  $command$delete from public.android_location_sessions where expires_at<=now();$command$);
