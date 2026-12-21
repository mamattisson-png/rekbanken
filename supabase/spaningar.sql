-- Spaningar: egna sparade spaningar och vilka spaningar som märks på Omgång. Var och en har sina egna.
create table if not exists public.spaningar (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  namn text not null,
  villkor jsonb,            -- null för de färdiga spaningarna (bara märkningen sparas)
  pa_omgang boolean not null default false,
  skapad timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.spaningar enable row level security;
drop policy if exists "egna spaningar läsa" on public.spaningar;
drop policy if exists "egna spaningar skriva" on public.spaningar;
drop policy if exists "egna spaningar ändra" on public.spaningar;
drop policy if exists "egna spaningar ta bort" on public.spaningar;
create policy "egna spaningar läsa" on public.spaningar for select using (auth.uid() = user_id);
create policy "egna spaningar skriva" on public.spaningar for insert with check (auth.uid() = user_id);
create policy "egna spaningar ändra" on public.spaningar for update using (auth.uid() = user_id);
create policy "egna spaningar ta bort" on public.spaningar for delete using (auth.uid() = user_id);
notify pgrst, 'reload schema';
