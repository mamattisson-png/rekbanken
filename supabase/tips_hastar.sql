-- Vilka hästar tipsen nämner och i vilken roll. Bara häst, avdelning, roll och källa, aldrig texten.
create table if not exists tips_hastar (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lank text not null,
  kalla text,
  datum date,
  spel text,
  avd int,
  nr int,
  hast text,
  hast_kort text not null,
  roll text,
  i_rubrik boolean,
  antal int,
  sparad timestamptz not null default now(),
  unique (user_id, lank, hast_kort)
);
alter table tips_hastar enable row level security;
drop policy if exists "egna tipshästar" on tips_hastar;
create policy "egna tipshästar" on tips_hastar for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
