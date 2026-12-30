# Critical bug hunt 2026-12-30 — public writes / cron+HMAC / invite-team / AI Control Tower

Head: `origin/main` @ `143ae2b2`. Report-only. No fix PR.

Confidence bar: concrete trigger → data loss, security hole, unpaid entitlements, or cross-tenant access.

Skipped as already tracked: #981 sofia, #991 buyer-onboarding, #969 email suppression, #923 outreach agency fallback, #881 acquire_dedup, #1002 createAdminClient. Also not re-filed: open billing/wipe PRs in automation memory (#998–#983, #997, #942 licensing mint, matching/recs wipe PRs).

## Verdict

**NONE.** No new HIGH CONFIDENCE CRITICAL finding on the four requested surfaces.

## Surfaces checked

### 1. Public / weakly authenticated writes (`apps/crm/src/app/api` + `(public)` pages)

Proxy allowlist (`apps/crm/src/proxy.ts`) plus handlers:

| Surface | Auth | Write | Result |
|---|---|---|---|
| `/api/demo/capture-lead` | `DEMO_CAPTURE_API_KEY` fail-closed | `leads_demo` insert | OK |
| `/api/demo/public-capture` | honeypot + rate limit, server-side key | forwards to capture-lead | OK |
| `/api/demo/estimate` | public | no DB | OK |
| `/api/demo/prefill-links` | `DEMO_PREFILL_ADMIN_TOKEN` fail-closed | `demo_prefill_links` | OK |
| `/api/demo/request`, `/api/proof` | public + rate limit | `saas_leads` / onboarding progress | funnel only, not tenant CRM |
| `/api/leads/inbound` | slug+token | lead insert pinned to resolved `agency_id` | OK |
| `/api/acquire/email` | `ACQUIRE_SHARED_SECRET` | lead insert + agency-pinned owner backfill | skip #881 global dedup PK |
| `/api/valuation/submit` | public form | tenant from `agencySlug`; consent fail deletes only the just-inserted lead | OK |
| `/api/concierge/callback` | `CONCIERGE_SHARED_SECRET` fail-closed | Smolko-locked lead insert | OK |
| `/api/onboarding/session` | capability UUID + 30d | upsert one session | no list-all |
| `/api/resend-webhook` | Standard Webhooks fail-closed | engagement / suppression | OK |
| `/api/unsubscribe` | HMAC token; GET mutates nothing | suppression / brief off | OK |
| `/api/notifications/unsubscribe` | public | redirect only | OK |
| `/api/morning-brief/track/*` | public UUID | RPC timestamp only | unsigned pixel = near-miss, #1002 owns signed links |
| `/api/webhooks/realvia` | identifikator / secret, prod fail-closed | enqueue only | OK |
| `/api/webhooks/calendly` | signature fail-closed | `demo_bookings` | OK |
| `/api/webhooks/hubspot` | HMAC fail-closed | log only | OK |
| `/api/webhooks/inbound-lead` | Bearer secret fail-closed | processInboundLead | OK |
| `/api/acquisition/google/lead-webhook` | `GOOGLE_ADS_WEBHOOK_KEY` | Stage 0 log, never CRM lead | OK |
| `/api/uc/import`, `/api/realsoft/import` | Realsoft credentials → agency | persist/soft-delete pinned to `agency_id` | OK |
| `/api/realvia/import` | validateRequest | log XML, no persist | OK |
| `(public)/register` | self-serve flag default off | no agency write from form; bootstrap requires confirmed email | OK |
| `(public)/buyer-onboarding` | public | skip #991 financing wipe | still on main |
| `(public)/hladame` | public read | Smolko demand ads, fail-closed without agency | OK |
| `/api/legal/dpa-request`, `/api/support/request` | session gate (not in PUBLIC_PATHS) | email only | OK |

### 2. Cron / HMAC agent jobs

Auth: `isAuthorizedCronBearer` / `revolisGuard` fail-closed when `CRON_SECRET` unset. Proxy lets `/api/cron/*` and `/api/agents/*` through; handlers still check the secret.

