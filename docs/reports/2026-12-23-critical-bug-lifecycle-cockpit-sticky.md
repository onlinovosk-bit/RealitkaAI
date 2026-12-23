# Critical bug fix — lifecycle Owner Cockpit sticky flag (2026-12-23)

## Bug and impact

`syncAgencyBillingLifecycle` kept `agencies.owner_cockpit_active` from the DB on live `customer.subscription.updated` events and only cleared it on revoke. Removing the Owner Cockpit Stripe line item while seats remained left unpaid Owner Cockpit entitlement and **+100 monthly grant credits**.

## Root cause

`seatItemOf` only matched legacy seat price IDs. `cockpit_tier` was derived from the sticky DB flag, not from live subscription items (`STRIPE_PRICE_OWNER_COCKPIT` / founder).

## Trigger

1. Agency has a live legacy seat subscription with Owner Cockpit add-on (`owner_cockpit_active=true`).
2. Cockpit line item is removed (portal / Dashboard / support) while seats stay.
3. Lifecycle updates seats/tier from the remaining seat price and rewrites `cockpit_tier: "owner"` from the stale flag.
4. Monthly grant continues to add 100 cockpit credits.

## Fix

- Detect Owner Cockpit from live subscription items (standard + founder price env).
- On non-revoked seat sync: set `owner_cockpit_active` and `cockpit_tier` from that live signal.
- Stop reading the sticky DB flag for cockpit reconciliation.

## Validation

`npx vitest run src/lib/__tests__/billing-lifecycle.test.ts src/lib/__tests__/billing-lifecycle-pricing-v2.test.ts` — 24/24 PASS (includes cockpit remove, cockpit add, founder price, Team→Solo sticky wipe).

## Adjacent (not fixed here)

Legacy seat Checkout fulfill still writes seats/tier/cockpit from session metadata while status is live — overlaps open `#946` (status gate). Distinct metadata-quantity replay while `active` noted for follow-up; not a second PR this run.
