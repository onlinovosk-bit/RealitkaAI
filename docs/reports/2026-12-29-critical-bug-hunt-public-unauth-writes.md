# Critical bug hunt 2026-12-29 — public / weakly-authenticated write paths

Head: `origin/main` @ `143ae2b2` (`#932`). Working tree also contains report-only commit `8e4e3f7c` (guardian hunt). Report-only. No fix PR.

## Verdict

**NONE.** No new HIGH-confidence CRITICAL on the requested classes:

- tenant CRM wipe / data loss
- unauthenticated or weakly authenticated IDOR write into another agency
- cross-tenant PII exposure
- silent truncation that marks a job done while dropping stored rows

Prefer NONE. Known skip-list PRs were not re-opened.

## Scope checked

Priority surfaces in `apps/crm`:

1. `demo/*` — capture-lead, public-capture, estimate, prefill-links, request
2. `sales-funnel/*`
3. `resend-webhook`, `notifications/unsubscribe`, `morning-brief/track/*`, plus signed `/api/unsubscribe`
4. `leads/inbound`
5. `agents/cleaner` and other HMAC / cron-secret destructive or write routes
6. `cron/night-watch`, `arbitrage-scan`, `stealth-recruiter-ingest`, `auto-tune`
7. `embeddings/backfill` (and session `embeddings/index`)
8. `onboarding/role`, `onboarding/session`
9. service-role routes that take client-supplied `agencyId` / `leadId` / `propertyId`

Adjacent public writers also read: `valuation/submit`, `acquire/email`, concierge callback/properties, buyer-onboarding (skip `#991`), `webhooks/inbound-lead`.

## Surface results

### 1. demo/*

| Route | Auth | Write | Result |
|---|---|---|---|
| `POST /api/demo/capture-lead` | `DEMO_CAPTURE_API_KEY`, fail-closed 503 if unset | insert `leads_demo` | Demo table only. Duplicate 23505 returns ok. No tenant `leads` write. |
| `POST /api/demo/public-capture` | public + honeypot + rate limit | forwards to capture-lead with server-side key | Same demo insert. Rate-limit fail-open is spam, not wipe/IDOR. |
| `POST /api/demo/estimate` | public | none | Deterministic price math. No DB. |
| `POST /api/demo/prefill-links` | `DEMO_PREFILL_ADMIN_TOKEN`, fail-closed if unset | insert `demo_prefill_links` | Token compare is not timing-safe; impact is minting a capability URL, not tenant CRM. `/demo/live?sid=` reads one unexpired row by token. |
| `POST /api/demo/request` | public (`proxy` allowlist) | insert `saas_leads`; upsert `client_onboarding_progress` on `(company, contact_email)` | SaaS funnel, not tenant CRM. Knowing company+email can reset that prospect's checklist. Not a cross-tenant CRM write. |

### 2. sales-funnel/*

- `POST /api/sales-funnel/demo-request` is **not** on `PUBLIC_PATHS`. Unauthenticated callers get proxy 401. Handler inserts `saas_leads` and a `tasks` row with `lead_id` null via service role. `tasks_agency` USING requires `lead_id` in tenant leads, so null-lead tasks are not readable by signed-in tenants.
- `POST /api/sales-funnel/update-status` calls `requirePlatformAdmin()` before updating `saas_leads`.

### 3. resend-webhook, unsubscribe, morning-brief track

- `POST /api/resend-webhook`: Standard Webhooks verify; missing `RESEND_WEBHOOK_SECRET` → 503. Open/click looks up lead by tag then writes `events`. Bounce/complaint writes global suppression. Legacy reply path writes a local JSON file, not CRM rows. Unsigned callers cannot write.
- `GET /api/notifications/unsubscribe`: 302 to settings. No mutation.
- `POST /api/unsubscribe`: HMAC token (`UNSUBSCRIBE_TOKEN_SECRET`, min 32). GET only shows a confirm page. Brief disable is `.eq("profile_id", payload.p)` from the signed payload.
- `GET /api/morning-brief/track/open|click`: public, UUID-gated, `record_brief_*` SECURITY DEFINER updates `opened_at` / `clicked_at` / `lead_id_clicked` only. Click redirects to `/leads/:id` (session gate). Unsigned tracking is metric integrity, not PII or wipe. Open PR `#1002` already proposes signed brief links; not elevated here.

### 4. leads/inbound

- Public form. Agency comes only from `resolveInboundAgency(slug, token)` (Smolko env mapping, timing-safe token). Insert pins `agency_id`. Returns `{id, agency_id, source}` of the row just inserted. No client-supplied agency id.

### 5. agents/cleaner and HMAC-only destructive routes

- `GET /api/agents/cleaner`: `revolisGuard` HMAC + 5 min skew. Handler uses cookie `createClient()`, then `leads.delete().lt('lead_score', 20)`.
- Schema: `public.leads` has `score`, not `lead_score`. The only `lead_score` column in migrations is on `"AI AGENT AUTOMAT ONBOARDING no.2.01"`. Delete fails closed on missing column. Cron caller has no user session, so even a future column would still be RLS-scoped / empty for anon.
- Other HMAC agents: `competitor-watch` is a no-op (`not_connected`); `deal-trigger` inserts activities; `social-scout` inserts a lead with cookie client (cron has no session); `/api/demo` HMAC returns `{success:true}`.

