# Critical bug hunt 2026-12-23 — IDOR / data-wipe / auth bypass

Head: `origin/main` @ `dc65b19e`. Report-only. No fix in this commit.

Scope: CRITICAL only — cross-tenant IDOR writes, data wipe/corruption, auth bypass on mutating APIs. Hunt surfaces: mutating `/api/**` without `sameAgency` / `agency_id` pin (especially service_role), server actions taking client `agencyId`/`leadId`, import/export/bulk, public CRM writes, AI Control Tower / model-gateway / agents billing, capture/inbound/webhook tenant overwrite.

Skip list from the hunt brief was re-checked only where the code still had to be confirmed as unchanged. Open tracked PRs remain the source of truth for those items.

## Verdict

**NONE.** No new high-confidence CRITICAL bug on this HEAD.

Scan: 146 mutating `route.ts` handlers under `apps/crm/src/app/api`; 41 of those construct a service-role or admin client. Server actions with `"use server"`: `licensing.ts`, `l99-licensing.ts`, buyer-onboarding, register, login, universal-import store.

## Already tracked — not re-filed

| Item | Why still skipped |
|---|---|
| Sofia alias `#981` | `POST /api/leads/[id]/sofia` still has no `sameAgency`; `getAssistantAnswer` still service-role loads by bare id. Code unchanged. |
| Buyer-onboarding financing `#991` | Duplicate UPDATE still forces `financing: "Hotovosť"` when mortgage is unchecked; lookup is agency-scoped, UPDATE is `.eq("id", leadId)` only. |
| Universal-import `#986` / `#987` | Run still pages pending `import_rows` once; duplicate path still writes `mappedContactToLeadInsert` payload (`phone`/`location`/`budget`/`note`) without omit-empty. |
| Matching / recommendations wipe `#843` / `#924` / `#930` | Recalc paths still DELETE-then-INSERT; empty-inventory guards still present. |
| Licensing server actions `#942` | `upgradeTeamLicense` / `assignActiveForceSlot` still take client `agencyId` and write with service_role after `requireRole(["founder","owner"])` only. |
| Acquire dedup global PK `#881` | `acquire_dedup_keys` lookup is still `.eq("key", key)` without `agency_id`. |

Merged gates still present on this HEAD: `leads/[id]`, `properties/[id]`, `tasks`, BRI recompute, semantic search, CSV `/api/import`, buyer-intents class routes that already pin session agency.

## Near-misses checked — why not CRITICAL

1. **`POST /api/ai/autopilot/run`** — no `sameAgency`, client `leadId`. `executeAction` inserts `tasks.source` and `notifications.lead_id` / `agent_id`. Baseline `tasks` has no `source`; `notifications` is `user_id`/`type`/`content`. Writes do not land. Confidence: high.

2. **`POST /api/l99/bri`** — no `sameAgency`. `computeEnterpriseBri` selects `leads.profile_id`, which is not a leads column (`assigned_profile_id` is). `bri_history.profile_id` is NOT NULL, insert fails closed. Confidence: high.

3. **`POST /api/embeddings/index`** — session client, no `sameAgency`. Dual-membership RLS can rewrite embedding only. Not a CRM field wipe. Confidence: high.

4. **`POST /api/call-script` / playbook GET** — dual-membership read of lead/activities. No service_role write of victim CRM fields. Confidence: high.

5. **`POST /api/ai/dead-lead-campaign`** — RLS selects requested ids; service_role inserts drafts. Sibling draft pollution is possible under dual-membership; approve path pins `lead.agency_id === approver.agencyId`. Confidence: high.

6. **`POST /api/scoring/recalculate`** — `writeScoringRecommendations` uses `resolveTenantSupabase()` with no scoped client (browser singleton). Empty `lead_id in ()` does not wipe the table. Confidence: high.

7. **`POST/PATCH /api/recommendations` and `/bulk`** — store helpers call `resolveTenantSupabase()` without the request client. Server singleton has no session; writes fail closed. `[id]` PATCH still has `sameAgency`. Confidence: high.

