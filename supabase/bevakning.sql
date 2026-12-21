-- Bevakningslista: hästar du vill följa (stjärnan på hästkortet). Var och en har sin egen lista.
create table if not exists public.bevakning (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  hast_kort text not null,
  hast text not null,
  notering text,
  skapad timestamptz not null default now(),
  primary key (user_id, hast_kort)
);
alter table public.bevakning enable row level security;
drop policy if exists "egen bevakning läsa" on public.bevakning;
drop policy if exists "egen bevakning skriva" on public.bevakning;
drop policy if exists "egen bevakning ändra" on public.bevakning;
drop policy if exists "egen bevakning ta bort" on public.bevakning;
create policy "egen bevakning läsa" on public.bevakning for select using (auth.uid() = user_id);
create policy "egen bevakning skriva" on public.bevakning for insert with check (auth.uid() = user_id);
create policy "egen bevakning ändra" on public.bevakning for update using (auth.uid() = user_id);
create policy "egen bevakning ta bort" on public.bevakning for delete using (auth.uid() = user_id);
notify pgrst, 'reload schema';
