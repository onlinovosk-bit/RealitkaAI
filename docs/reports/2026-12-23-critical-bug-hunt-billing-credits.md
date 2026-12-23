# Critical bug hunt 2026-12-23 — billing / credits / Stripe lifecycle

Head: `origin/main` @ `dc65b19e`. Report-only. No fix in this commit.

Scope: CRITICAL only — data loss, auth/permission bypass, unpaid entitlement grants, silent truncation, races that lose writes. Hunt surfaces: `credits-billing*.ts`, `billing-store.ts`, `grant-engine*`, `saas-ops.ts`, Stripe webhook handlers, Pricing v2 portal/seat changes, checkout fulfill paths that trust metadata over live Stripe.

Skip list from the hunt brief was treated as already tracked. Open PRs `#994` `#993` `#992` `#991` `#990` `#988` `#985` `#984` `#983` `#967` `#966` `#965` `#960` `#953` `#946` `#945` `#934` `#933` `#942` `#859` remain the source of truth for those items.

## Verdict

**Two new CRITICAL bugs** on this HEAD. Both grant unpaid seats / add-on credits after a live Stripe subscription no longer matches Checkout metadata or the sticky cockpit flag.

## CRITICAL 1 — Legacy seat Checkout replay rewrites entitlements from frozen metadata

**Files / functions**

- `apps/crm/src/lib/credits-billing-webhook.ts` `handlePricingCheckoutWebhook` (seat branch reads `meta.seatTier` / `meta.seatQuantity` / `meta.ownerCockpit`)
- `apps/crm/src/lib/credits-billing.ts` `applySeatCheckoutEntitlements` (writes those values, hardcodes `subscription_status: "active"`)
- `apps/crm/src/app/api/billing/webhook/route.ts` (seat fulfill runs on `checkout.session.completed`; `syncAgencyBillingLifecycle` ignores that event type)
- Contrast: `apps/crm/src/lib/credits-billing-v2.ts` `fulfillPricingV2PlanCheckout` already takes **seat quantity from live Stripe retrieve**

**Trigger**

1. Agency completes legacy seat Checkout for 10 Office seats + Owner Cockpit. Stripe creates `sub_1` with that quantity.
2. Before CRM stamps `agencies.stripe_subscription_id` / `stripe_customer_id`, the buyer opens Billing Portal. Portal lookup is `findStripeCustomerByCurrentUserEmail()`, so it works as soon as Checkout created the Stripe Customer.
3. Buyer reduces quantity (lifecycle tests already treat portal quantity/tier changes as the supported path: `billing-lifecycle.test.ts` “zmena počtu miest zo Stripe portálu”). Live subscription is now e.g. 3 Team seats, cockpit removed.
4. `customer.subscription.updated` runs `syncAgencyBillingLifecycle`. Agency row still has empty Stripe IDs, so lookup returns `unknown_subscription` and ACKs. Live change is dropped.
5. Delayed or retried `checkout.session.completed` (or `async_payment_succeeded`) calls `applySeatCheckoutEntitlements` with **original session metadata**: 10 Office seats, cockpit on, status `active`.
6. `checkout.session.completed` is not a lifecycle event, so nothing re-reads live Stripe afterwards. The stale write sticks.

Same overwrite happens if the first fulfill succeeded, the buyer later changed seats in the portal (lifecycle correctly wrote the new quantity), and Stripe then retried the original Checkout event. The webhook comment claims “Entitlement aj grant sú idempotentné → retry je bezpečný”; the entitlement UPDATE is not idempotent against later live subscription state.

**Impact**

- Unpaid extra seats and a higher `account_tier` than the live Stripe price/quantity.
- `owner_cockpit_active` restored from metadata after the add-on is gone.
- `triggerInitialGrantAfterSeatCheckout` / monthly grant then use the inflated `seats` and cockpit flag (Office 20 credits/seat × 10 + 100 cockpit vs the live 3-seat plan).
- Profile `account_tier` / `ui_role` of the checkout actor is rewritten from the same metadata.

**Why this is not already tracked**

| PR | Why not the same |
|---|---|
| `#946` | Seat fulfill hardcodes `active` and reactivates after **cancel**. A live-status fix still leaves metadata seats/tier/cockpit writable while the subscription remains `active`. |
| `#994` | Pricing **v2** Checkout `pack_credits` from metadata. v2 seats already use live retrieve; this is the legacy seat path, which still uses metadata for quantity, tier, and cockpit. |
| `#965` | v2 `subscription.updated` quantity change leaves **profiles** elevated. This bug writes the **agency** row from Checkout metadata after a live portal change. |
| `#992` | Classic `planKey` Checkout profile sync, not seat entitlements. |

Confidence: high (code path + portal-before-stamp window + retry overwrite). Portal must allow subscription quantity/plan updates; that is already assumed by lifecycle tests and by Checkout 409 copy “zmena seatov ide cez správu predplatného”.

## CRITICAL 2 — Lifecycle never reconciles Owner Cockpit with live subscription items

**Files / functions**

