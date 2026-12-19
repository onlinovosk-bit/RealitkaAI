# Critical bug — classic planKey checkout synthesizes `active` (no live retrieve)

Head audited: `origin/main` @ `dc65b19e` (branch `cursor/automated-bug-detection-agent-af4c`).

Report-only. No code fix in this commit.

## 1. Exact location

- **File:** `apps/crm/src/lib/billing-store.ts`
- **Function:** `handleStripeWebhookEvent` → `checkout.session.completed` branch for non-pricing metadata (classic `planKey` Checkout)
- **Lines (approx):** 707–735 — after `payment_status` is `paid` / `no_payment_required`, calls `syncAccountTier(..., { subscriptionStatus: "active" })` with a **hardcoded** status

Contrast (already correct):

- `fulfillPricingV2PlanCheckout` in `credits-billing-v2.ts` — `loadLiveSubscriptionStatus` + refuse when live status ∈ `{canceled, unpaid, incomplete_expired}` (comment explicitly: session may arrive delayed/repeatedly **after** `customer.subscription.deleted`)

## 2. Concrete trigger

1. Agency owner completes classic `POST /api/billing/checkout` (`planKey` e.g. `pro`). Stripe Checkout `mode=subscription` pays; session `payment_status=paid`.
2. Webhook `checkout.session.completed` runs; classic branch grants `profiles.account_tier` / `ui_role` via synthesized `subscriptionStatus: "active"`.
3. Customer cancels the subscription (Billing Portal or Stripe). `customer.subscription.deleted` → `syncAccountTier(..., { forceFree: true })` clears the profile.
4. The **same** `checkout.session.completed` is delivered again, still with `payment_status=paid`:
   - Stripe out-of-order / delayed delivery (documented failure mode for v2 fulfill), or
   - Stripe Dashboard “Resend”, or
   - Automatic retry after a transient non-2xx on the billing webhook.
5. Classic branch runs again, hardcodes `active`, and **re-elevates** `profiles.account_tier` / `ui_role` although the subscription is canceled.

No attacker needed beyond normal Stripe webhook semantics.

## 3. Why impact is critical

- Unpaid entitlement restore: `checkCapabilityAccess` (`license/access.ts`) and `checkEnterpriseAccess` (`l99/entitlements.ts`) trust **profile** `account_tier` / `ui_role` only — no live Stripe or agency subscription check.
- After step 5 the customer has paid-tier profile gates (BRI / enterprise-style capabilities) with a canceled subscription.
- `#962` only gated `syncAccountTier` on the **passed** status; this caller still invents `active` from Checkout payment alone, so the gate does not see the live cancel.

## 4. Why it is not already tracked

| Tracked | Why distinct |
|---|---|
| **#946** | `applySeatCheckoutEntitlements` hardcodes agency `subscription_status: "active"` on **seat** fulfill — different function and table surface |
| **#990** | Legacy `subscription.updated` trusts **event** `subscription.status` without retrieve — different event; classic Checkout never passes event status at all |
| **#985** | Classic Checkout never stamps `agencies.stripe_subscription_id` (double-sub) — orthogonal; this bug is profile re-grant on session replay |
| **#962** (merged) | Added status gate + unpaid `payment_status` block; left Checkout synthesis of `active` in place |
| **v2 path** | Already live-retrieves; this hole is **classic planKey only** |

Not filed as an open PR under the titles above (search: classic session.completed synthesize / replay).

## 5. Minimal fix direction

Mirror v2 `fulfillPricingV2PlanCheckout`:

1. Read `session.subscription` id from the Checkout session.
2. `stripe.subscriptions.retrieve` (fail-closed on missing key / retrieve error → non-ACK / retry).
3. Pass **live** `subscription.status` into `syncAccountTier` (or no-op / ACK when status ∈ clear/revoked set).
4. Never hardcode `"active"` solely from `payment_status`.
5. Add a vitest case: paid `checkout.session.completed` after cancel (retrieve → `canceled`) must **not** call profile update to a paid tier.

## Validation this turn

- Full read of classic webhook branch vs v2 live-retrieve guard on `dc65b19e`.
- Confirmed `#962` merged fix did not remove Checkout synthesis (`billing-store.test.ts` still expects paid planKey session → profile `pro`).
- Skipped re-report of listed opens (#990…#859).

## Near-misses (not raised)

- Check-then-act double Checkout race (medium; guards are TOCTOU).
- `subscription.deleted` blind `forceFree` with sibling live sub (tied to #967 orphans; under-grant more than unpaid grant).
