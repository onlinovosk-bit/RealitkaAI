# Critical bug: legacy `subscription.deleted` forceFree ignored sibling live sub

**Date:** 2026-12-21  
**Severity:** critical (billing / paid entitlement wipe)  
**Head:** `origin/main` @ `dc65b19e`  
**Status:** fixed on `cursor/fix-legacy-forcefree-sibling-sub`

## Bug and impact

Legacy profile sync on `customer.subscription.deleted` always called
`syncAccountTier(..., { forceFree: true })`. Clear statuses on `updated`
(`canceled` / `unpaid` / `incomplete_expired`) did the same. Neither path asked
whether the customer or agency still had another entitling subscription.

Agency lifecycle already refuses this wipe (`other_subscription` in
`billing-lifecycle.ts`). Profile-only gates (`checkEnterpriseAccess`,
`checkCapabilityAccess`) then saw `account_tier=free` while Stripe kept charging
the remaining subscription — split brain: agency/credits paid, UI locked out.

Distinct from open #990 (stale `active` re-grant; still blind `forceFree` on
`deleted`), #992 / #946 (checkout hardcoded `active`), #967 / #985 (orphan /
unstamped customers that make dual-sub more likely).

## Concrete trigger

1. Customer has legacy sub `sub_A` (paid profile).
2. Cancel `sub_A`, immediately resubscribe → agency stamped with `sub_B`, profile paid again.
3. Delayed/out-of-order `customer.subscription.deleted` for `sub_A` arrives.
4. Lifecycle: agency `stripe_subscription_id=sub_B` → `other_subscription` (agency stays paid).
5. Before fix: profile `forceFree` via customer email → unpaid lockout while `sub_B` invoices.

Same wipe for same-customer dual live subs, or dual Customers sharing one profile email.

## Root cause

| Path | Sibling live-sub check |
|---|---|
| `syncAgencyBillingLifecycle` | yes (`other_subscription`) |
| Legacy profile `deleted` / PROFILE_CLEAR | no — blind `forceFree` |

## Fix

- `hasSiblingEntitlingSubscription`: Stripe `subscriptions.list` on the event
  customer + agency stamp by `stripe_customer_id` / profile `agency_id`
  (retrieve entitling status; fail closed against wipe when agency status is
  entitling and retrieve fails).
- `syncAccountTier` accepts `endingSubscriptionId`; when `forceFree`, skip the
  profile update if a sibling is still entitling.
- `created` / `updated` / `deleted` pass `endingSubscriptionId`.

## Validation

```text
cd apps/crm && npx vitest run \
  src/lib/__tests__/billing-store.test.ts \
  src/lib/__tests__/billing-store-pricing-v2.test.ts \
  tests/verification/billing-credits.verification.test.ts
# → 52 passed
```

## Already tracked (not re-reported)

#992 #990 #988 #985 #984 #983 #967 #966 #965 #960 #953 #946 #945 #934 #933 #942 #859
