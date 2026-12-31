# Critical bug hunt 2026-12-31 — near-miss recheck

Head: origin/main @ `143ae2b2`. Report-only. No fix PR.

## Verdict

**NONE.** No new CRITICAL with a plausible live trigger beyond skip-list open PRs.

## Skip (not re-filed)

Billing/Stripe entitlement races, #997 recommendations concurrent orphan wipe, #924 matching LIST_MAX, #843 matching DELETE-then-INSERT, #989 gmail pull truncation, #902/#911 markPulled/markError, #986/#987 universal-import, #881 acquire dedup global PK, #981 sofia agency gate, #969 email suppression non-outreach, #923 outreach agency fallback, #960/#859 grant-engine expire TOCTOU, #942 licensing free entitlement actions. Adjacent tracked: #991 buyer-onboarding financing wipe, #930 match-read soft-fail, #1002 `createAdminClient` SECRET_KEY fallback.

## 1) Cleaner / lead_score

`apps/crm/src/app/api/agents/cleaner/route.ts` `GET` lines 5–10: HMAC `revolisGuard`, cookie `createClient()`, `leads.delete().lt('lead_score', 20)` with no agency filter.

Why not CRITICAL on this head:

- `public.leads` uses `score`, not `lead_score` (`20260310_baseline_core_schema.sql:20`; prod drift ALTERs add `buyer_readiness_score`, not `lead_score`). `lead_score` exists only on junk table `"AI AGENT AUTOMAT ONBOARDING no.2.01"` (`20260925210000_baseline_prod_only_tables.sql:112`). PostgREST missing-column → 500, not wipe.
- Route is absent from `apps/crm/vercel.json` crons.
- Cron has no session cookies → anon client. `leads_tenant` is authenticated-only (`20260616124500`); anon/PUBLIC revoked (`20260827214500`).
- Score writes that do land (`rescoreLead` in `apps/crm/src/lib/rescore-lead.ts:89–157`) update `score` / `ai_insight` by lead id after gated callers (`leads/[id]` PATCH and activities POST use `sameAgency`). They do not blank contact fields.

Latent landmine if `lead_score` were added and the handler switched to service_role. Not a live wipe today.

## 2) recommendations/bulk singleton

`apps/crm/src/app/api/recommendations/bulk/route.ts` `PATCH` lines 23–94: session required; no `sameAgency`; `listAiRecommendationsAdmin` / `updateAiRecommendation` / `getLeadById` / `addLeadActivity` omit the request-scoped client.

`resolveTenantSupabase()` without `scoped` returns the browser singleton (`resolve-client.ts:9–13`, `client.ts:17–28`). On the server that client has no cookies → typically 0 rows / failed update. Writes do not land, so this is not a live cross-tenant wipe or status flip.

`POST /api/recommendations/recalculate` **does** pass `supabase` (`recalculate/route.ts:16,34`). Global path refuses empty / LIST_MAX / MATCHES_READ_MAX inventories (`recommendations-store.ts:350–374`). Persist is insert-then-orphan-delete (`:195–311`). Concurrent peer orphan delete remains #997.

`writeScoringRecommendations` (`ai-scoring-store.ts:55–68`) is DELETE-then-INSERT of scoring types only. `POST /api/scoring/recalculate` does not pass a scoped client (`scoring/recalculate/route.ts:22–26`); `listLeads` without session agency returns `[]` (`leads-store.ts:810–814`); empty `leadIds` makes `.in("lead_id", [])` a no-op. Wipe window only if a scoped client is later threaded without insert-first.

## 3) Dead-lead dual-membership draft pollution

`POST /api/ai/dead-lead-campaign` (`route.ts:68–124`): RLS select (dual-membership `profile_agencies_for_auth`) then service-role `insertAgentDraft` under `lead.agency_id`. Can pollute a sibling agency timeline.

Not CRITICAL wrong-send / data-loss:

- Handler returns `sent: 0` (`route.ts:132`). Nothing auto-sends.
- Batch mapping binds messages to the original lead by `idx` (`dead-lead-campaign.ts:128–132`), not a model-supplied lead id.
- Approve path `approveAndSendInboundDraft` loads the lead with service_role and requires `lead.agency_id === approver.agencyId` (`approve-draft.ts:113–119`). Session agency A cannot send agency B drafts.
- Draft body is generated from that lead’s own fields.

Same class as 2026-12-18 audit: real pollution, approve blocks send.

## 4) Capture / inbound / webhook service_role lead writes

