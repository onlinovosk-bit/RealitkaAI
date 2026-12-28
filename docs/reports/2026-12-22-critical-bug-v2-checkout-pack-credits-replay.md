# Critical bug: Pricing v2 Checkout replay rewrites pack_credits from stale metadata

Date: 2026-12-22  
Head (before fix): `origin/main` @ `dc65b19e`  
Fix branch: `cursor/fix-v2-checkout-pack-credits-replay`

## Bug and impact

`fulfillPricingV2PlanCheckout` already live-retrieves Stripe subscription status and seat quantity, but always wrote `agencies.pack_credits` (and the first-grant amount) from **checkout session metadata**.

After a customer changes or removes the credit pack on the live subscription, a delayed/replayed `checkout.session.completed` overwrote `pack_credits` back to the original Checkout value. Monthly grant (`credits-cycle`) then used that stale pack:

- Pack removed → replay restores unpaid pack → every month grants pack credits while Stripe no longer bills for them.
- Pack upgraded (e.g. 100 → 300) → replay writes 0/100 from metadata → paying customer under-granted.

## Root cause

Seat quantity used `live.seatQuantity ?? meta.users`. Pack used `meta.packCredits` only. `customer.subscription.updated` already sets pack from live items via `readPricingV2SubscriptionItems`; Checkout fulfill did not.

## Trigger scenario

1. Agency completes Pricing v2 Checkout with pack 100 → fulfill stamps `pack_credits: 100`.
2. Pack removed (or changed) in Stripe Customer Portal → `subscription.updated` sets `pack_credits` from live items.
3. Stripe redelivers the original `checkout.session.completed` (timeout after ack, Dashboard resend, at-least-once).
4. Live status still `active` → fulfill runs again and overwrites `pack_credits` from session metadata.

## Fix

- `loadLiveSubscriptionStatus` also returns `packCredits` from live subscription items (`null` when items are absent → metadata fallback).
- Fulfill uses `live.packCredits ?? meta.packCredits` for agency update and first grant.

## Validation

```text
npx vitest run src/lib/__tests__/credits-billing-v2.test.ts \
  tests/verification/billing-credits.verification.test.ts
→ 96 passed
```

New unit cases: replay after pack removal → `pack_credits: 0` / grant 60; replay after pack upgrade → `pack_credits: 300` / grant 360.

## Distinct from open tracked PRs

| PR | Difference |
|----|------------|
| #933 | `subscription.updated` unrecognized pack Price → 0. This is Checkout fulfill ignoring a **recognized** live pack after change. |
| #946 / #992 | Seat/classic replay hardcodes `active`. v2 already live-retrieves status/seats; pack was the leftover metadata field. |
| #988 | Mid-month grant catch-up after past_due→active. |
| #965 | Quantity change vs profiles.account_tier. |
| #984 | Legacy seat fulfill leaving v2 leftovers. |
