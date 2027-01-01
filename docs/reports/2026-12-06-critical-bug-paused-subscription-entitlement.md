# Critical bug — Stripe `paused` leftover entitlements (2026-12-06)

Head before fix: `origin/main` @ `dc65b19e`.

## Bug and impact

Self-serve agency with leftover paid `plan` / `account_tier` and Stripe `subscription_status=paused` was treated as `paysOutsideStripe` (invoice client). Trial gate opened **full write access** without collecting. Legacy monthly grants kept paying seat×tier credits while invoices were stopped. Distinct from open/merged #951/#945/#953/#962.

## Root cause

- `ENDED_SUBSCRIPTION_STATES` omitted `paused` (same leftover class as `past_due`).
- `pickRelevantStripeSubscription` ignores `paused` → session `hasSubscription: false`.
- Lifecycle / v2 `updated` did not revoke paid tier on pause; v2 status-only sync could even re-elevate after a lifecycle clear.
- `PROFILE_CLEAR_STATUSES` omitted `paused` → profile entitlements stayed paid.

## Concrete trigger

1. Paying self-serve agency (`account_tier=pro`, no `manual_plan`).
2. Stripe pauses the subscription (trial without PM, or pause API) → webhook writes `subscription_status=paused`, paid tier kept.
3. Next CRM session: Stripe list yields only paused → ignored; DB leftover opens `paysOutsideStripe` → full access; legacy cron still grants.

## Fix

- `saas-ops.ts`: add `paused` to `ENDED_SUBSCRIPTION_STATES`.
- `billing-lifecycle.ts`: add `paused` to `REVOKING_STATUSES` (tier free, status stays `paused`).
- `credits-billing-v2.ts`: on `paused`, revoke tier/pack but keep status `paused` (so leftover id still blocks second Checkout); refuse plan fulfill when live status is paused.
- `billing-store.ts`: add `paused` to `PROFILE_CLEAR_STATUSES`.

## Validation

- Unit: `trial-no-card`, `billing-lifecycle`, `credits-billing-v2` paused cases.
- Integration: `pricing-v2-e2e` paused expectation.
- Verification: `billing-credits.verification.test.ts` source contract for paused.