| Path | Guard | Write |
|---|---|---|
| `POST /api/leads/inbound` | slug+token `resolveInboundAgency` | insert pins `resolved.agencyId` (`inbound/route.ts:99–119`) |
| `POST /api/webhooks/inbound-lead` | Bearer secret fail-closed | `processInboundLead` resolves profile agency then insert (`process-lead.ts:57–89`) |
| `POST /api/acquire/email` | shared secret fail-closed | insert pins payload `agencyId`; owner backfill `.eq(agency_id)` (`acquire/email/route.ts:241–247,377–381,218–221`). Global dedup PK remains #881 |
| `POST /api/valuation/submit` | public form + slug tenant | insert; compensating delete only of the new id after consent failure (`valuation/submit/route.ts:146–168`) |
| `POST /api/concierge/callback` | shared secret fail-closed | insert locked to Smolko agency |
| Realvia `processAdvertPayload` | webhook auth + queue | lookup/update `.eq(agency_id)` (`processQueue.ts:218–223`) |
| UC `persistUcListing` | credential → agency | lookup agency+source; PK `uc:{objectId}` collision fails insert, does not overwrite the other tenant |
| Buyer-onboarding | public server action | email lookup `.eq(agency_id)`; financing wipe is #991 |
| Google lead-webhook | key fail-closed | Stage 0 log only, no CRM lead insert |

No silent upsert wipe of existing tenant leads on these paths beyond skip-list items.

## 5) Cron DELETE / overwrite of balances, matches, recommendations, credits

- `daily-match` → `recalculateAllMatches()` with no scoped client: `listLeads` empty without session agency → early return, no delete (`matching-store.ts:519–523`). DELETE-then-INSERT / LIST_MAX remain #843 / #924 when a scoped client is used.
- `credits-cycle` / deprecated expire+grant: CRON_SECRET; expire still has tracked TOCTOU/repair (#960/#859). Unpaged `agencies` select is incomplete expire/grant, not a wipe.
- `follow-up-sweep`: draft-only; updates `ai_reason` / follow-up counters by lead id; does not send.
- `lead-ai-triage`: updates `ai_priority` by id; incomplete `.limit`, not wipe.
- `seller-rescue`: inserts tasks / notifications; `.limit(500)` incomplete candidate scan.
- `recompute-bri`: skips write when engagement signal missing; does not delete leads.
- `gmail-pull` prune deletes only that agency’s seen ids older than retention (`gmail-pull.ts:248–250`). Truncation / token races remain #989 / #902 / #911.
- `agents/cleaner`: see §1.

## 6) Public unauthenticated writes

Proxy allowlist (`apps/crm/src/proxy.ts:6–58`) plus webhook/UC/cron bypass. Checked handlers:

- demo capture / public-capture: API key fail-closed; writes `leads_demo` only.
- demo/request and proof: `saas_leads` (+ onboarding progress for demo/request). Checklist reset on re-submit is funnel state, not CRM inventory.
- inbound / acquire / valuation / concierge: §4.
- unsubscribe: HMAC; GET does not mutate.
- resend-webhook: signature fail-closed.
- morning-brief pixels: UUID + RPC timestamp only.
- onboarding/session: capability UUID; upserts that session’s `form_data` only.
- onboarding/role: always 403.
- HubSpot webhook: signature; logs only.
- Calendly: signature; upserts `demo_bookings`.
- neighborhood-watch/subscribe: not on public allowlist (proxy 401 without session).

No unauthenticated path on this head mutates another tenant’s CRM leads/properties/credits without a secret, slug token, or HMAC.

## Near-misses (below CRITICAL)

1. Cleaner wrong column + cookie client + no cron entry.
2. recommendations/bulk and scoring recalculate server singleton no-op; latent IDOR/wipe if scoped client is added without gates.
3. Dead-lead / outreach preview dual-membership draft pollution; approve agency pin blocks send.
4. `createAdminClient` anon fallback — #1002.
5. Buyer-onboarding public upsert by email — financing wipe #991; remaining field overwrite is the same open surface.
6. UC global PK `uc:{objectId}` — fail insert, not cross-tenant overwrite.
7. Onboarding session client-supplied `updated_at`; unsigned brief pixels; demo/request checklist reset.
8. `price-trail-sync` cookie client + `account_status` — incomplete sync, not wipe.
9. `matching/action` upserts `match_score` (engine writes `score`) — failed/partial match row, not inventory wipe.

## Evidence

Read on `143ae2b2`: cleaner, revolisGuard, vercel.json, leads schema/RLS, recommendations bulk/recalculate/store, scoring store/route, dead-lead route + campaign + approve-draft, inbound/acquire/valuation/concierge/process-lead, Realvia/UC persist, cron daily-match/credits/follow-up/triage/seller-rescue/gmail-pull, proxy public paths.
