# Critical bug hunt — model-gateway / AI Control Tower / billing siblings (2026-11-28)

Head audited: `origin/main` @ `0437f80d`. Report-only (no code change).

Focus: `packages/model-gateway/`, `apps/crm/src/lib/ai-control-tower/`, `apps/crm/src/app/api/ai-control-tower/`, and incomplete billing siblings in `billing-store.ts` / `saas-ops.ts` / `credits-billing*.ts` / `grant-engine*`.

Skipped already-tracked bugs (exact classes): properties IDOR, email suppression, stripe `customer_email`, free leftover seats, quantity profile drift, `syncAccountTier` status-blind, buyer_intents IDOR, csv-import email overwrite, expire TOCTOU, unpaid→canceled, recommendations wipe variants, incomplete/past_due lockout, matching multi-agency wipe, `applySeatCheckoutEntitlements`, `incomplete_expired` `hasLiveSubscription`, licensing free actions, `loadAgencyBillingFacts` lockout, pack wipe, LIST_MAX matching, outreach `SYSTEM_USAGE`, gmail markPulled/markError, matching recalculate wipe, expire repair race, `acquire_dedup` global PK.

## NEW CRITICAL (still open on main; no fix PR)

### 1. Legacy seat Checkout has no live-subscription lock → second paid sub orphans the first

**Files / lines (main @ 0437f80d):**

- `apps/crm/src/lib/credits-billing.ts:114–147` — `createSeatCheckoutSession` never reads `agencies.subscription_status` / `stripe_subscription_id`; always opens Stripe Checkout `mode: "subscription"`.
- `apps/crm/src/app/api/billing/credits/checkout/route.ts:101–116` — `checkoutType: "seat"` calls that helper with no agency live-sub gate.
- `apps/crm/src/lib/credits-billing.ts:207–222` — `applySeatCheckoutEntitlements` overwrites `stripe_subscription_id` (and hardcodes `subscription_status: "active"`) with the **new** session’s subscription id.
- Contrast: `apps/crm/src/lib/credits-billing-v2.ts:323–328` — v2 plan Checkout returns `subscription_exists` when `hasLivePricingV2Subscription` is true.
- Lifecycle: `apps/crm/src/lib/billing-lifecycle.ts:145–146` — events for the **old** sub hit `other_subscription` after the pointer moves → no CRM revoke.

**Trigger:**

1. Agency already has a live legacy seat subscription (`stripe_subscription_id = sub_old`, status active / past_due / unpaid / incomplete).
2. Authenticated member calls `POST /api/billing/credits/checkout` with `{ checkoutType: "seat", … }` (UI retry, “buy seats again”, or mistaken new Checkout).
3. Stripe creates **sub_new** (often a new Customer too while #967 `customer_email` remains open).
4. Webhook `checkout.session.completed` (paid) → `applySeatCheckoutEntitlements` points the agency at `sub_new`.
5. Later Stripe events on `sub_old`: lookup by subscription id misses; customer fallback returns `other_subscription` because stored id is `sub_new` → **old sub keeps invoicing with no CRM revoke path**.

**Impact:** double Stripe billing; orphaned paid subscription invisible to portal/lifecycle; agency pointer and grants follow only `sub_new`.

**Distinct from tracked siblings:** not fixed by #967 (customer reuse — same Customer can still hold two seat subscriptions), #953 (v2 unpaid rewritten to `canceled`), or #946 (stale seat fulfill hardcodes `active` without live retrieve). No open fix PR as of this hunt (prior report-only note 2026-11-27).

**Fix direction:** mirror v2 — refuse seat plan Checkout when the agency has a live Stripe subscription id/status; seat changes via Billing Portal (or explicit cancel-then-checkout). Optionally refuse overwrite of `stripe_subscription_id` when a different live id is already stored.

## Cleared in this pass (no new high-confidence CRITICAL)

| Area | Result |
|---|---|
| `packages/model-gateway` governor | `usageReadable === false` → `ledger_unavailable` BLOCK (fail-closed). xAI/gemini/deepseek blocked. Unknown price blocked preflight. |
| Gateway callers on main | CRM does **not** import `createModelGateway` / `complete()`; only scripts + package tests. Production CRM OpenAI (`callOpenAI` / `ai-outreach`) still bypasses the EUR governor (landmine for open #949 JSONL-on-serverless). |
| Ledger races | Read-then-call-then-append TOCTOU and append-after-HTTP under-count remain real if/when `complete()` is multi-instance; not raised CRITICAL while CRM is unwired (same class as prior #947/#949 notes). |
| AI Control Tower write | `POST /api/ai-control-tower/snapshots` uses `requirePlatformAdmin` before service-role write. Page write UI gated on `is_platform_admin`. Read allows `FOUNDER_EMAILS` by design (`canViewFounderMetrics`). |
| Subscription capacity | Reactions (WARN/REDUCE/DEFER/CRITICAL) are **display/recommendation only** — they do not call the gateway. No automatic fail-open spend from wrong percent. |
| Pool identity | Grok weekly forces `accountRef=shared`; Claude does not case-fold aliases → wrong alias → canonical card UNAVAILABLE + extra card (operator error / near-miss, not auto-spend). |
| `saas-ops` / `grant-engine` / v2 fulfill | Atomic credit RPCs; v2 fulfill live retrieve + `isSessionPaid`; monthly path is `credits-cycle`. Tracked lockout/grant siblings left to open PRs. |

## Near-misses (not raised CRITICAL)

1. **`agencyPaysOutsideStripe` omits `incomplete` from `ENDED_SUBSCRIPTION_STATES`** (`saas-ops.ts:274–288`) while `past_due`/`unpaid`/`canceled`/`incomplete_expired` are listed. `incomplete` + leftover paid `account_tier` evaluates `paysOutsideStripe: true`. Practical write path for `subscription_status=incomplete` on agencies is narrow (lifecycle listens to `updated`/`deleted`/invoices, not `created`; paid fulfill hardcodes/`isSessionPaid`). Incomplete sibling of #938/#951 — add `incomplete` to ENDED before/with #951 so dropping incomplete from Stripe “relevant” list cannot flip unpaid agencies to `active` when `hasSubscription` is false.
2. **`monthly-cycle` AGENCY_GRANT_COLUMNS omits `licensed_users`** while grant-engine v3 prefers `licensed_users` over `pricing_band`. Normal Stripe writers update both together → latent desync only.
3. **Deprecated `GET /api/cron/credits-grant`** still selects without `pricing_model`/`subscription_status` → would legacy-grant v2 agencies if invoked with `CRON_SECRET`. Not in `vercel.json` (manual-only).
4. **Open #949** wires outreach through JSONL `AppendOnlyJsonlLedger` on Vercel serverless → per-instance empty spend → governor allow → unbounded OpenAI until durable ledger exists. Not on main yet.
5. Control Tower `ai_action_audit` / `ai_usage_entries` `.limit(2000)` without period filter → possible display under-count only.

## Skipped tracked (exact)

#969 #968 #967 #966 #965 #962 #963 #961 #960 #953 #952 #951 #948 #946 #945 #944 #942 #934 #933 #930 #924 #923 #911 #902 #843 #859 #881
