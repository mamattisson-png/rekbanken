-- Bedömningar: appens bedömning av varje häst före start, sparad tillsammans med odds, spelprocent
-- och (efter loppet) resultatet. Används för att se hur bra bedömningen träffar och för skrällarm.
-- Bygger bara på travdata, aldrig på dina egna rekar.
create table if not exists public.bedomningar (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  game_id text not null,
  avd int not null,
  nr int not null,
  hast text not null,
  hast_kort text,
  datum date not null,
  start timestamptz,
  niva int not null,
  poang numeric,
  delar jsonb,
  odds numeric,
  spelprocent numeric,
  spel text,
  resultat text,
  uppdaterad timestamptz not null default now(),
  primary key (user_id, game_id, avd, nr)
);
create index if not exists bedomningar_datum on public.bedomningar (user_id, datum);
alter table public.bedomningar enable row level security;
drop policy if exists "egna bedömningar läsa" on public.bedomningar;
drop policy if exists "egna bedömningar skriva" on public.bedomningar;
drop policy if exists "egna bedömningar ändra" on public.bedomningar;
drop policy if exists "egna bedömningar ta bort" on public.bedomningar;
create policy "egna bedömningar läsa" on public.bedomningar for select using (auth.uid() = user_id);
create policy "egna bedömningar skriva" on public.bedomningar for insert with check (auth.uid() = user_id);
create policy "egna bedömningar ändra" on public.bedomningar for update using (auth.uid() = user_id);
create policy "egna bedömningar ta bort" on public.bedomningar for delete using (auth.uid() = user_id);
notify pgrst, 'reload schema';
