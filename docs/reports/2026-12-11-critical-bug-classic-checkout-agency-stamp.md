# Critical bug — classic Checkout never stamps agency subscription

**Date:** 2026-12-11  
**Head audited:** `origin/main` @ `dc65b19e`  
**Fix branch:** `cursor/fix-classic-checkout-agency-stamp`

## Verdict

NEW CRITICAL (distinct from open #967 / merged #976).

## Bug

`createBillingCheckoutSession` (`POST /api/billing/checkout`, classic `planKey` via `pricing-cards.tsx`) puts `agencyId` in Checkout metadata, and #976 refuses a second session when `agencies.subscription_status` / `stripe_subscription_id` already look live.

After payment, `handleStripeWebhookEvent` only ran `syncAccountTier` on **profiles**. It never wrote `agencies.stripe_subscription_id` / `stripe_customer_id` / `subscription_status`. Classic Checkout also uses `customer_email` (not a stored customer), so `syncAgencyBillingLifecycle` cannot resolve the agency by customer either (`unknown_subscription`).

## Concrete trigger

1. Agency has empty `stripe_subscription_id` / `subscription_status` (first classic purchase, or never stamped).
2. Authenticated user completes classic Checkout (`planKey: "pro"` / starter / enterprise / command).
3. Webhook upgrades the profile; agency row stays empty → `agencyHasLiveBillingSubscription` is still false.
4. A second `POST /api/billing/checkout` creates another recurring Stripe subscription. Lifecycle ignores the twin; both keep invoicing.

## Impact

- Double (or N+) recurring Stripe charges for one agency.
- #976 guard is ineffective for the first classic purchase path it was meant to close after payment.
- Portal / lifecycle drift: profile tier follows newest Checkout; agency pointer never attaches.

## Fix

- `applyClassicPlanCheckoutAgencyEntitlements` on paid classic `checkout.session.completed`:
  - require `metadata.agencyId` + subscription id + valid `planKey`
  - retrieve live Stripe subscription status (no hardcoded `active`)
  - write `stripe_subscription_id`, `stripe_customer_id`, `subscription_status`, entitling `account_tier`
  - fail-closed (throw) so the webhook does not ACK a paid session without an agency stamp
- Call it outside the activity try/catch that previously swallowed entitlement errors.

## Distinct from open / merged PRs

| PR | Why not the same |
|----|------------------|
| #976 (merged) | Guard at Checkout create only; never stamps agency after pay |
| #970 | Seat Checkout path |
| #967 (open) | Reuse `agencies.stripe_customer_id` on create; does not stamp after classic fulfill |
| #946 / #953 / #945 | Seat / v2 revoke / incomplete_expired leftovers |

## Near-misses (not raised in this PR)

- Universal import: PostgREST `max_rows=1000` vs `MAX_IMPORT_ROWS=2000` → silent pending tail after job `done`.
- Universal import duplicate update blanks phone/note with `""` from `mappedContactToLeadInsert`.
- Pricing v2 monthly grant skips non-`active` on the 1st and never backfills when status returns to `active` mid-month.

## Validation

```bash
cd apps/crm && npx vitest run \
  src/lib/__tests__/billing-store.test.ts \
  tests/verification/billing-credits.verification.test.ts
```

No merge/deploy without founder GO.
