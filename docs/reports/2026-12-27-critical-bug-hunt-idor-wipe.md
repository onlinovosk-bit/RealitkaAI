# Critical bug hunt 2026-12-27 — IDOR / data-loss / silent truncation

Head: `origin/main` @ `dc65b19e`. Report-only. No fix PR.

## Verdict

**NONE.** No new CRITICAL with a concrete trigger that is not already tracked.

Hunt bar: permanent tenant data loss, cross-tenant IDOR of PII/writes, or silent truncation that marks jobs complete with the tail lost forever. Dual-membership / env-dependent / incomplete-compute near-misses are not CRITICAL.

## Investigated (seven focus areas)

1. CSV/XML/Realvia/UC import paths beyond universal-import (`#986`/`#987`)
2. `acquire/email`, acquisition Google webhook, `leads/inbound`
3. Gmail connect/pull beyond `#989`/`#911`/`#902`
4. Cron jobs that delete or overwrite tenant data
5. Buyer intent / public listing personalization leftovers
6. `tasks-store` / `scheduled-events` delete without agency
7. PostgREST `.limit` without pagination that marks jobs complete

## Dismissed

| Item | Why not CRITICAL |
|---|---|
| `POST /api/import` CSV | Cookie session; email lookup pinned to `agency_id`; empty fields `\|\| undefined` omitted (not `?? ""` wipe); cap 500 is a documented bound, not a `done` job with a lost tail |
| Realvia `/api/realvia/import` | Log-only; does not write leads/properties |
| Realvia `processQueue` / `processDeletePayload` | Upsert and delete keyed `agency_id + source_system + source_id` |
| `REALVIA_DEFAULT_AGENCY_ID` in `resolveAgency.ts` | Env-dependent fallback; not a confirmed live cross-tenant overwrite |
| UC `handleUcImportPost` / `persist.ts` | Lookup is agency-scoped; `uc:{objectId}` is a global PK — collision fails insert, does not overwrite another tenant's row |
| `importPortalLeadsFromCsv` | Insert-only; no duplicate UPDATE wipe |
| `POST /api/import/test-xml` | API-key + `getCurrentProfile` may leave `agency_id` null (orphan rows), not overwrite of another tenant |
| `xlsx-parse.ts` first-sheet / last-wins headers | Parse quality; feeds `#986`/`#987`, not a new wipe path |
| universal-import `import-runner.ts` | Still `#986` (page-1 `done`) and `#987` (`?? ""` duplicate wipe) |
| `POST /api/acquire/email` | Worker `agencyId` only behind `ACQUIRE_SHARED_SECRET`; insert-fail claim release; `backfillLeadOwner` agency-pinned |
| `acquire_dedup_keys` content-hash PK | Already `#881` |
| `POST /api/acquisition/google/lead-webhook` | Stage 0; does not insert CRM leads |
| `POST /api/leads/inbound` | Token/slug Smolko-only inbound form; not a multi-tenant write |
| Gmail `listLabeledIds` 50×3 | Still `#989`; `markPulled` after `ok: true` is that class |
| `gmail-connect-store` `markPulled`/`markError` | Still `#911`/`#902` |
| Gmail inbound OAuth callback | `state` bound to session |
| Google Calendar OAuth callback unbound `state` | CSRF needs victim Google consent; not CRM tenant wipe / IDOR of stored PII |
| `cron/follow-up-sweep`, `lead-ai-triage` | Updates by id after scoped select; no cross-tenant delete |
| `cron/seller-rescue` `.limit(500)` | Incomplete compute, not a job marked complete with deleted tail |
| `cron/daily-match` `runAImatching` | Empty-guard; unscoped browser client skips delete |
| `cron/stealth-recruiter` | `410` |
| `cron/night-watch` | Cookie client no-op on cron |
| `cron/price-trail-sync` | Cookie client empty; no overwrite |
| `cron/dashboard-insights` `listActiveAgencyIds` unpaged | Incomplete compute (`max_rows=1000`), not wipe |
| `cron/recompute-bri` `.eq('is_active', true)` on leads | Column mismatch likely fail-closed (no write) |
| matching DELETE-then-INSERT | Still `#843`/`#924` |
| recommendations persist | Still `#997`/`#930` |
| `writeScoringRecommendations` empty `in()` | No-op, not wipe |
| `agents/cleaner` | HMAC + nonexistent `leads.lead_score` |
| `fetchPublicBuyerIntent` | `leads!inner(agency_id)` pin |
| `submitBuyerOnboarding` duplicate financing | Still `#991` |
| Public `/nehnutelnosti` listings | Agency-pinned |
| `loadRealviaPropertyForDemo` no `agency_id` on `source_id` | Cookie RLS; dual-membership sibling listing read on a dashboard-auth demo page |
| `getProperty(id)` | Pins `agency_id` after `resolveSessionAgencyId` |
| `deleteTask` store by id | `DELETE /api/tasks/[id]` pins via `sameAgency` on the lead |
| `listTasks` `resolveAgencyLeadIds` unpaged | Incomplete list (`max_rows=1000`), not delete |
| `scheduled-events` store delete by id | `DELETE`/`PATCH` routes pin agency; `GET [id]` dual-membership read only |
| PostgREST `.limit` / unpaged selects marking jobs `done` | Only universal-import does that; already `#986`. Other `.limit` paths are incomplete compute or empty-guard |

## Skipped (already tracked)

#998 #997 #996 #995 #994 #993 #992 #991 #990 #989 #988 #987 #986 #985 #984 #983 #981 #969 #967 #966 #965 #960 #953 #946 #945 #942 #934 #933 #930 #924 #923 #911 #902 #859 #881 #843

Merged agency-scope fixes re-checked as present on this head: #977 #971 #968 #961 #963 #975 #978 #948 #952 #944.

## Evidence

Re-read on this head: `import/route.ts`, Realvia `processQueue`/`resolveAgency`/`webhookStore`, UC `persist.ts`, `integrations-store` CSV insert, `xlsx-parse.ts`, universal-import `import-runner.ts`, `acquire/email`, Google lead-webhook, `leads/inbound`, Gmail connect/pull/callback, Calendar OAuth callback, cron seller-rescue / daily-match / follow-up-sweep / night-watch / price-trail / dashboard-insights / recompute-bri / stealth-recruiter, buyer-intent public fetch, `properties-store.getProperty`, vertical-pack demo load, `tasks-store`, scheduled-events routes, matching/recommendations/scoring stores. Skip list re-checked. Open tracked unchanged.
