
alter table public.pet_state add column if not exists sleeping boolean not null default false, add column if not exists outfit text not null default 'Lavanta';
alter table public.activity_interests add column if not exists activity_key text, add column if not exists activity_date text, add column if not exists category text;
create unique index activity_interest_once_idx on public.activity_interests(couple_id,interested_by,activity_key) where activity_key is not null;
grant select,insert on public.activity_interests to service_role;
create or replace function public.record_activity_interest(p_sender uuid,p_activity_key text,p_name text,p_url text,p_date text,p_category text,p_display_name text)
returns table(accepted boolean, partner_id uuid, notification_id uuid)
language plpgsql security invoker set search_path='' as $$
declare v_couple uuid; v_partner uuid; v_interest uuid; v_notification uuid;
begin
  if length(coalesce(p_activity_key,''))=0 or length(trim(coalesce(p_name,'')))=0 then raise exception 'Etkinlik gerekli'; end if;
  select cm.couple_id into v_couple from public.couple_members cm where cm.user_id=p_sender;
  if v_couple is null then raise exception 'Ortak hesap yok'; end if;
  select cm.user_id into v_partner from public.couple_members cm where cm.couple_id=v_couple and cm.user_id<>p_sender order by cm.joined_at limit 1;
  insert into public.activity_interests(couple_id,interested_by,activity_key,activity_name,activity_url,activity_date,category)
  values(v_couple,p_sender,left(p_activity_key,256),left(p_name,180),left(p_url,1000),left(p_date,120),left(p_category,40))
  on conflict(couple_id,interested_by,activity_key) where activity_key is not null do nothing returning id into v_interest;
  if v_interest is null then return query select false,v_partner,null::uuid; return; end if;
  if v_partner is not null then
    insert into public.couple_notifications(couple_id,sender_id,recipient_id,kind,title,body)
    values(v_couple,p_sender,v_partner,'activity','Birlikte gidelim! 💜',coalesce(nullif(left(trim(p_display_name),60),''),'Sevgilin')||' '||left(p_name,180)||' etkinliğine seninle gitmek istiyor.')
    returning id into v_notification;
  end if;
  return query select true,v_partner,v_notification;
end;
$$;
revoke execute on function public.record_activity_interest(uuid,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.record_activity_interest(uuid,text,text,text,text,text,text) to service_role;
-- Keep direct client access read-only: the server creates interest and notification atomically.
revoke insert on public.activity_interests from authenticated;
create table public.couple_plans (
 id uuid primary key default gen_random_uuid(),
 couple_id uuid not null references public.couples(id) on delete cascade,
 created_by uuid not null references auth.users(id) on delete cascade default auth.uid(),
 kind text not null check(kind in ('todo','special_date','question')),
 title text not null check(char_length(title) between 1 and 300),
 due_date date,
 done boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.couple_plans enable row level security;
revoke all on public.couple_plans from public,anon,authenticated;
grant select,insert,delete on public.couple_plans to authenticated;
grant update(done) on public.couple_plans to authenticated;
create policy plans_read on public.couple_plans for select to authenticated using(public.is_couple_member(couple_id));
create policy plans_insert on public.couple_plans for insert to authenticated with check(public.is_couple_member(couple_id) and created_by=(select auth.uid()));
create policy plans_toggle on public.couple_plans for update to authenticated using(public.is_couple_member(couple_id)) with check(public.is_couple_member(couple_id));
create policy plans_delete on public.couple_plans for delete to authenticated using(public.is_couple_member(couple_id));
create index couple_plans_lookup_idx on public.couple_plans(couple_id,created_at desc);
alter publication supabase_realtime add table public.couple_plans;
create table public.event_catalog_cache (
  cache_key text primary key,
  events jsonb not null default '[]'::jsonb,
  refreshed_at timestamptz not null default now()
);
alter table public.event_catalog_cache enable row level security;
revoke all on public.event_catalog_cache from public,anon,authenticated;
grant select,insert,update on public.event_catalog_cache to service_role;
create or replace function public.feed_tosi(p_couple uuid) returns public.pet_state
language plpgsql security invoker set search_path='' as $$
declare result public.pet_state;
begin
  if not public.is_couple_member(p_couple) then raise exception 'Ortak hesap bulunamadı'; end if;
  insert into public.pet_state(couple_id,pet_name,hunger_level,happiness,last_fed_at,updated_at)
  values(p_couple,'Tosi',0,100,now(),now())
  on conflict(couple_id) do update set hunger_level=0,happiness=100,last_fed_at=now(),updated_at=now()
  returning * into result;
  return result;
end;
$$;
revoke execute on function public.feed_tosi(uuid) from public,anon;
grant execute on function public.feed_tosi(uuid) to authenticated;

