create table if not exists public.daily_scores (
  day        date        not null,
  player     uuid        not null,
  name       text        not null check (name ~ '^[A-Za-z0-9 _.-]{2,20}$'),
  score      int         not null check (score >= 0),
  gems       int         not null default 0,
  time_s     real        not null default 0,
  replay     text        not null check (char_length(replay) <= 60000),
  created_at timestamptz not null default now(),
  primary key (day, player)
);
alter table public.daily_scores add column if not exists rid text generated always as (md5(replay)) stored;
create index if not exists daily_scores_rank on public.daily_scores (day, score desc, created_at);
create index if not exists daily_scores_rid on public.daily_scores (day, rid);
create index if not exists daily_scores_player on public.daily_scores (day, player);
alter table public.daily_scores drop constraint if exists daily_scores_name_check;
alter table public.daily_scores add constraint daily_scores_name_check check (name ~ '^[A-Za-z0-9 _.-]{2,20}$');

alter table public.daily_scores enable row level security;
revoke all on public.daily_scores from public, anon, authenticated;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_salt (id int primary key default 1 check (id = 1), salt text not null default gen_random_uuid()::text);
insert into private.app_salt (id) values (1) on conflict do nothing;

create table if not exists private.submit_quota (
  day     date not null,
  ip_hash text not null,
  players int  not null default 0,
  primary key (day, ip_hash)
);

create table if not exists private.rate (
  bucket  timestamptz not null,
  ip_hash text        not null,
  fn      text        not null,
  hits    int         not null default 0,
  primary key (bucket, ip_hash, fn)
);

create or replace function private.client_ip_hash() returns text
language plpgsql stable set search_path = '' as $$
declare
  hdr json := nullif(current_setting('request.headers', true), '')::json;
  ip text;
begin
  ip := coalesce(hdr->>'cf-connecting-ip', hdr->>'x-real-ip', nullif(trim(split_part(hdr->>'x-forwarded-for', ',', 1)), ''));
  if ip is null then return null; end if;
  return encode(sha256(convert_to(ip || '|' || (select salt from private.app_salt), 'UTF8')), 'hex');
end $$;

create or replace function private.hit(p_fn text, p_cost int, p_limit int) returns void
language plpgsql volatile set search_path = '' as $$
declare
  h text := private.client_ip_hash();
  used int;
begin
  if h is null or p_cost <= 0 then return; end if;
  insert into private.rate as r (bucket, ip_hash, fn, hits)
  values (date_trunc('minute', now()), h, p_fn, p_cost)
  on conflict (bucket, ip_hash, fn) do update set hits = r.hits + p_cost
  returning hits into used;
  if used > p_limit then raise exception 'rate limited'; end if;
  if random() < 0.02 then delete from private.rate where bucket < now() - interval '10 minutes'; end if;
end $$;

