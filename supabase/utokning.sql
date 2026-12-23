-- Utökning av travdatabasen (dec 2026): stam, spårstatistik, faderstatistik och oddshistorik.
-- Kör hela filen i Supabase SQL Editor. Den går att köra flera gånger.

-- 1) Stam på varje start
alter table public.trav_starter add column if not exists far text;
alter table public.trav_starter add column if not exists morfar text;
create index if not exists trav_starter_far on public.trav_starter (far);

-- 2) Version per hämtad dag. Dagar med version 1 saknar stam och hämtas om i bakgrunden.
alter table public.trav_dagar add column if not exists version int not null default 1;

-- 3) Spårstatistik: hur ofta varje spår vinner per bana och startmetod
create or replace view public.spar_statistik with (security_invoker = on) as
select bana, startmetod, spar,
       count(*)::int as starter,
       count(*) filter (where plats = 1)::int as segrar,
       count(*) filter (where plats between 1 and 3)::int as topp3
from public.trav_starter
where not struken and res is not null and spar is not null and bana is not null
group by bana, startmetod, spar;

-- 4) Faderstatistik: hur avkommorna efter en far presterar, totalt och per distans
create or replace view public.far_statistik with (security_invoker = on) as
select far,
       count(*)::int as starter,
       count(*) filter (where plats = 1)::int as segrar,
       count(*) filter (where plats between 1 and 3)::int as topp3,
       count(*) filter (where distans < 1900)::int as starter_kort,
       count(*) filter (where distans < 1900 and plats = 1)::int as segrar_kort,
       count(*) filter (where distans >= 1900 and distans < 2500)::int as starter_medel,
       count(*) filter (where distans >= 1900 and distans < 2500 and plats = 1)::int as segrar_medel,
       count(*) filter (where distans >= 2500)::int as starter_lang,
       count(*) filter (where distans >= 2500 and plats = 1)::int as segrar_lang,
       count(distinct hast_kort)::int as hastar
from public.trav_starter
where not struken and res is not null and far is not null
group by far;

grant select on public.spar_statistik to authenticated;
grant select on public.far_statistik to authenticated;

-- 5) Oddshistorik: ögonblicksbilder av odds och spelprocent före start
create table if not exists public.trav_odds (
  spel_id text not null,
  avd int not null,
  nr int not null,
  tid timestamptz not null default now(),
  odds numeric,
  procent numeric,
  primary key (spel_id, avd, nr, tid)
);
create index if not exists trav_odds_spel on public.trav_odds (spel_id, tid);
alter table public.trav_odds enable row level security;
drop policy if exists "alla inloggade läser odds" on public.trav_odds;
create policy "alla inloggade läser odds" on public.trav_odds for select to authenticated using (true);
drop policy if exists "alla inloggade sparar odds" on public.trav_odds;
create policy "alla inloggade sparar odds" on public.trav_odds for insert to authenticated with check (true);

notify pgrst, 'reload schema';
