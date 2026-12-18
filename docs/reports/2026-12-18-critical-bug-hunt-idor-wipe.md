# Critical bug hunt 2026-12-18 — multi-tenant IDOR / data-wipe

**Date:** 2026-12-18  
**Head:** `origin/main` @ `dc65b19e`  
**Scope:** read-only (no code change)  
**Preferred paths:** `apps/crm/src/app/api/{leads,properties,matching,recommendations,import,inbound,acquire,cron,activities,outreach,followup,playbook,ghostwriter,profiles,invite,team,users}` + related stores

## Verdict

**No high-confidence NEW CRITICAL bugs** beyond issues already tracked / fixed on main (and the same-day dead-lead audit).

Bar used: data loss, auth bypass, cross-tenant read/write of PII (including service_role UUID IDOR), or significant user-facing breakage with a concrete trigger.

## Skipped (already tracked)

| Issue | Class |
|-------|--------|
| #977–#978, #975, #971, #968, #963, #961, #948, #944/#952 | merged agency / wipe fixes |
| #981 sofia alias | open — service_role lead load, no `sameAgency` |
| #924 / #843 matching LIST_MAX + delete-then-insert timeout | open |
| #930 recommendations match-read soft-fail | open |
| #881 acquire dedup global PK | open |
| #986 / #987 universal-import | open |
| #989 gmail-pull 150-cap | open |

## Surfaces re-checked (not new CRITICAL)

### 1. Dead-lead campaign dual-membership draft pollution
- **File:** `apps/crm/src/app/api/ai/dead-lead-campaign/route.ts` (POST ~68–124)
- RLS `profile_agencies_for_auth()` select + service-role `insertAgentDraft` without session `sameAgency`.
- Approve still requires `lead.agency_id === approver.agencyId` (`approve-draft.ts` ~119).
- **Severity:** NOT CRITICAL — same-day audit `docs/reports/2026-12-18-dead-lead-campaign-agency-scope-audit.md`.

### 2. Matching / recommendations wipe family
- `matching-store.ts` still DELETE then INSERT; insert/timeout after delete → `inserted: 0` (~347–400, ~439–492, ~531–594) = **#843**.
- Empty property/lead read now returns before delete (~341–343, ~432–434); full `LIST_MAX` page still incomplete inventory = **#924**.
- Recommendations persist insert-before-orphan-delete + LIST_MAX/match-cap guards present; soft-fail match read = **#930**.

### 3. Scoring `writeScoringRecommendations`
- `ai-scoring-store.ts` ~64–117: type-scoped DELETE-then-INSERT for `scoring_*` only; insert failure throws.
- Empty `.in([])` becomes PostgREST `in.()` (no blanket delete of all rows).
- API route still drops scoped client → browser singleton on server (latent no-op more than wipe). Prior hunts: near-miss, not filed as CRITICAL.

### 4. Dual-membership session-agency pin gaps (near-miss class)
These rely on RLS multi-agency visibility, not arbitrary UUID + service_role (unlike #981):

| Surface | Evidence | Why not CRITICAL |
|---------|----------|------------------|
| `POST /api/call-script` | No `sameAgency`; session select of name/budget/… (~53–58) | Dual-membership read only; no service_role bypass |
| `GET /api/playbook` | No auth/`sameAgency`; `generateDailyPlaybook` lists via RLS (~40–46) | Unauth → empty → mock; dual-member = UI mix |
| `PATCH /api/recommendations/bulk` | No `sameAgency` (unlike `[id]`); store via browser singleton | Dual-member status flip / activity; `[id]` is gated |
| `POST /api/outreach/preview` | `getLead` applies session agency filter | Sibling draft blocked by `getLead` pin; approve still gated |

### 5. Service_role / admin paths with client ids
- HubSpot sync, call analyze, BRI events side-door, inbound outcomes, listing generations PATCH: session agency pin before admin write.
- Profiles owner PATCH admin update (~139–142) lacks `.eq("agency_id", …)` but ownership uses `getProfileById` (browser singleton → undefined → Forbidden). Fail-closed functional gap for team role edits, not proven cross-tenant write.
- `scheduled-outreach` `listLeadsAsService` is global by design for cron when `SCHEDULED_OUTREACH_ENABLED=true` (opt-in platform job, CRON_SECRET) — not a user IDOR.
- Sofia / `getAssistantAnswer` service_role by bare id remains **#981**.

### 6. Import / acquire / inbound / cron
- CSV `/api/import` agency-scoped email dedup (#961 class, merged).
- Universal-import page/blank wipe = #986/#987.
- Acquire dedup release `.delete().eq("key")` = #881 class.
- Gmail pull truncation = #989.
- Follow-up sweep / seller-rescue: cron secret + per-agency or intentional multi-tenant cron.

## Conclusion

Hunt did **not** find a new CRITICAL IDOR or wipe with high confidence that is absent from the tracked list. Remaining priority fixes stay the open issues above (#981, #924, #843, #930, #881, #986/#987, #989). Optional non-critical hardening: dead-lead / call-script / playbook / recommendations/bulk session-agency pins (dual-membership integrity).
