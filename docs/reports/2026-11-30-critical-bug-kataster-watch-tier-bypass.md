# Critical bug hunt 2026-11-30 — kataster watch tier bypass

Head: `origin/main` @ `b7176eb3`. Fix branch: current automation branch.

## Bug and impact

`POST /api/kataster/watch` trusted `body.accountTier`. Sending `accountTier: "authority"` skipped the Market Vision 100-parcel watch cap for any authenticated user (including free / market_vision profiles).

Concrete trigger: profile at 100 active `watched_parcels` → `POST` with `{ parcelId, accountTier: "authority" }` → 200 upsert instead of 403.

## Root cause

Limit gate compared the client-supplied string, not server-resolved entitlements (`resolveAccountTierFromProfile`).

## Fix

- Resolve unlimited watch only from the caller's `profiles` row (`protocol_authority` / `owner_protocol` / founder).
- Ignore `body.accountTier`.
- Vitest: `apps/crm/src/app/api/kataster/watch/__tests__/route.tier-limit.test.ts`.

## Validation

See CI / local vitest output for the route tier-limit suite.

## Skipped tracked (still open)

#971 #970 #969 #968 #967 #966 #965 #962 #963 #961 #960 #953 #952 #951 #948 #946 #945 #944 #942 #934 #933 #930 #924 #923 #911 #902 #843 #859 #881
