-- Gör tipsdatan gemensam: alla inloggade bidrar till samma tabeller och ser samma facit.
-- Dubbletter (samma tips eller samma häst i samma tips) slås ihop till en rad.
delete from tips_logg a using tips_logg b where a.lank = b.lank and a.id > b.id;
alter table tips_logg drop constraint if exists tips_logg_user_id_lank_key;
alter table tips_logg add constraint tips_logg_lank_key unique (lank);
drop policy if exists "egna tips" on tips_logg;
drop policy if exists "alla läser tips" on tips_logg;
drop policy if exists "alla sparar tips" on tips_logg;
create policy "alla läser tips" on tips_logg for select to authenticated using (true);
create policy "alla sparar tips" on tips_logg for insert to authenticated with check (auth.uid() = user_id);

delete from tips_hastar a using tips_hastar b where a.lank = b.lank and a.hast_kort = b.hast_kort and a.id > b.id;
alter table tips_hastar drop constraint if exists tips_hastar_user_id_lank_hast_kort_key;
alter table tips_hastar add constraint tips_hastar_lank_hast_kort_key unique (lank, hast_kort);
drop policy if exists "egna tipshästar" on tips_hastar;
drop policy if exists "alla läser tipshästar" on tips_hastar;
drop policy if exists "alla sparar tipshästar" on tips_hastar;
create policy "alla läser tipshästar" on tips_hastar for select to authenticated using (true);
create policy "alla sparar tipshästar" on tips_hastar for insert to authenticated with check (auth.uid() = user_id);