- `apps/crm/src/lib/billing-lifecycle.ts` `seatItemOf` (legacy **seat** price IDs only), `syncAgencyBillingLifecycle` (reads DB `owner_cockpit_active`, writes `cockpit_tier` from that flag; clears the flag only on revoke)
- `apps/crm/src/lib/credits/grant-engine.ts` `monthlyGrantAmountForAgency` → `monthlyAgencyGrantCredits` adds `COCKPIT_PRODUCTS.owner.grantCredits` (**100**) when `owner_cockpit_active` is true
- Writers of `owner_cockpit_active=true`: only `applySeatCheckoutEntitlements`

**Trigger**

1. Agency has a live legacy seat subscription with Owner Cockpit (`STRIPE_PRICE_OWNER_COCKPIT` or founder price). Checkout stamped `owner_cockpit_active=true`.
2. Cockpit line item is removed from the live subscription (portal add-on change, Dashboard, or any `customer.subscription.updated` that leaves the seat item in place).
3. Lifecycle retrieves live Stripe, matches the remaining seat price, updates `seats` / `account_tier`, and sets `cockpit_tier` from the **stale DB flag**, not from live items.
4. Flag stays true until the whole subscription is revoked.

**Impact**

- Customer stops paying the 349 € / 249 € cockpit add-on and keeps Owner Cockpit entitlement.
- Every monthly grant continues to add 100 unpaid cockpit credits.
- Distinct from cancel: revoke does clear the flag; item-level removal does not.

**Why this is not already tracked**

| PR | Why not the same |
|---|---|
| `#965` | v2 quantity → profile drift. |
| `#984` | Legacy seat fulfill after v2 cancel leaves `pricing_model` leftovers. |
| `#966` | Free leftover **seats** after revoke. |
| `#983` | Stripe `paused` leftover access. |
| `#946` | Checkout replay hardcodes `active`. |

Confidence: high on the missing live reconcile; medium on how often production portal config allows removing the cockpit item without canceling the seat subscription. The code never looks at cockpit price IDs on `subscription.updated`, so any item-level removal desyncs grants.

## Already tracked — not re-filed

`fulfillPricingV2PlanCheckout` still writes `pack_credits` from session metadata (`#994`). Legacy `syncAccountTier` still trusts event status / blind `forceFree` (`#990` / `#993`). Classic Checkout still hardcodes profile `active` (`#992`) and does not stamp the agency subscription (`#985`). Seat fulfill still hardcodes `active` (`#946`). v2 unpaid→canceled (`#953`), pack wipe on unrecognized price (`#933`), quantity profile drift (`#965`), paused leftover (`#983`), grant-engine expire TOCTOU / repair CAS (`#960` / `#859`), saas-ops agency facts lockout (`#934`).

## Near-misses checked — why not CRITICAL

1. **`saas-ops.ts` `getPlanFromPriceId` drops v2 quantity.** `planPriceIdOf` finds the v3 seat price, then `saasPlanKeyFromPriceId(priceId)` is called **without** quantity, so every v2 Team/Office/Network subscription resolves to `"starter"` limits in `getSaasOpsSnapshot`. `getCurrentPlanKey` *does* pass quantity. `requireLimitAvailable` has no call sites, so this currently mis-labels settings limits rather than blocking writes. Confidence: high.

2. **`fulfillPricingV2CreditsCheckout` / `applyTopupPurchase` credit amounts come from session metadata / package key, not retrieved line items.** Checkout builders set metadata and line items from the same server inputs; sessions are not created with `adjustable_quantity`. Unlike `#994`, there is no live subscription object that later diverges from a one-time paid session. Confidence: high.

3. **`runMonthlyCreditCycle` agency selects are unpaginated under PostgREST `max_rows=1000`.** Same latent truncation as earlier hunts; no evidence agency count exceeds 1000. Confidence: high.

4. **Classic Checkout `promoCode` is passed through as Stripe `coupon` id.** Coupon abuse needs a live 100% / internal coupon inventory; previously scored MED without that proof. Confidence: medium.

5. **`getFeatureFlagsForPlan` still returns every flag `true` (“DEV OVERRIDE”).** `requireFeature` therefore never fails on plan. Trial/paid write access is still gated by `canUseFullApp`. Plan-differentiated feature flags are currently inert, not a silent paid-tier grant by themselves. Confidence: high.

6. **v2 plan fulfill does not refuse a second live `stripe_subscription_id`.** Check-then-act Checkout can still mint two paid subs; last fulfill wins the agency pointer. Needs two completed payments. Previously scored MED. Confidence: high.

7. **Deprecated `/api/cron/credits-grant` selects omit `pricing_model`.** Not on `vercel.json` schedule (`credits-cycle` is). Manual invoke could legacy-grant a v2 row. Confidence: high.

## Evidence

- `git rev-parse HEAD` → `dc65b19e1293cd243798a3e5ad29de2132503c81`
- Read: `credits-billing.ts`, `credits-billing-v2.ts`, `credits-billing-webhook.ts`, `billing-store.ts`, `billing-lifecycle.ts`, `grant-engine.ts`, `monthly-cycle.ts`, `saas-ops.ts`, webhook `route.ts`, portal route, lifecycle + seat checkout tests
- `rg requireLimitAvailable` → definition only (`feature-gating.ts`)
- `rg owner_cockpit_active` writers → checkout fulfill + lifecycle revoke/tier only
