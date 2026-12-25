# Recommendations concurrent persist race — fix

Date: 2026-12-25  
Head base: `origin/main` @ `dc65b19e`  
Branch: `fix/recommendations-concurrent-persist-race`

## Bug and impact

`persistRecalculatedRecommendations` (#952 insert-then-orphan-delete) treated
every engine row id not in **this** run’s `keepIds` as an orphan. Two overlapping
`POST /api/recommendations/recalculate` calls (two tabs, two brokers, or global
+ per-lead) each deleted the other’s inserts → empty `ai_recommendations` for
the scope while both responses still reported success.

**Impact:** silent data loss of engine recommendations with HTTP 200.

## Root cause

No unique key, no lock, no generation token. Orphan selection was
`listed_id ∉ keepIds` only. Concurrent peer inserts are not in `keepIds`, so
they were deleted. Distinct from #843 / pre-#952 DELETE-then-INSERT and from
#930 match-read soft-fail.

## Fix

Capture `runStartedAt` at the start of persist. When listing orphans, select
`id, created_at` and delete only rows with `created_at < runStartedAt` (and not
in `keepIds`, engine types, session lead scope). Concurrent inserts land at or
after the peer’s start and are skipped. Stale pre-run rows still clean up.
Demo in-memory path uses the same time gate.

## Validation

```text
npx vitest run \
  src/lib/__tests__/recommendations-recalculate-fail-closed.test.ts \
  src/lib/__tests__/recommendations-recalculate-concurrent-no-wipe.test.ts \
  tests/verification/matching-recommendations-scoped-writes.verification.test.ts
```

Expected: all pass (including new concurrent no-wipe + verification gate).

## Residual risk

Near-simultaneous starts can leave temporary duplicate engine rows (soft extras)
until a later recalculate; preferred over wipe. No advisory lock added in this
minimal fix.
