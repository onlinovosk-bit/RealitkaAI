# Critical bug: legacy seat fulfill keeps Pricing v2 leftovers → monthly over-grant

**Date:** 2026-12-07  
**Severity:** critical (billing / unpaid credit grants)  
**Status:** fix PR opened

## Bug and impact

After a Pricing v2 subscription ends, `revokePricingV2Agency` sets `subscription_status=canceled` and `account_tier=free` but **keeps** `pricing_model='v2'`, `pricing_band`, and `licensed_users`. That is safe while canceled (v2 grants require `active`).

A later legacy seat Checkout (`checkoutType: "seat"`) is allowed because canceled is not live. `applySeatCheckoutEntitlements` then sets `subscription_status=active` and paid seat tier/seats **without clearing** the leftover v2 fields. The next monthly credit cycle selects those columns and grants the leftover v2 band (e.g. network **175**) instead of the paid seat math (team×3 = **75**).

## Concrete trigger

1. Agency on Pricing v2 network (`licensed_users=12`, `pricing_band=network`, status `active`) → monthly grant 175.
2. Stripe cancels → revoke → status `canceled`, tier `free`, pack 0; `pricing_model`/`pricing_band`/`licensed_users` remain.
3. Owner buys legacy team×3 seat Checkout (UI or `POST` with `checkoutType: "seat"`); live-sub guard passes.
4. Webhook `applySeatCheckoutEntitlements` → seats 3, `account_tier=pro`, status `active`; v2 leftovers untouched.
5. Credits monthly cycle → `monthlyGrantAmountForAgency` takes v2 path → **175** unpaid vs expected **75**.

Distinct from open #983 (paused leftover access; explicitly out-of-scoped this), #946 (stale seat status without Stripe retrieve), #966 (free leftover seats), #970 (seat Checkout while live).

## Root cause

Seat fulfill treated agencies as pure legacy writers and never nullled Pricing v2 columns that revoke intentionally leaves for v2 re-checkout identity.

## Fix

`applySeatCheckoutEntitlements` clears `pricing_model`, `pricing_band`, `licensed_users`, and `pack_credits` when applying legacy seat entitlements.

## Validation

```bash
cd apps/crm && npx vitest run \
  src/lib/__tests__/credits-billing.test.ts \
  src/lib/__tests__/grant-engine.test.ts \
  tests/verification/billing-credits.verification.test.ts
```
