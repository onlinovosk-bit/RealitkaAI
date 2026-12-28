# CRITICAL — buyer-onboarding duplicate re-submit wipes financing

**Date:** 2026-12-19  
**Head base:** `origin/main` @ `dc65b19e`  
**Fix branch:** `cursor/fix-buyer-onboarding-duplicate-wipe`

## Verdict

**ONE NEW CRITICAL** (not in the tracked list).

## Bug

| Field | Value |
|---|---|
| **File + function** | `apps/crm/src/app/(public)/buyer-onboarding/actions.ts` — `submitBuyerOnboarding` (duplicate UPDATE path) |
| **Scenario** | Visitor completes `/buyer-onboarding` with mortgage help checked → lead `financing = Hypotéka`. Broker may further enrich the CRM row. Same email re-submits the public form **without** checking `needsMortgageHelp` (checkbox defaults unchecked). |
| **Impact** | Service-role UPDATE forced `financing: "Hotovosť"` (invented), always rewrote `timeline` / `property_type` / `name` / segment scores. Broker-confirmed mortgage financing wiped; success redirect hides the corruption. Same omit-empty class as universal-import #987, different surface. |
| **Why not tracked** | #987/#986 are universal-import; #961 is CSV `/api/import` agency scope (that route already omits empty fields). Buyer-onboarding duplicate path was never filed. Prior buyer-onboarding #545 was createTask RLS only. |
| **Minimal fix** | `duplicateBuyerLeadUpdatePayload`: omit empty phone/city/budget; set `financing` only when mortgage checked (never invent Hotovosť on re-submit); pin UPDATE with `.eq("agency_id", agencyId)`. |

## Evidence

```bash
cd apps/crm && npx vitest run \
  'src/app/(public)/buyer-onboarding/__tests__/actions.test.ts'
# 5 passed
```

## Cleared / not re-reported

- Matching DELETE-then-INSERT timeout / LIST_MAX: still #843 / #924
- Recommendations match-read soft-fail: still #930 (open; insert-before-delete #952 merged)
- Sofia service_role IDOR: #981
- Universal-import blank / pending page: #987 / #986
- Licensing free entitlement actions: #942
- AI Control Tower unordered LIMIT: ops-only, not CRITICAL wipe
- Dead-lead dual-membership draft pollution: NOT CRITICAL (approve blocks send)
- UC `propertyIdForUc` global `uc:{id}` PK: insert conflict / DoS across tenants, not a wipe
- call-script / recommendations/bulk missing sameAgency: near-miss (no service-role mutate / browser singleton)

## Delivery

- Code fix + unit tests + this report on feature branch
- Merge only on FOUNDER GO after green CI
