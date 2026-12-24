# Critical bug: legacy seat Checkout fulfill restores seats/cockpit from stale metadata

Date: 2026-12-24  
Head (before fix): `origin/main` @ `dc65b19e`  
Fix branch: `cursor/fix-legacy-seat-checkout-live-items`

## Bug and impact

`handlePricingCheckoutWebhook` / `applySeatCheckoutEntitlements` wrote `seats`, `account_tier`, and `owner_cockpit_active` from **frozen Checkout session metadata**. Live Stripe subscription items were never read.

After a customer changes seat quantity, switches seat Price (Team→Solo), or removes Owner Cockpit on the live subscription, a delayed/replayed `checkout.session.completed` (or late `async_payment_succeeded`) restored the original Checkout entitlements while status stayed `active`. Monthly grant then over-credited seats and/or unpaid +100 Owner Cockpit credits.

## Root cause

Pricing v2 already reconciles seats (and pack via #994) from `subscriptions.retrieve`. Lifecycle reconciles seats on `subscription.updated` (#995 clears sticky cockpit). Legacy seat Checkout fulfill stayed on metadata only. Open #946 gates **status** (revoked → no write) but still would write metadata seats/cockpit when live status remains `active`.

## Trigger scenario

1. Agency completes legacy seat Checkout: team×5 + Owner Cockpit → fulfill stamps seats 5, `owner_cockpit_active=true`.
2. In Customer Portal, seats drop to 3 and cockpit line item is removed → `subscription.updated` updates agency correctly (with #995, cockpit clears).
3. Stripe redelivers the original `checkout.session.completed` (timeout retry, Dashboard resend, at-least-once) while subscription is still `active`.
4. Fulfill overwrites from metadata → seats 5 + cockpit true again → unpaid grants.

Same class: Team→Solo portal change, then checkout replay restores team tier/quantity.

## Fix

- `readLiveSeatCheckoutItems` parses seat Price + quantity and Owner Cockpit Prices from live subscription items.
- `applySeatCheckoutEntitlements` retrieves the subscription when `stripeSubscriptionId` is present and prefers live items; metadata is fallback only when items are absent/unparseable.
- Retrieve failure → fail-closed (`false`) so Stripe retries.

## Validation

```text
cd apps/crm && npx vitest run \
  src/lib/__tests__/credits-billing.test.ts \
  tests/verification/billing-credits.verification.test.ts
→ 50 passed
```

## Distinct from open tracked PRs

| PR | Difference |
|----|------------|
| #946 | Live **status** gate / no write when revoked. This fixes seats/cockpit **quantity** replay while still `active`. |
| #994 | Pricing v2 `pack_credits` from live items. |
| #995 | Lifecycle sticky `owner_cockpit_active` on `subscription.updated` (not Checkout fulfill). |
| #984 | Clear v2 leftovers on seat fulfill (band over-grant). |
