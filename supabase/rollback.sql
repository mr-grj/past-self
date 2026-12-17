do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'past-self-prune') then
      perform cron.unschedule('past-self-prune');
    end if;
  end if;
end $$;
drop function if exists public.my_rank(date, uuid);
drop function if exists private.replay_rules(text);
drop function if exists private.rules_for(date);
drop function if exists private.prune();
drop function if exists private.hit(text, int, int);
drop function if exists private.name_ok(text);
drop function if exists private.client_ip_hash();
drop table if exists private.rate;
drop index if exists public.daily_scores_player;
