create table public.items(
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  col text not null, id text not null,
  data jsonb not null default '{}', deleted boolean not null default false,
  t bigint not null, server_at timestamptz not null default now(),
  primary key(user_id,col,id));
alter table public.items enable row level security;
create policy "mes fiches" on public.items for all to authenticated
  using (user_id=auth.uid()) with check (user_id=auth.uid());
grant select,insert,update on public.items to authenticated;
-- la modification la plus récente gagne
create function public.items_touch() returns trigger language plpgsql as $$
begin
  if tg_op='UPDATE' and new.t < old.t then return null; end if;
  new.server_at = now(); return new;
end $$;
create trigger items_touch before insert or update on public.items
  for each row execute function public.items_touch();
