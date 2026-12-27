
-- Add a server-controlled cooldown and private notification history without modifying existing data.
create table public.miss_cooldowns (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_sent_at timestamptz not null
);
create table public.couple_notifications (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('miss','activity')),
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender_id <> recipient_id)
);
create index couple_notifications_recipient_time_idx on public.couple_notifications(recipient_id,created_at desc);
alter table public.miss_cooldowns enable row level security;
alter table public.couple_notifications enable row level security;
revoke all on public.miss_cooldowns, public.couple_notifications from public, anon, authenticated;
grant select on public.miss_cooldowns, public.couple_notifications to authenticated;
grant update(read_at) on public.couple_notifications to authenticated;
grant select,insert,update on public.miss_cooldowns to service_role;
grant select,insert on public.couple_notifications to service_role;
grant select on public.couple_members,public.profiles,public.push_subscriptions to service_role;
create policy miss_cooldown_own_read on public.miss_cooldowns for select to authenticated using ((select auth.uid()) = user_id);
create policy notifications_recipient_read on public.couple_notifications for select to authenticated using ((select auth.uid()) = recipient_id and public.is_couple_member(couple_id));
create policy notifications_recipient_mark_read on public.couple_notifications for update to authenticated using ((select auth.uid()) = recipient_id and public.is_couple_member(couple_id)) with check ((select auth.uid()) = recipient_id and public.is_couple_member(couple_id));
alter policy "Users manage own push subscriptions" on public.push_subscriptions using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id and public.is_couple_member(couple_id));
create or replace function public.record_miss_notification(p_sender uuid,p_display_name text)
returns table(accepted boolean,next_allowed_at timestamptz,partner_id uuid,notification_id uuid)
language plpgsql security invoker set search_path = '' as $$
declare
  v_couple uuid;
  v_partner uuid;
  v_time timestamptz;
  v_now timestamptz := clock_timestamp();
  v_id uuid;
  v_name text := nullif(left(trim(coalesce(p_display_name,'')),60),'');
begin
  select cm.couple_id into v_couple from public.couple_members cm where cm.user_id=p_sender;
  select cm.user_id into v_partner from public.couple_members cm where cm.couple_id=v_couple and cm.user_id<>p_sender order by cm.joined_at limit 1;
  if v_partner is null then
    return query select false,null::timestamptz,null::uuid,null::uuid;
    return;
  end if;
  insert into public.miss_cooldowns as cooldown(user_id,last_sent_at) values(p_sender,v_now)
    on conflict (user_id) do update set last_sent_at=excluded.last_sent_at
    where cooldown.last_sent_at <= v_now - interval '1 hour'
    returning last_sent_at into v_time;
  if v_time is null then
    select c.last_sent_at into v_time from public.miss_cooldowns c where c.user_id=p_sender;
    return query select false,v_time+interval '1 hour',v_partner,null::uuid;
    return;
  end if;
  insert into public.couple_notifications(couple_id,sender_id,recipient_id,kind,title,body)
  values(v_couple,p_sender,v_partner,'miss','ask kokusu 💜',
     case when v_name is null then 'Sevgilin şu an aşk komasında ve seni çok özledi! 💜' else v_name || ' şu an aşk komasında ve seni çok özledi! 💜' end)
  returning id into v_id;
  return query select true,v_time+interval '1 hour',v_partner,v_id;
end;
$$;
revoke execute on function public.record_miss_notification(uuid,text) from public,anon,authenticated;
grant execute on function public.record_miss_notification(uuid,text) to service_role;
alter table public.shared_settings add column if not exists relationship_start date;
grant select,insert,update on public.memories,public.pet_state to authenticated;
grant select,insert,update on public.profiles to authenticated;
alter policy "Users can view profiles" on public.profiles using (
 user_id=(select auth.uid()) or exists(select 1 from public.couple_members cm where cm.user_id=profiles.user_id and public.is_couple_member(cm.couple_id))
);
grant select,insert on public.activity_interests to authenticated;
create index if not exists activity_interests_couple_idx on public.activity_interests(couple_id);
create index if not exists memories_couple_idx on public.memories(couple_id);
create index if not exists push_subscriptions_couple_user_idx on public.push_subscriptions(couple_id,user_id);
-- Private album: file paths begin with the authorized couple UUID.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('couple-memories','couple-memories',false,10485760,array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif'])
on conflict(id) do nothing;
create policy couple_memories_read on storage.objects for select to authenticated
using (bucket_id='couple-memories' and exists(select 1 from public.couple_members cm where cm.user_id=(select auth.uid()) and cm.couple_id::text=(storage.foldername(name))[1]));
create policy couple_memories_insert on storage.objects for insert to authenticated
with check (bucket_id='couple-memories' and exists(select 1 from public.couple_members cm where cm.user_id=(select auth.uid()) and cm.couple_id::text=(storage.foldername(name))[1]));
create policy couple_memories_delete on storage.objects for delete to authenticated
using (bucket_id='couple-memories' and exists(select 1 from public.couple_members cm where cm.user_id=(select auth.uid()) and cm.couple_id::text=(storage.foldername(name))[1]));
alter publication supabase_realtime add table public.shared_settings,public.memories,public.pet_state,public.activity_interests,public.couple_notifications,public.miss_cooldowns;

