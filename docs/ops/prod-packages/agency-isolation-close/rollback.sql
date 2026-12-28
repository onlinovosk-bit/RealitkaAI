-- agency-isolation-close: ROLLBACK. Vracia bezpecnostne diery (riadky bez vlastnika su opat citatelne a zapisovatelne
-- tenantom/anon, anon opat vola funkcie). Pouzi len ak migracia 20261228090000 rozbila prevadzku a po zaznamenani vystupu
-- verify.sql. Jedna transakcia.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $rb$
BEGIN
  IF to_regclass('public.activities') IS NOT NULL THEN
    DROP POLICY IF EXISTS activities_tenant_select ON public.activities;
    CREATE POLICY activities_tenant_select ON public.activities FOR SELECT TO authenticated
      USING (lead_id IN (SELECT l.id FROM public.leads l
                         WHERE l.agency_id IS NULL OR l.agency_id IN (SELECT public.profile_agencies_for_auth())));
    DROP POLICY IF EXISTS activities_tenant_write ON public.activities;
    CREATE POLICY activities_tenant_write ON public.activities FOR INSERT TO authenticated
      WITH CHECK (lead_id IN (SELECT l.id FROM public.leads l
                              WHERE l.agency_id IS NULL OR l.agency_id IN (SELECT public.profile_agencies_for_auth())));
  END IF;

  IF to_regclass('public.buyer_events') IS NOT NULL THEN
    DROP POLICY IF EXISTS buyer_events_agency ON public.buyer_events;
    CREATE POLICY buyer_events_agency ON public.buyer_events FOR ALL TO authenticated
      USING (lead_id IS NULL OR lead_id IN (SELECT l.id FROM public.leads l
                                            WHERE l.agency_id IN (SELECT public.profile_agencies_for_auth())))
      WITH CHECK (lead_id IS NULL OR lead_id IN (SELECT l.id FROM public.leads l
                                                 WHERE l.agency_id IN (SELECT public.profile_agencies_for_auth())));
  END IF;

  IF to_regclass('public.competitor_monitoring') IS NOT NULL THEN
    DROP POLICY IF EXISTS "owners manage competitor monitoring" ON public.competitor_monitoring;
    CREATE POLICY "owners manage competitor monitoring" ON public.competitor_monitoring FOR ALL TO public
      USING (profile_id IS NULL OR profile_id IN (SELECT p.id FROM public.profiles p WHERE p.auth_user_id = auth.uid()))
      WITH CHECK (profile_id IS NULL OR profile_id IN (SELECT p.id FROM public.profiles p WHERE p.auth_user_id = auth.uid()));
  END IF;

  IF to_regclass('public.competitor_activity_logs') IS NOT NULL THEN
    DROP POLICY IF EXISTS "owners manage competitor activity logs" ON public.competitor_activity_logs;
    CREATE POLICY "owners manage competitor activity logs" ON public.competitor_activity_logs FOR ALL TO public
      USING (competitor_id IN (SELECT c.id FROM public.competitor_monitoring c
                               WHERE c.profile_id IS NULL
                                  OR c.profile_id IN (SELECT p.id FROM public.profiles p WHERE p.auth_user_id = auth.uid())));
  END IF;

  IF to_regclass('public.demand_signals') IS NOT NULL THEN
    DROP POLICY IF EXISTS "owners read own demand signals" ON public.demand_signals;
    CREATE POLICY "owners read own demand signals" ON public.demand_signals FOR SELECT TO public
      USING (profile_id IS NULL OR profile_id IN (SELECT p.id FROM public.profiles p WHERE p.auth_user_id = auth.uid()));
  END IF;

  IF to_regclass('public.strategic_alerts') IS NOT NULL THEN
    DROP POLICY IF EXISTS "owners read strategic alerts" ON public.strategic_alerts;
    CREATE POLICY "owners read strategic alerts" ON public.strategic_alerts FOR SELECT TO public
      USING (profile_id IS NULL OR profile_id IN (SELECT p.id FROM public.profiles p WHERE p.auth_user_id = auth.uid()));
  END IF;

  IF to_regclass('public.ai_action_daily_agency') IS NOT NULL THEN
    ALTER VIEW public.ai_action_daily_agency RESET (security_invoker);
  END IF;

  IF to_regprocedure('public.add_price_point(uuid,numeric,text,uuid,text,text,text)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION public.add_price_point(uuid,numeric,text,uuid,text,text,text) TO anon, authenticated;
  END IF;
  IF to_regprocedure('public.compute_bri_score(text,uuid)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION public.compute_bri_score(text,uuid) TO anon, authenticated;
  END IF;
  IF to_regprocedure('public.get_supply_demand_gap(text)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION public.get_supply_demand_gap(text) TO anon, authenticated;
  END IF;
  IF to_regprocedure('public.detect_broker_weakness(uuid)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION public.detect_broker_weakness(uuid) TO anon, authenticated;
  END IF;
  IF to_regprocedure('public.increment_api_usage(text)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION public.increment_api_usage(text) TO anon, authenticated;
  END IF;
END
$rb$;

COMMIT;
