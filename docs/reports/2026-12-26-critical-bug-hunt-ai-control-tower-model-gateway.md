# Critical bug hunt 2026-12-26 — AI Control Tower + model-gateway + CRM AI billing

Head: `origin/main` @ `dc65b19e`. Report-only. No fix PR.

Prior audit 2026-12-20 cleared governor fail-closed, snapshots `requirePlatformAdmin`, RLS, subscription reactions display-only, CRM does not call `complete()`. Standing HIGH only: unordered `.limit(2000)` false LIVE €0 (ops display).

## Verdict

**NONE.** No new CRITICAL path that grants unpaid capacity, bypasses a live spend governor, writes cross-tenant usage, or races credit spend for AI.

## Re-checked this turn (still clear)

| Area | Evidence |
|---|---|
| `complete()` callers | CRM imports only `@revolis/model-gateway/{config,usage,subscription-capacity}`. Live `createModelGateway().complete()` is scripts + package tests. `packages/mcp-onlinovo` `complete()` is an experiment helper, not the gateway. |
| Governor | `usageReadable === false` → `ledger_unavailable` BLOCK. Unknown price BLOCK. xAI/gemini/deepseek BLOCK. Tests: `packages/model-gateway` 26/26. |
| Snapshot write | `POST /api/ai-control-tower/snapshots` calls `requirePlatformAdmin` before service_role. `FOUNDER_EMAILS` can view the page; form is `canWriteSnapshots={isPlatformAdmin}`. Tests: snapshots route + verification  + `subscription-write`. |
| RLS | `ai_quota_*` / `ai_usage_entries` / `ai_pool_alert_firings`: deny policies + `REVOKE` from anon/authenticated. `profiles_guard_platform_admin` still blocks self-escalation. |
| Subscription reactions | `reactionForUsedPercent` is recommendation text only. No gateway or CRM spend gate reads it. |
| Credit spend RPC | `spend_credits` locks `agencies` `FOR UPDATE`; `credit_ledger.idempotency_key` is UNIQUE. EXECUTE revoked from anon/authenticated (`20261001160500`). |
| Cross-tenant usage | Control Tower reads audit/usage with service_role on a platform-admin page. Snapshot metric writes `SYSTEM_USAGE_AGENCY_ID`. `callOpenAI` attributes tokens from server-resolved `agency_id` / `lead.agency_id`, not a client-supplied agency field. |

## Standing HIGH (unchanged, not CRITICAL)

`apps/crm/src/lib/ai-control-tower/load.ts`: `readAudit` / `readStoredUsage` `.limit(2000)`, `readSnapshots` `.limit(500)`, `readFired` `.limit(200)` with no `ORDER BY` or period window. Trigger: audit/usage tables grow past the cap while the Vercel JSONL ledger is empty. Impact: ops dashboard can show LIVE €0 or stale subscription cards. No Stripe, credits, or entitlement write.

## Dismissed near-misses (high bar)

1. **JSONL `complete()` TOCTOU / `actualCostEur ?? 0` / missing usage → €0 ledger.** Real if `complete()` ran multi-instance. CRM and workers still do not call it. Latent until wiring.
2. **CRM `callOpenAI` / Claude bypass the EUR governor.** Known landmine. Production CRM spend is not gated by Control Tower. Not a new unpaid-capacity grant.
3. **`CREDITS_ENFORCEMENT` default `off`.** Founder decision D6. `spendForAction` returns `allowed: true, charged: false`. Documented; not a regression.
4. **`spendForAction` fail-open on RPC error or missing `agency_id`.** Intentional product rule in `spend-for-action.ts`. Only matters after enforcement is on.
5. **`POST /api/ai/listing-content/stream`.** Session required; no `checkAiRateLimit`, no `spendForAction`, no audit. UI does not call it (`docs/reports/2026-09-29-llm-callsite-pii-audit.md`). Authenticated vendor-cost leak, not Control Tower capacity and not cross-tenant. Below CRITICAL while credits enforcement is off and the route is unused by UI.
6. **`POST /api/ai/call/transcribe`.** Session + MIME/size checks; Whisper with no rate limit. Same class as (5): authenticated cost, not unpaid plan capacity.
7. **Most CRM AI routes never call `spendForAction`.** Only listing-content, listing-from-photos, property-launch-pack. With enforcement off this is the current product, not a bypass of a live gate.
8. **Idempotent `spend_credits` skip still allows the AI action.** Retry/concurrency of the same logical listing can generate twice for one charge if enforcement is on. Not unbounded unpaid capacity.
9. **Unordered LIMIT truncation.** Standing HIGH ops display (above).
10. **Claude `accountRef` alias case.** Wrong alias → extra/UNAVAILABLE card. Operator display only.

## Evidence run this turn

- `origin/main` = `dc65b19e1293cd243798a3e5ad29de2132503c81`
- Hunt files match `origin/main` (working tree diff empty for Control Tower / gateway / spend-for-action / listing stream)
- `packages/model-gateway`: `npm test` → 26/26 pass
- CRM vitest: snapshots route, `subscription-write`, `ai-control-tower-subscription.verification`, `spend-for-action` → 4 files, 17/17 pass
