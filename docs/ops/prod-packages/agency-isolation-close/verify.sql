-- agency-isolation-close: overenie (iba SELECT, nič nezapisuje). Spusti PRED aj PO aplikácii migrácie
-- apps/crm/supabase/migrations/20261228090000_agency_isolation_close.sql a ulož oba výstupy.
-- Očakávanie PO: všetky riadky `kind = 'check'` majú ok = true. Riadky `kind = 'impact'` sú informácia (nie pass/fail).

with pol as (
  select schemaname, tablename, policyname, cmd, roles::text as roles,
         coalesce(qual, '') as qual, coalesce(with_check, '') as with_check
  from pg_policies where schemaname = 'public'
),
fn as (
  select p.oid, p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as sig, p.proname
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
)
select 'check' as kind, 1 as ord,
       'ziadna politika s vetvou IS NULL okrem prijatych vynimok (portal_listings, listing_price_history)' as item,
       count(*) = 0 as ok,
       coalesce(string_agg(tablename || '.' || policyname, ', '), '') as detail
from pol
where (qual ~* 'is null' or with_check ~* 'is null')
  and tablename not in ('portal_listings', 'listing_price_history')

union all
select 'check', 2, 'ziadna z tabuliek competitor_monitoring/competitor_activity_logs/demand_signals/strategic_alerts nema politiku pre rolu public',
       count(*) = 0, coalesce(string_agg(tablename || '.' || policyname, ', '), '')
from pol
where tablename in ('competitor_monitoring', 'competitor_activity_logs', 'demand_signals', 'strategic_alerts')
  and roles like '%public%' and roles not like '%service_role%' and qual not like '%service_role%'

union all
select 'check', 3, 'buyer_events_agency existuje a je viazana aj na intent_id',
       count(*) = 1, ''
from pol where tablename = 'buyer_events' and policyname = 'buyer_events_agency' and qual like '%intent_id%'

union all
select 'check', 4, 'activities_tenant_select a activities_tenant_write existuju',
       count(*) = 2, ''
from pol where tablename = 'activities' and policyname in ('activities_tenant_select', 'activities_tenant_write')

union all
select 'check', 5, 'anon nema EXECUTE na uzavretych funkciach',
       coalesce(bool_and(not has_function_privilege('anon', oid, 'execute')), true),
       coalesce(string_agg(sig, ', ') filter (where has_function_privilege('anon', oid, 'execute')), '')
from fn where proname in ('add_price_point', 'compute_bri_score', 'get_supply_demand_gap', 'detect_broker_weakness', 'increment_api_usage')

union all
select 'check', 6, 'authenticated nema EXECUTE na detect_broker_weakness a increment_api_usage',
       coalesce(bool_and(not has_function_privilege('authenticated', oid, 'execute')), true),
       coalesce(string_agg(sig, ', ') filter (where has_function_privilege('authenticated', oid, 'execute')), '')
from fn where proname in ('detect_broker_weakness', 'increment_api_usage')

union all
select 'check', 7, 'authenticated STALE vola add_price_point, compute_bri_score, get_supply_demand_gap, profile_agencies_for_auth',
       count(*) = 4 and coalesce(bool_and(has_function_privilege('authenticated', oid, 'execute')), false), 
       coalesce(string_agg(sig, ', ') filter (where not has_function_privilege('authenticated', oid, 'execute')), '')
from fn where proname in ('add_price_point', 'compute_bri_score', 'get_supply_demand_gap', 'profile_agencies_for_auth')

union all
select 'check', 8, 'service_role vola vsetky uzavrete funkcie',
       coalesce(bool_and(has_function_privilege('service_role', oid, 'execute')), true),
       coalesce(string_agg(sig, ', ') filter (where not has_function_privilege('service_role', oid, 'execute')), '')
from fn where proname in ('add_price_point', 'compute_bri_score', 'get_supply_demand_gap', 'detect_broker_weakness', 'increment_api_usage')

union all
select 'check', 9, 'pohlad ai_action_daily_agency (ak existuje) ma security_invoker',
       coalesce(bool_and(coalesce(c.reloptions::text, '') like '%security_invoker=true%'), true),
       coalesce(string_agg(c.relname, ', ') filter (where coalesce(c.reloptions::text, '') not like '%security_invoker=true%'), '')
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = 'ai_action_daily_agency'

union all
select 'check', 10, 'profile_agencies_for_auth je volatelna pre authenticated (cela tenantova izolacia na nej stoji)',
       coalesce(bool_or(has_function_privilege('authenticated', oid, 'execute')), false), ''
from fn where proname = 'profile_agencies_for_auth'

-- Dopad: riadky bez vlastnika, ktore tenanti po zmene prestanu vidiet (zostavaju pre service role, nic sa nemaze).
union all
select 'impact', 20, 'competitor_monitoring s profile_id IS NULL', true, count(*)::text
from public.competitor_monitoring where profile_id is null
union all
select 'impact', 21, 'demand_signals s profile_id IS NULL', true, count(*)::text
from public.demand_signals where profile_id is null
union all
select 'impact', 22, 'strategic_alerts s profile_id IS NULL', true, count(*)::text
from public.strategic_alerts where profile_id is null
union all
select 'impact', 23, 'buyer_events bez lead_id aj intent_id', true, count(*)::text
from public.buyer_events where lead_id is null and intent_id is null
union all
select 'impact', 24, 'activities bez agency_id (historicke, nemazu sa)', true, count(*)::text
from public.activities where agency_id is null
order by ord;
