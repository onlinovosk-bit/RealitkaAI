# Critical bug hunt 2026-12-28 — seven lightly covered surfaces

Head: `origin/main` @ `38ac3ee9`. Report-only. No fix PR.

Skip already tracked: #998–#983 billing cluster, #981 sofia, #969 suppression, #967 customer, #966–#933 billing, #930/#924/#843 matching/recs, #923 outreach agency, #911/#902 gmail, #881 acquire, #860s grants, #991 buyer financing, #989 gmail cap, #988 grant catchup, #987/#986 import, #997 concurrent recs.

## Verdict

**NONE.** No new CRITICAL with a concrete trigger and high confidence on the seven requested surfaces.

## 1. Realvia webhook delete / property sync

Read: `validateRequest`, `resolveAgencyIdFromRealviaHeaders`, `isDeletePayload`, `processDeletePayload`, queue worker.

- Auth is fail-closed in production: HTTPS + IP allowlist + identifikator pair (or Mode 2 `X-Revolis-Secret`). Wrong identifikators do not fall through to Mode 2.
- Delete lookup and status update are pinned to `agency_id` + `source_system=realvia` + `source_id`. Test: `processQueue.agency-scope.test.ts` (“delete soft-status only within the calling agency”).
- Queue uses `realvia_webhook_logs.agency_id` stored at ingest; missing agency fails the job (`Agency resolution failed`).
- Cross-tenant wipe would require the stored agency to be wrong. `REALVIA_DEFAULT_AGENCY_ID` fallback is env-dependent and was already dismissed without a live mis-map sample.
- `isDeletePayload` requires `source_id` + `action === 'delete'`. Advert payloads are classified first only when both `advert` and `broker` objects exist.

**Not filed.** A delete payload cannot archive another agency’s property on the current agency-scoped path.

## 2. CSV `/api/import` and RealSoft

- CSV update omits blank `phone`/`location`/`budget`/`source`/`note` (`|| undefined`). Email lookup and update both `.eq("agency_id", session agency)`. Empty-email lookup error returns 500 (no blind insert). Tests: `route.agency-scope.test.ts`.
- Blank-wipe on duplicate is the universal-import path, already #987.
- RealSoft `/api/realsoft/import` authenticates per-agency credentials (`resolve_agency_id_for_realsoft_credentials`) and persists via UC handlers scoped to that `agencyId`. Log upsert is agency-keyed. JSON commit artifacts stay dry-run / migration notes.
- UC listing/agent edits write mapped full objects; title/`full_name` are required. Partial-payload wipe has no live sample (same bar as prior hunts).

**Not filed.**

## 3. `writeScoringRecommendations` DELETE-then-INSERT

