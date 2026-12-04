-- Lumber & Canopy: keep the free-plan Supabase project from being paused.
--
-- Supabase pauses free projects after 7 days without activity, and activity means requests
-- that reach the database from outside (the REST API, a client, a direct connection).
-- Run this once in the SQL editor. It does two things:
--
--   1. public.ping(): a harmless function the anon key may call, so a scheduled job outside
--      Supabase (.github/workflows/keep-supabase-awake.yml) can create real activity with
--      POST /rest/v1/rpc/ping. It reads nothing from the game's tables.
--
--   2. A pg_cron job inside the database that runs a trivial query every three days.
--      Supabase counts external requests, so this alone may NOT be enough to avoid pausing;
--      keep it as a cheap backup next to the GitHub Actions job.
--      pg_cron must be enabled first: Dashboard > Database > Extensions > pg_cron (or the
--      "create extension" line below, which works in the SQL editor on current projects).

-- 1. The ping function ------------------------------------------------------------------

create or replace function public.ping()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select 'pong ' || to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
$$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;

comment on function public.ping() is
  'Keep-alive for the free plan. Called by the scheduled job in .github/workflows/keep-supabase-awake.yml.';

-- 2. The pg_cron backup ------------------------------------------------------------------

create extension if not exists pg_cron;

-- Replace the job if it already exists, so this file can be run again safely.
select cron.unschedule(jobid) from cron.job where jobname = 'lumber-canopy-keepalive';

select cron.schedule(
  'lumber-canopy-keepalive',
  '30 9 */3 * *',                       -- 09:30 UTC every three days
  $$ select count(*) from public.profiles; $$
);

-- Check it later with:  select jobname, schedule, active from cron.job;
--                       select * from cron.job_run_details order by start_time desc limit 5;
