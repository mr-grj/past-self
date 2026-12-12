create table if not exists public.daily_scores (
  day        date        not null,
  player     uuid        not null,
  name       text        not null check (name ~ '^[A-Za-z0-9 _.-]{2,14}$'),
  score      int         not null check (score >= 0),
  gems       int         not null default 0,
  time_s     real        not null default 0,
  replay     text        not null check (char_length(replay) <= 60000),
  created_at timestamptz not null default now(),
  primary key (day, player)
);
create index if not exists daily_scores_rank on public.daily_scores (day, score desc, created_at);

alter table public.daily_scores enable row level security;
revoke all on public.daily_scores from anon, authenticated;

create or replace function public.submit_daily(
  p_player uuid, p_name text, p_day date, p_score int, p_gems int, p_time real, p_replay text
) returns int
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'utc')::date;
  my_score int;
begin
  if p_day not between today - 1 and today then raise exception 'day closed'; end if;
  if p_name !~ '^[A-Za-z0-9 _.-]{2,14}$' then raise exception 'bad name'; end if;
  if p_score < 0 or p_time <= 0 or p_score > 200 * p_time + 200 then raise exception 'implausible'; end if;
  if char_length(p_replay) > 60000 then raise exception 'replay too long'; end if;

  insert into daily_scores as s (day, player, name, score, gems, time_s, replay)
  values (p_day, p_player, p_name, p_score, p_gems, p_time, p_replay)
  on conflict (day, player) do update
    set name = excluded.name, score = excluded.score, gems = excluded.gems,
        time_s = excluded.time_s, replay = excluded.replay, created_at = now()
    where excluded.score > s.score;

  update daily_scores set name = p_name where day = p_day and player = p_player and name <> p_name;
  select score into my_score from daily_scores where day = p_day and player = p_player;
  return (select count(*) + 1 from daily_scores where day = p_day and score > my_score);
end $$;

create or replace function public.top_daily(p_day date, p_limit int default 50, p_player uuid default null)
returns table (rank bigint, name text, score int, gems int, time_s real, replay text, is_me boolean)
language sql stable security definer set search_path = public as $$
  select rank() over (order by score desc) as rank,
         name, score, gems, time_s, replay, (player = p_player) as is_me
  from daily_scores
  where day = p_day
  order by score desc, created_at
  limit least(greatest(p_limit, 1), 100);
$$;

create or replace function public.my_daily(p_day date, p_player uuid)
returns table (rank bigint, name text, score int, gems int, time_s real, replay text)
language sql stable security definer set search_path = public as $$
  select (select count(*) + 1 from daily_scores o where o.day = p_day and o.score > d.score) as rank,
         d.name, d.score, d.gems, d.time_s, d.replay
  from daily_scores d
  where d.day = p_day and d.player = p_player;
$$;

create or replace function public.top_daily_lite(p_day date, p_limit int default 50, p_player uuid default null)
returns table (rank bigint, name text, score int, rid text, is_me boolean)
language sql stable security definer set search_path = public as $$
  select rank() over (order by score desc) as rank, name, score, md5(replay) as rid, (player = p_player) as is_me
  from daily_scores
  where day = p_day
  order by score desc, created_at
  limit least(greatest(p_limit, 1), 100);
$$;

create or replace function public.daily_replays(p_day date, p_rids text[])
returns table (rid text, replay text)
language sql stable security definer set search_path = public as $$
  select md5(replay), replay
  from daily_scores
  where day = p_day and md5(replay) = any(p_rids[1:100]);
$$;

grant usage on schema public to anon;

revoke all on function public.submit_daily(uuid, text, date, int, int, real, text) from public;
revoke all on function public.top_daily(date, int, uuid) from public;
grant execute on function public.submit_daily(uuid, text, date, int, int, real, text) to anon;
grant execute on function public.top_daily(date, int, uuid) to anon;
revoke all on function public.my_daily(date, uuid) from public;
grant execute on function public.my_daily(date, uuid) to anon;
revoke all on function public.top_daily_lite(date, int, uuid) from public;
revoke all on function public.daily_replays(date, text[]) from public;
grant execute on function public.top_daily_lite(date, int, uuid) to anon;
grant execute on function public.daily_replays(date, text[]) to anon;
