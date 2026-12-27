# Critical bug hunt 2026-12-27 — portal / grant-engine / redeem / invite / unsub

Head: `origin/main` @ `dc65b19e`. Report-only. No fix PR.

## Verdict

**NONE.** No new CRITICAL with a concrete unpaid-access / privilege-escalation / credit-theft trigger distinct from the skip list.

## Investigated (read + caller trace)

1. `apps/crm/src/app/api/billing/portal/route.ts` + `createCustomerPortalSession` / `findStripeCustomerByCurrentUserEmail` / return to `/billing`
2. `apps/crm/src/lib/credits/grant-engine.ts` — monthly math, period keys, cockpit add-on, free-tier seats, expire repair
3. `apps/crm/src/app/api/billing/redeem-code/**` + `starter-pack/redemption.ts` + fulfillment insert race
4. `apps/crm/src/lib/email/**` + `multi-channel-sender.ts` (beyond #969)
5. Team / invite / role APIs: `/api/invite`, `/api/team/users`, `/api/team/teams`, `/api/profiles/[id]`, `/api/onboarding/role`
6. `/api/unsubscribe` HMAC + `addSuppressionByHash` scope
7. `packages/model-gateway` governor / `actualCostEur` / CRM `complete()` wiring
8. Remaining `items.data[0]` / hardcoded `active` (billing-store ~663, ~728, ~755, ~777)

## Dismissed (would not bet money as CRITICAL)

1. **Portal customer is `customers.list({ email }).data[0]`** (`billing-store.ts:468–477`, used at `:490` and `:624`). Newest Stripe Customer wins; live `agencies.stripe_customer_id` is ignored. Same durable class as **#967** (orphan Customer per `customer_email` Checkout). Return URL `/billing` only refetches `GET /api/billing/plan` — no entitlement write on portal return.

2. **Legacy monthly grant ignores `subscription_status`** (`grant-engine.ts:88–92`, test at `grant-engine.test.ts:344–346`). After Stripe revoke, lifecycle sets `account_tier=free` but leaves `seats` (`billing-lifecycle.ts:161–164`) → solo×N unpaid credits is **#966**. Sticky `owner_cockpit_active` after line-item removal while still subscribed is **#995**. v2 path already fail-closes unless `subscription_status === "active"` (**#988** is the past_due→active catch-up gap).

3. **`AGENCY_GRANT_COLUMNS` omits `licensed_users`** (`monthly-cycle.ts:17`). `grantBandOf` (`grant-engine.ts:60–67`) falls back to `pricing_band`, which `applyPricingV2SubscriptionEvent` writes together with `licensed_users`. Grant drift only if those two columns diverge — no such writer found.

4. **Starter-pack claim-then-grant** (`redemption.ts:55–99`). Atomic `UPDATE … WHERE redeemed_at IS NULL`; loser re-reads and either `code_already_used` or `finalizeCreditsForClaimedCode` (idempotent `apply_credit_purchase`). Fulfillment insert race (`fulfillment.ts:27–47`) is covered by unique `credit_redemption_codes_stripe_session_uq`. No double-credit path.

5. **`sendMessage` / playbook confirm-viewing skip `checkSuppression` + List-Unsubscribe** (`multi-channel-sender.ts:43–55`, `playbook/confirm-viewing/route.ts:156`). Same class as **#969**. HMAC unsubscribe (`unsubscribe-token.ts:56–71`) fail-closes without a 32+ char secret; POST writes only signed `payload.a` (UUID) or `payload.p` — cannot mint `global` or cross-agency suppress. Legacy `/api/notifications/unsubscribe` is redirect-only.

6. **Invite / role APIs.** `/api/invite` and `/api/team/users` allowlist owner/manager/agent; founder/admin/senior refused; agency from caller profile only; cross-agency email is 409 (`invite/route.ts:55–64`). `/api/onboarding/role` is hard 403. `/api/profiles/[id]` PATCH role is owner-only, not self, not founder. Remaining unpaid tier mint is **#942** (`licensing.ts`). Owner minting a peer owner is by design.

7. **`items.data[0]` / hardcoded `active`.** Remaining writers: `billing-store.ts:663` (saas-ops grace display), `:728/:733` (classic Checkout **#992**), `:755/:777` (legacy `syncAccountTier` **#998/#990**). v2 fulfill/updated and lifecycle retrieve live items. Seat fulfill hardcoded `active` is **#946**.

8. **model-gateway `actualCostEur ?? 0`** (`gateway.ts:177–178`). Preflight still blocks `unknown_price`. CRM still does not call `complete()`; listing-content/stream is the same unused vendor-spend class as the 2026-12-27 auth hunt. Not a tenant credit bypass.

## Also noted (not raised)

- Client-supplied classic `promoCode` → Stripe `discounts: [{ coupon }]` — previously MED (2026-12-01) without coupon inventory proof.
- `isFounderKancelariaEligible()` is a hardcoded global remainder (20−13), never decremented on purchase — founder cockpit price stays offered; not unpaid full plan.
- Deprecated `/api/cron/credits-grant` omits `pricing_model` (legacy math on v2 rows) but is not in `vercel.json`; requires `CRON_SECRET`.

## Skipped (already tracked)

#998 #997 #996 #995 #994 #993 #992 #991 #990 #989 #988 #987 #986 #985 #984 #983 #981 #969 #967 #966 #965 #960 #953 #946 #945 #942 #934 #933 #930 #924 #923 #911 #902 #859 #881 #843
