# Critical bug hunt 2026-12-01 — multi-agency IDOR / cross-tenant writes

Head: workspace agent branch (base `origin/main` @ `b7176eb3`). **Report-only** — no code fix in this PR.

Scope: mutating CRM handlers under `apps/crm/src/app/api/**` + related stores, focused on leads / activities / notifications / followup / outreach / inbound / scheduled-events / team / profiles / settings / scoring / embeddings / acquisition.

Skipped already-tracked: #968 properties PUT/DELETE · #971 tasks POST/PATCH · #961 csv-import · #963 buyer_intents · #948 matching/recommendations multi-agency wipe.

## NEW CRITICAL

### 1. `POST /api/leads/bri-recompute` → `computeBRI` admin RPC steals `lead_scores` by `lead_id`

- **File / function:** `apps/crm/src/app/api/leads/bri-recompute/route.ts` `POST` → `apps/crm/src/lib/bri/engine.ts` `computeBRI` → SECURITY DEFINER `compute_bri_score_v2` (conflict target patched in `apps/crm/supabase/migrations/20261020050000_bri_onconflict_lead_id.sql` to `ON CONFLICT (lead_id)` with `profile_id = EXCLUDED.profile_id`).
- **Same class side door:** `apps/crm/src/app/api/events/route.ts` `POST` fire-and-forget `recomputeBRI(body.entityId, profile.id)` with no lead agency check (`apps/crm/src/lib/events/bri-score.ts`).
- **Trigger (dual-tenant):** User with confirmed email matching profiles in Agency A (session) and Agency B discovers B lead UUIDs (RLS via `profile_agencies_for_auth()` makes sibling leads readable on unscoped selects). Logged into A, call `POST /api/leads/bri-recompute` with `{ leadId: <B-lead> }` (or POST `/api/events` with a BRI-trigger type + that `entityId`).
- **Why critical:** Route never loads `agency_id` / never calls `sameAgency`. Admin RPC upserts `lead_scores` keyed by **global** `lead_id`, overwriting sibling tenant score and rewriting `profile_id` to the attacker’s profile. Scoring / hot signals / history for Agency B’s lead are hijacked or corrupted. Not limited to dual-tenant for the write itself — dual-tenant mainly supplies discoverable IDs.
- **Confidence:** **high**

### 2. `POST /api/ai/dead-lead-campaign` — RLS multi-agency read → service-role `activities` insert

- **File / function:** `apps/crm/src/app/api/ai/dead-lead-campaign/route.ts` `POST` → `insertAgentDraft` (`apps/crm/src/lib/inbound/insert-agent-draft.ts`) with `createServiceRoleClient()`.
- **Trigger (dual-tenant):** Same dual-profile user. `GET /api/ai/dead-lead-campaign` (or any bare `.from("leads")` select) returns dead leads from **all** `profile_agencies_for_auth()` agencies. POST `{ lead_ids: [<sibling ids>] }` (omit `dry_run`). Select uses session client only; comment claims “RLS decides which ids” but RLS = every matched agency, not session agency. Admin then inserts draft activities on sibling leads.
- **Why critical:** Cross-tenant **write** into sibling CRM timeline (AI reactivation drafts + audit). Approve path (`approveAndSendInboundDraft`) blocks send when `lead.agency_id !== session agency`, so outbound mail may not fire — but sibling tenants still get polluted activities / draft meta / PII-adjacent content on their leads. Blast: up to 50 lead_ids per request.
- **Confidence:** **high**

## Near-misses (not filed as new CRITICAL)

| Surface | Why not CRITICAL this pass |
|---|---|
| `POST /api/embeddings/index` | Session client UPDATE embedding by id only — multi-agency write of vectors possible; search corruption, not PII wipe. Prior hunt already called this near-miss. |
| `PATCH /api/recommendations/bulk` | No `sameAgency`, but `updateAiRecommendation` falls back to browser singleton (`resolveTenantSupabase()`), so server write is not proven. |
| `POST /api/matching/action` | Uses `getLead` / `getProperty`, which filter to session `agency_id`. |
| `POST /api/playbook/confirm-viewing` | `getLead(..., supabase)` session-agency filters; sibling → 404. |
| `POST /api/team/assign-lead` | `assignLeadToProfile` updates with `.eq("agency_id", agencyId)`. |
| `PATCH/DELETE scheduled-events/[id]`, leads/[id], activities, automation rules, team teams, listing generations | Explicit `sameAgency` / `.eq("agency_id")` guards present. |
| `GET /api/outreach` (status upsert) | HMAC `revolisGuard` cron, not dual-tenant user surface. |
| Scoring / matching global recalc | Wipe class still covered by open #948 / #944 / #952 / #843 — not re-reported. |

## Verdict

Two new high-confidence CRITICAL multi-agency / cross-tenant write candidates: **BRI admin recompute steal** and **dead-lead service-role draft pollution**. Fix recommendations (for a follow-up PR, not this report):

1. BRI: before RPC, session-scoped lead load + `sameAgency(caller.agency_id, lead.agency_id)`; refuse foreign `entityId` on `/api/events`.
2. Dead-lead: filter selected leads with `sameAgency` / `.eq("agency_id", sessionAgency)` before any admin insert; never treat multi-agency RLS as session scope.
