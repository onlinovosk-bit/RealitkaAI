# Critical fix — auth-email-tests invite cross-agency profile re-home

Date: 2027-01-01  
Head before fix: `origin/main` @ `143ae2b2`

## Bug and impact

`POST /api/settings/auth-email-tests` with `{ "action": "invite" }` could move another agency’s pending `profiles` row into the caller’s `agency_id` via service-role upsert.

Impact: cross-tenant write of identity (`agency_id`, `role`). After accept, the invitee lands in the attacker’s agency; the original agency loses the member. Recovery actions on that route were already agency-gated; invite was not.

## Root cause

This route upserts with `id: auth.users.id` and `{ onConflict: "id" }`. A prior Settings invite for the same email already wrote that primary key. A second invite therefore **updates** the existing row in place — `UNIQUE(email)` never fires — and overwrites `agency_id`.

Sibling `POST /api/invite` already refuses foreign-agency emails with 409 before `inviteUserByEmail`. Confirmed auth users still fail GoTrue invite with `email_exists`; the live steal window is **unconfirmed** pending invites (and any profile whose PK equals auth uid).

Concrete trigger:

1. Agency B owner opens Settings → Auth e-mail testy and invites `pending@example.com` (unconfirmed).
2. Agency A owner POSTs the same email to the same endpoint.
3. `inviteUserByEmail` re-sends for the unconfirmed user and returns the existing auth id.
4. Upsert `{ onConflict: "id" }` updates `agency_id` to A.

## Fix

Fail-closed email/`agency_id` precheck identical in meaning to `/api/invite`, **before** `inviteUserByEmail` / upsert. Foreign agency → 409. Same-agency re-invite still allowed.

## Validation

```bash
cd apps/crm
npx vitest run \
  src/app/api/settings/auth-email-tests/__tests__/route.test.ts \
  tests/verification/auth-email-tests-tenant.verification.test.ts
```

## Near-misses this hunt (not filed)

- AI scoring delete-then-insert: cookie-less singleton path → writes no-op on server without scoped client.
- createAdminClient / unsigned morning-brief → still owned by open #1002.
