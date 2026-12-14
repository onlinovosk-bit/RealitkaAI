# AI Control Tower — unordered LIMIT truncation (re-verify)

**Date:** 2026-12-14  
**Head:** `origin/main` @ `dc65b19e`  
**Branch:** `cursor/critical-bug-hunt-ai-control-tower-limit-2026-12-14`  
**Prior:** 2026-12-05 report-only HIGH (`docs/reports/2026-12-05-critical-bug-hunt-ai-control-tower-subscription.md` on `cursor/critical-bug-hunt-ai-control-tower-2026-12-05`); 2026-12-13 hunt near-miss note (still report-only).  
**Scope:** Control Tower / external subscription capacity load path under `apps/crm` + `packages/model-gateway`.  
**Fix in this run:** none (investigation only).

## Verdict

**Not CRITICAL** under the hunt bar (data loss / wipe, wrong billing / unpaid access, significant end-user CRM breakage).

**Still a real HIGH ops defect (report-only):** silent unordered `LIMIT` truncation on founder Control Tower reads. Same code as 2026-12-05; still unfixed on `main`.

| Criterion | Result |
|---|---|
| Data loss / wipe | **No** — load path is read-only; no DELETE/UPDATE of tenant CRM rows |
| Wrong billing / unpaid access | **No** — Stripe / credits / `account_tier` / entitlements do not call `loadControlTower` |
| Silent truncation → significant user-facing breakage | **No for agencies** — UI is founder / platform-admin only (`/ai-control-tower`) |
| Ops meter / subscription % lies | **Yes** — can show live €0 / stale UNAVAILABLE while spend continues |

## Exact locations (current `main`)

| # | File | Lines | Query | ORDER BY / window |
|---|---|---|---|---|
| 1 | `apps/crm/src/lib/ai-control-tower/load.ts` | 45–48 | `ai_action_audit` `.limit(2000)` | none |
| 2 | `apps/crm/src/lib/ai-control-tower/load.ts` | 100–105 | `ai_quota_snapshots` `.limit(500)` | none |
| 3 | `apps/crm/src/lib/ai-control-tower/load.ts` | 116–120 | `ai_pool_alert_firings` `.limit(200)` + `period_key` | none (secondary) |
| 4 | `apps/crm/src/lib/ai-control-tower/load.ts` | 131–134 | `ai_usage_entries` `.limit(2000)` | none |

Amplifier (not a second LIMIT bug, but makes truncation look “live”):

| File | Lines | Behavior |
|---|---|---|
| `packages/model-gateway/src/usage.ts` | 606–624 | `sourcesComplete && periodSamples.length === 0` → confidence `"live"`, source „v období žiadna spotreba“, figure `0` |
| `packages/model-gateway/src/usage.ts` | 648–657 | threshold alerts computed from understated `consumedEur` |
| `packages/model-gateway/src/usage.ts` | 661 | `snapshots.find(provider)` — first hit on truncated page |
| `packages/model-gateway/src/subscription-capacity.ts` | 430–458, 527–559 | `newestSnapshot` / cards only see returned page |

Call site: `apps/crm/src/app/(dashboard)/ai-control-tower/page.tsx` ≈L35 → `loadControlTower()`.

Write path cleared for this class: `subscription-write.ts` inserts/upserts; does not read with LIMIT. `POST /api/ai-control-tower/snapshots` still gated by `requirePlatformAdmin`.

## Concrete trigger scenario

**Not per-agency page size.** Reads use service role over **global** tables (all agencies / all platform AI calls).

1. Operator with founder metrics or platform admin opens **`GET /ai-control-tower`**.
2. On Vercel, gateway JSONL ledger is typically empty (`readLedger` → `empty`), so EUR cards depend on `ai_action_audit` (+ optional `ai_usage_entries`).
3. When **`ai_action_audit` has >2000 rows** (common once AI audit inserts accumulate across agencies — outreach sends, drafts, cost telemetry, etc.), PostgREST returns an arbitrary first page without `ORDER BY` / month filter.
4. `buildControlTowerView` keeps only current UTC-month samples → often **zero in-period rows** → UI shows **Živé / 0 €** and suppresses 50/70/85/95 pool alerts while paid provider spend continues.
5. Separately, when **`ai_quota_snapshots` exceeds 500** rows (3 canonical pools × frequent manual captures + extras + retained history), newest `used_percent` / `remaining_percent` for Claude/Grok cards can be omitted → stale % or UNAVAILABLE.

