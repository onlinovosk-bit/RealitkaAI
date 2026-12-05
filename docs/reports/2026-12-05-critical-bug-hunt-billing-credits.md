# Critical bug hunt — billing / credits (2026-12-05)

Head: `origin/main` @ `e3807d69`. Report-only (no fix in this branch).

Excluded open PRs (not re-reported): #976 #970 #967 #966 #965 #962 #960 #953 #951 #946 #945 #934 #933 #925(merged).

Focus: `credits-billing*.ts`, `billing-store.ts`, `saas-ops.ts`, `api/billing/**`, grant-engine related.

## NEW CRITICAL (2)

### 1. Stripe `paused` leftover → `paysOutsideStripe` full access (+ legacy unpaid grants)

**Class:** privilege escalation of `account_tier` / unpaid entitlement keep; legacy unpaid credits grant.

**Evidence**

- `ENDED_SUBSCRIPTION_STATES` in `apps/crm/src/lib/saas-ops.ts` is `{canceled, unpaid, incomplete_expired, past_due}` — **`paused` missing** (same leftover class `past_due` was added for in #877 / tests).
- `pickRelevantStripeSubscription` in `apps/crm/src/lib/billing-store.ts` RELEVANT list also omits `paused` → `hasSubscription: false` when the only Stripe sub is paused.
- Lifecycle / v2 updated paths **do not revoke** on `paused` (not in `REVOKING_STATUSES` / `REVOKED_SUBSCRIPTION_STATUSES`) → `account_tier` stays paid.
- Combined: `agencyPaysOutsideStripe({ account_tier: "pro", subscription_status: "paused" }) === true` while past_due is false (reproduced with pure logic mirror of production predicates).
- `trialGraceFrom` then takes the `!hasSubscription && paysOutsideStripe` branch → **state `active` / full write access** without collecting.
- Legacy `monthlyGrantAmountForAgency` ignores `subscription_status` when `pricing_model` is null → **monthly credits continue while paused**. v2 correctly returns 0 for non-`active` (including paused).

**Concrete trigger**

1. Paying self-serve agency (`account_tier=pro|enterprise`, no `manual_plan`).
2. Pause the Stripe subscription (Billing / API pause collection → status `paused`).
3. Webhook writes `subscription_status=paused`, keeps paid tier.
4. Next CRM session: Stripe list yields only paused → ignored; DB leftover tier opens `paysOutsideStripe` → full app access; legacy cron still grants seat×tier credits.

**Distinct from** #951 (invoice lockout on incomplete/past_due), #945 (incomplete_expired checkout lock), #953 (unpaid→canceled), #962 (syncAccountTier status-blind elevate).

### 2. Legacy seat fulfill after v2 cancel leaves `pricing_model`/`pricing_band` → monthly over-grant

**Class:** unpaid / over-grant credits; entitlement model corruption after cancel.

**Evidence**

- `revokePricingV2Agency` (`credits-billing-v2.ts`) sets `subscription_status=canceled`, `account_tier=free`, `pack_credits=0` but **does not clear** `pricing_model`, `pricing_band`, `licensed_users`, or `seats`.
- `applySeatCheckoutEntitlements` (`credits-billing.ts`) writes `seats`, `account_tier`, hardcodes `subscription_status: "active"` (#946 live-retrieve gap separate) and **never clears** `pricing_model` / `pricing_band` / `licensed_users`.
- `createSeatCheckoutSession` / `POST /api/billing/credits/checkout` seat branch has **no `pricing_model=v2` refusal** (only open #970 live-sub guard for leftover ids).
- Monthly cycle selects `pricing_model, pricing_band, pack_credits, subscription_status` → grant engine takes v2 path with leftover band.
- Reproduced with `monthlyGrantAmountForAgency` on main:
  - leftover `pricing_model=v2`, `pricing_band=network`, `subscription_status=active`, `seats=3` → **175** credits
  - same seats as legacy team×3 → **75** credits  
  → **+100 credits/month** vs product actually purchased.

**Concrete trigger**

1. Pricing v2 agency cancels / is revoked (`pricing_model` stays `v2`, e.g. `pricing_band=network`).
2. Same user completes legacy seat Checkout (`checkoutType: "seat"`, e.g. team qty 3) — API allows it after cancel when leftover status is `canceled`.
3. Webhook applies seat entitlements → `subscription_status=active`, seats/tier from seat product; v2 band columns remain.
4. Next `/api/cron/credits-cycle` grants band credits (network 175) instead of legacy seat math (75) — over-grant relative to the new subscription.

**Distinct from** #946 (stale session replay without live retrieve), #966 (free×leftover seats), #965 (v2 quantity profile drift), #933 (pack wipe to 0), #970 (second live seat sub).

## Near-misses (not raised)

- Deprecated `GET /api/cron/credits-grant` still selects without `pricing_model` / `subscription_status` → same legacy-math landmine for v2 if invoked with `CRON_SECRET` before credits-cycle (not in `vercel.json`; secret-gated).
- `monthly-cycle` omits `licensed_users` (falls back to `pricing_band`) — MED unless band/users diverge.
- Client `promoCode` → Stripe `discounts: [{ coupon }]` on classic checkout — MED without proven open 100% coupon.

## Cleared / skipped

All listed open billing PRs above; atomic purchase/grant RPCs; v2 `isSessionPaid` + live retrieve on plan fulfill; starter-pack claim-then-grant.

## Validation (this hunt)

```text
paused paysOutsideStripe → true
past_due paysOutsideStripe → false
pickRelevant(paused-only) → null
monthlyGrantAmountForAgency(v2 leftover network + active) → 175
monthlyGrantAmountForAgency(legacy team×3) → 75
```

No merge/deploy. Fix requires separate GO / dedicated PRs (1 bug = 1 PR).
