-- Kör hela filen i Supabase: SQL Editor -> New query -> Run

create extension if not exists pgcrypto;

create table if not exists public.reks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  horse text not null,
  -- Normaliserat namn så att "Kvällsbris Ås (SE)" och "kvällsbris ås" räknas som samma häst
  horse_key text generated always as (
    trim(regexp_replace(
      regexp_replace(
        regexp_replace(lower(horse), '\([^)]*\)', '', 'g'),
        '[^a-zåäöéü0-9 ]', ' ', 'g'),
      '\s+', ' ', 'g'))
  ) stored,
  race_date date,
  track text,
  race text,
  rating text check (rating in ('Stark','Intressant','Neutral','Varning')),
  tags text[] not null default '{}',
  comment text,
  result text,
  source text,              -- t.ex. vilken Word-fil reken kom från
  created_at timestamptz not null default now()
);

create index if not exists reks_user_horse on public.reks (user_id, horse_key);
create index if not exists reks_user_date on public.reks (user_id, race_date desc);

alter table public.reks enable row level security;

drop policy if exists "egna rekar" on public.reks;
create policy "egna rekar" on public.reks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Tillägg: startinfo från ATG
alter table public.reks add column if not exists start_nr int;
alter table public.reks add column if not exists spar int;
alter table public.reks add column if not exists distans int;
alter table public.reks add column if not exists startmetod text;

-- Tillägg: anteckningar per spel (den stora rutan under "Ny rek")
create table if not exists public.anteckningar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  game_id text not null,
  race_date date,
  track text,
  text text not null default '',
  updated_at timestamptz not null default now(),
  unique (user_id, game_id)
);
alter table public.anteckningar enable row level security;
drop policy if exists "egna anteckningar" on public.anteckningar;
create policy "egna anteckningar" on public.anteckningar
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Tillägg: rank 1–15 per häst
alter table public.reks add column if not exists rank int;

-- Tillägg: rank sparas utanför texten
alter table public.anteckningar add column if not exists meta jsonb not null default '{}';

-- Tillägg: vems rek (tomt = din egen)
alter table public.reks add column if not exists forfattare text;

-- Tillägg: odds och spelprocent (sparas när resultatet hämtas)
alter table public.reks add column if not exists odds numeric;
alter table public.reks add column if not exists spelprocent numeric;

-- Tillägg: tåligare namnnyckel (utan mellanslag, punkter, apostrofer, bindestreck)
alter table public.reks add column if not exists horse_kort text generated always as (
  regexp_replace(regexp_replace(lower(horse), '\([^)]*\)', '', 'g'), '[^a-zåäöéü0-9]', '', 'g')
) stored;
create index if not exists reks_user_kort on public.reks (user_id, horse_kort);

-- Tillägg: fakta om hästar från ATG (delas av alla inloggade, inga rekar här)
create table if not exists public.hastinfo (
  horse_kort text primary key,
  namn text,
  data jsonb not null,
  uppdaterad timestamptz not null default now()
);
alter table public.hastinfo enable row level security;
drop policy if exists "alla inloggade läser" on public.hastinfo;
create policy "alla inloggade läser" on public.hastinfo for select to authenticated using (true);
drop policy if exists "alla inloggade skriver" on public.hastinfo;
create policy "alla inloggade skriver" on public.hastinfo for insert to authenticated with check (true);
drop policy if exists "alla inloggade uppdaterar" on public.hastinfo;
create policy "alla inloggade uppdaterar" on public.hastinfo for update to authenticated using (true) with check (true);
