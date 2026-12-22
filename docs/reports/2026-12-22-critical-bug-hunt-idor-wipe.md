# Critical bug hunt — IDOR / cross-tenant write / silent wipe / lost-write race

**Date:** 2026-12-22  
**Head:** `origin/main` @ `dc65b19e`  
**Scope:** NEW critical correctness bugs only. Skip already tracked: #981, #991, #987/#986, #924/#843, #930, #881, #968, #971, #977, #948, #961, #963, #978.

## Verdict

**NONE.** No new high-confidence CRITICAL bug on this head.

## Tracked / skipped (still the known CRITICAL set)

Open fix PRs covering the skip list and sibling hunts: #981 Sofia agency gate, #991 buyer-onboarding financing wipe, #987/#986 universal-import, #924/#843 matching wipe, #930 recommendations soft-fail wipe, #881 acquire dedup. Merged skip-list fixes still present on this head: #968 properties PUT/DELETE, #971 tasks, #977 search, #948 matching agency scope, #961 CSV import, #963 buyer intents, #978 BRI recompute/events.

## Near-misses checked (not filed)

1. **`POST /api/ai/autopilot/run`** (`apps/crm/src/app/api/ai/autopilot/run/route.ts:16-39`, `action-executor.ts:12-18`) — client `leadId`, no `sameAgency`. Dual-membership RLS would allow a sibling `tasks` insert, but the insert payload includes `source: "autopilot"` and `status: "pending"`. Baseline `public.tasks` has no `source` column (`20260310_baseline_core_schema.sql:161-172`); PostgREST rejects unknown columns. `notify_agent` writes `notifications` with `lead_id`/`message`, while that table is `user_id`/`content`. Writes do not land. Not CRITICAL until the insert shape matches the live schema.

2. **`POST /api/l99/bri`** (`l99/bri/route.ts:23-29`, `bri-engine.ts:108-151`, `alert-dispatch.ts:11-12`) — sibling of #978, no session-agency gate. Select/insert use `leads.profile_id`. Canonical assignment column is `assigned_profile_id`; morning-brief and BRI tests document that `leads.profile_id` does not exist. History insert and SMS dispatch fail closed on that select. Not a live cross-tenant write.

3. **`POST /api/embeddings/index`** (`embeddings/index/route.ts:69-96`) — session client, no `sameAgency`. Dual-membership can rewrite a sibling lead/property **embedding only**. Same near-miss as 2026-12-01. Not a CRM field wipe.

4. **`POST /api/call-script`** and **`GET /api/playbook`** — dual-membership sibling lead reads (and playbook mock fallback). Read-only. Not Sofia `service_role`.

5. **`POST /api/ai/dead-lead-campaign`** — RLS sibling select then `service_role` draft insert. Approve path still pins `lead.agency_id === approver.agencyId`. #978 listed this as out of scope; still not CRITICAL.

6. **`POST /api/scoring/recalculate`** — no scoped client; server falls back to cookie-less browser singleton. Empty inventory; `.in("lead_id", [])` does not wipe. Insert path throws rather than HTTP 200 wipe.

7. **`PATCH /api/recommendations/bulk`** and **`POST /api/recommendations`** — stores call `resolveTenantSupabase()` with no request client. Singleton update/insert fails closed on the server.

8. **`GET /api/cron/daily-match`** → `recalculateAllMatches()` with no scoped client. Empty lead/property read returns before delete (`matching-store.ts:521-523`).

9. **`GET /api/outreach`** and **`GET /api/agents/cleaner`** — HMAC/`revolisGuard`, then cookie `createClient()` with no user session. Cleaner also filters `leads.lead_score`; live leads use `score`. Delete does not run as a tenant wipe.

10. **`POST /api/price-trail`** — admin `add_price_point` takes client `propertyId`/`leadId`, but the RPC inserts into the **caller's** `property_price_trail` (`profile_id`). Does not rewrite sibling property/lead rows.

11. **Buyer-onboarding re-submit** still overwrites `name` / `property_type` / `timeline` / `financing` on duplicate email (`buyer-onboarding/actions.ts:89-103`). Financing wipe is #991 (open). Remaining field overwrite is the same public re-submit path, not a new bug class.

12. **Universal-import** pending-page truncation and duplicate `?? ""` wipe remain #986/#987.

13. **`GET /api/leads/[id]/matches`** — `sameAgency` then `listLeadPropertyMatchesByLeadId(id)` without the request client. Read path; not a wipe.

## Surfaces re-checked and gated

- Lead PATCH/DELETE, activities, moves, matches status, assistant: `sameAgency`.
- Properties `[id]` and collection PUT/DELETE: `sameAgency` + store `agency_id` pin.
- Tasks POST/PATCH/DELETE: #971 gates.
- HubSpot sync, call-analyze persist, BRI recompute/events: agency pin before admin write.
- CSV `/api/import`, portal import, universal-import job ownership: session `agency_id`.
- Public writes (`valuation/submit`, `leads/inbound`, concierge, buyer-onboarding lookup): tenant resolved server-side, not from a free client agency id.
- Realvia/UC persist and delete: `(agency_id, source_system, source_id)`.
- Approve-draft send: service_role load then `lead.agency_id !== approver.agencyId` → 404.
- `getLead` / `getProperty`: session-agency post-filter / SQL pin.

## Why NONE

Every remaining candidate either (a) is already tracked, (b) cannot complete the write on the live schema, (c) is read-only dual-membership leakage already classified as non-CRITICAL, or (d) writes only derived/own-profile rows. No new trigger produced a confirmed cross-tenant CRM mutation, silent wipe, or lost broker write on `dc65b19e`.
