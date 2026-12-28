-- Schemalagd hämtning: servern sparar oddsögonblick även när ingen har appen öppen.
-- Servern har bara den publika nyckeln, så den sparar via en funktion som kräver en hemlig nyckel.
-- Samma hemliga nyckel ligger i Vercel som miljövariabeln CRON_SECRET.

create table if not exists public.cron_nyckel (nyckel text primary key);
alter table public.cron_nyckel enable row level security;
-- Inga policies: tabellen går inte att läsa eller ändra från appen, bara från SQL Editor.

create or replace function public.cron_spara_odds(p_nyckel text, p_rader jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare n int;
begin
  if p_nyckel is null or not exists (select 1 from public.cron_nyckel where nyckel = p_nyckel) then
    raise exception 'fel nyckel';
  end if;
  insert into public.trav_odds (spel_id, avd, nr, tid, odds, procent)
  select r.spel_id, r.avd, r.nr, coalesce(r.tid, now()), r.odds, r.procent
  from jsonb_to_recordset(p_rader) as r(spel_id text, avd int, nr int, tid timestamptz, odds numeric, procent numeric)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.cron_spara_odds(text, jsonb) from public;
grant execute on function public.cron_spara_odds(text, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';
