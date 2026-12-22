# Critical bug: legacy seat Checkout opens a second paid subscription

**Date:** 2026-11-28  
**Severity:** critical (billing / double charge)  
**Status:** fix PR opened

## Bug and impact

`POST /api/billing/credits/checkout` with `{ checkoutType: "seat" }` called `createSeatCheckoutSession` without checking whether the agency already has a live Stripe subscription. A paid agency on the legacy seat plan (or any client still hitting the legacy seat path while prices are configured) could open a **second** Checkout subscription.

After payment, `applySeatCheckoutEntitlements` overwrites `agencies.stripe_subscription_id` to the new sub. Lifecycle events for the old sub then resolve as `other_subscription` and are ignored — so the orphan subscription keeps invoicing while the CRM pointer tracks only the new one.

## Concrete trigger

1. Agency has `subscription_status=active` and `stripe_subscription_id=sub_old` (legacy seat plan; upgrade UI still offers seat Checkout when Pricing v2 is off).
2. Owner submits another seat Checkout (`/upgrade` or crafted `POST` with `checkoutType: "seat"`).
3. Stripe creates `sub_new`; webhook writes `stripe_subscription_id=sub_new`.
4. Later `customer.subscription.*` for `sub_old` → `other_subscription` → no revoke. Customer pays both.

Distinct from open PRs #946 (stale checkout replay status), #953 (unpaid→canceled), #967 (customer_email orphan).

## Root cause

v2 plan Checkout already returns `subscription_exists` via `hasLivePricingV2Subscription`. Legacy `createSeatCheckoutSession` had no equivalent guard and always called `stripe.checkout.sessions.create`.

## Fix

- `agencyHasLiveSeatSubscription` + outcome union on `createSeatCheckoutSession` (check agency row before Stripe create; fail-closed on read error).
- Checkout route maps `subscription_exists` → HTTP 409 + `code: "subscription_exists"`.
- Unit, route, and verification coverage.

## Validation

```bash
cd apps/crm && npx vitest run \
  src/lib/__tests__/credits-billing.test.ts \
  src/app/api/billing/credits/checkout/__tests__/route.test.ts \
  tests/verification/billing-credits.verification.test.ts
```

All targeted tests passed in this run.

## Near-miss (not in this PR)

Tasks `PATCH` / `POST` under `profile_agencies_for_auth` multi-agency RLS: PATCH only `sameAgency`-checks destination `body.leadId`, not the existing task→lead (sibling-tenant task reassignment). Separate PR; same class as properties #968.