### 6. cron night-watch / arbitrage-scan / stealth-recruiter-ingest / auto-tune

- `night-watch`: HMAC, cookie client, read `leads` status/source, alert only. No session → empty/RLS read. No delete.
- `arbitrage-scan`: `CRON_SECRET`. Cookie client reads `arbitrage_config` (no session → typically 0). `expire_arbitrage_matches` is match expiry, not CRM inventory. `#1002` notes the empty-config early return.
- `stealth-recruiter-ingest`: hard 410 before any write. Dead code after return still pins `agency_id` on upsert.
- `auto-tune`: `x-cron-secret`, in-memory weights. No DB.

### 7. embeddings/backfill

- Cron bearer, fail-closed if `CRON_SECRET` unset. Selects `embedding IS NULL` `.limit(batchSize)`, updates **only** `embedding` by row id. Remaining count uses `head: true` exact count. `done` is remaining==0. Incomplete batches stay `done:false`. No row drop. `embeddings/index` is session + RLS, embedding column only.

### 8. onboarding/role and onboarding/session

- `POST /api/onboarding/role`: authenticated, always 403. Self-service role change disabled.
- `GET/POST /api/onboarding/session`: public capability URL. UUID required. GET returns one row if `updated_at` within 30 days. POST upserts by client `session_id`. No list-all. UUID is generated in the browser (`uuidv4`) and kept in localStorage. Knowing a UUID is required to read/overwrite `form_data`. That is capability-URL design, not an enumerable IDOR. Rate limit 30/min. Referrer-Policy no-referrer.

### 9. service_role + client-supplied ids

Checked writers that take `leadId` / `propertyId` / `agencyId`:

- HubSpot sync, BRI recompute, events BRI side-effect, call-analyze persist, lead assistant: `sameAgency` before admin write.
- Outreach preview loads lead through session RLS client. Approve/send uses `approveAndSendInboundDraft`, which requires `lead.agency_id === approver.agencyId`.
- Contact-attempt resolves lead agency on the session client, then compares to profile agency.
- Inventory fallback pins `agency_id` from the session profile.
- Import test-xml requires `IMPORT_TEST_API_KEY` and uses profile agency, not body agency.
- Acquire email trusts Worker `mailbox.agencyId` only behind `ACQUIRE_SHARED_SECRET`. Insert-only; duplicate path backfills owner if still null. Global dedup remains `#881`.
- Valuation submit resolves tenant from enabled slug, inserts into that agency. Consent failure deletes **the just-inserted** lead id.
- Concierge properties/callback: shared secret, agency locked to Smolko.
- Inbound-lead webhook: bearer secret, `profileId` resolved to that profile's `agency_id`.
- Sofia alias still missing `sameAgency` — skip `#981`.
- Buyer-onboarding duplicate update still forces `financing` — skip `#991`.

## Silent truncation / job-done

No new path on these surfaces marks a tenant import/sync job `done` after a truncated page while dropping stored CRM rows.

Dismissed incomplete-compute (not wipe):

- embeddings backfill batching with remaining count
- follow-up sweep / triage / seller-rescue `.limit(...)` — skip work or write drafts/tasks/`ai_*`
- onboarding-dispatch `.limit(50)` — leftover messages stay pending
- realvia process queue `BATCH_SIZE=10` — leftover jobs stay pending
- playbook/heatmap unpaged reads of the SaaS onboarding table — incomplete playbooks, not tenant inventory
- meta lookalike `.limit(500)` on `leads_demo`

Known truncation PRs still on main and skipped: `#986`, `#989`, `#924`.

## Near-misses not filed

1. `createAdminClient()` reads `SUPABASE_SERVICE_ROLE_KEY` only and falls back to the public key. `createServiceRoleClient()` also accepts `SUPABASE_SECRET_KEY`. Production key names were **not** re-read this run. Even if admin callers ran as anon, tenant RLS on `leads`/`properties` fail-closes writes; that is availability, not a confirmed wipe. `#1002` already tracks this.
2. Onboarding session POST accepts client `updated_at` and does not re-check max age on write. Extending a capability session still needs the UUID.
3. `demo/request` upsert can reset SaaS onboarding checklist for a known company+email pair.
4. Morning-brief pixels remain unsigned UUID writes of timestamps.
5. Rate limiter fail-open when service role/RPC fails — spam, not tenant wipe.
6. Dual-membership RLS (`profile_agencies_for_auth`) can still surface sibling-tenant rows on some session reads. Unauthenticated / service-role IDOR on the listed surfaces was not found. Matching dual-membership delete remains the previously dismissed class, with wipe PRs `#843`/`#924`.

## Skip list still on main (not re-reported)

`#998`–`#983`, `#981`, `#969`, `#967`, `#966`–`#945`, `#942`, `#934`–`#923`, `#911`, `#902`, `#881`, `#859`, `#843`, `#991`, `#989`–`#984`, `#997`.

## Evidence

Read the route files and supporting libs named above on `143ae2b2`. Open PR list fetched 2026-12-29. Production env, live RLS grants, and Vercel secret names were not queried.
