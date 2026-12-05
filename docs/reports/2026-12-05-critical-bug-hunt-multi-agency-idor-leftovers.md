# Critical bug hunt: multi-agency / tenant IDOR leftovers (CRM API)

**Date:** 2026-12-05  
**Head:** `origin/main` @ `e3807d69` (branch `cursor/critical-bug-identification-de20`)  
**Scope:** Mutation / admin-ID routes outside already-scoped surfaces (properties, tasks, import, semantic search, matching, buyer_intents, BRI) and outside tracked open PRs (#976…#843 list).  
**Verdict:** **3 HIGH candidates** (not fixed in this hunt).

## Method

- Grepped `apps/crm/src/app/api/**/route.ts` for `.update` / `.delete` / `.upsert` / `createAdminClient` / `createServiceRoleClient` without `sameAgency`.
- Compared sibling routes that already gate (`leads/[id]/assistant`, `recommendations/[id]`) against ungated twins.
- Class under test: `profile_agencies_for_auth()` makes sibling-tenant rows RLS-visible; session `profiles.agency_id` + `sameAgency` is the write boundary (same class as tasks/properties/BRI).

## Candidates (max 3)

### 1. HIGH — `POST /api/leads/[id]/sofia` + service-role lead load

| | |
|---|---|
| **Files** | `apps/crm/src/app/api/leads/[id]/sofia/route.ts`, `apps/crm/src/lib/assistant-chat.ts` |
| **Trigger** | Any authenticated user posts `{ question }` to `/api/leads/<foreign-lead-uuid>/sofia`. |
| **Evidence** | `sofia/route.ts` authenticates then calls `getAssistantAnswer(id, question)` with **no** `sameAgency`. Sibling `assistant/route.ts` **does** load caller/lead `agency_id` and `sameAgency` → 403 before the same helper. `getAssistantAnswer` opens a **service-role** client and `select`s the lead by bare `id` (note, budget, location, rooms, financing, timeline, score, …), then bills `agencyId: lead.agency_id` on the OpenAI call. |
| **Impact** | Cross-tenant lead field exposure into the model + AI cost attributed to the victim agency. Stronger than dual-membership alone: RLS is bypassed entirely. |

### 2. HIGH — `POST /api/embeddings/index` UPDATE by client `entityId`

| | |
|---|---|
| **Files** | `apps/crm/src/app/api/embeddings/index/route.ts` |
| **Trigger** | Dual-agency user (session agency A, also in B via `profile_agencies`) posts `{ entityType: "lead"\|"property", entityId: <B-row> }`. |
| **Evidence** | Auth is `getUser()` only. Lead/property loaded with `.eq("id", entityId)` (no session agency filter). Then `.update({ embedding }).eq("id", …)` and `incrementUsageMetric({ agencyId: data.agency_id })`. No `sameAgency`. Contrast: `getLead` / `getProperty` store paths already `filterRowsByAgency` / `.eq("agency_id", sessionAgency)`. |
| **Impact** | Sibling-tenant row mutation (embedding column) + usage metric charged to victim agency. |

### 3. HIGH — `PATCH /api/recommendations/bulk` without agency gate

| | |
|---|---|
| **Files** | `apps/crm/src/app/api/recommendations/bulk/route.ts` (`listAiRecommendationsAdmin` / `updateAiRecommendation` in `apps/crm/src/lib/leads-store.ts`) |
| **Trigger** | Dual-agency user collects sibling recommendation ids (RLS-visible via `profile_agencies_for_auth`) and `PATCH`es `{ ids: [...], status: "inactive" }`. |
| **Evidence** | Bulk path never reads caller `agency_id` / never calls `sameAgency`. It lists via RLS (`ai_recommendations.select("*")`) then `updateAiRecommendation(id, { status })` by bare id. Sibling `recommendations/[id]/route.ts` explicitly fails closed with `sameAgency(callerAgencyId, leadRow.agency_id)` because “`updateAiRecommendation` sa na agentúru nepýta”. |
| **Impact** | Mass activate/deactivate of sibling-tenant AI recommendations + activity pollution on those leads. |

## Explicitly not re-reported

Scoped already / open PR list from prompt: properties, tasks, import, semantic search, matching, buyer_intents, BRI; billing/email/grant/recommendations-wipe/gmail/outreach/acquire items (#976…#843).

## Near-miss (not in top 3)

- `POST /api/ai/dead-lead-campaign` — still the BRI-report residual: RLS select of client `lead_ids` then service-role `insertAgentDraft` (approve path still blocks send). See `docs/reports/2026-12-04-critical-bug-bri-recompute-agency-scope.md`.

## Next

Founder GO to fix (recommended order: sofia/admin helper → embeddings/index → recommendations/bulk), each as its own PR with `sameAgency` / session-agency filter before admin or id-only writes.
