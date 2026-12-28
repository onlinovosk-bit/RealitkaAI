-- AGENCY-ISOLATION-CLOSE: zvyšné cesty, ktorými sa dáta jednej agentúry dali čítať alebo meniť z inej (alebo bez prihlásenia).
-- NEAPLIKOVANÉ V PROD — aplikuje founder osobne po review (docs/ops/prod-packages/agency-isolation-close/README.md).
--
-- Zdroje nálezov: docs/reports/2026-10-01-activities-rls-check.md, docs/ops/prod-packages/agency-null-policies-close/mapa-ciest.md
-- (§3 a §4), docs/ops/prod-packages/VERIFY-PROD-2026-10-13.md, replay všetkých migrácií na čistej DB (pg_policies, pg_proc).
-- Stav PROD je UNVERIFIED: každá zmena je guardovaná na existenciu objektu a idempotentná, takže na PROD, kde už balíky
-- B a C (rls-rest-close) bežali ručne, sú tieto kroky bez efektu tam, kde je zmena hotová.
--
-- 1) activities_tenant_select / _write: vetva `leads.agency_id IS NULL` pustila lead bez agentúry každému prihlásenému.
-- 2) buyer_events_agency: vetva `lead_id IS NULL` — udalosť po zmazaní leadu (FK ON DELETE SET NULL) bola čitateľná a
--    zapisovateľná KAŽDÝM tenantom. Nahradené cez lead aj cez zámer kupujúceho (intent → lead → agentúra).
-- 3) competitor_monitoring, competitor_activity_logs (ALL), demand_signals, strategic_alerts (SELECT): politiky pre rolu `public`
--    (teda aj `anon`) s vetvou `profile_id IS NULL`. Riadok bez vlastníka je odteraz len pre service role (edge funkcie
--    a cron ho vidia ďalej, používateľ nie). Vlastné riadky (profile_id = môj profil) fungujú ako doteraz.
-- 4) pohľad ai_action_daily_agency: bez `security_invoker` agregoval náklady VŠETKÝCH agentúr s právami vlastníka.
-- 5) SECURITY DEFINER funkcie spustiteľné cez `anon` (verejný kľúč v prehliadači), ktoré v kóde volá len prihlásený
--    používateľ alebo service role: add_price_point, compute_bri_score, get_supply_demand_gap (anon preč; authenticated a service_role ostávajú);
--    detect_broker_weakness, increment_api_usage (REVOKE z anon aj authenticated, ostáva service_role).
--
-- ČO TÁTO MIGRÁCIA NEROBÍ (ostáva otvorené, s dôvodom — pozri README a docs/reports/2026-12-28-nezavislost-a-data.md):
--   * compute_bri_score_v2, record_brief_click/open, expire_arbitrage_matches, rotate_bri_snapshots: volá ich anon cesta
--     (webhook, cron, e-mailový pixel). REVOKE bez zmeny volajúceho rozbije prevádzku — najprv PR + deploy.
--   * tela add_price_point / compute_bri_score* neoverujú vlastníctvo `p_profile_id` / `p_lead_id` (PROD definícia
--     neznáma) — oprava tela patrí do PR, ktorý uvidí PROD definíciu.
--   * portal_listings, listing_price_history: riadky s `profile_id IS NULL` sú verejné trhové dáta z portálov (nie dáta
--     agentúry); ponechané zámerne, rozhodnutie foundera (mapa C §2).
--   * grants: migrácia nemení žiadne table granty. Čistý replay (CI, lokálna DB) nedá roli `authenticated` na týchto tabuľkách
--     ani SELECT, takže RLS testy prechádzali naprázdno (permission denied ≠ politika). Parita s PROD je v `supabase/seed.sql`,
--     ktorý beží len pri `supabase db reset`, nikdy v PROD.
--   * 187 historických riadkov `activities` bez agentúry sa nemažú ani nepriraďujú (vlastník neznámy).
--
-- Vratné: docs/ops/prod-packages/agency-isolation-close/rollback.sql (vráti aj bezpečnostné diery — len pri rozbitej prevádzke).

set local lock_timeout = '5s';

