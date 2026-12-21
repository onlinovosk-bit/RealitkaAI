# Critical bug: legacy `subscription.deleted` forceFree ignores a sibling live subscription

**Date:** 2026-12-21  
**Severity:** critical (billing / paid entitlement wipe)  
**Head:** `origin/main` @ `dc65b19e`  
**Status:** report only — no fix in this hunt

## Bug and impact

Legacy profile sync on `customer.subscription.deleted` always calls `syncAccountTier(..., { forceFree: true })`. It keys off the Stripe **customer email**, not the subscription id, and never asks whether that profile still has another live paid subscription.

Agency lifecycle already refuses this class of wipe: `syncAgencyBillingLifecycle` returns `other_subscription` when the agency’s stored `stripe_subscription_id` is a different live sub (`billing-lifecycle.ts:143-146`; locked by `billing-lifecycle.test.ts:210-216`). The profile path has no equivalent guard.

`checkEnterpriseAccess` and `checkCapabilityAccess` trust `profiles.account_tier` / `ui_role` only. After the wipe, a still-paying customer loses paid UI and capability gates while Stripe keeps charging the remaining subscription. Agency credits can continue because grant-engine reads the agency row, which lifecycle left paid — split brain.

Open PR #990 fixes stale **event status** on `created`/`updated` via live retrieve. Its own description keeps `deleted` as blind `forceFree`. Even after #990, a delayed `updated` whose **live** status is `canceled` still enters `PROFILE_CLEAR_STATUSES` and force-frees with the same missing sibling check.

Distinct from open #990 (stale `active` re-grant), #992 (classic checkout replay hardcoded `active`), #967 (orphan Checkout customers), #946 (seat fulfill hardcoded `active`).

## Concrete trigger

Stripe does not guarantee webhook order, and failed deliveries retry for days.

1. Customer has legacy classic or seat subscription `sub_A`. Profile is paid (`account_tier` / `ui_role` elevated).
2. `sub_A` is canceled. Stripe emits `customer.subscription.deleted` for `sub_A` (delivery may lag).
3. Customer immediately resubscribes. Checkout / seat fulfill writes paid profile again; agency row stores `sub_B`.
4. The delayed/retried `deleted` (or `updated` with clear status) for `sub_A` arrives.
5. `syncAgencyBillingLifecycle` sees agency `stripe_subscription_id=sub_B` ≠ `sub_A` → `other_subscription` → agency stays paid.
6. `handleStripeWebhookEvent` still `forceFree`s the profile via customer email → `profiles.account_tier=free`, `ui_role=agent`.

Same wipe if two live subs already exist (dual Customers from #967, classic missing agency stamp #985, or two Checkout sessions paid before either webhook stamps the agency): cancel one → profile free, sibling still invoices.

v2 `customer.subscription.deleted` is safer: `applyPricingV2SubscriptionEvent` looks up the agency by the **event** `stripe_subscription_id`. After resubscribe the old id misses and the handler returns without revoking.

## Root cause

| Path | File:line | Sibling live-sub check |
|---|---|---|
| Agency lifecycle | `apps/crm/src/lib/billing-lifecycle.ts:143-146` | yes (`other_subscription`) |
| Legacy profile `deleted` | `apps/crm/src/lib/billing-store.ts:815-816` | no — blind `forceFree` |
| Legacy profile clear statuses | `apps/crm/src/lib/billing-store.ts:83-87`, `:115-117`, `:775-798` | no — `canceled`/`unpaid`/`incomplete_expired` force free |
| Profile lookup | `apps/crm/src/lib/billing-store.ts:152-175` | customer email → unique `profiles.email` |
| Webhook order | `apps/crm/src/app/api/billing/webhook/route.ts:66-76` | lifecycle first (protected), then profile sync (unprotected) |
| Capability gates | `apps/crm/src/lib/l99/entitlements.ts:22-33`, `apps/crm/src/lib/license/access.ts:49-51` | profile only |

`PROFILE_CLEAR_STATUSES` comment already excludes `incomplete` so a pre-pay create must not wipe a profile that still has another live paid subscription. `deleted` / `canceled` do not get that protection.

## Near-misses re-verified (not elevated)

1. **Checkout check-then-act** — `createBillingCheckoutSession` (`billing-store.ts:403-412`), `createSeatCheckoutSession` (`credits-billing.ts:158-164`), `createPricingV2CheckoutSession` (`credits-billing-v2.ts:316-327`) still read agency live-sub state, then create a Stripe Session with no reservation. A second Session can be opened until the first payment webhook stamps `stripe_subscription_id`. Double charge still requires **two completed payments**. Sequential Checkout after a stamped live sub is already 409. Not elevated this run.
2. **monthly-cycle `max_rows=1000`** — `monthly-cycle.ts:66-69` and `:95-98` select agencies with no `.range()` pagination. Local PostgREST cap is `apps/crm/supabase/config.toml:11` (`max_rows = 1000`). No primary evidence in this hunt that production agency count exceeds 1000 (2026-10-15 saas-ops note: 7 agencies). Latent under-grant/expire truncation only.
3. **New elevate-without-live-retrieve paths** — remaining unpaid re-grant writers on this head are the already-tracked open PRs (#992 classic checkout hardcoded `active`, #990 event-status `syncAccountTier`, #946 seat fulfill hardcoded `active`, #942 licensing server actions). v2 plan fulfill and v2 `updated` live-retrieve. No new HIGH path found.

## Already tracked (not re-reported)

#992 #990 #988 #985 #984 #983 #967 #966 #965 #960 #953 #946 #945 #934 #933 #942 #859

## Validation

Read-only code hunt on `dc65b19e`. No production Stripe/DB. No fix branch.
