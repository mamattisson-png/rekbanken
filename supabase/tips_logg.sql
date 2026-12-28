-- Sparar rubrikerna från tipsflödena (bara rubrik, källa, länk och datum) så att
-- vi senare kan mäta om hästar som experterna pekar ut vinner oftare än oddset säger.
create table if not exists tips_logg (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lank text not null,
  titel text not null,
  kalla text,
  typ text,
  spel text,
  datum date,
  pub timestamptz,
  sparad timestamptz not null default now(),
  unique (user_id, lank)
);
alter table tips_logg enable row level security;
drop policy if exists "egna tips" on tips_logg;
create policy "egna tips" on tips_logg for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
