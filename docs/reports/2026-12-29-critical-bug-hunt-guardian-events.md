# Critical bug hunt 2026-12-29 — guardian / auto-resolve / event processing

Head: `143ae2b2` (`cursor/critical-bug-detection-automation-468a`, same guardian/control-tower sources as `origin/main` after `#932`). Report-only. No fix PR.

## Verdict

**NONE.** No HIGH-confidence CRITICAL on these surfaces. Known HIGH guardian findings stay HIGH: they mutate `guardian_findings.resolved_at` only. Partial unique index `guardian_open_unique` (`WHERE resolved_at IS NULL`) allows a later correct run to insert a new open row. No lead/property/billing DELETE or unpaid grant.

## Caller chain (auto-resolve)

1. `GET /api/cron/guardian-run` — `CRON_SECRET`, `createAdminClient()` (service role).
2. `filterAgenciesForGuardianRun` — production with unset/empty `GUARDIAN_AGENCY_ALLOWLIST` runs **zero** agencies.
3. `runGuardianForAgency` in `apps/crm/src/lib/guardian/runner.ts`:
   - leads: `.eq("agency_id").limit(500)` — batch fetch **throws** on error.
   - `fetchLastEventByLead`: `lead_events` for those ids, `order created_at desc`, **no `.limit()` / no page loop**. On `error || !data` returns empty map.
   - insert findings for rules that fire.
   - open findings: `.eq("agency_id").is("resolved_at", null)` — no page loop.
   - auto-resolve: `UPDATE guardian_findings SET resolved_at` by finding `id` when lead missing/inactive, or `evaluateRuleForLead` is false.
4. Digest (`guardian-digest`) reads open findings and may email counts; it does not mutate leads.

Writes on this path: `guardian_findings` insert/resolve, `routine_notifications` insert. No `leads` / `properties` / billing UPDATE.

## Known HIGH — not elevated

| Finding | Concrete trigger | Why not CRITICAL |
|---|---|---|
| Event-error auto-resolve | `lead_events` select fails → empty map → STALE/NO_PHONE evaluate false (`if (!lastEventAt) return false`) → open STALE/NO_PHONE rows get `resolved_at` | Findings table only. Next successful run can re-insert. |
| max_rows truncation | Same select, PostgREST `max_rows=1000` (`apps/crm/supabase/config.toml`). Agency with >1000 events among the 500 scanned leads: newest 1000 kept; quieter leads lose `lastEvent` → STALE/NO_PHONE false-clear. Run still writes heartbeat. | Silent incomplete **alert** compute, not inventory wipe. Stored `lead_events` unchanged. |
| batch-500 lastEvent miss | Agency >500 leads. Open finding whose `lead_id` is not in the 500-page: lead re-fetched by id, but `lastEventByLead` was filled only for the batch → `null` → STALE/NO_PHONE auto-resolve. | Same findings-only impact. |
| Ignored lead fetch error | Off-batch path: `maybeSingle()` error ignored; `!leadRow` treated as missing → auto-resolve. | Transient DB error clears findings, not CRM rows. |

Production allowlist state was not read (env). If unset, the runner never enters tenant loops.

## Other surfaces

- **Guardian tenant writes:** lead scan and finding load pin `agency_id`. Off-batch lead lookup is `.eq("id")` without `agency_id` (service role read). Resolve UPDATE is by finding id from the agency-scoped open list. No cross-tenant lead/property write.
- **Open-summary / digest / heartbeat / operator gather:** read or count findings; digest `digest_sent_at` update is by ids from that agency. Truncation undercounts badges/digest, does not wipe inventory.
- **`lead_events` writers:** `POST /api/ai/lead-events` and contact-attempt pin agency after lead lookup. HubSpot webhook logs only.
- **`POST /api/ai/process-lead`:** Enterprise gate + agency match, then upserts derived `lead_scores` / DNA / risk. Event fetch error → `[]` can persist a derived score; not a lead-row wipe.
- **BRI cron:** refuses to write when `public.events` probe fails or count is 0. `compute_bri_score` aggregates in SQL (no PostgREST page).
- **Realvia `processDeletePayload`:** lookup and status update pin `agency_id` + `source_id`. Soft status change, not hard delete.
- **Follow-up sweep / seller-rescue / triage:** drafts, tasks, or `ai_*` fields; incomplete reads skip work or add rows. Sweep lead UPDATE is by PK `id`.
- **AI Control Tower capacity:** `POST /api/ai-control-tower/snapshots` requires `requirePlatformAdmin` (`is_platform_admin`). Writes `ai_quota_pools` / `ai_quota_snapshots` via service role. RLS deny + revoke for anon/authenticated. `reactionForUsedPercent` is display-only; `decidePreflight` uses EUR ledger and fail-closes on unreadable usage. Snapshots do not grant CRM entitlements or write tenant CRM tables. `CREDITS_ENFORCEMENT` default off is documented product policy, not a new unpaid-grant path.

## Skip

Billing and wipe PRs already tracked (998–983, 969, 967, 966–933, 946, 945, 997, 991, 989–986, 924, 843, 930, …) were not re-opened.
