# Plan: tasks session-agency scope (multi-agency IDOR)

## Scope
- `POST /api/tasks` — `sameAgency` on body `leadId`
- `PATCH /api/tasks/[id]` — `sameAgency` on existing task→lead **and** body `leadId`
- `DELETE /api/tasks/[id]` — fail-closed when task has no `lead_id`

## Out of scope
- Billing, properties collection (#968), CSV import (#961), other collection mutators

## Tests
- Unit: `apps/crm/src/app/api/tasks/__tests__/route.agency-scope.test.ts`
- Verification: extend `tasks-team-scoped-writes.verification.test.ts`
