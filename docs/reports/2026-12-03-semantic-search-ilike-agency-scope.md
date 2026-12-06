# Semantic search ILIKE fallback — tenant scope

**Date:** 2026-12-03  
**Status:** fix on branch `fix/semantic-search-ilike-agency-scope`

## Bug

`POST /api/search/semantic` scopes the pgvector path with `.eq("agency_id", callerAgencyId)`, but the ILIKE fallback (used when embedding/RPC fails) queried `leads` / `properties` without that filter.

Under `profile_agencies_for_auth()` dual-membership RLS, a session belonging to agency A that is also linked to agency B can receive sibling-tenant lead PII (name, location, budget, status, score) and property inventory when search falls back.

## Trigger

1. Authenticated user with `profiles.agency_id = A` and membership in B via `profile_agencies_for_auth`.
2. Semantic path fails (RPC permission denied, embedding outage, empty provider).
3. Handler falls through to ILIKE; without route-level `agency_id`, RLS returns A+B rows.

## Fix

- Resolve session `agency_id` once; return 403 if missing (before RPC/ILIKE).
- Pass that id into semantic detail load and into ILIKE; both lead and property queries use `.eq("agency_id", agencyId)`.

## Validation

- `npx vitest run src/app/api/search/semantic/__tests__/route.test.ts` — 4/4 pass
- `npx vitest run tests/verification/semantic-search-tenant-gate.verification.test.ts`
