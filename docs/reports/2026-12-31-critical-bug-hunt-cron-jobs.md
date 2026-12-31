# Critical bug hunt — cron + background jobs

**Date:** 2026-12-31  
**Head:** `origin/main` @ `143ae2b2`  
**Mode:** report-only (no fix PR)

## Verdict

**NONE.** No new HIGH CONFIDENCE CRITICAL wipe, truncation-then-delete, paid-credit/inventory race, or CRON_SECRET auth bypass beyond the skip list.

## Skip list (still present, not re-reported)

- #960 / #859 expire TOCTOU and expire-repair absolute `credits_balance`
- #924 matching LIST_MAX truncation wipe
- #843 matching DELETE-then-INSERT timeout wipe
- #997 recommendations concurrent orphan wipe
- #989 gmail-pull silent 150-cap
- #902 / #911 gmail markPulled / markError
- billing entitlement open PRs

## Surfaces read end to end

| Job | Auth | Writes | Tenant / wipe notes |
|---|---|---|---|
| `credits-expire` | fail-closed Bearer; unset secret → 401 | `expireGrantCreditsForAgency` per agency id | Unpaged `agencies` select is incomplete expire, not wipe. Repair/#960 skipped. |
| `credits-grant` | same | `grantMonthlyCreditsForAgency` RPC | Deprecated; not in `vercel.json`. Missing v2 columns on this leftover route is entitlement math, not a paid-credit wipe. |
| `credits-cycle` | same | expire then grant | Same expire path as #960/#859. Grant uses `FOR UPDATE` RPC. |
| `daily-match` | fail-closed; also `x-cron-secret` | `recalculateAllMatches()` unscoped | Cron has no session → `listLeads`/`listProperties` return `[]` → empty-read guard skips DELETE. Authenticated LIST_MAX/#843 remain skip-list. |
| `seller-rescue` | fail-closed | INSERT tasks + notification | Agency-pinned lead read. Limit 500 is incomplete rescue, not inventory delete. |
| `follow-up-sweep` | fail-closed | draft INSERT + lead meta UPDATE by PK | Draft-only. Limit is incomplete sweep. No DELETE. |
| `/api/followup` POST | Bearer; `NODE_ENV===test` bypass only | predictions INSERT | Scoped to `FOLLOWUP_AGENCY_ID`. Limit 48 incomplete. |
| `dashboard-insights` | fail-closed | upsert cache per `agency_id` | Gather queries pin `agency_id`. Empty agency list returns without wipe. |
| `customer-health` | fail-closed + trim | upsert daily alerts | Per-agency lead reads. Empty results skip persist. |
| `recompute-bri` | fail-closed | `compute_bri_score` per assigned lead | Admin client; skips write when events probe fails or signal absent. |
| `bri-snapshot` | fail-closed | `rotate_bri_snapshots` | Rotates score history columns; no tenant DELETE. |
| `realvia-process` | fail-closed | property upsert / status by agency+source_id | Delete path pins `agency_id`. Queue batch 10 is incomplete drain, not wipe. Replay requires cron auth. |
| `agency-scraping` | `isAuthorizedCronBearer` | upsert discovered agencies by portal+external_id | Not in `vercel.json`. Lookup cannot match tenant rows with NULL portal. Empty discovery returns without delete. |
| `arbitrage-scan` | `isAuthorizedCronBearer` | cookie-client scan; admin expire RPC | Cookie client on cron → RLS empty configs → expire skipped. Expire RPC only marks `expires_at < NOW()`. |
| `stealth-recruiter-ingest` | 410 before auth | none | Disabled. |
| `embeddings/backfill` | `isAuthorizedCronBearer`; proxy still session-gates `/api/embeddings/*` | UPDATE embedding by PK | No DELETE. Batch limit is incomplete index, not wipe. |
| `night-watch` | `revolisGuard` HMAC; unset secret → 500 | alert only | Cookie client read. Not in `vercel.json`. |
| `gmail-pull` | fail-closed + trim | acquire + seen upsert; prune by `agency_id` | Truncation #989 and mark races #902/#911 skipped. |

Also checked scheduled siblings on the same tree: pulse, morning-brief, lead-ai-triage, heartbeat-check, guardian-run/digest, notification-digest, price-trail-sync. Auth fail-closed. No unscoped DELETE of tenant inventory.

## Five hunt questions

1. **DELETE/UPDATE missing agency filter that can wipe cross-tenant or all-tenant data:** none found on these cron paths. Realvia delete/update pin `agency_id`. Matching cron never reaches DELETE without a session agency. Gmail prune pins `agency_id`. BRI snapshot/arbitrage expire are global by design and do not delete inventory.
2. **Soft-fail empty list → wipe:** matching cron empty read returns before DELETE. Dashboard/customer-health/gmail empty paths skip destructive writes. Realvia pending-job read error returns `[]` and leaves jobs pending.
3. **Silent truncation then delete the rest:** matching LIST_MAX is #924 (skip). Gmail 150-cap is #989 (skip). Other cron limits (seller-rescue 500, follow-up 24–60, realvia 10, embeddings batch, guardian 500) skip work; they do not delete off-page inventory.
4. **Race that loses paid credits or inventory:** expire TOCTOU/#859 skipped. Grant/spend RPCs lock the agency row. Realvia upsert is last-write of a full advert snapshot, agency-pinned.
5. **Auth bypass (missing CRON_SECRET):** listed routes refuse when secret is unset (`!cronSecret`, `isAuthorizedCronBearer`, or `revolisGuard`). Proxy lets `/api/cron/*` and gmail-pull through the session gate; each handler still checks the secret. Stealth returns 410.

## Near-misses not filed

- `credits-cycle` grant SELECT omits `licensed_users`, so v3 band falls back to stored `pricing_band`. Wrong grant size if those drift; purchased pool is not zeroed.
- Deprecated `credits-grant` SELECT omits v2 columns; a manual call could apply the legacy seat formula. Route is off the Vercel schedule.
- Unpaged `agencies` / `profiles` selects under PostgREST `max_rows=1000` skip tenants; they do not wipe.
- `createAdminClient` falls back to the anon key if service role is missing (#1002 class); cron writes then fail closed under RLS rather than wiping.
- `arbitrage-scan` / `price-trail-sync` / `night-watch` use the cookie client; a cron invocation has no session, so reads are empty.
- Guardian `lead_events` read is unpaged; truncated events can stale-flag, not delete leads.
- Seller-rescue task INSERT omits `agency_id`; insert may fail or hide the task. No lead/property delete.

## Evidence

Read at `143ae2b2`: cron routes listed in the hunt brief, `grant-engine.ts`, `monthly-cycle.ts`, `mutate-credits.ts`, `matching-store.ts` `recalculateAllMatches`, `matching-engine.ts`, `processQueue.ts`, `webhookStore.ts`, `gmail-pull.ts`, `gmail-connect-store.ts`, `dashboard-insights-cron.ts`, `customer-health/*`, `bri-score.ts`, `rotate_bri_snapshots`, `expire_arbitrage_matches`, `AgencyScrapingService` + `SupabaseAgenciesRepository`, `cron-auth.ts`, `revolis-guard.ts`, `proxy.ts`, `vercel.json`. Open PRs #960 and #924 confirmed still open.