- Insert error **throws**. `/api/scoring/recalculate` does not swallow: catch returns HTTP 400. Activity logging swallow is after the write.
- Empty `results` → empty `leadIds` → `.in("lead_id", [])` does not wipe the table.
- On the API route the store calls `resolveTenantSupabase()` with no session client → browser singleton, no cookies → `listLeads` returns `[]` (production). Recalc is a no-op, not a silent wipe.
- Scoring types are derived `scoring_*` rows, not engine matches (#843/#924/#930/#997).

**Not filed.** Silent wipe would need a caller that swallows the insert throw; the live caller does not.

## 4. Morning-brief / scheduled-outreach / ghostwriter send

- Morning-brief cron sends to `gathered.ownerEmail` (the broker profile), not prospects. Settings `profile_id` comes from session, not the body. Suppression bypass for prospect mail remains #969.
- Scheduled outreach: `SCHEDULED_OUTREACH_ENABLED` must be `'true'`. Even then `runOutreachSequence` calls `sendAiOutreachEmail`, which **always throws** (Control Contract `approval: null`). No live send.
- Ghostwriter send is session + agency profile + `authorizeSend` with human approval. Recipient is caller-supplied. Missing `checkSuppression` is #969, not a new cross-tenant send.

**Not filed.**

## 5. `linkProfileToAuthUser` + email `ilike`

- `%` / `_` force exact `.eq("email")` (`emailLookupNeedsExactMatch`). Tests cover `in_o@` vs `info@`.
- Non-wildcard `ilike` is case-fold equality of the **authenticated** login email. Linking a null `auth_user_id` profile with that same email is the invite path (`bootstrap_self_serve_agency` refuses a new agency when such a row exists).
- Two profiles with the same email make `maybeSingle` fail → no link (fail closed).
- Smolko owner expansion is allowlist-only; non-owner `@realitysmolko.sk` logins do not attach the owner row (test).

**Not filed.** Cross-tenant hijack would require controlling the victim mailbox or an remaining ILIKE wildcard; neither is present for ordinary emails.

## 6. Control Tower / model-gateway spend

- CRM imports Control Tower **read** helpers only. `createModelGateway().complete()` is scripts + package tests, not CRM request paths.
- Snapshot POST is `requirePlatformAdmin`.
- CRM OpenAI goes through `callOpenAI` (usage metric, no gateway governor). `CREDITS_ENFORCEMENT` default off is documented founder policy, not a new agency-gate hole.
- No new unpaid cross-tenant spend path versus the 2026-12-26/27 Control Tower clears.

**Not filed.**

## 7. Guardian `fetchLastEventByLead` / batch limit / auto-resolve

Confirmed code defects (HIGH, not CRITICAL):

1. `fetchLastEventByLead` on error returns an empty map (`if (error || !data) return map`). STALE and NO_PHONE treat missing `lastEventAt` as false → open findings auto-resolve.
2. The same select has no page loop; PostgREST `max_rows=1000` (`apps/crm/supabase/config.toml`) can hide older last-events for some of the 500 scanned leads, with the same auto-resolve effect.
3. Lead scan is `.limit(500)` with no order. Open findings whose lead is outside that page are loaded individually; `lastEventByLead` was filled only for the 500 batch IDs, so off-batch STALE/NO_PHONE evaluate false and resolve. Insert loop never rescans those leads.
4. Individual lead `maybeSingle` ignores `error`; `!leadRow` is treated as inactive and the finding is resolved.

Why this is not CRITICAL on this bar:

- Impact is `guardian_findings` / operator health counts, not CRM inventory, billing, or cross-tenant PII.
- Production runner skips all tenants unless `GUARDIAN_AGENCY_ALLOWLIST` is set; digest defaults off. Whether prod allowlist is set is unknown (env not read).
- Prior 2026-12-28 wipe hunt already listed “guardian lead fetch fail → auto-resolve” as a near-miss.

**Not filed as CRITICAL.** Worth a later HIGH fix: fail-closed on event/lead read errors; fetch last events for finding lead IDs too; page past `max_rows`.

## Near-misses not filed

1. Guardian auto-resolve cluster above.
2. Scoring API server path uses the browser singleton (broken recalc, not wipe).
3. UC `persistUcAgent` update forces `role: "agent"` on imported profiles — privilege downgrade only if a promoted user is later re-synced; no live sample.
4. Realvia `REALVIA_DEFAULT_AGENCY_ID` mis-route remains env-dependent.
5. Morning-brief replies select `leads.full_name` (column is `name`) — empty replies, not a send to the wrong tenant.

## Evidence

Re-read on `38ac3ee9`: `validate.ts`, `resolveAgency.ts`, `webhooks/realvia/route.ts`, `processQueue.ts`, `types.ts`, `/api/import/route.ts`, `uc/persist.ts`, `uc/import-handler.ts`, `realsoft/auth.ts`, `ai-scoring-store.ts`, `scoring/recalculate/route.ts`, morning-brief cron/assemble/gather/settings, `scheduled-outreach/route.ts`, `outreach-automation-2.0.ts`, `sendAiOutreachEmail`, ghostwriter send/generate, `resolve-profile-for-auth.ts`, Control Tower load/snapshots, `guardian/runner.ts` + `rules.ts` + `config.ts`. Open PRs listed; skip set unchanged. No code change.
