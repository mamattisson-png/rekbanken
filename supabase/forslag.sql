-- Beslut om förbättringsförslag (sidan Förslag)
create table if not exists public.forslag_beslut (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  forslag_id text not null,
  beslut text not null check (beslut in ('ja','delvis','nej')),
  kommentar text,
  updated_at timestamptz not null default now(),
  primary key (user_id, forslag_id)
);
alter table public.forslag_beslut enable row level security;
drop policy if exists "alla inloggade läser beslut" on public.forslag_beslut;
drop policy if exists "egna beslut läsa" on public.forslag_beslut;
drop policy if exists "egna beslut skriva" on public.forslag_beslut;
drop policy if exists "egna beslut ändra" on public.forslag_beslut;
drop policy if exists "egna beslut ta bort" on public.forslag_beslut;
create policy "alla inloggade läser beslut" on public.forslag_beslut for select to authenticated using (true);
create policy "egna beslut skriva" on public.forslag_beslut for insert with check (auth.uid() = user_id);
create policy "egna beslut ändra" on public.forslag_beslut for update using (auth.uid() = user_id);
create policy "egna beslut ta bort" on public.forslag_beslut for delete using (auth.uid() = user_id);
notify pgrst, 'reload schema';
