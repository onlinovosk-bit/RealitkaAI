# Critical bug — legacy syncAccountTier trusted event status (2026-12-18)

Head audited: `origin/main` @ `dc65b19e`.

## Bug and impact

After #962, legacy `syncAccountTier` required a `subscriptionStatus` before
granting paid `profiles.account_tier` / `ui_role`, but
`handleStripeWebhookEvent` still passed **`event.data.object.status`** for
`customer.subscription.created` / `updated`.

Agency lifecycle (`syncAgencyBillingLifecycle`) and Pricing v2 already
`subscriptions.retrieve` live state. Legacy profiles did not.

`checkEnterpriseAccess` / `checkCapabilityAccess` read the profile tier only.

## Concrete trigger

1. Classic/legacy subscription is canceled → `deleted` → `forceFree` → profile free;
   agency lifecycle live-retrieve stays revoked.
2. A delayed or out-of-order `customer.subscription.updated` arrives with
   payload `status=active` (snapshot from before cancel).
3. Lifecycle keeps the agency free (live = canceled).
4. Legacy path trusted the event → re-wrote paid `account_tier` / `ui_role`.
5. Paid features open again via profile-only gates while Stripe is canceled.

## Root cause

#962 gated on a status argument but callers fed the webhook payload, not a
live Stripe retrieve. Activity-logging `try/catch` also swallowed sync errors
(`return { ok: true }`), so a failed retrieve could not force Stripe retries.

## Fix

- `loadLiveSubscriptionForLegacyProfileSync` + `syncLegacySubscriptionProfile`
  run **before** the activity try/catch.
- `created` / `updated` use live `status` + price; retrieve failure throws
  (non-2xx → Stripe retries).
- `deleted` still `forceFree` (event type is source of truth, same as v2).
- Unit + verification pins for stale active→live canceled and retrieve failure.

## Validation

```text
cd apps/crm && npx vitest run \
  src/lib/__tests__/billing-store.test.ts \
  src/lib/__tests__/billing-store-pricing-v2.test.ts \
  tests/verification/billing-credits.verification.test.ts
# → PASS
```

## Distinct from open tracked bugs

Not #962 (merged; event-status gate only), #965 (v2 quantity→profiles),
#946 (seat fulfill hardcodes active), #953 (unpaid→canceled), #985/#967
(classic stamp / customer orphan).
