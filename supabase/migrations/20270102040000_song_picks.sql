create table public.song_picks (
 couple_id uuid not null references public.couples(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 pick_day date not null,
 title text not null check (length(title) between 1 and 150),
 artist text not null check (length(artist) between 1 and 120),
 created_at timestamptz not null default now(),
 primary key(couple_id,pick_day,user_id)
);
alter table public.song_picks enable row level security;
revoke all on public.song_picks from public, anon, authenticated;
grant select on public.song_picks to authenticated;
create policy couple_reads_picks on public.song_picks for select to authenticated
 using (public.is_couple_member(couple_id));
alter publication supabase_realtime add table public.song_picks;

create or replace function public.pati_event(p_couple uuid,p_event text)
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
 goals text[]:=array['login','miss','feed','love','song','sleep','recommend'];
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
  when 'recommend' then case when exists(select from public.song_picks where couple_id=p_couple and user_id=u and pick_day=today) then 1 end
  when 'love' then 1
  when 'sleep' then case when exists(select from public.pet_state where couple_id=p_couple and sleeping and updated_at>=midnight) then 1 end
  when 'feed' then case when exists(select from public.pet_state where couple_id=p_couple and last_fed_at>=midnight) then 2 end
  when 'miss' then case when exists(select from public.miss_cooldowns where user_id=u and last_sent_at>=midnight) then 2 end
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

create function public.recommend_song(p_couple uuid,p_title text,p_artist text)
returns public.tosi_shop language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid();
 today date:=(now() at time zone 'Europe/Istanbul')::date;
begin
 if not exists(select from public.couple_members where couple_id=p_couple and user_id=u)
 then raise exception 'forbidden'; end if;
 if coalesce(p_title,'') !~ '[^[:space:]]' or coalesce(p_artist,'') !~ '[^[:space:]]'
 then raise exception 'missing song'; end if;
 insert into public.song_picks(couple_id,user_id,pick_day,title,artist)
 values(p_couple,u,today,btrim(p_title),btrim(p_artist));
 return public.pati_event(p_couple,'recommend');
end $$;
revoke all on function public.recommend_song(uuid,text,text) from public,anon;
grant execute on function public.recommend_song(uuid,text,text) to authenticated;
