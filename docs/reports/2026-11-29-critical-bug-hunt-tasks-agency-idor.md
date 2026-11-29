# Critical bug hunt 2026-11-29 — tasks multi-agency IDOR

Head before fix: `origin/main` @ `0437f80d`.

## Bug and impact

`POST /api/tasks` and `PATCH /api/tasks/[id]` relied on RLS `tasks_agency` (`lead_id` ∈ agencies from `profile_agencies_for_auth()`). That function returns every agency linked by auth id **or confirmed email**, so a dual-tenant user can see/write sibling-tenant tasks. App-layer `sameAgency` against the **primary** session `profiles.agency_id` is the intended stop — leads/`properties/[id]` already use it on the existing row; tasks did not for PATCH (body lead only) or POST (no check).

**Trigger — PATCH hijack:** session agency A + confirmed-email visibility into B → `PATCH /api/tasks/{bTaskId}` with `leadId` = A lead → body check passes → `updateTask` rewrites B’s task into A.

**Trigger — POST pollution:** same visibility → `POST /api/tasks` with sibling `leadId` → insert under RLS WITH CHECK.

Impact: cross-tenant task theft/mutation and pollution of sibling CRM leads (same class as properties collection #968).

## Root cause

PATCH validated only `body.leadId`; never loaded existing `tasks.lead_id` → `leads.agency_id`. POST had no agency gate. Store update/insert filter by id / payload only.

## Fix

- POST: `sameAgency(caller.agency_id, bodyLead.agency_id)` before `createTask`.
- PATCH: require existing task lead agency match session **and** body lead agency match.
- DELETE: refuse when task has no `lead_id` (no resolvable tenant).

## Validation

- `npx vitest run src/app/api/tasks/__tests__/route.agency-scope.test.ts tests/verification/tasks-team-scoped-writes.verification.test.ts` (from `apps/crm`)

## Skipped tracked (still open)

#970 #969 #968 #967 #966 #965 #962 #963 #961 #960 #953 #952 #951 #948 #946 #945 #944 #942 #934 #933 #930 #924 #923 #911 #902 #843 #859 #881
