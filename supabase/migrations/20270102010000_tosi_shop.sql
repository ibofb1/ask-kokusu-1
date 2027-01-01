create table public.tosi_shop (
 couple_id uuid primary key references public.couples(id) on delete cascade,
 balance integer not null default 0 check (balance >= 0),
 owned text[] not null default '{}',
 equipped jsonb not null default '{}',
 revision bigint not null default 0
);
alter table public.tosi_shop enable row level security;
revoke all on public.tosi_shop from public, anon, authenticated;
grant select on public.tosi_shop to authenticated;
create policy read_own_tosi on public.tosi_shop for select to authenticated
 using (public.is_couple_member(couple_id));
alter publication supabase_realtime add table public.tosi_shop;

create function public.tosi_dress(p_couple uuid,p_slot text,p_item text,p_buy boolean)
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
 ('top','lilac',40),('top','berry',55),
 ('bottom','denim',30),('bottom','mint',35),
 ('shoes','rose',45),('shoes','sky',50),
 ('extra','bow',20),('extra','glasses',25)
 ) as catalog(slot,item,price) where slot=p_slot and item=p_item;
 if cost is null and p_item<>'' then raise exception 'invalid item'; end if;
 insert into public.tosi_shop(couple_id) values(p_couple) on conflict do nothing;
 select * into s from public.tosi_shop where couple_id=p_couple for update;
 if p_item<>'' and not (p_item=any(s.owned)) then
   if p_buy is not true then raise exception 'not owned'; end if;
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
