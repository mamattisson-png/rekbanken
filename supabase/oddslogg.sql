-- Sparar vinnarodds och V-procent 60, 30, 15 och 5 minuter före start för svenska lopp,
-- så att vi längre fram kan testa om det sena spelet säger något som analysen missar.
-- Kör hela blocket en gång i Supabase SQL Editor. Cron-jobbet som finns (rekbanken-notiser) gör själva sparandet.
-- Ungefär 6 MB per år.

create table if not exists public.odds_logg (
  lopp text not null,          -- datum_bana_loppnummer
  minuter int not null,        -- 60, 30, 15 eller 5 minuter före start
  tid timestamptz not null default now(),
  datum date not null,
  bana text,
  lopp_nr int,
  spel text,                   -- spelformen som V-procenten gäller
  nr smallint[],               -- startnummer
  odds int[],                  -- vinnarodds × 100
  vp int[],                    -- V-procent × 100
  primary key (lopp, minuter)
);
alter table public.odds_logg enable row level security;
drop policy if exists "läsa oddslogg" on public.odds_logg;
create policy "läsa oddslogg" on public.odds_logg for select to authenticated using (true);

create or replace function public.cron_odds_spara(p_nyckel text, p_rader jsonb)
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from public.cron_nyckel where nyckel = p_nyckel) then raise exception 'fel nyckel'; end if;
  insert into public.odds_logg (lopp, minuter, datum, bana, lopp_nr, spel, nr, odds, vp)
  select r.lopp, r.minuter, r.datum, r.bana, r.lopp_nr, r.spel, r.nr, r.odds, r.vp
  from jsonb_to_recordset(p_rader) as r(lopp text, minuter int, datum date, bana text, lopp_nr int, spel text, nr smallint[], odds int[], vp int[])
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end; $$;
revoke all on function public.cron_odds_spara(text, jsonb) from public;
grant execute on function public.cron_odds_spara(text, jsonb) to anon;
notify pgrst, 'reload schema';
