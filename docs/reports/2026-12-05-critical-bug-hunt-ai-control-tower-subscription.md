# Critical bug hunt: AI Control Tower + subscription capacity (#955/#957)

**Date:** 2026-12-05  
**Head:** `origin/main` @ `e3807d69`  
**Branch:** `cursor/critical-bug-hunt-ai-control-tower-2026-12-05`  
**Scope:** `apps/crm/src/app/api/ai-control-tower/`, `apps/crm/src/lib/ai-control-tower/`, `apps/crm/src/components/ai-control-tower/`, `packages/model-gateway/src/{subscription-capacity,usage,gateway,governor}.ts`, related `ai_quota*` migrations.  
**Verdict:** **2 HIGH candidates** (silent unordered LIMIT truncation). Auth/write gates cleared. No fix in this hunt.

## Method

- Read snapshot write path (`requirePlatformAdmin` → `validateManualSnapshot` → service-role upsert/insert).
- Read Control Tower load path (ledger JSONL, `ai_action_audit`, `ai_usage_entries`, `ai_quota_snapshots`) and `buildControlTowerView` / `buildSubscriptionCapacityView`.
- Checked RLS deny + revoke on `ai_quota_*`, FOUNDER_EMAILS read vs platform-admin write asymmetry (by design).
- Skipped already-tracked gateway JSONL serverless landmine (#949 class) and CRM-not-calling-`complete()` notes from prior hunts.

## Cleared (not reported)

| Area | Result |
|---|---|
| Non-admin subscription write | `POST /api/ai-control-tower/snapshots` calls `requirePlatformAdmin` before service role; FOUNDER_EMAILS alone cannot write; vitest covers 401/403. |
| RLS client write | `ai_quota_pools` / `ai_quota_snapshots` deny-all + revoke anon/authenticated. |
| Cross-tenant overwrite via Control Tower | Platform-admin / service-role by design; no tenant-scoped write of another agency’s CRM rows. |
| `normalizeAccountRef` grok→shared | Intentional shared pool (covered by model-gateway tests). |
| Governor / gateway race on `complete()` | TOCTOU exists in library code; CRM does not call `createModelGateway().complete()` — not a live Control Tower trigger. |

## Candidates (max 3)

### 1. HIGH — Unordered `ai_action_audit` / `ai_usage_entries` LIMIT → false LIVE €0 shared pool

| | |
|---|---|
| **Trigger** | Production `/ai-control-tower` load when `ai_action_audit` (service-role, **all** agencies) has **>2000** rows, and/or `ai_usage_entries` >2000. Vercel has no durable gateway JSONL (`readLedger` → `empty`), so audit/stored usage are the only EUR sources. Postgres returns an arbitrary (often oldest) page without `ORDER BY`. Current UTC month filter then yields **zero** in-period samples. |
| **Evidence** | `apps/crm/src/lib/ai-control-tower/load.ts` `readAudit` `.limit(2000)` with no order/date window (≈L45–48); `readStoredUsage` `.limit(2000)` (≈L131–134). Amplifier: `packages/model-gateway/src/usage.ts` `buildControlTowerView` treats `sourcesComplete && periodSamples.length === 0` as **live €0** with source text „v období žiadna spotreba“ (≈L610–624), not `unavailable`. Threshold alerts in the same view are computed from that understated consumption. |
| **Impact** | Silent truncation of cost telemetry → Control Tower shows **Živé / 0 €** and suppresses 50/70/85/95 pool alerts while paid OpenAI/Anthropic spend continues. Operational blindness on the shared monthly governor pool (data not wiped in DB; meter lies). |
| **Confidence** | **high** (code path + serverless empty ledger is the documented Control Tower topology). |

### 2. HIGH — Unordered `ai_quota_snapshots` LIMIT 500 → stale / UNAVAILABLE subscription %

| | |
|---|---|
| **Trigger** | `ai_quota_snapshots` grows past **500** rows (3 canonical pools × frequent manual snapshots, extras, or retained history). `readSnapshots` returns an unordered subset. Newest `used_percent` / `remaining_percent` for `grok_bot:shared:weekly`, `claude:shared:weekly`, `claude:shared:session` can be omitted. |
| **Evidence** | `apps/crm/src/lib/ai-control-tower/load.ts` `readSnapshots` `.limit(500)` with no `.order("captured_at", { ascending: false })` (≈L100–105). `buildSubscriptionCapacityView` / `newestSnapshot` only see the returned page (`packages/model-gateway/src/subscription-capacity.ts` ≈L430–458, L527–559). EUR provider cards also use `input.snapshots.find(provider)` (first hit, `usage.ts` ≈L661) on the same truncated set. |
| **Impact** | Silent truncation of subscription capacity history → cards show stale low %, wrong forecast/reaction, or UNAVAILABLE while newer paid Claude/Grok quota readings exist in DB. Operators miss CRITICAL (≥95 %) guidance and keep burning external subscription capacity. |
| **Confidence** | **high** for the defect; **medium–high** for near-term hit rate (depends on snapshot volume; same LIMIT class as #924-style silent truncation). |

## Explicitly not a third HIGH

- Library `complete()` preflight TOCTOU / JSONL non-durability on serverless: real if gateway is wired live, already tracked as landmine; out of CRM Control Tower request path today.
- Advisory-only reactions (no remote kill of Grok/Claude): by product design in #957, not a correctness bug.

## Next

Founder GO to fix (single PR recommended): in `load.ts`, window + `order desc` before LIMIT for audit/usage/snapshots (or keyset pagination); optionally treat truncated reads as `unavailable` instead of live zero when `limit` is hit. Verification test: assert ordered/windowed queries in `tests/verification/ai-control-tower-subscription.verification.test.ts`.
