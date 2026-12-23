-- Utökning 2 av travdatabasen (dec 2026): starter utomlands, spelprocent och avdelning,
-- loppklass, prispengar, tillägg, ålder, kön, banans underlag och galopp.
-- Kör hela filen i Supabase SQL Editor. Den går att köra flera gånger.

alter table public.trav_starter add column if not exists land text;
alter table public.trav_starter add column if not exists galopp boolean;
alter table public.trav_starter add column if not exists prispengar int;
alter table public.trav_starter add column if not exists tillagg int;
alter table public.trav_starter add column if not exists alder int;
alter table public.trav_starter add column if not exists kon text;
alter table public.trav_starter add column if not exists klass text;
alter table public.trav_starter add column if not exists klass_max int;
alter table public.trav_starter add column if not exists underlag text;
alter table public.trav_starter add column if not exists spel text;
alter table public.trav_starter add column if not exists avd int;
alter table public.trav_starter add column if not exists spelprocent numeric;

-- Hur ofta hästar vinner beroende på hur mycket de var spelade (i V-spelen)
create or replace view public.spelprocent_statistik with (security_invoker = on) as
select case
         when spelprocent < 5 then 1
         when spelprocent < 10 then 2
         when spelprocent < 20 then 3
         when spelprocent < 40 then 4
         else 5
       end as grupp,
       count(*)::int as starter,
       count(*) filter (where plats = 1)::int as segrar,
       count(*) filter (where plats between 1 and 3)::int as topp3
from public.trav_starter
where not struken and res is not null and spelprocent is not null
group by 1;
grant select on public.spelprocent_statistik to authenticated;

-- Anteckning på stjärnan (bevakning)
alter table public.bevakning add column if not exists notering text;

notify pgrst, 'reload schema';
