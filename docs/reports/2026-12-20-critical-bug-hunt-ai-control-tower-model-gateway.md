# Critical bug hunt — AI Control Tower (#955/#957) + model-gateway (#947)

**Date:** 2026-12-20 (UTC)  
**Head audited:** `origin/main` @ `dc65b19e`  
**Scope:** CRITICAL correctness only — auth/permission bypass, data loss, billing/credit theft, cross-tenant access, silent truncation that loses writes, races that lose writes.  
**Mode:** report-only (no fix PR).

## Verdict

**No new CRITICAL findings** in AI Control Tower or `@revolis/model-gateway` on this head.

Standing ops issues (unordered `.limit` reads) remain **HIGH / display-only** — same class as 2026-12-05 and 2026-12-14 hunts; they do not gate tenant AI, Stripe, or credits.

## What was checked (primary evidence this turn)

### Model gateway (`packages/model-gateway`)

| Surface | Result |
|---|---|
| `governor.ts` `decidePreflight` | Fail-closed on `usageReadable === false` (`ledger_unavailable`). Blocks xAI / gemini / deepseek / unknown price / task+daily+monthly+project budgets. DEFER only for non-urgent under urgent reserve. |
| `gateway.ts` `complete()` | Preflight before HTTP; Anthropic fallback re-preflights; auth errors do not fall through. |
| Callers of `createModelGateway` / `complete()` | **CRM does not import or call `complete()`**. Only `scripts/model-gateway/*` and package tests. Production CRM AI remains `apps/crm/src/lib/ai/openai.ts` `callOpenAI` (outside EUR governor). |
| Bus wiring | `packages/bus-core` has its own `cost-governor.ts` / `execution-cap.ts`; no import of model-gateway `complete()`. |
| Ledger | In-process append queue; cross-process TOCTOU (read spend → call → append) and append-after-HTTP under-count remain real **if** multi-instance `complete()` is wired — not raised CRITICAL while CRM-unwired (same as 2026-11-12 / 2026-11-28). |
| `actualCostEur(...) ?? 0` + missing `usage` → 0 tokens | Would under-count spend after a successful HTTP call; latent until production wiring. |
| JSONL on serverless | Still a landmine for any future `#949`-style CRM wiring (empty per-instance spend → allow). Not on main as CRM path. |
| Tests this turn | `npm run model-gateway:test` → **26/26 PASS**. |

### AI Control Tower (CRM)

| Surface | Result |
|---|---|
| Page gate | `canViewFounderMetrics` (FOUNDER_EMAILS **or** `is_platform_admin`). Read-only by design for founders. |
| Write API | `POST /api/ai-control-tower/snapshots` → `requirePlatformAdmin()` **before** rate limit / body / service-role write. FOUNDER_EMAILS alone → 403. |
| Write helper | `writeManualSubscriptionSnapshot` only used from that route; validates via `validateManualSnapshot` (no secrets, percent 0–100, IANA TZ, pool id canonicalization). |
| Platform-admin escalation | `profiles_guard_platform_admin` trigger rejects non-`service_role` flips of `is_platform_admin`. |
| RLS | Migrations `20261116120000` / `20261116140000`: RLS on, deny-all for `authenticated`, revoke anon/authenticated. Service role only. Prod tables exist (ledger repair 2026-11-16). |
| Subscription reactions | WARN/REDUCE/DEFER/CRITICAL are **UI recommendations only** — no gateway call, no tenant credit mutation. |
| Dashboard / form | Form rendered only when `canWriteSnapshots={isPlatformAdmin}`; POST still server-gated. |

### Standing non-CRITICAL (do not re-open as CRITICAL)

1. `load.ts` `readAudit` / `readStoredUsage` `.limit(2000)` **without** `ORDER BY` / period window → possible LIVE €0 / under-count when older rows fill the page and Vercel JSONL ledger is empty.  
2. `readSnapshots` `.limit(500)` unordered → stale/UNAVAILABLE subscription cards while newer rows exist.  
3. `readFired` `.limit(200)` unordered (secondary).  

**Why not CRITICAL:** Control Tower path is ops display (`page.tsx` → `loadControlTower`). It does not authorize Stripe, tenant credits, or `complete()`. False zeros do not unlock paid API spend in CRM.

### Explicitly skipped (already tracked elsewhere)

Sofia agency gate (#981), billing/credits family (#933–#990), recommendations wipe (#843/#924/#930), gmail, import wipe/truncation, acquire dedup, licensing free entitlement, outreach suppression, classic checkout / seat fulfill siblings, etc.

## Near-misses (not CRITICAL this bar)

- `gateway.ts` records `actualCostEur(...) ?? 0` after success — missing usage headers → €0 ledger rows → governor under-count **after** wiring.  
- Per-process JSONL + concurrent `complete()` TOCTOU overspend **after** multi-instance wiring.  
- `persistAiCostTelemetry` meta-fallback (cost only in `meta`) is invisible to `readAudit`’s `cost_eur` column select — ops under-count if that mode is active; query failure on missing column → `unavailable` (fail-soft display).

## Fix direction (only if founder GO — not shipped)

- Order+window Control Tower selects; treat full page as incomplete → `unavailable`, never LIVE €0.  
- Before any CRM `complete()` wiring: durable shared ledger + atomic reserve; reject null pricing / missing usage instead of `?? 0`.

## Delivery

- Report-only commit on hunt branch; no merge; no LIVE; no PROD DDL.  
- `send_slack_message` may be absent from this run’s Cursor Automation Tools schema (prior runs same).
