# Critical bug — legacy profile sync uses `items.data[0]` (2026-12-26)

**Head:** `origin/main` @ `dc65b19e`  
**Fix branch:** `cursor/fix-legacy-profile-sync-seat-price`  
**Severity:** CRITICAL — unpaid Enterprise / Market Vision after seat downgrade

## Bug and impact

`handleStripeWebhookEvent` for `customer.subscription.created` / `updated` passed `subscription.items.data[0]?.price.id` into `syncAccountTier`.

Seat Checkout (`createSeatCheckoutSession`) attaches Owner Cockpit as an extra line item on the same subscription. Stripe does not guarantee `items.data` order (same premise as `seatItemOf` in `billing-lifecycle.ts` and `planItemOf` for v2). When Owner Cockpit is `data[0]`:

1. `resolvePlanKeyFromStripePriceId(cockpitPrice)` → `"unknown"`
2. `syncAccountTier` no-ops (`tier === "unknown"`)
3. `syncAgencyBillingLifecycle` still rewrites `agencies.account_tier` via `seatItemOf`

**Trigger:** Office Seat + Owner Cockpit → portal downgrade to Solo Seat (cockpit kept). Agency row becomes `starter`; `profiles.account_tier` stays `enterprise`.

**Impact:** Unpaid Market Vision / BRI / `canUseMarketIntel` — those gates read `profiles.account_tier` only (`checkEnterpriseAccess`, capability registry).

## Root cause

Agency lifecycle already scanned all items for a known seat price. Legacy profile sync did not — leftover `data[0]` assumption from single-item classic plans.

Distinct from open PRs:

- #990 — live status retrieve; still uses `items.data[0]`
- #995 — sticky `agencies.owner_cockpit_active`
- #996 — Checkout metadata seats/cockpit replay
- #965 — v2 quantity profile drift

## Fix

- Add `legacySubscriptionPlanPriceId`: prefer configured `SEAT_TIER` price across items; else `data[0]` (classic).
- Use it for created/updated profile sync and for `previous_attributes` price selection.

## Validation

- Unit: `legacySubscriptionPlanPriceId` + webhook office→solo with cockpit at `data[0]` → `profiles.account_tier=starter`
- Verification: `billing-credits.verification.test.ts` asserts helper usage and absence of `data[0]`-only assignment