do $close$
begin
  -- 1) activities ---------------------------------------------------------------------------------------------------
  if to_regclass('public.activities') is not null and to_regclass('public.leads') is not null then
    drop policy if exists activities_tenant_select on public.activities;
    create policy activities_tenant_select on public.activities
      for select to authenticated
      using (lead_id in (select l.id from public.leads l
                         where l.agency_id in (select public.profile_agencies_for_auth())));

    drop policy if exists activities_tenant_write on public.activities;
    create policy activities_tenant_write on public.activities
      for insert to authenticated
      with check (lead_id in (select l.id from public.leads l
                              where l.agency_id in (select public.profile_agencies_for_auth())));
  end if;

  -- 2) buyer_events -------------------------------------------------------------------------------------------------
  if to_regclass('public.buyer_events') is not null and to_regclass('public.buyer_intents') is not null then
    drop policy if exists buyer_events_agency on public.buyer_events;
    create policy buyer_events_agency on public.buyer_events
      for all to authenticated
      using (
        lead_id in (select l.id from public.leads l
                    where l.agency_id in (select public.profile_agencies_for_auth()))
        or intent_id in (select bi.id from public.buyer_intents bi
                         join public.leads l on l.id = bi.lead_id
                         where l.agency_id in (select public.profile_agencies_for_auth()))
      )
      with check (
        lead_id in (select l.id from public.leads l
                    where l.agency_id in (select public.profile_agencies_for_auth()))
        or intent_id in (select bi.id from public.buyer_intents bi
                         join public.leads l on l.id = bi.lead_id
                         where l.agency_id in (select public.profile_agencies_for_auth()))
      );
  end if;

  -- 3) tabuľky s vlastníkom `profile_id` ----------------------------------------------------------------------------
  if to_regclass('public.competitor_monitoring') is not null then
    drop policy if exists "owners manage competitor monitoring" on public.competitor_monitoring;
    create policy "owners manage competitor monitoring" on public.competitor_monitoring
      for all to authenticated
      using (profile_id in (select p.id from public.profiles p where p.auth_user_id = auth.uid()))
      with check (profile_id in (select p.id from public.profiles p where p.auth_user_id = auth.uid()));
  end if;

  if to_regclass('public.competitor_activity_logs') is not null and to_regclass('public.competitor_monitoring') is not null then
    drop policy if exists "owners manage competitor activity logs" on public.competitor_activity_logs;
    create policy "owners manage competitor activity logs" on public.competitor_activity_logs
      for all to authenticated
      using (competitor_id in (select c.id from public.competitor_monitoring c
                               where c.profile_id in (select p.id from public.profiles p where p.auth_user_id = auth.uid())))
      with check (competitor_id in (select c.id from public.competitor_monitoring c
                                    where c.profile_id in (select p.id from public.profiles p where p.auth_user_id = auth.uid())));
  end if;

  if to_regclass('public.demand_signals') is not null then
    drop policy if exists "owners read own demand signals" on public.demand_signals;
    create policy "owners read own demand signals" on public.demand_signals
      for select to authenticated
      using (profile_id in (select p.id from public.profiles p where p.auth_user_id = auth.uid()));
  end if;

  if to_regclass('public.strategic_alerts') is not null then
    drop policy if exists "owners read strategic alerts" on public.strategic_alerts;
    create policy "owners read strategic alerts" on public.strategic_alerts
      for select to authenticated
      using (profile_id in (select p.id from public.profiles p where p.auth_user_id = auth.uid()));
  end if;

  -- 4) pohľad -------------------------------------------------------------------------------------------------------
  if to_regclass('public.ai_action_daily_agency') is not null then
    alter view public.ai_action_daily_agency set (security_invoker = true);
  end if;

  -- 5) EXECUTE ------------------------------------------------------------------------------------------------------
  if to_regprocedure('public.add_price_point(uuid,numeric,text,uuid,text,text,text)') is not null then
    revoke execute on function public.add_price_point(uuid,numeric,text,uuid,text,text,text) from public, anon;
    grant execute on function public.add_price_point(uuid,numeric,text,uuid,text,text,text) to authenticated, service_role;
  end if;
  if to_regprocedure('public.compute_bri_score(text,uuid)') is not null then
    revoke execute on function public.compute_bri_score(text,uuid) from public, anon;
    grant execute on function public.compute_bri_score(text,uuid) to authenticated, service_role;
  end if;
  if to_regprocedure('public.get_supply_demand_gap(text)') is not null then
    revoke execute on function public.get_supply_demand_gap(text) from public, anon;
    grant execute on function public.get_supply_demand_gap(text) to authenticated, service_role;
  end if;
  if to_regprocedure('public.detect_broker_weakness(uuid)') is not null then
    revoke execute on function public.detect_broker_weakness(uuid) from public, anon, authenticated;
    grant execute on function public.detect_broker_weakness(uuid) to service_role;
  end if;
  if to_regprocedure('public.increment_api_usage(text)') is not null then
    revoke execute on function public.increment_api_usage(text) from public, anon, authenticated;
    grant execute on function public.increment_api_usage(text) to service_role;
  end if;
end
$close$;
