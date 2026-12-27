# Critical bug hunt 2026-12-27 — auth / permission / security

Head: `origin/main` @ `dc65b19e`. Report-only. No fix PR.

## Verdict

**NONE.** No new CRITICAL with a concrete trigger.

## Investigated

1. `apps/crm/src/lib/ai-control-tower/**` + `@revolis/model-gateway` (#955/#957/#947)
2. `apps/crm/src/lib/auth.ts` + `feature-gating.ts` / `saas-ops.ts` / `license/access.ts`
3. `apps/crm/src/lib/cron-auth.ts` and `/api/cron/**`
4. Public write APIs (no `apps/crm/src/app/api/public/**`; proxy `PUBLIC_PATHS` + marketing)
5. Stripe / Resend / HubSpot / Calendly / Gmail OAuth / morning-brief tracking
6. `"use server"` + `agencyId` + service_role (sibling of #942)
7. DEV / feature-flag overrides that could be live in production

## Dismissed

| Item | Why not CRITICAL |
|---|---|
| Control Tower snapshots | `requirePlatformAdmin` before service_role; FOUNDER_EMAILS is read-only; snapshots do not feed the governor |
| `load.ts` unordered `.limit(2000/500/200)` | Ops-only HIGH (false LIVE €0 / stale cards) — same as 2026-12-26 |
| CRM `complete()` | Still unused; governor fail-closed on `ledger_unavailable` |
| `listing-content/stream` | Session-gated vendor spend; unused by UI; no tenant credit/agency bypass |
| `CREDITS_ENFORCEMENT` default off | Documented product choice |
| `getFeatureFlagsForPlan` always `true` | Live DEV leftover; `requireFeature` still requires `canUseFullApp` (Stripe/trial). Documented F-03 |
| `E2E_BYPASS_AUTH` | Gated `NODE_ENV !== "production"` |
| Cron Bearer | `isAuthorizedCronBearer` refuse-if-unset; inline cron routes same; `revolisGuard` fail-closed; stealth-recruiter 410 |
| Public CRM writes | Token/secret/fail-closed; Worker `agencyId` only behind `ACQUIRE_SHARED_SECRET` |
| Webhook signatures | Stripe/Resend/HubSpot/Calendly verify; missing secret → 4xx/5xx not open |
| Server actions | `licensing.ts` is #942; `upgradeToL99` disabled; buyer-onboarding is #991 |
| Unpaid access after cancel | Leftover `account_tier`/`ui_role` already #998/#990/#965/#983/#942 |
| `POST /api/leads/[id]/sofia` | Still #981 |

## Skipped (already tracked)

#998 #997 #996 #995 #994 #993 #992 #991 #990 #989 #988 #987 #986 #985 #984 #983 #981 #969 #967 #966 #965 #960 #953 #946 #945 #942 #934 #933 #930 #924 #923 #911 #902 #859 #881 #843
