# CRITICAL — Pricing v2 monthly grant: no mid-month catch-up (verified + fixed)

**Head verified:** `origin/main` @ `dc65b19e`  
**Verdict:** Prior audit claim (2026-12-11) is **still true** on main. **CRITICAL.**  
**Fix branch:** `cursor/critical-bug-identification-and-fix-b12d`  
**Not tracked in open PRs:** #965, #966, #933, #960, #953, #946, #945, #984, #983, #985

---

## 1. Exact files/lines proving missing catch-up (pre-fix main)

| Path | Lines (approx.) | Proof |
|------|-----------------|-------|
| `apps/crm/src/lib/credits/grant-engine.ts` | 77–85 | `monthlyGrantAmountForAgency`: v2/v3 returns **0** unless `subscription_status === "active"` (trialing/past_due/etc. → 0). |
| `apps/crm/src/lib/credits/grant-engine.ts` | 112–114 | `grantMonthlyCreditsForAgency`: `amount <= 0` → `{ skipped: true }` **without** writing a ledger idempotency key. |
| `apps/crm/vercel.json` | 78–79 | `credits-cycle` schedule `"0 5 1 * *"` — once per month, day 1 ~05:00 UTC. |
| `apps/crm/src/lib/credits/monthly-cycle.ts` | 126–136 | Cron only calls `grantMonthlyCreditsForAgency`; soft skip (amount 0) is success for that agency. |
| `apps/crm/src/lib/credits-billing-v2.ts` | 553–560 (pre-fix) | `fulfillPricingV2PlanCheckout`: if live status ≠ `active`, skips first grant and comments that cron will grant later — **cron does not mid-month**. |
| `apps/crm/src/lib/credits-billing-v2.ts` | 748–786 (pre-fix) | `applyPricingV2SubscriptionEvent` on `subscription.updated`: writes `subscription_status` (+ band/pack); **no grant call**. |
| `apps/crm/src/lib/billing-lifecycle.ts` | 28–33, 153–179 | `invoice.paid` updates `subscription_status` from live Stripe; **no grant**. |
| `apps/crm/src/lib/billing-store.ts` | 45–49, 832–849 | `invoice.paid` is **not** in v2 subscription lifecycle set; handler only creates activity. |
| `apps/crm/src/app/api/billing/webhook/route.ts` | (pre-fix) | After lifecycle → `handleStripeWebhookEvent`; **no catch-up**. |

Misleading test on main (eligibility ≠ ledger apply):

- `apps/crm/src/lib/__tests__/credits-billing-v2.test.ts` — `"recovery: active again restores the grant"` only asserted `monthlyGrantAmountForAgency === 220`, **not** `applyMonthlyGrantCredits` / ledger.

Open PR check (titles/bodies, 2026-12-14): none of #965/#966/#933/#960/#953/#946/#945/#984/#983/#985 implement mid-month grant catch-up. GitHub issue search for catch-up / “first grant skipped” → **0** open hits.

---

## 2. Concrete trigger scenario (dates)

**Agency:** Pricing v2, band `office` (6–10 users), pack 100 → entitled **220** credits/month (`120 + 100`).

1. **2026-12-01 05:00 UTC** — `credits-cycle` runs. Agency is `past_due` (failed renewal).  
   - Expire may clear leftover November grant pool.  
   - Grant: `monthlyGrantAmountForAgency` → **0** → soft skip, **no** `grant:<agency>:202612` ledger row.
2. **2026-12-08 ~14:00 UTC** — Customer pays open invoice. Stripe sends `invoice.paid` + `customer.subscription.updated` (`past_due` → `active`).  
   - Lifecycle / `applyPricingV2SubscriptionEvent` set `subscription_status=active`.  
   - **No grant** on either path (pre-fix).
3. Agency stays on **0 monthly grant credits** through **2026-12-31**.  
4. **2027-01-01 05:00 UTC** — next cron grants January only. December entitlement is **gone forever**.

Same gap if checkout fulfill sees live `trialing`/`past_due` mid-month (first grant skipped) and later becomes `active` after day 1.

---

## 3. Impact

| Band (+ pack) | Credits lost | Duration |
|---------------|--------------|----------|
| start (25) | 25 | until next 1st (~1–30 days) |
| team (60) | 60 | same |
| office (120) | 120 | same |
| office + pack 100 | **220** | same |
| network (175) + pack 300 | **475** | same |

- Purchased top-up pool is unaffected; **included monthly grant** is denied while the customer is paying again.  
- AI / credit-gated actions pause or force top-up purchase for credits already included in the plan.  
- Severity: **CRITICAL** — paid / recovered subscribers denied entitled credits for the rest of the calendar month; silent (no error, misleading fulfill comment).

---

## 4. CRITICAL? **Yes**

Significant user-facing breakage for paying Pricing v2 agencies that are non-`active` at cron time and recover mid-month (or fulfill while non-active).

---

## 5. Minimal high-confidence fix (shipped on this branch)

1. **`ensurePricingV2CurrentPeriodGrant(agencyId)`** in `credits-billing-v2.ts`  
   - Load agency; no-op unless `pricing_model === v2` and `subscription_status === active`.  
   - Apply current-period grant via same idempotency key as cron (`grant:<id>:<YYYYMM>`).  
   - RPC failure → `false` (Stripe retry); amount 0 / already granted → `true`.
2. Call after successful `subscription.updated` status sync when live status is `active`.  
3. Call from webhook after `syncAgencyBillingLifecycle` when `applied && !revoked && status === "active"` on `invoice.paid` / `customer.subscription.updated`.  
4. Correct fulfill comment; lock with unit + verification tests.

Does **not** change the active-only gate (trialing still 0 until active — intentional).

---

## 6. Validation

```text
cd apps/crm && npx vitest run \
  src/lib/__tests__/credits-billing-v2.test.ts \
  src/app/api/billing/webhook/__tests__/route.test.ts \
  tests/verification/billing-credits.verification.test.ts
```

Merge / PROD only on explicit founder GO.
