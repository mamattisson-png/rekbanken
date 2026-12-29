-- Notiser om värdespel före start (web push).
-- Kör hela blocket en gång i Supabase SQL Editor. Kräver att cron.sql redan är körd (tabellen cron_nyckel).

-- 1. Enheter som vill ha notiser. Varje telefon eller dator har en egen rad.
create table if not exists public.push_prenumeration (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh text not null,
  auth text not null,
  minuter int not null default 60,
  skapad timestamptz not null default now()
);
alter table public.push_prenumeration enable row level security;
drop policy if exists "egna enheter" on public.push_prenumeration;
create policy "egna enheter" on public.push_prenumeration for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2. Vilka notiser som redan har skickats, så att samma lopp aldrig skickas två gånger
create table if not exists public.push_skickat (
  endpoint text not null,
  nyckel text not null,
  skickat timestamptz not null default now(),
  primary key (endpoint, nyckel)
);
alter table public.push_skickat enable row level security;

-- 3. Funktioner för servern. Alla kräver den hemliga nyckeln.
create or replace function public.cron_push_lista(p_nyckel text)
returns table (endpoint text, p256dh text, auth text, minuter int)
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.cron_nyckel where nyckel = p_nyckel) then raise exception 'fel nyckel'; end if;
  return query select p.endpoint, p.p256dh, p.auth, p.minuter from public.push_prenumeration p;
end; $$;

create or replace function public.cron_push_markera(p_nyckel text, p_endpoint text, p_lopp text)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.cron_nyckel where nyckel = p_nyckel) then raise exception 'fel nyckel'; end if;
  insert into public.push_skickat (endpoint, nyckel) values (p_endpoint, p_lopp) on conflict do nothing;
  if not found then return false; end if;
  delete from public.push_skickat where skickat < now() - interval '3 days';
  return true;
end; $$;

create or replace function public.cron_push_ta_bort(p_nyckel text, p_endpoint text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.cron_nyckel where nyckel = p_nyckel) then raise exception 'fel nyckel'; end if;
  delete from public.push_prenumeration where endpoint = p_endpoint;
end; $$;

create or replace function public.cron_starter(p_nyckel text, p_kort text[], p_fran date)
returns setof public.trav_starter
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.cron_nyckel where nyckel = p_nyckel) then raise exception 'fel nyckel'; end if;
  return query select * from public.trav_starter
    where hast_kort = any(p_kort) and struken = false and datum >= p_fran and res is not null;
end; $$;

revoke all on function public.cron_push_lista(text) from public;
revoke all on function public.cron_push_markera(text, text, text) from public;
revoke all on function public.cron_push_ta_bort(text, text) from public;
revoke all on function public.cron_starter(text, text[], date) from public;
grant execute on function public.cron_push_lista(text) to anon;
grant execute on function public.cron_push_markera(text, text, text) to anon;
grant execute on function public.cron_push_ta_bort(text, text) to anon;
grant execute on function public.cron_starter(text, text[], date) to anon;

-- 4. Kontrollen var femte minut, med Supabase egen schemaläggare
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('rekbanken-notiser') where exists (select 1 from cron.job where jobname = 'rekbanken-notiser');
select cron.schedule('rekbanken-notiser', '*/5 * * * *', $$
  select net.http_get(
    url := 'https://rekbanken.vercel.app/api/cron/notiser',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select nyckel from public.cron_nyckel limit 1)),
    timeout_milliseconds := 60000
  );
$$);

notify pgrst, 'reload schema';
