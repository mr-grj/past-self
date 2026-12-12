create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create table if not exists backup.daily_scores_pre_launch as table public.daily_scores;
create table if not exists backup.names_pre_launch as table private.names;
select (select count(*) from public.daily_scores) as live_scores,
       (select count(*) from backup.daily_scores_pre_launch) as backed_up_scores,
       (select count(*) from private.names) as live_names,
       (select count(*) from backup.names_pre_launch) as backed_up_names;
