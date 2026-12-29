-- agency-isolation-close-d: overenie (iba SELECT, nič nezapisuje). Spusti PRED aj PO aplikácii migrácie
-- apps/crm/supabase/migrations/20261229060000_rls_balik_d_close.sql a ulož oba výstupy.
-- Očakávanie PO: všetky riadky `kind = 'check'` majú ok = true. Riadky `kind = 'impact'` sú informácia (nie pass/fail):
-- ukazujú, čo sa po migrácii správa inak (prepočet BRI pre lead mimo agentúry profilu zlyhá s chybou 42501).
-- Očakávanie PRED na PROD, kde bol balík D aplikovaný 2026-10-14: kontroly 1–5, 8 a 9 sú true, kontroly 6 a 7 (pomocná funkcia, kontrola v tele) sú false.
-- Na čistej databáze z migrácií (bez ručného balíka D) je PRED false aj väčšina kontrol 1–5.

with fn(sig) as (values
  ('public.compute_bri_score_v2(text,uuid,text)'),
  ('public.compute_bri_score(text,uuid)'),
  ('public.add_price_point(uuid,numeric,text,uuid,text,text,text)'),
  ('public.record_brief_click(uuid,text)'),
  ('public.record_brief_open(uuid)'),
  ('public.expire_arbitrage_matches()'),
  ('public.rotate_bri_snapshots()')
),
guarded(sig) as (values
  ('public.compute_bri_score_v2(text,uuid,text)'),
  ('public.compute_bri_score(text,uuid)')
)

select 'check' as kind, 1 as ord,
       'anon nema EXECUTE na ' || f.sig as item,
       coalesce(not has_function_privilege('anon', to_regprocedure(f.sig), 'execute'), false) as ok,
       case when to_regprocedure(f.sig) is null then 'funkcia chyba' else '' end as detail
from fn f

union all
select 'check', 2, 'authenticated nema EXECUTE na ' || f.sig,
       coalesce(not has_function_privilege('authenticated', to_regprocedure(f.sig), 'execute'), false), ''
from fn f

union all
select 'check', 3, 'PUBLIC nema EXECUTE na ' || f.sig,
       coalesce(not has_function_privilege('public', to_regprocedure(f.sig), 'execute'), false), ''
from fn f

union all
select 'check', 4, 'service_role ma EXECUTE na ' || f.sig,
       coalesce(has_function_privilege('service_role', to_regprocedure(f.sig), 'execute'), false), ''
from fn f

union all
select 'check', 5, 'fixny search_path na ' || f.sig,
       coalesce((select exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c where c like 'search_path=%')
                 from pg_proc p where p.oid = to_regprocedure(f.sig)), false),
       coalesce((select array_to_string(p.proconfig, ';') from pg_proc p where p.oid = to_regprocedure(f.sig)), '')
from fn f

union all
select 'check', 6, 'pomocna funkcia assert_lead_in_profile_agency existuje a je len pre service_role',
       to_regprocedure('public.assert_lead_in_profile_agency(text,uuid)') is not null
         and not has_function_privilege('anon', to_regprocedure('public.assert_lead_in_profile_agency(text,uuid)'), 'execute')
         and not has_function_privilege('authenticated', to_regprocedure('public.assert_lead_in_profile_agency(text,uuid)'), 'execute')
         and has_function_privilege('service_role', to_regprocedure('public.assert_lead_in_profile_agency(text,uuid)'), 'execute'),
       ''

union all
select 'check', 7, 'telo ' || g.sig || ' vola assert_lead_in_profile_agency',
       coalesce(position('assert_lead_in_profile_agency' in pg_get_functiondef(to_regprocedure(g.sig))) > 0, false), ''
from guarded g

union all
select 'check', 8, 'regresia: profile_agencies_for_auth ostava pre authenticated (pouziva ju RLS)',
       coalesce(has_function_privilege('authenticated', to_regprocedure('public.profile_agencies_for_auth()'), 'execute'), false), ''

union all
select 'check', 9, 'regresia: get_valuation_tenant ostava pre anon (verejna stranka)',
       coalesce(has_function_privilege('anon', to_regprocedure('public.get_valuation_tenant(text)'), 'execute'), false), ''

union all
select 'impact', 20, 'leady priradene profilu z INEJ agentury (BRI cron ich po migracii odmietne, chyba 42501)',
       true,
       (select count(*)::text from public.leads l
        join public.profiles p on p.id = l.assigned_profile_id
        where p.agency_id is distinct from l.agency_id)

union all
select 'impact', 21, 'riadky lead_scores, kde agentura profilu nie je agentura leadu (stare krizove zapisy)',
       true,
       (select count(*)::text from public.lead_scores s
        join public.leads l on l.id = s.lead_id
        left join public.profiles p on p.id = s.profile_id
        where p.agency_id is distinct from l.agency_id)

union all
select 'impact', 22, 'morning_briefs s lead_id_clicked z inej agentury, nez ma profil briefu (podvrhnute alebo chybne kliky)',
       true,
       (select count(*)::text from public.morning_briefs b
        join public.profiles p on p.id = b.profile_id
        join public.leads l on l.id = b.lead_id_clicked
        where p.agency_id is distinct from l.agency_id)

order by kind, ord, item;
