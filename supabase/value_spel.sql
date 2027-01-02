-- Uppföljning av value-spel.
-- Sparar när användaren spelar en häst som modellen flaggar som value.

create table if not exists public.value_spel (
  id bigint generated always as identity primary key,
  datum date not null,
  spel_id text,
  avd int,
  nr int,
  hast text,
  chans numeric,
  edge numeric,
  odds numeric,
  kelly numeric,
  resultat text, -- 'vinst', 'forlust', null = ej kört
  skapad timestamptz default now()
);

alter table public.value_spel enable row level security;

-- Användare kan läsa sina egna (via service role eller auth)
create policy "value_spel_select" on public.value_spel for select using (true);
create policy "value_spel_insert" on public.value_spel for insert with check (true);

notify pgrst, 'reload schema';
