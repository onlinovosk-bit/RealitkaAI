# Critical bug — universal import silent pending truncation

**Date:** 2026-12-12  
**Head before fix:** `origin/main` @ `dc65b19e`  
**Severity:** high — silent incomplete import (data never landed; UI says done)

## Bug and impact

`runUniversalImport` selected all `import_rows` with `status=pending` in one query, then stamped `import_jobs.status=done`.

PostgREST / Supabase `max_rows = 1000` (`apps/crm/supabase/config.toml`). Upload accepts up to `MAX_IMPORT_ROWS = 2000`.

**Trigger:** agency uploads a CSV/XLSX with 1001–2000 mapped rows → start inserts all rows → run processes only the first 1000 pending → job `done` → UI “Import hotový!” with partial `imported_rows`. Rows 1001+ stay `pending`. Re-run returns **409** (`Import už bol dokončený`), so the tail is stuck forever.

## Root cause

Single uncapped `.select()` treated one PostgREST page as the full pending set. No remaining-pending check before `done`.

## Fix

1. Page pending reads with `.range(offset, offset + IMPORT_ROWS_PAGE_SIZE - 1)` (`IMPORT_ROWS_PAGE_SIZE = 1000`) until a short page.
2. Before `done`, `count` remaining `pending`; if any, set job `failed` + `fatal_error` and throw (re-run allowed because route only 409s on `done` / `importing`).

## Validation

- `npx vitest run src/lib/universal-import/__tests__/import-runner-pagination.test.ts`
- `npx vitest run tests/verification/universal-import-pending-pagination.verification.test.ts`

## Out of scope (same hunt, not this PR)

- Duplicate update blanking empty phone/note via `?? ""` (separate data-corruption fix).
- Gmail pull 150-message ceiling.
- Pricing v2 monthly grant mid-month catch-up after `past_due` → `active`.
