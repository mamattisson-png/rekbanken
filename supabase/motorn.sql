-- Facit för analysen, omgång för omgång.
-- Cron-jobbet (rekbanken-notiser) sparar analysens chans, oddset och V-procenten för varje avdelning
-- i V-spelen ungefär 5 minuter före start, och fyller i vinnarna och utdelningen när omgången är avgjord.
-- Sidan Analys → Facit läser tabellen. Kör hela blocket en gång i Supabase SQL Editor.

create table if not exists public.motor_omgang (
  game_id text primary key,       -- till exempel V85_2027-01-09_5_5
  spel text not null,
  datum date not null,
  bana text,
  avdelningar jsonb not null default '{}'::jsonb,   -- { "1": { nr, chans, odds, vp }, ... }
  vinnare jsonb,                  -- { "1": 7, "2": 3, ... }
  utdelning jsonb,                -- { "8": { kr, system }, "7": ..., ... }
  klar boolean not null default false,
  uppdaterad timestamptz not null default now()
);
create index if not exists motor_omgang_datum on public.motor_omgang (datum desc);
alter table public.motor_omgang enable row level security;
drop policy if exists "läsa motor" on public.motor_omgang;
create policy "läsa motor" on public.motor_omgang for select to authenticated using (true);

-- Sparar en avdelning, bara första gången (närmast före start)
create or replace function public.cron_motor_avd(p_nyckel text, p_game text, p_spel text, p_datum date, p_bana text, p_avd int, p_data jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.cron_nyckel where nyckel = p_nyckel) then raise exception 'fel nyckel'; end if;
  insert into public.motor_omgang (game_id, spel, datum, bana, avdelningar)
  values (p_game, p_spel, p_datum, p_bana, jsonb_build_object(p_avd::text, p_data))
  on conflict (game_id) do update
    set avdelningar = motor_omgang.avdelningar || jsonb_build_object(p_avd::text, p_data), uppdaterad = now()
    where not (motor_omgang.avdelningar ? p_avd::text);
  return true;
end; $$;

-- Fyller i vinnare och utdelning när omgången är avgjord
create or replace function public.cron_motor_klar(p_nyckel text, p_game text, p_vinnare jsonb, p_utdelning jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.cron_nyckel where nyckel = p_nyckel) then raise exception 'fel nyckel'; end if;
  update public.motor_omgang set vinnare = p_vinnare, utdelning = p_utdelning, klar = true, uppdaterad = now()
  where game_id = p_game and not klar;
  return found;
end; $$;

revoke all on function public.cron_motor_avd(text, text, text, date, text, int, jsonb) from public;
revoke all on function public.cron_motor_klar(text, text, jsonb, jsonb) from public;
grant execute on function public.cron_motor_avd(text, text, text, date, text, int, jsonb) to anon;
grant execute on function public.cron_motor_klar(text, text, jsonb, jsonb) to anon;
notify pgrst, 'reload schema';
