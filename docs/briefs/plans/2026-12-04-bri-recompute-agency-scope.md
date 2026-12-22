# Plan: BRI recompute sameAgency gate

## Rozsah
- Pridať sameAgency pred admin RPC compute_bri_score(_v2) v POST /api/leads/bri-recompute a pred fire-and-forget recomputeBRI v POST /api/events.
- Unit + verification pin; docs/report. Bez migrácie, bez merge/PROD.

## Znovupoužitie
- `sameAgency` z `@/lib/tenant-scope` (rovnaký vzor ako leads/[id], tasks, hubspot).
- Session client `leads.select('agency_id')` pred `createAdminClient` RPC.

## Akceptačné kritériá
- Dual-agency: lead.agency_id ≠ session agency_id → bri-recompute 403, events nespustí recomputeBRI.
- Same-agency lead → bri-recompute volá computeBRI; events lead_viewed volá recomputeBRI.
- `npx vitest run` na nových/upravených testoch exit 0.
- Verification pin: bri-recompute + events obsahujú sameAgency pred compute/recompute.

## Riziká
- Events mock musí vrátiť agency_id na profile + lead; inak regresia events-wire unit.
- Cron/batch BRI cesty bez session ostávajú netknuté (service-role podľa assigned_profile_id).

## Brány
- Žiadny merge/PROD/migrácia — iba PR. Founder GO nie je potrebné na kód fixu.

## Kroky
1. Upraviť bri-recompute route (profile.agency_id + lead sameAgency).
2. Upraviť events route (agency_id + sameAgency pred recomputeBRI).
3. Unit testy agency-scope + update events-wire mock.
4. Verification test pin.
5. Report + commit + PR + MEMORIES.

## Mimo rozsahu
- dead-lead-campaign sibling draft pollution (near-miss, approve blocks send).
- Zmena UNIQUE(lead_id) / RPC ON CONFLICT.
- Ostatné tracked open PRs.
