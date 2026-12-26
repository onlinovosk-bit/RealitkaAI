# Critical bug hunt 2026-12-26 — IDOR / data-wipe / silent truncation

Head: `origin/main` @ `dc65b19e`. Report-only. No fix PR.

## Verdict

**NONE.** No new CRITICAL IDOR, data-wipe, or silent-truncation path with a concrete live trigger beyond the already tracked open PRs.

## Re-checked near-misses (still not CRITICAL)

1. `POST /api/scoring/recalculate` — `writeScoringRecommendations` still DELETE-then-INSERT, but the route never passes the session client; `resolveTenantSupabase()` falls back to the cookie-less browser singleton, so writes do not land. Empty `in.()` does not wipe.
2. `POST /api/ai/autopilot/run` — no `sameAgency`, but `tasks.source` / `notifications` inserts do not match live schema; writes do not land.
3. `POST /api/l99/bri` — selects `leads.profile_id` (column absent); `bri_history` insert fail-closed.
4. `POST /api/embeddings/index` — dual-membership embedding-only rewrite; not a CRM field wipe.
5. `POST /api/leads/[id]/sofia` — still unscoped service_role read; tracked as #981.
6. Matching DELETE-then-INSERT and LIST_MAX 500 — still #843 / #924.
7. Recommendations match-read soft-fail and concurrent orphan delete — still #930 / #997.
8. Universal-import pending page + duplicate blank wipe — still #986 / #987.
9. Buyer-onboarding duplicate financing overwrite — still #991.
10. Realvia `REALVIA_DEFAULT_AGENCY_ID` fallback — env-dependent single-tenant hazard, not a confirmed live multi-tenant overwrite.
11. UC listing id `uc:{objectId}` — global PK collision, not an overwrite of another tenant's row.
12. Recommendations insert `.select("id")` vs PostgREST `max_rows=1000` — local PostgREST returned all 1001 inserted rows (`INSERT` returning is not capped; bare `SELECT` is). Not a live wipe.
13. `POST /api/acquire/email` trusts Worker `mailbox.agencyId` behind `ACQUIRE_SHARED_SECRET`; mailbox lookup is agency-scoped for owner only. Secret-gated ingest, not an unauthenticated IDOR.
14. `GET /api/agents/cleaner` — HMAC + cookie client; `leads.lead_score` is not a live leads column (`score` is).
15. `/api/cron/daily-match` — unscoped `recalculateAllMatches()` hits the empty-inventory guard before delete.
16. CSV `/api/import` duplicate update uses `|| undefined` (omit empty). Portal CSV insert-only.
17. Merged agency gates still present on leads/properties/tasks/BRI/search/CSV/matches.

## Evidence

- Local PostgREST (`max_rows=1000`): `INSERT` 1001 rows with `Prefer: return=representation` returned 1001 ids; unbounded `SELECT` returned 1000.
- Open tracked PRs re-listed; none of the skip-list items were re-reported.
