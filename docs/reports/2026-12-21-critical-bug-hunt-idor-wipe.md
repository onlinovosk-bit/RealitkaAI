# Critical bug hunt — IDOR / data wipe / auth bypass / silent truncation

Date: 2026-12-21  
Head: `dc65b19e` (`origin/main`)  
Scope: re-verify six near-misses; scan `apps/crm/src/app/api/**` and `"use server"` actions that use service_role without agency scoping.  
Bar: CRITICAL only, with a plausible trigger. Tracked open PRs were not re-filed.

## Verdict

**NONE.** No new CRITICAL finding cleared the bar.

## Near-miss re-verification

### 1. `POST /api/call-script` — missing `sameAgency`?

File: `apps/crm/src/app/api/call-script/route.ts:53-72`

Trigger tried: signed-in user of agency A posts `{ leadId }` of agency B.

What actually happens: the handler uses the request-scoped anon client. `leads_tenant` RLS is `agency_id IN profile_agencies_for_auth()`. A stranger UUID returns 404. Dual-membership (legacy `profiles.id = auth.uid()` plus a second `auth_user_id` / email-linked row) can read the sibling lead and send budget/status into OpenAI, billed to `lead.agency_id`.

Why not CRITICAL: this is RLS-visible read of a tenant the caller is already linked to. It is not the Sofia class (`getAssistantAnswer` loads any lead by bare id via service_role). No write, no wipe.

Confidence: high.

### 2. `GET /api/playbook` — missing auth / `sameAgency`?

File: `apps/crm/src/app/api/playbook/route.ts:17-33`  
Playbook loader: `apps/crm/src/services/playbook/generateDailyPlaybook.ts:40-56`

Trigger tried: unauthenticated GET; then dual-membership GET.

What actually happens: `apps/crm/src/proxy.ts` session-gates `/api/playbook` (not on `PUBLIC_PATHS`). Unauthenticated callers get 401 before the handler. The handler itself never calls `getUser()`, but `createClient()` is cookie-scoped. Empty RLS result falls back to `mockBusyDay`, not live tenant rows. Dual-membership can mix sibling lead names/locations into the playbook.

Why not CRITICAL: no unauthenticated tenant dump; sibling mix requires an already-linked second agency. Read-only.

Confidence: high.

### 3. `PATCH /api/recommendations/bulk` — missing `sameAgency` vs `[id]`?

File: `apps/crm/src/app/api/recommendations/bulk/route.ts:56-62`  
Store: `apps/crm/src/lib/leads-store.ts:561-562`, `:662-668`  
Resolver: `apps/crm/src/lib/supabase/resolve-client.ts:9-14`  
Browser singleton: `apps/crm/src/lib/supabase/client.ts:17-28`

Trigger tried: agency A user PATCHes recommendation UUIDs from agency B.

What actually happens: auth is checked, then `listAiRecommendationsAdmin()` / `updateAiRecommendation()` call `resolveTenantSupabase()` with no scoped client. On the server that is the cookie-less browser singleton. RLS sees no session, so the update matches 0 rows and throws. The sibling `[id]` route added `sameAgency` because `updateAiRecommendation` itself is unscoped — but bulk never reaches a live tenant write on the server path.

Why not CRITICAL: fail-closed / no-op, not a cross-tenant deactivate. Dual-membership would matter only if the store were given the request client.

Confidence: high.

### 4. Dead-lead dual-membership draft pollution

File: `apps/crm/src/app/api/ai/dead-lead-campaign/route.ts:68-124`  
Approve gate: `apps/crm/src/lib/inbound/approve-draft.ts:113-119`

Trigger tried: session agency A, RLS membership in B, POST `lead_ids` of a B dead lead.

What actually happens: RLS select can return B leads; service_role `insertAgentDraft` writes a draft onto B's timeline. Approve compares `lead.agency_id !== approver.agencyId` and returns 404. Nothing is sent.

Why not CRITICAL: draft/timeline pollution, send blocked. Same class as the 2026-12-18 audit.

Confidence: high.

### 5. `writeScoringRecommendations` DELETE-then-INSERT empty wipe

File: `apps/crm/src/lib/ai-scoring-store.ts:55-118`  
Route: `apps/crm/src/app/api/scoring/recalculate/route.ts:10-27`

Trigger tried: POST recalculate with empty inventory; insert failure after delete.

What actually happens: `calculateAllLeadScores` / `writeScoringRecommendations` use the cookie-less singleton on the server, so the live path typically deletes 0 rows. Empty `leadIds` makes `.in("lead_id", [])`, which does not match the table. Insert failure throws (HTTP 400), and the rows are derived scoring recommendations, restorable by retry.

Why not CRITICAL: no silent full-table wipe, no HTTP 200 after a successful delete of live tenant scoring rows on the current server path.

Confidence: high.

### 6. `PATCH /api/profiles/[id]` admin write lacking `agency_id` pin

File: `apps/crm/src/app/api/profiles/[id]/route.ts:70-78`, `:139-143`  
Lookup: `apps/crm/src/lib/team-store.ts:340-351`

Trigger tried: owner of agency A PATCHes `{ role, isActive }` for a profile UUID in agency B.

What actually happens: for a non-self id the route loads `getProfileById` and requires `targetProfile.agencyId === callerProfile.agency_id`. `getProfileById` also uses the cookie-less singleton, so a cross-tenant UUID comes back empty and the route 403s. The later service_role update is `.eq("id", id)` with no agency pin, but it is unreachable unless the agency check already passed.

Why not CRITICAL: fail-closed. Missing pin is defense-in-depth, not a working takeover.

Confidence: high.

## Broader scan (not CRITICAL)

- Tracked still open, not re-filed: Sofia `#981`, matching wipe `#843`/`#924`, recommendations match-read `#930`, universal-import `#986`/`#987`, gmail `#989`/`#911`/`#902`, acquire dedup `#881`, buyer-onboarding financing `#991`.
- `licensing.ts` free entitlement server actions remain `#942`.
- Outreach preview / dead-lead: RLS lead resolve then service_role draft; approve still pins session agency.
- `createMigrationCase` (`import-store.ts`, `"use server"`) inserts analytics via service_role with caller `agencyId`. Pollution of `migration_cases`, not CRM wipe.
- Cron / webhook / concierge / acquire / inbound public routes checked: secret or token fail-closed.
- `neighborhood_alerts` has no `agency_id`; global demo/market rows, not tenant CRM.
- Lead PATCH `updateLead` omits empty strings (`leads-store.ts:1070-1080`); CSV `/api/import` uses `|| undefined` on duplicate update.

## What remains risky (below CRITICAL)

Session-agency pins are still missing on call-script, playbook GET, recommendations bulk, and dead-lead. Dual-membership can still read or draft across linked agencies. Those are hardening items, not new CRITICAL bugs.
