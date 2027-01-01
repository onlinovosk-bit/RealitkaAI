# Critical bug hunt — 2027-01-01 (invite rehome)

Head: `143ae2b2`. Report-only. No fix in this run.

## Verdict

**CRITICAL:** `POST /api/settings/auth-email-tests` `action: "invite"` can move another agency’s pending profile into the caller’s agency.

`/api/invite` already refuses that class of write. This sibling route does not.

## Trigger

1. Agency B owner opens Settings → Auth e-mail testy and sends a test invite to `pending@example.com`. The route inserts `profiles` with `id = auth.users.id`, `agency_id = B`, user still unconfirmed.
2. Before the invitee confirms, Agency A owner POSTs the same email:

```http
POST /api/settings/auth-email-tests
{ "action": "invite", "email": "pending@example.com", "fullName": "Taken" }
```

3. GoTrue `inviteUserByEmail` re-invites an **unconfirmed** user and returns the existing auth id (confirmed users get `email_exists` and stop at 400).
4. Service-role upsert `{ onConflict: "id" }` updates that same `profiles` row: `agency_id` becomes A, `role` becomes `agent`. Unique `email` does not fire, because this is an UPDATE of the existing PK, not a second INSERT.

After the invitee accepts, `profile_agencies_for_auth()` resolves agency A. Agency B lost the member. Agency A now holds that profile.

Confirmed victims stay safe: invite returns 400 before the upsert. Profiles created by `/api/invite` use a generated PK (`id ≠ auth.uid()`), so the same upsert tries INSERT and hits unique `email` / `auth_user_id` (500, original row unchanged). The live steal is the `id = auth.uid()` shape this route itself writes, plus any legacy row with `profiles.id = auth.uid()` whose auth user is still unconfirmed.

## Evidence

Caller gate is owner/founder of the **caller** agency only. Target email is not checked against an existing profile agency:

```185:235:apps/crm/src/app/api/settings/auth-email-tests/route.ts
    if (action === "invite") {
      if (!canManageUsers) {
        return NextResponse.json(
          { ok: false, error: "Pozvánky môže odosielať iba vlastník účtu." },
          { status: 403 },
        );
      }
      // ...
      const admin = createAdminClient();
      const { data, error: inviteError } = await admin.auth.admin.inviteUserByEmail(testEmail, {
        data: { full_name: fullName, role: "agent", agency_id: profile.agency_id },
        redirectTo: `${APP_URL}/dashboard`,
      });
      // ...
      const { error: profileError } = await admin.from("profiles").upsert(
        {
          id: data.user.id,
          auth_user_id: data.user.id,
          agency_id: profile.agency_id,
          full_name: fullName,
          email: testEmail,
          role: "agent",
          is_active: true,
        },
        { onConflict: "id" },
      );
```

`/api/invite` already documents and blocks the rehome:

```55:64:apps/crm/src/app/api/invite/route.ts
    // `profiles.email` is unique across the whole table, not per agency. Without
    // this check the upsert below would move an existing profile — including one
    // belonging to a different agency — into the caller's, by invite alone.
    const { data: existing } = await admin
      .from("profiles").select("agency_id").eq("email", email).maybeSingle();
    if (existing && existing.agency_id !== profile.agency_id) {
      return NextResponse.json(
        { ok: false, error: "Tento email už patrí inej agentúre." },
        { status: 409 },
      );
    }
```

UI: `apps/crm/src/app/(dashboard)/settings/page.tsx` renders `AuthEmailTestsCard`, which POSTs `action: "invite"`.

GoTrue: confirmed email → 422 `email_exists`; unconfirmed existing user → re-send invite and return that user (`supabase/auth` `internal/api/invite.go`).

2026-11-12 hunt listed the missing precheck as Medium, assuming unique email always fail-closes. That holds for INSERT. It does not hold for `onConflict: "id"` UPDATE of a row this route created.

## Call chain

Settings card → `POST /api/settings/auth-email-tests` → owner/founder gate → `createAdminClient()` → `inviteUserByEmail` → `profiles.upsert(..., { onConflict: "id" })` with caller `agency_id`.

## Severity

CRITICAL: cross-tenant write of `profiles.agency_id` (and role) through service role. Private profile row leaves tenant B and becomes readable in tenant A. Not unpaid billing; not a silent wipe.

## Minimal fix

Same fail-closed precheck as `/api/invite`: load existing profile by email (case-folded), 409 if `agency_id` differs. On conflict, update only when the existing row already belongs to the caller agency. Do not upsert `agency_id` onto a foreign PK.

## Surfaces checked, not filed

Prioritized: profiles, invite, team, onboarding, signup, neighborhood-watch, push, valuation, concierge, notifications, `ai-scoring-store`, licensing actions (`#942` skip).

Rejected near-misses:

1. `writeScoringRecommendations` delete-then-insert — route never passes the session client; server store uses the cookie-less browser singleton, so the delete is a no-op, not a wipe.
2. `/api/onboarding/session` UUID capability + client `updated_at` — unauthenticated by design; UUID is unguessable; not a tenant CRM read without the capability.
3. `/api/invite` case-sensitive email precheck — unique `auth_user_id` still blocks a second linked profile; confirmed re-invite fails at GoTrue.

Skip list unchanged: open tracked PRs including `#942` `#1002` and named near-misses (cleaner, recommendations/bulk singleton, dead-lead dual-membership).
