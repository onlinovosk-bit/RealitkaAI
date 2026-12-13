# Critical bug — universal import duplicate update blanks CRM fields

**Date:** 2026-12-13  
**Head before fix:** `origin/main` @ `dc65b19e`  
**Severity:** high — silent data loss on re-import (phone / location / budget / note)

## Bug and impact

On email match, `runUniversalImport` updated the existing lead with
`mappedContactToLeadInsert` fields. That helper uses `?? ""` for insert-shaped
payloads, so unmapped or empty CSV cells became empty strings on **update**.

The row was then marked `duplicate` / `duplicate_email`. The success UI counted
“duplikátov”, so agents assumed nothing changed while CRM contact data was wiped.

**Trigger:** agency already has lead `jan@example.sk` with phone + notes filled.
They re-import a CSV with only name + email (valid: `validateMappedContact`
allows email without phone). After run, that lead’s phone, location, budget, and
note are empty strings. Distinct from #986 (pending-page truncation).

## Root cause

Duplicate path copied insert blanks (`phone` / `location` / `budget` / `note`)
into `.update()`. `/api/import` already omits empties via `|| undefined`.

## Fix

`duplicateLeadUpdatePayload` — only include non-empty trimmed fields on
duplicate refresh (same contract as `/api/import`). Inserts unchanged.

## Validation

- `npx vitest run src/lib/universal-import/__tests__/import-runner-duplicate-blank.test.ts`
- `npx vitest run tests/verification/universal-import-duplicate-blank.verification.test.ts`

## Out of scope (same hunt, not this PR)

- Universal import pending-page truncation (#986 open).
- Gmail pull 150-message ceiling.
- Pricing v2 monthly grant mid-month catch-up after `past_due` → `active`.
- Open tracked billing / auth PRs in automation MEMORIES.md (still awaiting review).
