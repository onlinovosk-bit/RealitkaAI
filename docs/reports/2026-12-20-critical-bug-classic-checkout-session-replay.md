# Critical bug — classic planKey Checkout synthesizes entitling status (no live retrieve)

**Date:** 2026-12-20  
**Head audited:** `origin/main` @ `dc65b19e`  
**Fix branch:** `cursor/billing-critical-bug-hunt-2026-12-20`

## Verdict

NEW CRITICAL (high confidence). Distinct from listed open PRs (#990, #985, #946, …).

## Exact location

- **File:** `apps/crm/src/lib/billing-store.ts`
- **Was:** `handleStripeWebhookEvent` → classic `checkout.session.completed` branch hard-coded `subscriptionStatus: "active"` after `payment_status` paid, inside the activity `try/catch` that swallowed errors.
- **Fix:** `fulfillClassicPlanCheckoutProfile` — `subscriptions.retrieve` → pass **live** `subscription.status` into `syncAccountTier`; run **outside** the activity try/catch.

Contrast (already correct on main):

- `fulfillPricingV2PlanCheckout` — live retrieve + refuse revoked
- Seat path still hardcodes agency `active` — tracked as **#946** (different surface)

## Concrete trigger

1. Agency owner completes classic `POST /api/billing/checkout` (`planKey` e.g. `pro`). Session `payment_status=paid`.
2. Webhook grants `profiles.account_tier` / `ui_role`.
3. Customer cancels (Billing Portal / Stripe). `customer.subscription.deleted` → `forceFree`.
4. Same `checkout.session.completed` is delivered again (out-of-order, Dashboard Resend, or retry after transient non-2xx).
5. **Before fix:** hardcoded `active` re-elevated the profile despite a canceled subscription.
6. **After fix:** live retrieve returns `canceled` → `syncAccountTier` clears to free (or no paid grant).

## Why impact is critical

- Unpaid entitlement restore: `checkCapabilityAccess` / `checkEnterpriseAccess` trust **profile** tier only.
- `#962` gated on the passed status; this caller invented `active` from Checkout payment alone.
- `#985` stamps **agency** with live status but (on its branch) still left profile sync synthesizing entitling status — orthogonal double-sub stamp vs this profile replay hole.

## Why not already tracked in listed open PRs

| PR | Why distinct |
|----|--------------|
| **#946** | Seat `applySeatCheckoutEntitlements` agency `subscription_status` |
| **#990** | Legacy `subscription.updated` event payload status (not Checkout) |
| **#985** | Agency `stripe_subscription_id` stamp / double-sub |
| **#988** | v2 monthly grant catch-up |
| **#983/#967/#966/#965/#960/#953/#945/#934/#933/#859** | Other billing surfaces |

A Dec 19 report-only commit existed on `cursor/automated-bug-detection-agent-af4c` without an open fix PR — this PR is the fix.

## Checked (no second CRITICAL filed)

- Stripe webhook order: lifecycle live-retrieve OK; v2 apply live-retrieve OK
- `applySeatCheckoutEntitlements` hardcoded active → #946
- Top-up / starter_pack: atomic RPC + session idempotency; starter unique on `stripe_session_id`
- `paysOutsideStripe` / paused leftover → #983; `loadAgencyBillingFacts` error → #934
- Portal: only Customer Portal; cancel_at_period_end does not premature-revoke; wrong-customer portal → #967
- Quantity / `licensed_users`: v2 updates only when single seat item resolves; pack wipe → #933; profile drift → #965
- Cron vs webhook grant: shared idempotency key; expire repair absolute write → #859; v2 mid-month catch-up → #988
- Concurrent Checkout TOCTOU: medium (not CRITICAL bar this turn)

## Validation

```bash
cd apps/crm && npx vitest run \
  src/lib/__tests__/billing-store.test.ts \
  tests/verification/billing-credits.verification.test.ts
# → 43 passed
```

Merge / PROD only on explicit founder GO.
