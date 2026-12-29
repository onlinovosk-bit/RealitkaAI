# Critical bug — classic plan Checkout without live-subscription guard

**Date:** 2026-12-01  
**Head audited:** `origin/main` @ `b7176eb3`  
**Fix branch:** `cursor/fix-classic-checkout-live-sub-guard`

## Verdict

NEW CRITICAL (distinct from open #970 seat path).

## Bug

`createBillingCheckoutSession` (`POST /api/billing/checkout`, classic `planKey` Checkout used by `pricing-cards.tsx`) created a new Stripe subscription Checkout with **no** check of `agencies.subscription_status` / `stripe_subscription_id`.

Pricing v2 already returns `subscription_exists`. Legacy **seat** Checkout gets the same guard in open #970. Classic planKey path had neither.

## Concrete trigger

1. Agency already has a live Stripe subscription (`subscription_status` in `active|trialing|past_due|unpaid|incomplete`, or leftover `stripe_subscription_id` with status ≠ `canceled`).
2. Authenticated user opens Billing UI (`pricing-cards`) or crafts `POST /api/billing/checkout` with `{ planKey: "pro" }` (or starter/enterprise/command).
3. Stripe Checkout succeeds → second recurring subscription is created (amplified on main by `customer_email`-only checkout / open #967).
4. Webhook `syncAccountTier` may elevate `profiles` from the new price; agency pointer often stays on the old sub (`unknown_subscription` / `other_subscription` in lifecycle) → **old sub keeps invoicing**.

## Impact

- Double (or N+) Stripe subscription charges for one agency.
- Entitlement / portal drift: profile tier from newest Checkout, portal/status may follow the orphan customer (#967), lifecycle ignores the unpaid twin.

## Fix

- `agencyHasLiveBillingSubscription` — same live/leftover predicate as seat/v2.
- `createBillingCheckoutSession` → `{ kind: "ok" | "subscription_exists" | "unavailable" }`; refuse Stripe session create when live.
- Fail-closed if agency row cannot be read; require real `agency_id` on profile.
- Route returns HTTP 409 + `code: subscription_exists`.

## Distinct from open PRs

| PR | Why not the same |
|----|------------------|
| #970 | Guards **seat** `createSeatCheckoutSession` only |
| #967 | Customer reuse; does not refuse second sub |
| #953 | v2 unpaid→canceled lock clear |
| #946 | Seat fulfill hardcodes `active` |
| #962 | Status gate on `syncAccountTier`, not Checkout create |

## Near-misses (not raised CRITICAL)

- Client-supplied `promoCode` → Stripe `discounts: [{ coupon }]` (coupon abuse if open internal coupons exist) — MED without inventory proof.
- `monthly-cycle` select omits `licensed_users` (stale `pricing_band` fallback) — MED grant drift.
- `agencyPaysOutsideStripe` omits `incomplete` from ENDED — sibling of open #951.
- Kataster `POST /api/kataster/watch` accepts `leadId` without same-agency check — pollution only; monitor push is no-op; tier bypass remains #975.

## Validation

```bash
cd apps/crm && npx vitest run \
  src/lib/__tests__/billing-store.test.ts \
  src/app/api/billing/checkout/__tests__/route.test.ts
```

No merge/deploy without founder GO.
