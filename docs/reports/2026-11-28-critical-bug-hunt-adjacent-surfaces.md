# Critical bug hunt 2026-11-28 — adjacent surfaces

Head: `origin/main` @ `0437f80d` (workspace). Report-only. No fix in this commit.

Scope: collection routes (leads/deals/contacts/clients/tasks/notes/documents), public UUID loads, import/sync beyond CSV, team/profiles mutations, billing checkout/portal after cancel. Skip already-tracked list from automation prompt (properties collection IDOR through acquire_dedup_keys).

## NEW CRITICAL (high confidence)

### 1. Legacy seat checkout — no live-subscription guard → second paid sub

**Class:** billing entitlement / double charge  
**Confidence:** high

**Trigger**
1. Agency already has a live seat subscription (`agencies.stripe_subscription_id = sub_old`, `subscription_status` in active/trialing/past_due).
2. Authenticated user `POST /api/billing/credits/checkout` with `{ type: "seat", seatTier, quantity }`.
3. `createSeatCheckoutSession` never reads agency billing state (contrast: v2 `createPricingV2CheckoutSession` returns `subscription_exists`).
4. Stripe Checkout creates **sub_new**; webhook `handlePricingCheckoutWebhook` → `applySeatCheckoutEntitlements` overwrites `stripe_subscription_id` to sub_new and hardcodes `subscription_status: "active"`.
5. Later `customer.subscription.*` / invoice events for **sub_old** hit `syncAgencyBillingLifecycle`, which returns `other_subscription` when stored id ≠ event id → old sub keeps invoicing; agency stays entitled on sub_new.

**Impact:** double Stripe billing; cancel/lifecycle of the orphaned sub cannot revoke the agency’s paid tier.

**Evidence**
- `apps/crm/src/lib/credits-billing.ts:114-147` — `createSeatCheckoutSession` builds Checkout with no `hasLiveSubscription` / `subscription_exists` gate.
- `apps/crm/src/app/api/billing/credits/checkout/route.ts:101-115` — seat branch calls it directly after price-env check only.
- Contrast: `apps/crm/src/lib/credits-billing-v2.ts:323-327` — v2 plan path refuses when live.
- `apps/crm/src/lib/credits-billing.ts:212,220-222` — entitlement write forces `active` and replaces `stripe_subscription_id`.
- `apps/crm/src/lib/billing-lifecycle.ts:145-146` — `other_subscription` ignores non-current sub events.

Distinct from tracked #946 (hardcoded active on stale replay after cancel), #953 (unpaid→canceled lock clear), #967 (customer_email orphan).

### 2. Tasks PATCH/POST — multi-agency IDOR (same class as properties collection)

**Class:** IDOR / cross-tenant write  
**Confidence:** high

**Threat model (same as tracked properties PUT/DELETE):** `profile_agencies_for_auth()` returns every `profiles.agency_id` whose `auth_user_id`, legacy `id`, or **confirmed email** matches the session (`20261006120000_self_serve_signup_foundation.sql:165-188`). RLS on `tasks` allows ALL when `lead_id` is in those agencies (`20260508210000_rls_tasks_recommendations.sql:11-25`). App-layer `sameAgency` against **primary** `profiles.agency_id` is what stops sibling-tenant writes on leads/properties/[id]; tasks miss it for the existing row.

**Trigger — PATCH hijack**
1. Confirmed email matches a profile in Agency B while session primary agency is A (or user has auth link in A and email-collision profile in B).
2. Attacker lists/knows a task UUID belonging to a B lead (RLS SELECT allows it).
3. `PATCH /api/tasks/{bTaskId}` with `leadId` = a lead from Agency A.
4. Route checks `sameAgency` only for **body.leadId** (A) — never loads the existing task’s lead/agency.
5. `updateTask(id, …, supabase)` runs with the **session** client → RLS USING allows B’s row; WITH CHECK allows A’s lead → task is rewritten/reassigned into A.

**Trigger — POST pollution**
1. Same multi-agency visibility.
2. `POST /api/tasks` with `leadId` of a sibling-tenant lead.
3. No `sameAgency` check; insert succeeds under RLS WITH CHECK → writes tasks onto foreign CRM leads.

**Impact:** cross-tenant task theft/mutation (status, title, assignee, lead reassignment) and pollution of sibling inventory. Same IDOR class as tracked `/api/properties` collection PUT/DELETE; `[id]` property routes already use `sameAgency` on the existing row.

**Evidence**
- `apps/crm/src/app/api/tasks/[id]/route.ts:29-47` — PATCH validates only `body.leadId`; passes session `supabase` into `updateTask`.
- `apps/crm/src/app/api/tasks/[id]/route.ts:87-102` — DELETE does check existing task→lead agency (PATCH does not).
- `apps/crm/src/app/api/tasks/route.ts:29-37` — POST creates with body `leadId` and no agency gate.
- `apps/crm/src/lib/tasks-store.ts:262-266,170-180` — update/insert filter by `id` / insert payload only.
- Contrast: `apps/crm/src/app/api/properties/[id]/route.ts:28-29` and leads `[id]` routes check existing row agency.

## Near-misses (checked, not raised as NEW CRITICAL)

1. **`PATCH /api/recommendations/bulk`** — no `sameAgency` (unlike `[id]`). But `updateAiRecommendation` / `listAiRecommendationsAdmin` call `resolveTenantSupabase()` **without** the route’s session client → browser singleton on the server (`resolve-client.ts:12-13`, `client.ts:17-28`). Under anon JWT the update does not reliably succeed as a cross-tenant write. Treat as latent / fix-hardening, not proven critical exploit on this head.
2. **`POST /api/embeddings/index`** — session client can write `embedding` on any RLS-visible lead/property by UUID without `sameAgency`. Integrity only (no PII field overwrite); below critical bar.
3. **Universal / portal / Realsoft import** — universal runner scopes email dedup with `.eq("agency_id", job.agencyId)` (`import-runner.ts:80-84`). Portal CSV insert-only with caller agency. UC/Realsoft resolve agency from credentials. CSV `/api/import` email `.in` without agency remains tracked #961 (still on main).

## Cleared in this pass (not new critical)

- leads `[id]` PATCH/DELETE/GET: `sameAgency` on existing row.
- properties `[id]` PATCH/DELETE: `sameAgency` (collection route still tracked #968).
- team/users, invite, teams/[id]: owner gate + agency from caller; invite cross-agency email 409.
- profiles/[id]: role allowlist + owner gate (founder mint fixed).
- licensing.ts free entitlement: tracked #942.
- public `nehnutelnosti` `fetchIntent`: tracked #963.
- matching/recommendations wipe paths: only tracked siblings.
- agents/cleaner: wrong column `lead_score`; session client; not a live wipe.
- scheduled-events `[id]`: existing.agencyId vs profile.agency_id.
- hubspot sync: admin read + `sameAgency` before PII push.
- billing portal: email customer lookup (orphan path tracked #967); no new cancel-restore beyond #946/#953.

## Suggested fix shape (not implemented)

1. Seat: mirror v2 — before Checkout, load agency billing; if live seat/legacy sub → 409 `subscription_exists`. Keep #946 live-status retrieve on fulfill.
2. Tasks: before PATCH/DELETE/POST, resolve existing (or body) lead `agency_id` and require `sameAgency(caller.agency_id, …)`; optionally `.eq("agency_id", …)` via lead join on update.
