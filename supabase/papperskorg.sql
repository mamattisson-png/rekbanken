-- Papperskorg: allt som raderas ur reks, och gamla versioner av anteckningar, sparas här automatiskt.
-- Kör hela filen i SQL Editor. Den går att köra flera gånger, även om en äldre version redan körts.
--
-- Version 2 (dec 2026):
-- - Rättar ett fel i version 1: en ändrad anteckning kunde skrivas tillbaka till sin gamla version.
-- - En anteckning sparas i papperskorgen högst en gång per 15 minuter och bara när texten ändrats,
--   i stället för vid varje autosparning.
-- - Tål att reks får nya kolumner senare.
-- - Städar bort de kopior som tidigare sparningar lade i papperskorgen i onödan.

create table if not exists public.reks_papperskorg (like public.reks);
alter table public.reks_papperskorg add column if not exists raderad_at timestamptz default now();
create table if not exists public.anteckningar_papperskorg (like public.anteckningar);
alter table public.anteckningar_papperskorg add column if not exists raderad_at timestamptz default now();

-- Kolumner som kan ha tillkommit i reks efter att papperskorgen skapades
alter table public.reks_papperskorg add column if not exists start_nr int;
alter table public.reks_papperskorg add column if not exists spar int;
alter table public.reks_papperskorg add column if not exists distans int;
alter table public.reks_papperskorg add column if not exists startmetod text;
alter table public.reks_papperskorg add column if not exists rank int;
alter table public.reks_papperskorg add column if not exists forfattare text;
alter table public.reks_papperskorg add column if not exists odds numeric;
alter table public.reks_papperskorg add column if not exists spelprocent numeric;
alter table public.reks_papperskorg add column if not exists horse_kort text;
alter table public.anteckningar_papperskorg add column if not exists meta jsonb;

create or replace function public.spara_raderad() returns trigger language plpgsql security definer as $$
begin
  if tg_table_name = 'reks' then
    insert into public.reks_papperskorg
      select (jsonb_populate_record(null::public.reks_papperskorg, to_jsonb(old) || jsonb_build_object('raderad_at', now()))).*;
    return old;
  end if;

  -- anteckningar
  if tg_op = 'UPDATE' then
    if old.text is not distinct from new.text then return new; end if;
    if exists (select 1 from public.anteckningar_papperskorg p
               where p.user_id = old.user_id and p.game_id = old.game_id
                 and p.raderad_at > now() - interval '15 minutes') then
      return new;
    end if;
  end if;
  insert into public.anteckningar_papperskorg
    select (jsonb_populate_record(null::public.anteckningar_papperskorg, to_jsonb(old) || jsonb_build_object('raderad_at', now()))).*;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists reks_till_papperskorg on public.reks;
create trigger reks_till_papperskorg before delete on public.reks
  for each row execute function public.spara_raderad();

drop trigger if exists anteckningar_till_papperskorg on public.anteckningar;
create trigger anteckningar_till_papperskorg before delete or update on public.anteckningar
  for each row execute function public.spara_raderad();

-- Städning: kopior av rekar som fortfarande finns kvar oförändrade (de lades där när appen
-- skrev om alla rekar vid varje sparning). Rekar som verkligen tagits bort ligger kvar.
delete from public.reks_papperskorg p
where p.source like 'app:%'
  and exists (select 1 from public.reks r
              where r.user_id = p.user_id and r.source = p.source
                and r.horse = p.horse
                and r.comment is not distinct from p.comment
                and r.rating is not distinct from p.rating);

-- Dubbletter bland rekar som tagits bort: samma häst och samma text, behåll den senaste
delete from public.reks_papperskorg p
using public.reks_papperskorg q
where p.source like 'app:%' and q.source = p.source and q.user_id = p.user_id
  and q.horse = p.horse and q.comment is not distinct from p.comment
  and q.rating is not distinct from p.rating and q.raderad_at > p.raderad_at;

-- Gamla versioner av anteckningar: högst en per 15 minuter och omgång
delete from public.anteckningar_papperskorg p
using public.anteckningar_papperskorg q
where q.user_id = p.user_id and q.game_id = p.game_id
  and q.raderad_at > p.raderad_at
  and date_bin('15 minutes', q.raderad_at, timestamptz '2000-01-01') = date_bin('15 minutes', p.raderad_at, timestamptz '2000-01-01');

-- Papperskorgen syns inte i appen och kan bara läsas från Supabase
alter table public.reks_papperskorg enable row level security;
alter table public.anteckningar_papperskorg enable row level security;
notify pgrst, 'reload schema';
