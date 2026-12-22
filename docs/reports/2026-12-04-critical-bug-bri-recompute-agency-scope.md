# Critical bug: BRI recompute multi-agency lead_scores hijack

**Date:** 2026-12-04  
**Head:** `origin/main` @ `b7176eb3`  
**Severity:** high — cross-tenant score overwrite / ownership steal via admin RPC

## Bug and impact

`POST /api/leads/bri-recompute` and the BRI side-effect of `POST /api/events` accepted a client-supplied lead/entity id and called `compute_bri_score` / `compute_bri_score_v2` through the service-role client **without** a session-agency check.

Those RPCs upsert `lead_scores` with `ON CONFLICT (lead_id)` and rewrite `profile_id` to the caller (migration `20261020050000_bri_onconflict_lead_id.sql`). Under `profile_agencies_for_auth`, a dual-membership user can read sibling-tenant lead ids via RLS, then overwrite that tenant’s score row and steal `profile_id`.

**Concrete trigger**

1. User is a member of agency A (session `profiles.agency_id`) and agency B (`profile_agencies`).
2. RLS returns a lead from agency B.
3. Caller posts `{ leadId: <B-lead> }` to `/api/leads/bri-recompute`, or posts a BRI-trigger event with `entityId` of that lead to `/api/events`.
4. Admin RPC upserts `lead_scores` for that `lead_id`, sets `profile_id` to the caller, and replaces the sibling score.

## Root cause

Missing `sameAgency(session.agency_id, lead.agency_id)` before a SECURITY DEFINER write path. Multi-agency RLS visibility is not a write authorization boundary (same class as tasks/properties/search IDOR fixes).

## Fix

- `apps/crm/src/app/api/leads/bri-recompute/route.ts` — select `agency_id`, load lead, `sameAgency` → 403 before `computeBRI`.
- `apps/crm/src/app/api/events/route.ts` — same gate before fire-and-forget `recomputeBRI`.

## Validation

```text
npx vitest run \
  src/app/api/leads/bri-recompute/__tests__/route.agency-scope.test.ts \
  src/app/api/events/__tests__/route.agency-scope.test.ts \
  src/lib/events/__tests__/events-wire.test.ts \
  tests/verification/bri-recompute-agency-scope.verification.test.ts
→ 4 files, 25 tests PASS
```

## Near-miss (not fixed this PR)

- `POST /api/ai/dead-lead-campaign` — multi-agency RLS select then service-role draft insert can pollute sibling activities; approve path still blocks send.

## Tracked open PRs (skipped)

Still open from prior runs: #977 #976 #975 #971 #970 #968 #969 #967 #966 #965 #962 #963 #961 #960 #953 #952 #951 #948 #946 #945 #944 #942 #934 #933 #930 #924 #923 #911 #902 #843 #859 #881
