
create table public.couple_movies (
 id uuid primary key default gen_random_uuid(),
 couple_id uuid not null references public.couples(id) on delete cascade,
 added_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
 film_key text not null check(char_length(film_key) between 1 and 256),
 title text not null check(char_length(title) between 1 and 240),
 release_year integer check(release_year between 1870 and 2200),
 genre text check(char_length(genre)<=100),
 source_url text check(char_length(source_url)<=1000),
 poster_url text check(char_length(poster_url)<=1000),
 status text not null default 'watchlist' check(status in ('watchlist','watched')),
 watched_at timestamptz,
 created_at timestamptz not null default now(),
 unique(couple_id,film_key),
 unique(id,couple_id)
);
create table public.couple_movie_reviews (
 movie_id uuid not null,
 couple_id uuid not null references public.couples(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 rating smallint check(rating between 1 and 10),
 comment text not null default '' check(char_length(comment)<=1500),
 updated_at timestamptz not null default now(),
 primary key(movie_id,user_id),
 foreign key(movie_id,couple_id) references public.couple_movies(id,couple_id) on delete cascade
);
create index couple_movies_couple_status_idx on public.couple_movies(couple_id,status,created_at desc);
create index couple_movie_reviews_couple_idx on public.couple_movie_reviews(couple_id,movie_id);
alter table public.couple_movies enable row level security;
alter table public.couple_movie_reviews enable row level security;
revoke all on public.couple_movies,public.couple_movie_reviews from public,anon,authenticated;
grant select,insert on public.couple_movies,public.couple_movie_reviews to authenticated;
grant update(status,watched_at) on public.couple_movies to authenticated;
grant update(rating,comment,updated_at) on public.couple_movie_reviews to authenticated;
grant delete on public.couple_movies to authenticated;
create policy movies_member_read on public.couple_movies for select to authenticated using(public.is_couple_member(couple_id));
create policy movies_member_add on public.couple_movies for insert to authenticated with check(public.is_couple_member(couple_id) and added_by=(select auth.uid()));
create policy movies_member_status on public.couple_movies for update to authenticated using(public.is_couple_member(couple_id)) with check(public.is_couple_member(couple_id));
create policy movies_remove_unwatched on public.couple_movies for delete to authenticated using(public.is_couple_member(couple_id) and status='watchlist' and added_by=(select auth.uid()) and not exists(select 1 from public.couple_movie_reviews r where r.movie_id=couple_movies.id));
create policy movie_reviews_member_read on public.couple_movie_reviews for select to authenticated using(public.is_couple_member(couple_id));
create policy movie_reviews_own_add on public.couple_movie_reviews for insert to authenticated with check(public.is_couple_member(couple_id) and user_id=(select auth.uid()) and exists(select 1 from public.couple_movies m where m.id=movie_id and m.couple_id=couple_movie_reviews.couple_id and m.status='watched'));
create policy movie_reviews_own_edit on public.couple_movie_reviews for update to authenticated using(public.is_couple_member(couple_id) and user_id=(select auth.uid())) with check(public.is_couple_member(couple_id) and user_id=(select auth.uid()) and exists(select 1 from public.couple_movies m where m.id=movie_id and m.couple_id=couple_movie_reviews.couple_id and m.status='watched'));
alter publication supabase_realtime add table public.couple_movies,public.couple_movie_reviews;

