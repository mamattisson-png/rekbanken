-- Rekbanken blir bara för inbjudna. Kör hela blocket en gång i Supabase SQL Editor.
-- Alla som redan har ett konto blir medlemmar automatiskt (steg 4).

-- 1. Medlemmar: konton som har kommit in via en inbjudan (eller fanns innan)
create table if not exists public.medlemmar (
  user_id uuid primary key references auth.users on delete cascade,
  inbjuden_av uuid references auth.users on delete set null,
  kod text,
  skapad timestamptz not null default now()
);
alter table public.medlemmar enable row level security;
drop policy if exists "se sig själv" on public.medlemmar;
create policy "se sig själv" on public.medlemmar for select to authenticated using (user_id = auth.uid());

-- 2. Inbjudningar: en kod per länk, kan bara användas en gång
create table if not exists public.inbjudningar (
  kod text primary key,
  skapad_av uuid not null default auth.uid() references auth.users on delete cascade,
  skapad timestamptz not null default now(),
  anvand_av uuid references auth.users on delete set null,
  anvand timestamptz
);
alter table public.inbjudningar enable row level security;
drop policy if exists "egna inbjudningar" on public.inbjudningar;
create policy "egna inbjudningar" on public.inbjudningar for select to authenticated using (skapad_av = auth.uid());
drop policy if exists "skapa inbjudan" on public.inbjudningar;
-- Bara medlemmar får bjuda in, högst 5 inbjudningar var
create policy "skapa inbjudan" on public.inbjudningar for insert to authenticated with check (
  skapad_av = auth.uid()
  and exists (select 1 from public.medlemmar m where m.user_id = auth.uid())
  and (select count(*) from public.inbjudningar i where i.skapad_av = auth.uid()) < 5
);
drop policy if exists "ta bort oanvänd" on public.inbjudningar;
create policy "ta bort oanvänd" on public.inbjudningar for delete to authenticated using (skapad_av = auth.uid() and anvand_av is null);

-- 3. Funktioner
create or replace function public.ar_medlem() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.medlemmar where user_id = auth.uid());
$$;

-- Använd en inbjudan: true om koden gällde (eller om kontot redan är medlem)
create or replace function public.anvand_inbjudan(p_kod text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_av uuid;
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from public.medlemmar where user_id = auth.uid()) then return true; end if;
  update public.inbjudningar set anvand_av = auth.uid(), anvand = now()
    where kod = upper(trim(p_kod)) and anvand_av is null returning skapad_av into v_av;
  if v_av is null then return false; end if;
  insert into public.medlemmar (user_id, inbjuden_av, kod) values (auth.uid(), v_av, upper(trim(p_kod)));
  return true;
end; $$;

revoke all on function public.anvand_inbjudan(text) from public;
grant execute on function public.anvand_inbjudan(text) to authenticated;
grant execute on function public.ar_medlem() to authenticated;

-- 4. Alla befintliga konton blir medlemmar
insert into public.medlemmar (user_id) select id from auth.users on conflict do nothing;

notify pgrst, 'reload schema';
