# Critical bug hunt 2026-12-28 — auth bypass / IDOR / unpaid entitlement / billing

Head: `origin/main` @ `38ac3ee9` (includes #999). Report-only. No fix PR.

## Verdict

**NONE.** No new HIGH CONFIDENCE critical bug in the requested classes that is not already tracked in an open PR.

#999 changed marketing/privacy/docs only (`git diff dc65b19e..38ac3ee9`). CRM API, Stripe fulfill, grant engine, invite/team, Control Tower, and unsubscribe HMAC are unchanged from the 2026-12-27 NONE hunts. This pass re-read those implementations on the new head rather than trusting yesterday’s SHA.

## Scope checked

1. API routes under `apps/crm/src/app/api/` that take client IDs (`leadId`, `propertyId`, `agencyId`, `userId`, job/activity IDs) and write via `service_role` / `createAdminClient`.
2. `"use server"` actions that mint tiers/roles/credits: `licensing.ts` (#942), `l99-licensing.ts` (disabled), register, buyer-onboarding (#991), import-store.
3. Stripe webhook / checkout / portal / credits grant: `billing-store.ts`, `credits-billing.ts`, `credits-billing-v2.ts`, `credits-billing-webhook.ts`, `billing-lifecycle.ts`, `grant-engine.ts`, `monthly-cycle.ts`.
4. AI Control Tower snapshots, model-gateway (`complete()` still unused by CRM), invite/team, starter-pack redeem/download, unsubscribe HMAC, cron grant/cycle.

Open PRs re-listed. Still open and skipped: #998 #996 #995 #994 #993 #992 #990 #988 #985 #984 #983 #981 #969 #967 #966 #965 #960 #953 #946 #945 #942 #934 #933 #923. Also skipped as already tracked/fixed per hunt brief. New open PRs #1000 (bundles #967/#953/#965/#983/#994) and #1001 (RLS isolation / remaining `compute_bri_score_v2` note) are not new untracked criticals on `main`.

## Areas and dismissals

### IDOR / service_role writes
- `POST /api/leads/[id]/sofia` still has no `sameAgency`; `getAssistantAnswer` still service-role loads by bare id. Tracked **#981**.
- Lead `[id]` routes that do gate: `/assistant`, `/sales-brain`, `/deal-strategy`, `/demand-matches`, `/moves`, `/activities`, `/matches`, `/matches/[matchId]`, `/drafts/.../approve` (`approveAndSendInboundDraft` pins `lead.agency_id`).
- `POST /api/leads/[id]/contact-attempt`: session `recordContactAttempt` looks up lead agency; mismatch throws. Follow-up `logEventDetailed` admin write runs only after that gate. `leads_tenant` no longer has `agency_id IS NULL` (Wave A).
- Properties `[id]`, tasks `[id]`, teams `[id]`, recommendations `[id]`, HubSpot sync, call-analyze persist, BRI recompute, events BRI side-effect: `sameAgency` before admin/RPC.
- `GET /api/leads/[id]/matches` lists via browser singleton after the agency gate (empty on server, not a cross-tenant read).
- Invite / team users / profiles PATCH: owner gate, invitable role allowlist, agency from caller, founder mint blocked. Profiles `account_tier`/`ui_role`/`role`/`agency_id`/`is_platform_admin` frozen by triggers unless `service_role`.
- Universal-import job routes pin `job.agencyId !== ctx.agencyId`. Import RLS is agency-scoped.
- Outreach preview uses session `getLead`; approve path pins agency. Agency fallback on suppression remains **#923**.
- Property launch pack / listing-from-photos service-role property reads pin `agency_id`.
- Control Tower POST: `requirePlatformAdmin` before service_role snapshot write.
- Unsubscribe HMAC fail-closed; legacy `/api/notifications/unsubscribe` only redirects.
- Cron routes fail-closed on `CRON_SECRET`. Stealth recruiter ingest returns 410.

### Server actions minting entitlements
- `upgradeTeamLicense` / `assignActiveForceSlot` still take client `agencyId` and write paid tiers via service_role. Tracked **#942**.
- `upgradeToL99` throws. `POST /api/onboarding/role` hard 403. `POST /api/enterprise/onboard-start` reads tier, never writes it.
- `createMigrationCase` is a service_role analytics insert; not a CRM tenant write or entitlement mint.

### Billing / unpaid entitlement / corruption
Remaining unpaid-restore and sibling-sub holes on this head are already in open PRs:
- classic checkout hardcoded `active`: **#992**
- seat checkout hardcoded `active` + metadata seats/cockpit: **#946** / **#996**
- v2 pack_credits from metadata: **#994**
- legacy `items.data[0]` + event-status trust + deleted `forceFree`: **#998** / **#990** / **#993**
- lifecycle cockpit sticky: **#995**
- paused leftovers: **#983**
- v2 unpaid rewritten to canceled: **#953**
- classic checkout missing agency stamp: **#985**
- v2 quantity profile drift: **#965**
- free leftover seats / v2 catch-up / expire TOCTOU / pack wipe / incomplete_expired lock: **#966** / **#988** / **#960** / **#933** / **#945**
- Checkout `customer_email` orphan: **#967**

Re-checked and dismissed as not new CRITICAL:
- v2 plan fulfill retrieves live status and seat quantity; revoked live status ACKs without re-grant.
- v2/legacy credit top-up metadata is frozen with line items at session create; quantity is not customer-adjustable.
- Pricing webhook ACKs unpaid completed sessions and fulfills on `async_payment_succeeded`.
- `subscriptionHasPricingV2Price` scans all items, not `data[0]`.
- Credit RPCs (`apply_credit_purchase`, `apply_monthly_grant_credits`, `spend_credits`, `expire_grant_credits`) are `service_role` EXECUTE only. Agencies billing columns revert for `authenticated`/`anon` via `agencies_guard_protected_columns`.
- `credit_ledger_tenant_insert` lets a member insert own-agency ledger rows. Spendable balances live on `agencies`, not ledger SUM. A self-inserted `grant:{agency}:{YYYYMM}` can skip that agency’s own monthly grant (insider self-DoS). Cross-tenant insert is blocked by `profile_agencies_for_auth()`. Not reported as CRITICAL unpaid entitlement.
- Two already-created Checkout sessions both paid remains the known race behind **#985**; last fulfill overwrites `stripe_subscription_id`. Not a new unpaid-entitlement path.
- `CREDITS_ENFORCEMENT` default off is documented product behavior.
- Deprecated `/api/cron/credits-grant` is not in `vercel.json`; live cycle is `/api/cron/credits-cycle` and selects v2 grant columns.

### Auth
- Stripe webhook `constructEvent` fail-closed without secret.
- Proxy public allowlist still requires per-route secrets (acquire, concierge, inbound token, unsubscribe HMAC, cron bearer).
- `E2E_BYPASS_AUTH` is non-production only.

## Not claimed
- Live Stripe / PROD DB not exercised.
- Dual-membership RLS sibling reads remain a weaker class than unauthenticated or service_role IDOR; gated routes pin session `agency_id`.