create or replace function private.name_ok(p_name text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  s text;
  w text;
begin
  if p_name is null or p_name !~ '^[A-Za-z0-9 _.-]{2,20}$' then return false; end if;
  s := translate(lower(regexp_replace(p_name, '([a-z])([A-Z])', '\1 \2', 'g')), '013457', 'oieast');
  s := trim(regexp_replace(s, '[ _.-]+', ' ', 'g'));
  s := regexp_replace(s, '(?<=(^| )[a-z]) (?=[a-z]( |$))', '', 'g');
  foreach w in array array['fuck', 'nigg', 'fagg', 'retard', 'whore', 'slut', 'bitch', 'hitler', 'porn', 'vagina', 'pussy',
                           'tranny', 'jizz', 'molest', 'kkk', 'killyourself', 'asshole', 'bastard'] loop
    if s ~ w or s ~ ('(^| )' || regexp_replace(w, '(.)(?=.)', '\1 ?', 'g') || '( |$)') then return false; end if;
  end loop;
  return s !~ '(?<!k)shit(?![aou]|su)|fuk(?![au])|(?<![acdegt])rap(e|ist)|(?<!ashke)nazi(?![afhklmr])|(?<!tor)pedo(?![mn])|(?<!van ?)dyke|(?<!s)wank(?!h)|twat(?!er)|niga(?!m)|kike|cunt(?!hor)|penis(?!to)';
end $$;

create or replace function private.prune() returns void
language sql volatile set search_path = '' as $$
  delete from public.daily_scores
  where ctid in (select ctid from public.daily_scores where day < (now() at time zone 'utc')::date - 7 limit 5000);
  delete from private.rate where bucket < now() - interval '1 hour';
  delete from private.submit_quota where day < (now() at time zone 'utc')::date - 1;
$$;

create or replace function private.name_key(p_name text) returns text
language sql immutable set search_path = '' as $$
  select translate(lower(p_name), ' .-', '___');
$$;

create table if not exists private.names (
  key        text        primary key,
  player     uuid        not null unique,
  claimed_at timestamptz not null default now()
);

insert into private.names (key, player, claimed_at)
select distinct on (c.key) c.key, c.player, f.first_at
from (
  select distinct on (player) player, private.name_key(name) as key
  from public.daily_scores
  order by player, day desc, created_at desc
) c
cross join lateral (
  select min(d.created_at) as first_at
  from public.daily_scores d
  where d.player = c.player and private.name_key(d.name) = c.key
) f
order by c.key, f.first_at
on conflict do nothing;

create or replace function private.imul32(a bigint, b bigint) returns bigint
language sql immutable set search_path = '' as $$
  select ((a * (b & 65535)) + (((a * (b >> 16)) & 65535) << 16)) & 4294967295;
$$;

create or replace function private.daily_seed(p_day date) returns bigint
language plpgsql immutable set search_path = '' as $$
declare
  h bigint := (2166136261 # (extract(year from p_day)::bigint * 10000 + extract(month from p_day)::bigint * 100 + extract(day from p_day)::bigint)) & 4294967295;
begin
  h := private.imul32(h # (h >> 16), 2246822507);
  h := private.imul32(h # (h >> 13), 3266489909);
  return h # (h >> 16);
end $$;

create or replace function private.replay_info(p_replay text, out daily boolean, out seed bigint, out daily_number bigint, out score bigint, out steps bigint)
language plpgsql immutable set search_path = '' as $$
declare
  b bytea;
  n int;
  i int := 0;
  f int := 0;
  v bigint;
  m bigint;
  c int;
begin
  if p_replay is null or p_replay !~ '^[A-Za-z0-9_-]+$' or length(p_replay) % 4 = 1 then raise exception 'bad replay'; end if;
  b := decode(rpad(translate(p_replay, '-_', '+/'), (length(p_replay) + 3) / 4 * 4, '='), 'base64');
  n := length(b);
  if n < 6 or get_byte(b, 0) not in (1, 2, 3, 4, 5) then raise exception 'bad replay'; end if;
  daily := (get_byte(b, 1) & 1) = 1;
  seed := get_byte(b, 2)::bigint | (get_byte(b, 3)::bigint << 8) | (get_byte(b, 4)::bigint << 16) | (get_byte(b, 5)::bigint << 24);
  i := 6;
  steps := 0;
  while i < n or f < 5 loop
    v := 0; m := 1;
    if f in (1, 2, 3) then
      if i >= n then raise exception 'bad replay'; end if;
      i := i + 1 + get_byte(b, i);
      if i > n then raise exception 'bad replay'; end if;
    else
      loop
        if i >= n then raise exception 'bad replay'; end if;
        c := get_byte(b, i); i := i + 1;
        v := v + (c & 127) * m; m := m * 128;
        exit when c < 128 or m >= 562949953421312;
      end loop;
      if f = 0 then daily_number := v;
      elsif f = 4 then score := v;
      else
        if v % 4 = 3 or v / 4 < 1 then raise exception 'bad replay'; end if;
        steps := steps + v / 4;
        if steps > 216000 then raise exception 'bad replay'; end if;
      end if;
    end if;
    f := f + 1;
  end loop;
end $$;

create or replace function private.replay_rules(p_replay text) returns int
language sql immutable set search_path = '' as $$
  select get_byte(decode(translate(substr(p_replay, 1, 4), '-_', '+/'), 'base64'), 0)
$$;

create or replace function private.rules_for(p_day date) returns int
language sql immutable set search_path = '' as $$
  select case when p_day >= date '2027-01-03' then 5 when p_day >= date '2026-12-27' then 4 when p_day >= date '2026-12-19' then 3 when p_day >= date '2026-12-18' then 2 else 1 end
$$;

create or replace function private.check_replay(p_day date, p_score int, p_gems int, p_replay text) returns real
language plpgsql immutable set search_path = '' as $$
declare
  info record;
  t real;
begin
  if p_replay is null or char_length(p_replay) > 60000 then raise exception 'replay too long'; end if;
  select * into info from private.replay_info(p_replay);
  if not info.daily or info.seed <> private.daily_seed(p_day)
     or info.daily_number <> (p_day - date '2026-12-01') + 1 or info.score <> p_score
     or private.replay_rules(p_replay) <> private.rules_for(p_day) then
    raise exception 'replay mismatch';
  end if;
  t := round(info.steps / 120.0, 1);
  if p_score < 0 or p_gems < 0 or p_gems::bigint * 10 > p_score or p_score > 200 * t + 200 then raise exception 'implausible'; end if;
  return t;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;

do $$
declare
  r record;
begin
  for r in select day, player, score, gems, replay from public.daily_scores where day >= (now() at time zone 'utc')::date - 1 loop
    begin
      perform private.check_replay(r.day, r.score, r.gems, r.replay);
    exception when others then
      delete from public.daily_scores where day = r.day and player = r.player;
    end;
  end loop;
end $$;

create or replace function public.submit_daily(
  p_player uuid, p_name text, p_day date, p_score int, p_gems int, p_time real, p_replay text
) returns int
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  t real;
  my_score int;
  ip text;
  used int;
begin
  if p_player is null or p_day is null or p_score is null or p_gems is null then raise exception 'bad request'; end if;
  perform private.hit('submit', 1, 30);
  if p_day not between today - 1 and today then raise exception 'day closed'; end if;
  if not private.name_ok(p_name) then raise exception 'bad name'; end if;
  t := private.check_replay(p_day, p_score, p_gems, p_replay);

  if exists (select 1 from private.names where key = private.name_key(p_name) and player <> p_player) then raise exception 'name taken'; end if;
  if not exists (select 1 from private.names where key = private.name_key(p_name)) then
    delete from private.names where player = p_player;
    insert into private.names (key, player) values (private.name_key(p_name), p_player) on conflict do nothing;
    if not found then raise exception 'name taken'; end if;
  end if;

  if not exists (select 1 from public.daily_scores where day = p_day and player = p_player) then
    ip := private.client_ip_hash();
    if ip is not null then
      insert into private.submit_quota as q (day, ip_hash, players)
      values (p_day, ip, 1)
      on conflict (day, ip_hash) do update set players = q.players + 1
      returning players into used;
      if used > 30 then raise exception 'too many players from this network today'; end if;
      delete from private.submit_quota where day < today - 1;
    end if;
  end if;

  insert into public.daily_scores as s (day, player, name, score, gems, time_s, replay)
  values (p_day, p_player, p_name, p_score, p_gems, t, p_replay)
  on conflict (day, player) do update
    set name = excluded.name, score = excluded.score, gems = excluded.gems,
        time_s = excluded.time_s, replay = excluded.replay, created_at = now()
    where excluded.score > s.score;

  update public.daily_scores set name = p_name where day = p_day and player = p_player and name <> p_name;
  if random() < 0.01 then perform private.prune(); end if;
  select score into my_score from public.daily_scores where day = p_day and player = p_player;
  return (select count(*) + 1 from public.daily_scores where day = p_day and score > my_score);
end $$;

drop function if exists public.top_daily(date, int, uuid);

create or replace function public.my_daily(p_day date, p_player uuid)
returns table (rank bigint, name text, score int, gems int, time_s real, replay text)
language sql stable security definer set search_path = '' as $$
  select (select count(*) + 1 from public.daily_scores o where o.day = p_day and o.score > d.score) as rank,
         d.name, d.score, d.gems, d.time_s, d.replay
  from public.daily_scores d
  where d.day = p_day and d.player = p_player;
$$;

create or replace function public.my_rank(p_day date, p_player uuid)
returns table (rank bigint, name text, score int, rid text)
language sql stable security definer set search_path = '' as $$
  select (select count(*) + 1 from public.daily_scores o where o.day = p_day and o.score > d.score) as rank,
         d.name, d.score, d.rid
  from public.daily_scores d
  where d.day = p_day and d.player = p_player;
$$;

create or replace function public.top_daily_lite(p_day date, p_limit int default 50, p_player uuid default null)
returns table (rank bigint, name text, score int, rid text, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by score desc) as rank, name, score, rid, (player = p_player) as is_me
  from public.daily_scores
  where day = p_day
  order by score desc, created_at
  limit least(greatest(p_limit, 1), 100);
$$;

create or replace function public.name_free(p_name text, p_player uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select private.name_ok(p_name)
     and not exists (select 1 from private.names n where n.key = private.name_key(p_name) and n.player is distinct from p_player);
$$;

create or replace function public.daily_replays(p_day date, p_rids text[])
returns table (rid text, replay text)
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.hit('replays', least(coalesce(cardinality(p_rids), 0), 60), 600);
  return query
    select d.rid, d.replay
    from public.daily_scores d
    where d.day = p_day and d.rid = any(p_rids[1:60]);
end $$;

grant usage on schema public to anon;

revoke all on function public.submit_daily(uuid, text, date, int, int, real, text) from public, anon, authenticated;
revoke all on function public.my_daily(date, uuid) from public, anon, authenticated;
revoke all on function public.my_rank(date, uuid) from public, anon, authenticated;
revoke all on function public.top_daily_lite(date, int, uuid) from public, anon, authenticated;
revoke all on function public.daily_replays(date, text[]) from public, anon, authenticated;
revoke all on function public.name_free(text, uuid) from public, anon, authenticated;
grant execute on function public.submit_daily(uuid, text, date, int, int, real, text) to anon, authenticated;
grant execute on function public.my_daily(date, uuid) to anon, authenticated;
grant execute on function public.my_rank(date, uuid) to anon, authenticated;
grant execute on function public.top_daily_lite(date, int, uuid) to anon, authenticated;
grant execute on function public.daily_replays(date, text[]) to anon, authenticated;
grant execute on function public.name_free(text, uuid) to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('past-self-prune', '17 * * * *', 'select private.prune()');
  end if;
end $$;