| Job | Mutation | Result |
|---|---|---|
| `/api/agents/cleaner` | `DELETE leads WHERE lead_score < 20` via cookie client | `leads` schema uses `score`, not `lead_score`; cron has no session. No wipe trigger. |
| `/api/agents/deal-trigger` | activity insert | no lead/property wipe |
| `/api/agents/social-scout` | cookie-client lead insert | HMAC; no session → RLS, no tenant write |
| `/api/agents/competitor-watch` | none | not_connected |
| `/api/cron/daily-match` | `recalculateAllMatches()` unscoped store client | empty cookie read → early return, no delete |
| `/api/cron/realvia-process` | property upsert/soft-delete | agency_id + source pin |
| `/api/cron/credits-cycle` / expire / grant | grant/expire via idempotent RPC | skip #960/#859 TOCTOU |
| `/api/cron/follow-up-sweep` | draft + followup counters | no send, no inventory wipe |
| `/api/cron/seller-rescue` | tasks + notification | no lead delete |
| `/api/cron/guardian-run` / digest | findings | skip prior HIGH auto-resolve; no CRM inventory write |
| `/api/cron/recompute-bri` | `lead_scores` | skip #1002 RPC ownership |
| `/api/embeddings/backfill` | embedding column only | cron bearer |
| `/api/cron/stealth-recruiter-ingest` | 410 disabled | OK |
| `/api/followup` POST | Smolko-scoped drafts | cron bearer |
| `/api/inbound/gmail-pull` | acquire path | skip #989 150-cap |
| night-watch / arbitrage / price-trail / auto-tune | cookie reads or in-memory | no tenant wipe |

### 3. Invite / team / users / permission elevation

| Path | Gate | Result |
|---|---|---|
| `POST /api/invite` | owner/founder; agency from caller; invitable roles exclude founder/admin; cross-agency email 409 | OK |
| `POST /api/team/users` | owner/founder; agency from profile; role allowlist | OK |
| `PATCH /api/profiles/[id]` | role/active owner-only via service_role; self role change blocked; founder not assignable | OK |
| `POST /api/onboarding/role` | always 403 | OK |
| `POST /api/team/teams`, `PATCH .../teams/[id]` | owner create; `sameAgency` on patch | OK |
| `POST /api/team/assign-lead` | target profile + lead pinned to session agency | OK |
| `GET /api/nav/permissions` | read-only; fail-closed unknown perms | OK |
| `linkProfileToAuthUser` | links only when `auth_user_id` is null; Smolko owner allowlist exact emails | invite path, not takeover without mailbox |
| `bootstrap_self_serve_agency` | service_role; confirmed email; invite_exists blocks new agency | OK |
| `/api/settings/auth-email-tests` recovery-link | owner + same-agency target | OK |
| `upgradeTeamLicense` / `assignActiveForceSlot` | unpaid mint | skip #942 |
| DB triggers | `profiles_guard_role_and_agency`, `account_tier`/`ui_role`, `is_platform_admin` | authenticated cannot self-elevate |

### 4. AI Control Tower

| Path | Result |
|---|---|
| Page `/ai-control-tower` | `canViewFounderMetrics` (platform admin or FOUNDER_EMAILS); else 404 |
| `POST /api/ai-control-tower/snapshots` | `requirePlatformAdmin` then service-role upsert of `ai_quota_*` only |
| `loadControlTower` | reads ledger/audit/snapshots; no CRM tenant mutation |
| Snapshot write | does not touch `agencies`, `profiles`, credits, leads, properties |
| CRM `complete()` | still unused by CRM app code |
| `CREDITS_ENFORCEMENT` | default off by design |

No unpaid CRM entitlement grant and no cross-tenant CRM write from Control Tower.

## Near-misses (not filed)

1. **`/api/agents/cleaner`** — HMAC + cookie client + nonexistent `leads.lead_score`. Would be a cross-tenant wipe if the column existed and the client were service_role.
2. **`PATCH /api/recommendations/bulk`** — no `sameAgency`, but store uses cookie-less browser singleton; not a proven cross-tenant write (same as 2026-11-28).
3. **`POST /api/onboarding/session`** — client may supply `updated_at`; capability UUID, no tenant CRM.
4. **`POST /api/demo/request`** — upsert resets `client_onboarding_progress` checklist for known company+email (SaaS funnel, not tenant CRM).
5. **Invite email `.eq` is case-sensitive** while unique is on raw `email`; duplicate-case rows would break `maybeSingle` login lookup, not grant another tenant.
6. **`createAdminClient()` ignores `SUPABASE_SECRET_KEY`** — owned by open #1002.
7. **UC listing PK `uc:{objectId}`** — cross-agency collision fails insert; no overwrite.
8. **Realvia `REALVIA_DEFAULT_AGENCY_ID` fallback** — env-dependent mis-file into one default tenant; not a public unauthenticated trigger without Realvia credentials.
9. **`auth-email-tests` invite upsert `onConflict: id`** — unique email still blocks stealing another agency's address.
10. **Unsigned morning-brief pixels** — timestamp write only.

## Evidence method

Read route handlers and store functions on `143ae2b2`. Did not treat tests as proof. Production env values were not re-read this hunt.
