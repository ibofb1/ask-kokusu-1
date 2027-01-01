alter table public.tosi_shop
 add column task_day date,
 add column done jsonb not null default '{}',
 add column streak integer not null default 0,
 add column last_pair date,
 add column rated_films text[] not null default '{}';
create or replace function public.tosi_dress(p_couple uuid,p_slot text,p_item text,p_buy boolean)
returns public.tosi_shop language plpgsql security definer set search_path='' as $$
declare
 s public.tosi_shop;
 cost integer;
begin
 if not exists(select from public.couple_members where user_id=auth.uid() and couple_id=p_couple)
 then raise exception 'forbidden'; end if;
 if p_slot is null or p_slot not in ('top','bottom','shoes','extra') or p_item is null
 then raise exception 'invalid slot'; end if;
 select price into cost from (values
 ('top','gold',0),('top','lilac',125),('top','berry',250),
 ('bottom','denim',90),('bottom','mint',110),
 ('shoes','rose',150),('shoes','sky',180),
 ('extra','bow',50),('extra','glasses',75)
 ) as catalog(slot,item,price) where slot=p_slot and item=p_item;
 if cost is null and p_item<>'' then raise exception 'invalid item'; end if;
 insert into public.tosi_shop(couple_id) values(p_couple) on conflict do nothing;
 select * into s from public.tosi_shop where couple_id=p_couple for update;
 if p_item<>'' and not (p_item=any(s.owned)) then
   if p_item='gold' or p_buy is not true then raise exception 'not owned'; end if;
   if s.balance<cost then raise exception 'insufficient funds'; end if;
   s.balance:=s.balance-cost;
   s.owned:=array_append(s.owned,p_item);
 end if;
 update public.tosi_shop set balance=s.balance,owned=s.owned,revision=revision+1,
 equipped=case when p_item='' then equipped-p_slot else jsonb_set(equipped,array[p_slot],to_jsonb(p_item)) end
 where couple_id=p_couple returning * into s;
 return s;
end $$;
revoke all on function public.tosi_dress(uuid,text,text,boolean) from public,anon;
grant execute on function public.tosi_dress(uuid,text,text,boolean) to authenticated;

create function public.pati_event(p_couple uuid,p_event text)
returns public.tosi_shop language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid();
 today date:=(now() at time zone 'Europe/Istanbul')::date;
 midnight timestamptz:=today::timestamp at time zone 'Europe/Istanbul';
 s public.tosi_shop;
 d jsonb;
 k text;
 points int;
 bonus int:=0;
 film text;
 me text:=u::text||':';
 other text;
 goals text[]:=array['login','miss','feed','love','song','sleep','plan'];
begin
 if not exists(select from public.couple_members where user_id=u and couple_id=p_couple)
 then raise exception 'forbidden'; end if;
 select user_id::text||':' into other from public.couple_members where couple_id=p_couple and user_id<>u limit 1;
 insert into public.tosi_shop(couple_id) values(p_couple) on conflict do nothing;
 select * into s from public.tosi_shop where couple_id=p_couple for update;
 d:=case when s.task_day=today then s.done else '{}'::jsonb end;
 if s.last_pair<today-1 then s.streak:=0; end if;
 if not d?(me||'login') then
   d:=d||jsonb_build_object(me||'login',2); bonus:=2;
 end if;
 points:=case p_event
  when 'song' then 1
  when 'love' then 1
  when 'sleep' then case when exists(select from public.pet_state where couple_id=p_couple and sleeping and updated_at>=midnight) then 1 end
  when 'feed' then case when exists(select from public.pet_state where couple_id=p_couple and last_fed_at>=midnight) then 2 end
  when 'miss' then case when exists(select from public.miss_cooldowns where user_id=u and last_sent_at>=midnight) then 2 end
  when 'plan' then case when exists(select from public.couple_plans where couple_id=p_couple and created_by=u and created_at>=midnight) then 3 end
 end;
 if points>0 and not d?(me||p_event) then
  d:=d||jsonb_build_object(me||p_event,points); bonus:=bonus+points;
 end if;
 if other is not null and d?(other||'login') and not d?'pair' then
  s.streak:=case when s.last_pair=today-1 then s.streak+1 else 1 end;
  s.last_pair:=today;
  d:=d||'{"pair":5}'; bonus:=bonus+5;
  if s.streak%7=0 then d:=d||'{"week":25}'; bonus:=bonus+25; end if;
  if s.streak%30=0 then d:=d||'{"month":100}'; bonus:=bonus+100; end if;
 end if;
 if other is not null then
  if d?(me||'song') and d?(other||'song') and not d?'duet' then d:=d||'{"duet":3}'; bonus:=bonus+3; end if;
  if d?(me||'love') and d?(other||'love') and not d?'care' then d:=d||'{"care":4}'; bonus:=bonus+4; end if;
  if not d?'all' and not exists(select from unnest(goals) g where not d?(me||g) or not d?(other||g))
  then d:=d||'{"all":15}'; bonus:=bonus+15; end if;
 end if;
 if not d?'meet' and exists(select from public.shared_settings where couple_id=p_couple and meeting_date=today)
 then d:=d||'{"meet":50}'; bonus:=bonus+50; end if;
 if not d?'photo' and exists(select from public.memories where couple_id=p_couple and photo_path is not null and created_at>=midnight)
 then d:=d||'{"photo":10}'; bonus:=bonus+10; end if;
 if not d?'movie' then
  select m.film_key into film from public.couple_movies m join public.couple_movie_reviews r on r.movie_id=m.id and r.couple_id=m.couple_id
  where m.couple_id=p_couple and m.status='watched' and r.rating is not null and not (m.film_key=any(s.rated_films))
  group by m.film_key,m.id having count(distinct r.user_id)>=2 and max(r.updated_at)>=midnight order by max(r.updated_at) limit 1;
  if film is not null then
   s.rated_films:=array_append(s.rated_films,film); d:=d||'{"movie":10}';bonus:=bonus+10;
  end if;
 end if;
 if p_event='chest' and extract(isodow from today)=7 and not d?'chest' then
  if not ('gold'=any(s.owned)) and random()<0.15 then
   s.owned:=array_append(s.owned,'gold'); d:=d||'{"chest":"gold"}';
  else
   points:=5+floor(random()*26)::int; d:=d||jsonb_build_object('chest',points); bonus:=bonus+points;
  end if;
 end if;
 if d is distinct from s.done then
  update public.tosi_shop set done=d,task_day=today,balance=balance+bonus,revision=revision+1,
   owned=s.owned,streak=s.streak,last_pair=s.last_pair,rated_films=s.rated_films
   where couple_id=p_couple returning * into s;
 end if;
 return s;
end $$;
revoke all on function public.pati_event(uuid,text) from public,anon;
grant execute on function public.pati_event(uuid,text) to authenticated;
