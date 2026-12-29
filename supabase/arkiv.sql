-- Fyller arkivet i Neon (travdagar 2011–2023) i lugnt tempo: Supabase anropar Rekbanken varannan minut.
-- Kräver att cron.sql och notiser.sql redan är körda.
select cron.unschedule('rekbanken-arkiv') where exists (select 1 from cron.job where jobname = 'rekbanken-arkiv');
select cron.schedule('rekbanken-arkiv', '*/2 * * * *', $$
  select net.http_get(
    url := 'https://rekbanken.vercel.app/api/arkiv/fyll',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select nyckel from public.cron_nyckel limit 1)),
    timeout_milliseconds := 60000
  );
$$);
