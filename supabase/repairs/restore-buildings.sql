-- Repair: put back a player's finished cabin and greenhouse.
--
-- Before the fix (see CHANGELOG, "Saves no longer lose the cabin and greenhouse"), a remount
-- of the game (Fast Refresh in `next dev`) replaced the 3D engine with an empty one while the store
-- kept the player's progress, and autosave wrote both together: items kept, but the cabin and
-- greenhouse back at the plot and the clock back on day 1.
--
-- This marks the cabin finished, marks the greenhouse finished if the save still records the day it
-- was finished (`greenhouse.builtDay`, which the bug didn't touch), puts the day back to the latest
-- day the journal, otter or greenhouse records, and stamps a fresh `savedAt` so the server copy wins
-- over the browser's backup on the next load. Everything else in the save is left as it is.
--
-- How to use, in the Supabase SQL editor:
--   1. Close every game tab for this player (live site and localhost), or an open tab saves over it.
--   2. Put the player's email in BOTH `params` lines below.
--   3. Highlight and run step 1 on its own; check one row comes back.
--   4. Run step 2. It commits straight away; its output shows the new values.

-- 1) Look first: what the row holds now.
with params as (select 'player@example.com'::text as email)
select
  p.updated_at,
  p.state->'cabin'                  as cabin,
  p.state->'greenhouseBuild'        as greenhouse_build,
  p.state->'greenhouse'->'builtDay' as greenhouse_built_day,
  p.state->'clock'                  as clock,
  p.state->>'savedAt'               as saved_at
from public.progress p
join auth.users u on u.id = p.user_id
where u.email = (select email from params);

-- 2) Fix: both buildings finished, the day put back, and a fresh savedAt so this beats the
--    browser's backup copy on the next load.
begin;

with params as (select 'player@example.com'::text as email),
target as (
  select
    p.user_id,
    p.state,
    greatest(
      coalesce((p.state->'clock'->>'day')::int, 1),
      coalesce((p.state->'greenhouse'->>'builtDay')::int, 1),
      coalesce((
        select max(d.v::numeric)::int from (
          select value as v from jsonb_each_text(coalesce(p.state->'journal'->'plants',  '{}'))
          union all select value from jsonb_each_text(coalesce(p.state->'journal'->'gifts',   '{}'))
          union all select value from jsonb_each_text(coalesce(p.state->'journal'->'finds',   '{}'))
          union all select value from jsonb_each_text(coalesce(p.state->'journal'->'weather', '{}'))
          union all select p.state->'journal'->'otter'->>k
            from unnest(array['met', 'friend', 'goodFriend', 'bestFriend']) as k
        ) d
        where d.v is not null
      ), 1)
    ) as day
  from public.progress p
  join auth.users u on u.id = p.user_id
  where u.email = (select email from params)
)
update public.progress p
set
  state = t.state || jsonb_build_object(
    'cabin', '{"phase":"done","stageIndex":7,"stageT":0,"paidStage":6}'::jsonb,
    -- Only if the greenhouse had been finished (the store keeps the day it was finished).
    'greenhouseBuild', case
      when t.state->'greenhouse'->'builtDay' is not null and t.state->'greenhouse'->>'builtDay' <> 'null'
        then '{"phase":"done","stageIndex":7,"stageT":0,"paidStage":6}'::jsonb
      else t.state->'greenhouseBuild'
    end,
    -- Morning of the restored day. Elapsed hours start at 0 at 8:00 on day 1.
    'clock', jsonb_build_object(
      'hour', 8,
      'day', t.day,
      'elapsed', greatest(coalesce((t.state->'clock'->>'elapsed')::numeric, 0), (t.day - 1) * 24)
    ),
    'savedAt', to_jsonb(to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
  ),
  updated_at = now()
from target t
where p.user_id = t.user_id
returning
  p.state->'cabin'           as cabin,
  p.state->'greenhouseBuild' as greenhouse_build,
  p.state->'clock'           as clock,
  p.state->>'savedAt'        as saved_at;

commit;
