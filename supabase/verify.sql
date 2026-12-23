create or replace function pg_temp.cron_job() returns text language plpgsql as $$
begin
  if to_regclass('cron.job') is null then return 'pg_cron not enabled'; end if;
  return coalesce((select schedule from cron.job where jobname = 'past-self-prune'), 'missing');
end $$;
create or replace function pg_temp.cron_last() returns text language plpgsql as $$
begin
  if to_regclass('cron.job_run_details') is null then return 'pg_cron not enabled'; end if;
  return coalesce((select d.status || ' at ' || d.end_time from cron.job_run_details d join cron.job j on j.jobid = d.jobid
                   where j.jobname = 'past-self-prune' order by d.end_time desc nulls last limit 1), 'not run yet');
end $$;
select 'names up to 20 characters' as check, public.name_free('TwentyCharName_XYZ12', gen_random_uuid())::text as result, 'true' as expected
union all select 'offensive names refused', public.name_free('Sh1t_Head', gen_random_uuid())::text, 'false'
union all select 'offensive names refused when spaced out', (public.name_free('r a p e', gen_random_uuid()) or public.name_free('ass hole', gen_random_uuid()) or public.name_free('NaziHunter', gen_random_uuid()))::text, 'false'
union all select 'real names containing rude letters allowed', (public.name_free('Dani Garcia', gen_random_uuid()) and public.name_free('Therapist', gen_random_uuid()) and public.name_free('Nazir', gen_random_uuid())
  and public.name_free('Fukuda', gen_random_uuid()) and public.name_free('Matsushita', gen_random_uuid()) and public.name_free('Thomas Lutz', gen_random_uuid()))::text, 'true'
union all select 'my_rank available', (to_regprocedure('public.my_rank(date,uuid)') is not null)::text, 'true'
union all select 'old my_daily still available', (to_regprocedure('public.my_daily(date,uuid)') is not null)::text, 'true'
union all select 'anon cannot read the table', has_table_privilege('anon', 'public.daily_scores', 'select')::text, 'false'
union all select 'anon cannot use the private schema', has_schema_privilege('anon', 'private', 'usage')::text, 'false'
union all select 'anon can call every RPC', (has_function_privilege('anon', 'public.submit_daily(uuid,text,date,int,int,real,text)', 'execute')
  and has_function_privilege('anon', 'public.top_daily_lite(date,int,uuid)', 'execute') and has_function_privilege('anon', 'public.daily_replays(date,text[])', 'execute')
  and has_function_privilege('anon', 'public.my_rank(date,uuid)', 'execute') and has_function_privilege('anon', 'public.my_daily(date,uuid)', 'execute')
  and has_function_privilege('anon', 'public.name_free(text,uuid)', 'execute'))::text, 'true'
union all select 'anon cannot call private helpers', has_function_privilege('anon', 'private.prune()', 'execute')::text, 'false'
union all select 'rows older than 7 days', (select count(*) from public.daily_scores where day < (now() at time zone 'utc')::date - 7)::text, '0 after the first prune'
union all select 'rate-limit rows older than 1 hour', (select count(*) from private.rate where bucket < now() - interval '1 hour')::text, '0 after the first prune'
union all select 'replays use the rules of their day', (private.rules_for(date '2026-12-17') = 1 and private.rules_for(date '2026-12-18') = 2 and private.rules_for(date '2026-12-19') = 3 and private.rules_for(date '2026-12-26') = 3 and private.rules_for(date '2026-12-27') = 4 and private.rules_for(date '2027-01-02') = 4 and private.rules_for(date '2027-01-03') = 5 and private.replay_rules('BQEAAAAA') = 5 and private.replay_rules('BAEAAAAA') = 4 and private.replay_rules('AwEAAAAA') = 3 and private.replay_rules('AgEAAAAA') = 2 and private.replay_rules('AQEAAAAA') = 1)::text, 'true'
union all select 'every rules version parses', ((select steps from private.replay_info('AQEHAAAAFAVjb21ldAdjcmltc29uBlZlcmlmeQAN')) = 3 and (select steps from private.replay_info('AgEHAAAAFAVjb21ldAdjcmltc29uBlZlcmlmeQAN')) = 3 and (select steps from private.replay_info('AwEHAAAAFAVjb21ldAdjcmltc29uBlZlcmlmeQAN')) = 3 and (select steps from private.replay_info('BAEHAAAAFAVjb21ldAdjcmltc29uBlZlcmlmeQAN')) = 3 and (select steps from private.replay_info('BQEHAAAAFAVjb21ldAdjcmltc29uBlZlcmlmeQAN')) = 3)::text, 'true'
union all select 'prune schedule', pg_temp.cron_job(), '17 * * * *'
union all select 'last scheduled prune', pg_temp.cron_last(), 'succeeded at <time>';
