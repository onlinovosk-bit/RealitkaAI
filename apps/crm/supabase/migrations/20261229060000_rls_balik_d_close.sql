-- RLS-BALIK-D-CLOSE: zatvorenie EXECUTE pre anon/authenticated/PUBLIC na SECURITY DEFINER funkciách, ktoré volá len server,
-- a kontrola vlastníctva leadu pri zápise do lead_scores.
-- NEAPLIKOVANÉ V PROD — aplikuje founder osobne po nasadení kódu (docs/ops/prod-packages/agency-isolation-close-d/README.md).
--
-- Pozadie. Balík D (`docs/ops/prod-packages/secdef-callers-close/apply.sql`) sa v PROD aplikoval ručne 2026-10-14, ale nikdy
-- nebol migráciou v repe. Čistý replay (CI, lokálna DB, každé nové prostredie) preto nechával tieto funkcie spustiteľné cez
-- `anon` (verejný kľúč v prehliadači). Všetci volajúci už idú cez service role (`createAdminClient`), takže REVOKE nič nerozbije:
--   compute_bri_score_v2   lib/bri/engine.ts                         (route bri-recompute, webhook inbound, cron)
--   compute_bri_score      lib/events/bri-score.ts                   (route events, cron recompute-bri)
--   add_price_point        lib/price-trail/engine.ts                 (route price-trail, cron price-trail-sync)
--   record_brief_click/open app/api/morning-brief/track/*            (pixel a odkaz z e-mailu, od tohto PR s podpisom)
--   expire_arbitrage_matches app/api/cron/arbitrage-scan
--   rotate_bri_snapshots   app/api/cron/bri-snapshot
--
-- 1) Vlastníctvo. `compute_bri_score_v2` a `compute_bri_score` robia upsert do `lead_scores` podľa `p_lead_id` a prepisujú
--    `profile_id` na `p_profile_id` bez kontroly, že lead patrí do agentúry toho profilu. Pred touto migráciou to stačilo na
--    prepísanie cudzieho skóre; tento typ chyby už raz vznikol v route (docs/reports/2026-12-04-critical-bug-bri-recompute-agency-scope.md).
--    Obe funkcie teraz na začiatku volajú `assert_lead_in_profile_agency(p_lead_id, p_profile_id)`: lead musí mať `agency_id`
--    zhodné s `profiles.agency_id` profilu, inak výnimka 42501 a nič sa nezapíše. Telo funkcií sa nepíše odznova — PROD definícia
--    sa môže líšiť od súboru v repe (BRI-ONCONFLICT ju patchoval rovnakou cestou), preto sa živá definícia z `pg_get_functiondef`
--    iba doplní o jeden riadok. Ak sa miesto vloženia nenájde, migrácia spadne celá (nikdy nenechá PROD v polovičnom stave).
-- 2) EXECUTE: REVOKE z PUBLIC, anon aj authenticated, GRANT iba service_role. Fixný `search_path` sa nastaví len tam, kde chýba.
-- 3) `add_price_point`: len REVOKE/GRANT (bez kontroly vlastníctva — tú rieši route). Dôvod zaradenia: migrácia
--    20261228090000_agency_isolation_close (PR #1001) vracia `authenticated` EXECUTE na add_price_point a compute_bri_score;
--    táto migrácia beží po nej a stav z balíka D obnoví.
--
-- Zmena správania, ktorú treba poznať: prepočet BRI pre lead, ktorého `agency_id` sa líši od agentúry profilu (napr. lead priradený
-- profilu z inej agentúry cez `assigned_profile_id`), teraz zlyhá s chybou namiesto potichého zápisu. `verify.sql` (riadky `impact`)
-- ukáže, koľko takých leadov je v PROD.
--
-- Vratné: docs/ops/prod-packages/agency-isolation-close-d/rollback.sql (vráti aj bezpečnostnú dieru — len pri rozbitej prevádzke).

set local lock_timeout = '5s';

do $close$
declare
  v_sig  text;
  v_oid  oid;
  v_def  text;
  v_new  text;
  v_bad  text;
begin
  -- 1) kontrola vlastníctva ---------------------------------------------------------------------------------------------
  create or replace function public.assert_lead_in_profile_agency(p_lead_id text, p_profile_id uuid)
  returns void
  language plpgsql
  stable
  security definer
  set search_path = public, pg_temp
  as $fn$
  begin
    if p_lead_id is null or p_profile_id is null or not exists (
      select 1
      from public.leads l
      join public.profiles p on p.id = p_profile_id
      where l.id = p_lead_id
        and l.agency_id is not null
        and l.agency_id = p.agency_id
    ) then
      raise exception 'BRI: lead % nepatri do agentury profilu %', p_lead_id, p_profile_id
        using errcode = '42501';
    end if;
  end
  $fn$;

  foreach v_sig in array array[
    'public.compute_bri_score_v2(text,uuid,text)',
    'public.compute_bri_score(text,uuid)'
  ] loop
    v_oid := to_regprocedure(v_sig);
    if v_oid is null then
      continue;
    end if;
    v_def := pg_get_functiondef(v_oid);
    if position('assert_lead_in_profile_agency' in v_def) > 0 then
      continue;
    end if;

    -- Prvý riadok `BEGIN` hlavného bloku (podporuje aj CRLF v ručne aplikovaných telách).
    v_new := regexp_replace(
      v_def,
      E'(\\r?\\n)[ \\t]*BEGIN[ \\t]*(\\r?\\n)',
      E'\\1BEGIN\\2  PERFORM public.assert_lead_in_profile_agency(p_lead_id, p_profile_id);\\2'
    );
    if v_new = v_def then
      raise exception 'RLS-BALIK-D: % — nenasiel sa riadok BEGIN, kontrola vlastnictva sa nevlozila', v_sig;
    end if;
    execute v_new;
    raise notice 'RLS-BALIK-D: kontrola vlastnictva vlozena do %', v_sig;
  end loop;

  -- 2) EXECUTE + search_path --------------------------------------------------------------------------------------------
  foreach v_sig in array array[
    'public.compute_bri_score_v2(text,uuid,text)',
    'public.compute_bri_score(text,uuid)',
    'public.add_price_point(uuid,numeric,text,uuid,text,text,text)',
    'public.record_brief_click(uuid,text)',
    'public.record_brief_open(uuid)',
    'public.expire_arbitrage_matches()',
    'public.rotate_bri_snapshots()'
  ] loop
    v_oid := to_regprocedure(v_sig);
    if v_oid is null then
      continue;
    end if;
    if not exists (
      select 1 from pg_proc p, unnest(coalesce(p.proconfig, '{}'::text[])) c
      where p.oid = v_oid and c like 'search_path=%'
    ) then
      execute format('alter function %s set search_path = public, pg_temp', v_sig);
    end if;
    execute format('revoke execute on function %s from public, anon, authenticated', v_sig);
    execute format('grant execute on function %s to service_role', v_sig);
  end loop;

  revoke execute on function public.assert_lead_in_profile_agency(text, uuid) from public, anon, authenticated;
  grant execute on function public.assert_lead_in_profile_agency(text, uuid) to service_role;

  -- Dôkaz v tej istej transakcii: ak čokoľvek ostalo otvorené, migrácia spadne a nič sa nezapíše.
  select string_agg(p.oid::regprocedure::text, ', ') into v_bad
  from pg_proc p
  where p.oid in (
      select to_regprocedure(s) from unnest(array[
        'public.compute_bri_score_v2(text,uuid,text)',
        'public.compute_bri_score(text,uuid)',
        'public.add_price_point(uuid,numeric,text,uuid,text,text,text)',
        'public.record_brief_click(uuid,text)',
        'public.record_brief_open(uuid)',
        'public.expire_arbitrage_matches()',
        'public.rotate_bri_snapshots()',
        'public.assert_lead_in_profile_agency(text,uuid)'
      ]) s where to_regprocedure(s) is not null
    )
    and (has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('authenticated', p.oid, 'execute')
      or has_function_privilege('public', p.oid, 'execute'));
  if v_bad is not null then
    raise exception 'RLS-BALIK-D: EXECUTE ostal otvoreny pre anon/authenticated/public: %', v_bad;
  end if;
end
$close$;
