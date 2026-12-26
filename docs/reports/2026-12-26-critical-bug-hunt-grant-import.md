# Critical bug hunt 2026-12-26 — grant / expire / top-up / import

Head: `origin/main` @ `dc65b19e`. Report-only. No fix PR.

## Verdict

**NONE.** No new CRITICAL bug with a concrete live trigger in grant-engine, monthly credits cycle, expire, top-up, or import paths beyond the already tracked open PRs.

## Scope checked

1. `apps/crm/src/lib/credits/grant-engine.ts` — unpaid grants, wrong pool, silent skip
2. `apps/crm/src/lib/credits/monthly-cycle.ts` — pagination / PostgREST `max_rows`
3. CSV/XLSX import overwrite empties outside universal-import `#987`
4. Realvia / UC import cross-tenant or wipe
5. Crons that delete then fail to rebuild

Skipped as already tracked: `#988` `#966` `#960` `#859` `#986` `#987` `#989` `#881`.

## Path results

### Grant engine
- Monthly grant writes the **grant** pool via `apply_monthly_grant_credits` (`grant_credits_balance + amount`). Top-up / starter-pack write the **purchased** pool via `apply_credit_purchase`.
- v2/v3 amount is fail-closed: unknown `pricing_model`, status ≠ `active`, or invalid band → 0. Soft skip writes no ledger key; mid-month catch-up is `#988`.
- Legacy free + leftover seats is `#966`. Owner Cockpit sticky flag is `#995` (out of this hunt’s skip list, already filed).
- Expire happy path uses `expire_grant_credits` under `FOR UPDATE`. Repair-from-snapshot is `#859`. Current-period grant check TOCTOU is `#960`.
- Hard RPC/DB grant failure returns `error` and `runMonthlyCreditCycle` returns `ok: false`, so `/api/cron/credits-cycle` does not ACK 200.

### Monthly cycle pagination
- Expire select: `grant_credits_balance > 0`, no `.range()`. Grant select: `seats > 0`, no `.range()`. Local/CI `max_rows = 1000` (`apps/crm/supabase/config.toml`).
- Truncation would skip agencies for that period and the cycle would still return `ok: true`. Concrete trigger needs **>1000** matching agency rows.
- Last documented PROD count: **7 agencies** (`docs/reports/2026-11-16-external-subscription-capacity.md`). No newer count in-repo. Latent, not CRITICAL.

### Other near-misses (not elevated)
- Grant select omits `licensed_users`; `grantBandOf` then uses stored `pricing_band`. Checkout and `subscription.updated` rewrite band with `licensed_users`. No live stale-band trigger found.
- Deprecated `/api/cron/credits-grant` and `/credits-expire` are not in `apps/crm/vercel.json`. Manual `CRON_SECRET` grant would omit `pricing_model` and compute a legacy seat grant for v2 rows. Not on the scheduled path.
- `triggerInitialGrantAfterSeatCheckout` also omits v2 columns; it runs only after legacy seat Checkout.

### CSV / XLSX import (sibling of `#987`)
- `POST /api/import` duplicate update uses `row.phone || undefined` (and the same for location/budget/source/note). Empty cells are omitted. `#961` agency pin is present.
- Portal CSV (`importPortalLeadsFromCsv`) is insert-only.
- Universal-import duplicate blank wipe remains `#987`. Pending-page truncation remains `#986`.
- Realvia JSON route maps and records a migration case; it does not UPDATE existing leads.
- One-shot `scripts/import-smolko-contacts.ts --commit` upserts deterministic ids with empty location/budget. Ops script, not a live CRM import path.

### Realvia / UC
- Advert upsert and delete are scoped by `agency_id` + `source_system` + `source_id`. Create uses `crypto.randomUUID()`, not global `source_id`.
- `REALVIA_DEFAULT_AGENCY_ID` fallback is env-dependent; not a confirmed live multi-tenant overwrite.
- UC listing lookup is agency-scoped. Property id `uc:{objectId}` is a global PK: a second tenant’s insert collides and fails; it does not overwrite the first tenant’s row.
- UC persist UPDATE writes listing fields from the UC payload (source-of-truth sync), not CSV empty-cell overwrite.

### Crons delete-then-rebuild
- Scheduled matching / recommendations wipes remain `#843` / `#924` / `#930` / `#997`.
- `credits-cycle` expires then grants; it does not DELETE inventory.
- `realvia-process` upserts / soft-deletes one listing. `bri-snapshot` rotates scores via RPC. `gmail-pull` seen-id cleanup is `#989` adjacent, not a rebuild wipe.
- `writeScoringRecommendations` DELETE-then-INSERT is not on a vercel cron; earlier IDOR hunt found the recalculate route does not land writes.

## Evidence
- Read grant-engine, monthly-cycle, mutate-credits, atomic credit RPCs, top-up fulfill, `/api/import`, portal import, universal-import runner, Realvia processQueue, UC persist, vercel cron list.
- `origin/main` = `dc65b19e1293cd243798a3e5ad29de2132503c81`.
- `#988` still open (draft).
