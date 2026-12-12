-- Papperskorg: allt som raderas ur reks och anteckningar sparas här automatiskt.
-- Kör en gång i SQL Editor.

create table if not exists public.reks_papperskorg (like public.reks);
alter table public.reks_papperskorg add column if not exists raderad_at timestamptz default now();
create table if not exists public.anteckningar_papperskorg (like public.anteckningar);
alter table public.anteckningar_papperskorg add column if not exists raderad_at timestamptz default now();

-- Raderade rader läggs i papperskorgen (även gamla versioner när en anteckning skrivs över)
create or replace function public.spara_raderad() returns trigger language plpgsql security definer as $$
begin
  if tg_table_name = 'reks' then
    insert into public.reks_papperskorg select old.*, now();
  else
    insert into public.anteckningar_papperskorg select old.*, now();
  end if;
  return old;
end $$;

drop trigger if exists reks_till_papperskorg on public.reks;
create trigger reks_till_papperskorg before delete on public.reks
  for each row execute function public.spara_raderad();

drop trigger if exists anteckningar_till_papperskorg on public.anteckningar;
create trigger anteckningar_till_papperskorg before delete or update on public.anteckningar
  for each row execute function public.spara_raderad();

-- Papperskorgen syns inte i appen och kan bara läsas från Supabase
alter table public.reks_papperskorg enable row level security;
alter table public.anteckningar_papperskorg enable row level security;
