-- Snabbare spårstatistik: räknas ut en gång per natt i stället för vid varje sidvisning (tog cirka 10 sekunder).
-- Kör hela blocket en gång i Supabase SQL Editor.
create materialized view if not exists public.spar_statistik_m as
select bana, startmetod, spar,
       count(*)::int as starter,
       count(*) filter (where plats = 1)::int as segrar,
       count(*) filter (where plats between 1 and 3)::int as topp3
from public.trav_starter
where not struken and res is not null and spar is not null and bana is not null
group by bana, startmetod, spar;
create unique index if not exists spar_statistik_m_nyckel on public.spar_statistik_m (bana, startmetod, spar);
grant select on public.spar_statistik_m to authenticated;

-- Räknas om varje natt kl. 04.10 (svensk tid vintertid)
select cron.schedule('rekbanken-sparstat', '10 3 * * *', $$refresh materialized view concurrently public.spar_statistik_m$$);
notify pgrst, 'reload schema';