**Agency-size intuition:** one busy agency (or many small ones) can drive global `ai_action_audit` past 2000; snapshot history past 500 is operator frequency, not tenant size. Prod note from 2026-11-16: `ai_quota_*` migration was not applied on PROD then — if still unapplied, snapshot truncation is latent until capacity tables exist; audit truncation applies whenever `ai_action_audit` is populated.

## Severity assessment

**Not CRITICAL.**

Reasons:

- No wipe path, no entitlement/Stripe mutation from these selects.
- CRM product surface for paying agencies does not render this dashboard.
- Live model-gateway `complete()` / governor spend checks use the gateway ledger path; CRM Control Tower page does not call `createModelGateway().complete()` (prior hunts). Truncation blinds the **meter**, it does not unlock unpaid tenant access or delete CRM data.

Residual risk if founder treats the tower as the sole spend/subscription gate: continued burn of shared OpenAI/Anthropic budget or external Claude/Grok quota without UI CRITICAL reaction — operational, not customer-billing CRITICAL.

## Minimal fix obvious?

**Yes** (single PR, no schema required):

1. `readAudit` / `readStoredUsage`: filter `created_at` / `occurred_at` to UTC month (or rolling window), `.order(..., { ascending: false })`, then `.limit(...)`; if `data.length === limit`, treat source as incomplete/`unavailable` (do not paint live €0).
2. `readSnapshots`: `.order("captured_at", { ascending: false })` (or `updated_at`), prefer latest-per-`pool_id` (distinct on pool or in-memory after ordered fetch), raise limit or paginate.
3. `readFired`: order by `created_at` or drop LIMIT if period cardinality is tiny; or select only needed keys.
4. Verification: extend `apps/crm/tests/verification/ai-control-tower-subscription.verification.test.ts` to assert ordered/windowed queries in `load.ts`.

No founder GO in this run → **no code fix shipped**.

## Key code quotes

```45:48:apps/crm/src/lib/ai-control-tower/load.ts
  const { data, error } = await supabase
    .from("ai_action_audit")
    .select("id, created_at, cost_eur, model, meta")
    .limit(2000);
```

```100:105:apps/crm/src/lib/ai-control-tower/load.ts
  const { data, error } = await supabase
    .from("ai_quota_snapshots")
    .select(
      "pool_id, provider, source, limit_eur, consumed_eur, reset_at, updated_at, model_count, note, account_ref, quota_window, used_percent, remaining_percent, captured_at, reset_timezone",
    )
    .limit(500);
```

```131:134:apps/crm/src/lib/ai-control-tower/load.ts
  const { data, error } = await supabase
    .from("ai_usage_entries")
    .select("id, dedup_key, provider, model, project_id, agent_id, cost_eur, occurred_at, source, pool_id")
    .limit(2000);
```

```606:624:packages/model-gateway/src/usage.ts
  const sourcesComplete =
    (input.ledgerState === "ok" || input.ledgerState === "empty") &&
    (input.auditState === "ok" || input.auditState === "empty");
  // ...
  const spendConfidence: CardConfidence = !sourcesComplete
    ? "unavailable"
    : periodSamples.length === 0
      ? "live"
      : consumptionConfidence(periodSamples, now.getTime());
  const spendSource = !sourcesComplete
    ? "ledger alebo ai_action_audit sa nepodarilo prečítať — súčet poolu by bol neúplný"
    : periodSamples.length === 0
      ? "prečítaný ledger a ai_action_audit, v období žiadna spotreba"
      : [...new Set(periodSamples.map((sample) => sample.source))].join("+");
```

## Method (this turn)

- Re-read `load.ts`, `usage.ts`, `subscription-capacity.ts`, snapshot route/write, page, verification test, migrations.
- Confirmed no other Control Tower callers of `loadControlTower` besides the dashboard page.
- Confirmed LIMIT sites unchanged since #957 (`b981d704`); Dec 5 findings still apply on `dc65b19e`.
- Cross-checked automation memory: 2026-12-05 CRITICAL-labeled items were HIGH ops meters; 2026-12-13 explicitly kept this as report-only near-miss.

## Next (needs founder GO)

Ship the minimal `load.ts` order+window (+ unavailable-on-full-page) fix in one PR with verification assertions. Merge/LIVE only on explicit GO.