8. **`GET /api/agents/cleaner`** — HMAC `revolisGuard`, then cookie client `leads.delete().lt("lead_score", 20)`. `leads` has `score`, not `lead_score`. Delete errors; no wipe. Confidence: high.

9. **`POST /api/outreach/preview|send|approve` and draft approve** — preview loads lead via `getLead` (session-agency filter). Approve pins `approver.agencyId`. Confidence: high.

10. **`PATCH /api/profiles/[id]`** — role/active writes use admin client by id after `getProfileById` agency check. Self-service fields go through RLS. Confidence: high.

11. **`POST /api/price-trail`** — admin RPC writes the caller `profile_id` trail only. Confidence: high.

12. **Public capture** — `/api/valuation/submit`, `/api/leads/inbound`, `/api/concierge/callback`, demo capture write new rows into a resolved tenant (slug/token/secret). They insert; they do not update an existing foreign lead by bare id. Valuation consent failure deletes the just-inserted lead by id. Confidence: high.

13. **`POST /api/acquire/email`** — shared secret; Worker supplies `mailbox.agencyId`. Owner backfill pins `agency_id`. Dedup global key remains `#881`. Confidence: high.

14. **`POST /api/webhooks/realvia`** — IP + identifikator/secret. Unresolved identifier pair can fall back to `REALVIA_DEFAULT_AGENCY_ID` (documented single-tenant default). Process queue fails closed when `agency_id` is missing. Not a confirmed live multi-tenant overwrite on this HEAD. Confidence: medium (env-dependent).

15. **UC `/api/uc/import` and `/api/realsoft/import`** — credentials resolve agency; listing lookup is `agency_id + source_id`. Insert id `uc:{objectId}` is global, so a second tenant collides on PK instead of overwriting the first. Confidence: high.

16. **`POST /api/onboarding/session`** — public service_role upsert by capability `session_id`. Overwrites onboarding form state, not CRM leads/properties. Confidence: high.

17. **AI Control Tower `POST /api/ai-control-tower/snapshots`** — `requirePlatformAdmin` before service_role quota snapshot write. Platform-wide by design, not tenant CRM. Confidence: high.

18. **`licensing.ts` `#942`** — still open; not re-filed.

19. **`recordContactAttempt`** — agency mismatch check is skipped when `lead.agency_id` is null. Insert uses caller agency. Not a confirmed cross-tenant overwrite of a tenant-owned lead. Confidence: medium.

20. **`POST /api/import/test-xml`** — import key + session; property insert uses session `agency_id`. Unauthenticated callers never reach a tenant write through the proxy session gate. Confidence: high.

## Surfaces hunted with no CRITICAL write

- Mutating routes: scheduled-events, automation rules, team assign-lead, matching action, playbook confirm-viewing, contact-attempt, ghostwriter send, call analyze persist, activities/moves, hubspot sync, generations PATCH, listing-from-photos, property-launch-pack, portal CSV import, universal-import start/mapping/run/realvia-json, invite, team users, gmail disconnect, billing redeem-code, kataster watch, morning-brief settings, notifications/push subscribe.
- Public/webhook: inbound-lead (bearer secret + profile agency), Google lead-webhook (stage 0 log only), HubSpot webhook (log only), Calendly (demo_bookings), Resend webhook (signed engagement/suppression), unsubscribe HMAC, Realvia import POST (log XML, no persist).
- Agents/cron: all inspected cron/agents mutators check `CRON_SECRET` or `revolisGuard`. `/api/scoring` is 410.
- Server actions: register fail-closed / self-serve signup; `upgradeToL99` disabled.

## Residual risk

Tracked open PRs above remain the live CRITICAL backlog. Realvia default-agency fallback stays an onboarding hazard for a second Realvia tenant. Dual-membership RLS remains a read/near-miss class unless a route also writes with service_role and skips `sameAgency` (Sofia `#981`).

## Evidence commands

- `git rev-parse HEAD` → `dc65b19e1293cd243798a3e5ad29de2132503c81`
- Python walk of `apps/crm/src/app/api/**/route.ts` for POST/PUT/PATCH/DELETE and service_role/admin usage
- Manual read of the routes and stores named above
