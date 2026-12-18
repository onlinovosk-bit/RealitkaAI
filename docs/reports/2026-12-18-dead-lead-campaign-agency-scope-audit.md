# Audit: dead-lead campaign multi-tenant draft pollution

**Date:** 2026-12-18  
**Head:** `origin/main` @ `dc65b19e`  
**Scope:** read-only investigation (no code change)  
**Prior note:** 2026-12-04 BRI report near-miss; automation memory 2026-12-01/12-04

## Verdict

**Confirmed real bug. Severity: NOT CRITICAL.**

Class: **cross-tenant activity + AI-audit pollution** under a sibling agency’s leads.  
Not data loss, not send/auth bypass, not new PII exposure beyond what dual-membership RLS already allows for reads. Outbound send remains gated by session `profiles.agency_id` on approve.

## 1. Route + caller chain

| Step | Path | Lines | Role |
|------|------|-------|------|
| API | `apps/crm/src/app/api/ai/dead-lead-campaign/route.ts` | GET 11–42, POST 52–137 | Session auth + rate limit; **no `sameAgency`** |
| Planner | `apps/crm/src/lib/ai/dead-lead-campaign.ts` | `generateBatchReactivationPlan` | LLM / fallback messages from lead fields |
| Writer | `apps/crm/src/lib/inbound/insert-agent-draft.ts` | 43–103 | Service-role `activities` insert + `logAiAction` under `agencyId` from lead |
| Approve (send) | `apps/crm/src/app/api/leads/[id]/drafts/[activityId]/approve/route.ts` | 22–51 | Session profile → `approveAndSendInboundDraft` |
| Approve gate | `apps/crm/src/lib/inbound/approve-draft.ts` | 102–119 | **`lead.agency_id !== approver.agencyId` → 404** |
| Sender | `apps/crm/src/lib/multi-channel-sender.ts` | used only after approve | Email/SMS; no agency check of its own |
| Spec | `apps/crm/src/lib/agents/agent-specs.ts` | 134–150 | Documents POST as trigger |
| UI | — | — | No in-app caller found (API-only; prior demand-os note: „bez UI“) |

POST body is only `{ lead_ids?, dry_run? }` — caller cannot inject arbitrary message text; body comes from the planner.

## 2. Dual-membership write path (yes)

`profile_agencies_for_auth()` (`apps/crm/supabase/migrations/20261006120000_self_serve_signup_foundation.sql` 165–188) returns every `profiles.agency_id` linked by `auth_user_id`, legacy `id`, **or confirmed email**.

Leads RLS (`20260507160000_rls_leads_activities.sql` 8–19): `agency_id IN (profile_agencies_for_auth())`.

Dead-lead POST (`route.ts` 68–72, 83–124):

1. Selects leads by client `lead_ids` with the **user-scoped** client (RLS).
2. Treats “visible under RLS” as enough authorization (comment at 83–84).
3. Opens **service role** and calls `insertAgentDraft` with `agencyId: lead.agency_id`.

There is **no** load of session `profiles.agency_id` and **no** `sameAgency` filter.  
Contrast: `POST /api/leads/bri-recompute` and `ai/call/analyze` gate with `sameAgency` before service-role work.

`docs/audit/route-gates.md` marks POST as `GATED-TENANT` because the string `agency_id` appears when stamping the draft — that is **not** a session-agency write gate.

## 3. Concrete trigger

1. User U has primary session `profiles.agency_id = A`.
2. U is also linked to agency B (second profile and/or confirmed email match) so `profile_agencies_for_auth()` includes B.
3. U learns a dead lead id in B (GET `/api/ai/dead-lead-campaign`, leads list, or any RLS-visible select).
4. U POSTs `{ "lead_ids": ["<B-lead-id>"] }` to `/api/ai/dead-lead-campaign`.
5. RLS returns the B lead → planner runs → service-role inserts an activity (`type: "AI reaktivácia"`, `source: "api_dead_lead_campaign"`, draft meta) on B’s lead timeline and writes `ai_action_audit` with `agencyId = B`.

**Cannot complete alone:** with session agency A, approve returns 404 (`approve-draft.ts` 119). Send does not fire.

**Side effect for B:** B’s brokers see an unsolicited AI draft on their lead; a B-session broker who rubber-stamps would send the AI text (not attacker-authored prose).

## 4. Severity judgment

| Question | Answer |
|----------|--------|
| Data loss / wipe? | No |
| Auth / send bypass? | No — approve requires `lead.agency_id === approver.agencyId` |
| New cross-tenant PII exposure? | No beyond dual-membership RLS read (by design of that helper) |
| Cross-tenant write? | **Yes** — activities + AI audit under sibling `agency_id` |
| CRITICAL (hunt bar)? | **No** — same class the 2026-12-04 BRI report already labeled a **near-miss**; approve still blocks send. Integrity / pollution bug, not a critical authz hole |

## 5. Minimal fix (obvious, not applied)

Same pattern as BRI / call analyze:

1. Resolve session `profiles.agency_id` (fail closed if null).
2. After RLS select, keep only rows where `sameAgency(sessionAgency, lead.agency_id)` (or `filterRowsByAgency`).
3. Optionally 403 if any requested id was dropped.
4. Keep service-role insert only for filtered rows.
5. Pin with unit + `tests/verification/` regex that POST contains `sameAgency` before `insertAgentDraft` / `createServiceRoleClient`.

GET should also filter to session agency if preview must not mix sibling dead leads.

## 6. Nearby scan (not #969 / #923 / #981)

Skipped known opens: email non-outreach suppression (#969), outreach agency fallback (#923), sofia alias (#981).

| Surface | Finding | Severity |
|---------|---------|----------|
| `POST /api/outreach/preview` → `prepareOutreachDraft` (`outreach-store.ts` 306–372) | Same pattern: RLS-scoped `getLead` then service-role `insertAgentDraft` — **sibling draft pollution**; send still approve-gated. Also still subject to #923 when `fetchLeadAgencyId` is null. | Same class as dead-lead; not CRITICAL |
| `GET /api/playbook` → `generateDailyPlaybook` | Session client, no `.eq(agency_id)` / `sameAgency` — dual-member can see sibling leads in playbook (**read mix**, no write). | Low / integrity of UI scope |
| `cron/follow-up-sweep` | Service-role cron over all agencies; intentional; auth is `CRON_SECRET`. | OK |
| `GET/POST /api/followup` | Preview scopes `.eq("agency_id", sessionAgency)`; POST is cron-only + hardcoded `FOLLOWUP_AGENCY_ID`. | OK for tenant gate |
| `ghostwriter/generate` | Admin insert into untenanted `ghostwriter_letters` (no `agency_id`). No list API found; send-email no longer stamps that table. | Low / schema debt, not dual-membership IDOR |
| `ghostwriter/send-email` | Sends caller-supplied HTML after agency profile + control-contract; no lead binding. Suppression gap = #969. | Tracked elsewhere |
| `multi-channel-sender` | Transport only; no tenant/suppression. Callers own gates; suppression gap = #969. | Tracked elsewhere |

## Evidence commands (read-only)

```bash
rg -n "sameAgency|createServiceRoleClient|insertAgentDraft" \
  apps/crm/src/app/api/ai/dead-lead-campaign/route.ts
rg -n "lead.agency_id !== approver.agencyId" \
  apps/crm/src/lib/inbound/approve-draft.ts
```

## Next step (GO required)

Optional fix PR: dead-lead POST (+ GET) session `sameAgency` before service-role draft write; consider same pin for `outreach/preview`. No merge/PROD without founder GO.
