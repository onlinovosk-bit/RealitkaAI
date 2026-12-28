-- CI seed (optional). Migrations in supabase/migrations/ are applied by `supabase db reset`.
--
-- Valuation widget e2e: Smolko agency + tenant. Production migration
-- 20260720193000 inserts reality-smolko only when agency exists; ephemeral CI
-- resets may lack that agency until this seed runs.

INSERT INTO public.agencies (id, name, slug, city, plan, is_active)
VALUES (
  '11111111-1111-1111-1111-111111111111'::uuid,
  'Reality Smolko, s. r. o.',
  'reality-smolko',
  'Košice',
  'Free',
  true
)
ON CONFLICT (id) DO UPDATE
SET
  name = EXCLUDED.name,
  slug = EXCLUDED.slug,
  city = EXCLUDED.city,
  is_active = EXCLUDED.is_active;

INSERT INTO public.valuation_tenants (
  agency_id,
  slug,
  brand_name,
  primary_color,
  enabled,
  is_sandbox
)
VALUES (
  '11111111-1111-1111-1111-111111111111'::uuid,
  'reality-smolko',
  'Reality Smolko, s. r. o.',
  '#6D28D9',
  true,
  false
)
ON CONFLICT (slug) DO UPDATE
SET
  agency_id = EXCLUDED.agency_id,
  brand_name = EXCLUDED.brand_name,
  primary_color = EXCLUDED.primary_color,
  enabled = EXCLUDED.enabled,
  is_sandbox = EXCLUDED.is_sandbox;

INSERT INTO public.agencies (id, name, slug, city, plan, is_active)
VALUES (
  '00000000-0000-0000-0000-000000000001'::uuid,
  'Revolis System',
  'revolis-system',
  '',
  'Free',
  false
)
ON CONFLICT (id) DO UPDATE
SET
  name = EXCLUDED.name,
  slug = EXCLUDED.slug,
  is_active = EXCLUDED.is_active;


-- RLS-PARITY: table granty pre rolu `authenticated`, aké má PROD (default privileges Supabase dashboardu).
-- Čistý replay migrácií ich nevytvorí, takže pri `permission denied` RLS politika vôbec nebežala a testy prechádzali
-- naprázdno. Granty sú presne v rozsahu existujúcich politík (RLS ostáva jedinou bránou). Tento súbor beží len pri
-- `supabase db reset` (CI, lokálna DB), NIKDY v PROD.
DO $parity$
DECLARE
  g record;
BEGIN
  FOR g IN
    SELECT * FROM (VALUES
      ('properties',               'select, insert, update, delete'),
      ('activities',               'select, insert'),
      ('buyer_events',             'select, insert, update, delete'),
      ('buyer_intents',            'select, insert, update, delete'),
      ('profiles',                 'select'),
      ('competitor_monitoring',    'select, insert, update, delete'),
      ('competitor_activity_logs', 'select, insert, update, delete'),
      ('demand_signals',           'select'),
      ('strategic_alerts',         'select')
    ) AS t(tbl, privs)
  LOOP
    IF to_regclass('public.' || g.tbl) IS NOT NULL THEN
      EXECUTE format('GRANT %s ON public.%I TO authenticated', g.privs, g.tbl);
    END IF;
  END LOOP;
END
$parity$;
