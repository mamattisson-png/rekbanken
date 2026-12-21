-- Travdatabasen: alla svenska travstarter som Rekbanken har hämtat från ATG.
-- Delad data: alla inloggade läser och fyller på (som hastinfo).
create table if not exists public.trav_starter (
  race_id text not null,
  hast_id text not null,
  datum date not null,
  bana text,
  lopp_nr int,
  distans int,
  startmetod text,
  startnr int,
  spar int,
  hast text not null,
  hast_kort text not null,
  kusk text,
  kusk_id text,
  tranare text,
  tranare_id text,
  struken boolean not null default false,
  plats int,
  res text,
  odds numeric,
  km_tid text,
  skor jsonb,
  vagn text,
  primary key (race_id, hast_id)
);
create index if not exists trav_starter_hast on public.trav_starter (hast_kort, datum desc);
create index if not exists trav_starter_kusk on public.trav_starter (kusk_id, datum desc);
create index if not exists trav_starter_tranare on public.trav_starter (tranare_id, datum desc);
create index if not exists trav_starter_datum on public.trav_starter (datum);

-- Vilka dagar som är hämtade
create table if not exists public.trav_dagar (
  datum date primary key,
  lopp int not null default 0,
  starter int not null default 0,
  hamtad timestamptz not null default now()
);

alter table public.trav_starter enable row level security;
alter table public.trav_dagar enable row level security;
drop policy if exists "alla inloggade läser" on public.trav_starter;
drop policy if exists "alla inloggade skriver" on public.trav_starter;
drop policy if exists "alla inloggade uppdaterar" on public.trav_starter;
create policy "alla inloggade läser" on public.trav_starter for select to authenticated using (true);
create policy "alla inloggade skriver" on public.trav_starter for insert to authenticated with check (true);
create policy "alla inloggade uppdaterar" on public.trav_starter for update to authenticated using (true) with check (true);
drop policy if exists "alla inloggade läser" on public.trav_dagar;
drop policy if exists "alla inloggade skriver" on public.trav_dagar;
drop policy if exists "alla inloggade uppdaterar" on public.trav_dagar;
create policy "alla inloggade läser" on public.trav_dagar for select to authenticated using (true);
create policy "alla inloggade skriver" on public.trav_dagar for insert to authenticated with check (true);
create policy "alla inloggade uppdaterar" on public.trav_dagar for update to authenticated using (true) with check (true);
notify pgrst, 'reload schema';
