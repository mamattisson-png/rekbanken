-- Skydd: inget delas mellan konton utom ATG-data, och den kan bara servern skriva.
-- KÖR FÖRST NÄR SUPABASE_SERVICE_ROLE_KEY ligger i Vercel och appen är omstartad (redeploy).
-- Annars kan webbläsaren inte längre fylla på travdatabasen.

-- 1) ATG-data: alla inloggade får läsa, ingen får skriva (servern skriver med sin egen nyckel)
drop policy if exists "alla inloggade skriver" on public.trav_starter;
drop policy if exists "alla inloggade uppdaterar" on public.trav_starter;
drop policy if exists "alla inloggade skriver" on public.trav_dagar;
drop policy if exists "alla inloggade uppdaterar" on public.trav_dagar;
drop policy if exists "alla inloggade skriver" on public.hastinfo;
drop policy if exists "alla inloggade uppdaterar" on public.hastinfo;

-- 2) Svar på förslag: var och en ser bara sina egna, utom administratören som ser alla
create table if not exists public.rekbanken_admin (email text primary key);
alter table public.rekbanken_admin enable row level security;
create or replace function public.ar_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.rekbanken_admin where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')))
$$;
drop policy if exists "alla inloggade läser beslut" on public.forslag_beslut;
drop policy if exists "egna beslut läsa" on public.forslag_beslut;
create policy "egna beslut läsa" on public.forslag_beslut for select using (auth.uid() = user_id or public.ar_admin());

notify pgrst, 'reload schema';
