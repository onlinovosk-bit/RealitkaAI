# Critical bug — recommendations orphan delete after truncated INSERT RETURNING

**Date:** 2026-12-14  
**Head audited:** `origin/main` @ `86ce06e5`  
**Fix branch:** `cursor/fix-recommendations-returning-max-rows`  
**Severity:** CRITICAL — silent engine-recommendation wipe / under-count after HTTP 200

## Verdict

NEW CRITICAL (distinct from open wipe PRs). Introduced/left adjacent by #952 insert-before-orphan-delete.

## Bug

`persistRecalculatedRecommendations` (#952) inserts the full rebuild set in **one** `.insert(payload).select("id")`, then deletes every engine-type row whose id is not in the returned `keepIds`.

PostgREST caps response rows at `max_rows = 1000` (`apps/crm/supabase/config.toml`; typical hosted default). A single INSERT RETURNING of more than 1000 rows returns a **truncated** id list with **no error**. Orphan cleanup then treats the live rows that never made `keepIds` as orphans and deletes them.

Global recalculate still runs for agencies with `1 … 499` leads (500+ is blocked by `LEADS_LIST_MAX`). At up to 4 engine rows/lead, **≥251 leads** can exceed 1000 RETURNING ids.

## Concrete trigger

1. Agency has ~300 leads under the session `agency_id` (under LIST_MAX=500).
2. Most leads generate 3–4 engine recommendations (status + match/missing + priority).
3. Authenticated user calls `POST /api/recommendations/recalculate` with no `leadId` (global), or any caller of `recalculateAllRecommendations`.
4. Insert writes ~900–1600 rows; RETURNING returns ≤1000 ids into `keepIds`.
5. Orphan delete removes every other engine row for those leads — including the newly inserted rows outside the truncated page.
6. API returns `{ ok: true, … totalRows: ≤1000 }` while the intended rebuild is permanently short / partially wiped.

Per-lead recalculate (≤4 rows) is unaffected.

## Impact

- Silent loss of AI next-best-action / property_match / follow-up recommendations after a “successful” global recalculate.
- Mid-size tenants (hundreds of leads) hit it; tiny tenants do not.
- Amplifies duplicate growth if a later run also truncates (stale + partial new).

## Distinct from open PRs

| PR | Why not the same |
|----|------------------|
| #952 | Introduced insert-then-orphan-by-id; did not batch under `max_rows` |
| #930 | Match-read soft-fail → empty inventory wipe |
| #924 | Matching LIST_MAX inventory truncation |
| #944 | Type-blind clear of scoring/manual rows |
| #843 | Matching DELETE-then-INSERT timeout wipe |

## Fix

- Batch inserts at `INSERT_RETURNING_BATCH = 100` (well under `max_rows`).
- Fail-closed: if any batch’s RETURNING length ≠ chunk length, **skip orphan delete** (keep new rows + prior rows; no wipe).
- Tests: truncated RETURNING skips delete; >batch size uses multiple inserts.

## Validation

```bash
cd apps/crm && npx vitest run \
  src/lib/__tests__/recommendations-recalculate-fail-closed.test.ts \
  tests/verification/matching-recommendations-scoped-writes.verification.test.ts
# 21/21 PASS
```

## Hunt coverage (no other NEW CRITICAL)

Checked on this head; already tracked or not CRITICAL:

- Matching DELETE-then-INSERT timeout / LIST_MAX → #843 / #924
- Recommendations match-read soft-fail → #930
- Classic checkout no agency stamp → #985 (bypass of #976 live guard)
- Seat/v2 live guards present on create paths (#970/#976 siblings)
- Agency scoping merges (#971/#968/#961/#977/#963/#975/#978) — siblings (dead-lead draft pollution, embeddings integrity, recommendations/bulk browser singleton) remain near-miss / latent, not new CRITICAL
- AI Control Tower unordered LIMIT → ops HIGH only (report 2026-12-14 re-verify)
- `writeScoringRecommendations` still DELETE-then-INSERT without scoped client → server no-op / error, not live wipe

No merge/deploy without founder GO.
