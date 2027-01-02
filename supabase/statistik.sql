-- Förberäknad statistik för modellens features.
-- Körs nattligen via /api/cron/statistik.
-- Resultatet sparas här så att modellen kan slå upp snabbt.

create table if not exists public.kusk_bana_stat (
  kusk_id text not null,
  bana text not null,
  vinst_procent numeric,
  snitt_plats numeric,
  antal int,
  uppdaterad timestamptz default now(),
  primary key (kusk_id, bana)
);

create table if not exists public.spar_bana_stat (
  bana text not null,
  startmetod text not null,
  spar int not null,
  vinst_procent numeric,
  antal int,
  uppdaterad timestamptz default now(),
  primary key (bana, startmetod, spar)
);

alter table public.kusk_bana_stat enable row level security;
alter table public.spar_bana_stat enable row level security;

-- Ingen policy: tabellerna läses via service role eller RPC med nyckel.

create or replace function public.cron_spara_statistik(
  p_nyckel text,
  p_kusk jsonb,
  p_spar jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  k_n int := 0;
  s_n int := 0;
begin
  if p_nyckel is null or not exists (select 1 from public.cron_nyckel where nyckel = p_nyckel) then
    raise exception 'fel nyckel';
  end if;

  -- Kusk × bana
  if p_kusk is not null and jsonb_array_length(p_kusk) > 0 then
    insert into public.kusk_bana_stat (kusk_id, bana, vinst_procent, snitt_plats, antal, uppdaterad)
    select r.kusk_id, r.bana, r.vinst_procent, r.snitt_plats, r.antal, now()
    from jsonb_to_recordset(p_kusk) as r(
      kusk_id text, bana text, vinst_procent numeric, snitt_plats numeric, antal int
    )
    on conflict (kusk_id, bana) do update set
      vinst_procent = excluded.vinst_procent,
      snitt_plats = excluded.snitt_plats,
      antal = excluded.antal,
      uppdaterad = now();
    get diagnostics k_n = row_count;
  end if;

  -- Spår × bana × startmetod
  if p_spar is not null and jsonb_array_length(p_spar) > 0 then
    insert into public.spar_bana_stat (bana, startmetod, spar, vinst_procent, antal, uppdaterad)
    select r.bana, r.startmetod, r.spar, r.vinst_procent, r.antal, now()
    from jsonb_to_recordset(p_spar) as r(
      bana text, startmetod text, spar int, vinst_procent numeric, antal int
    )
    on conflict (bana, startmetod, spar) do update set
      vinst_procent = excluded.vinst_procent,
      antal = excluded.antal,
      uppdaterad = now();
    get diagnostics s_n = row_count;
  end if;

  return jsonb_build_object('kusk', k_n, 'spar', s_n);
end;
$$;

revoke all on function public.cron_spara_statistik(text, jsonb, jsonb) from public;
grant execute on function public.cron_spara_statistik(text, jsonb, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';
