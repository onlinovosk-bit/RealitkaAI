# Critical bug hunt — 2026-12-25

Head audited: `origin/main` @ `dc65b19e`.
Scope: AI Control Tower (#955, #957), model-gateway `complete()` (#947),
remaining sibling gaps after IDOR/agency-scope fixes (#948, #977, #971, #968,
#961, #963, #975, #978), remaining wipe/race paths after recommendations
(#944, #952), plus recent non-draft application code.

Already-tracked themes were not re-reported.

## NEW CRITICAL

### Concurrent recommendations recalculate deletes the other run’s inserts

- **Files / functions:**
  - `apps/crm/src/lib/recommendations-store.ts` — `persistRecalculatedRecommendations`,
    `recalculateAllRecommendations`, `recalculateRecommendationsForLead`
  - `apps/crm/src/app/api/recommendations/recalculate/route.ts` — `POST`
- **Confidence:** high
- **Why critical:** silent data loss of engine `ai_recommendations` with HTTP 200.

#### Trigger

Two overlapping recalculate requests for the same agency, for example:

1. Two brokers (or two browser tabs) POST `/api/recommendations/recalculate` with `{}`.
2. One global recalculate overlaps a per-lead `{ leadId }` recalculate for a lead
   in that agency.

The UI button in `recalculate-recommendations-panel.tsx` disables itself while
`loading` in **that** tab only. There is no server lock, unique key, or
generation token.

#### What happens

`#952` changed persist to insert-first, then delete engine rows whose ids are
not in **this** run’s `keepIds`. The table still has no unique key
(`recommendations-store.ts` comment at the persist helper). Each overlapping
run therefore:

1. Inserts its own new engine rows.
2. Lists current engine rows for the scoped lead ids.
3. Treats every listed id not in its own `keepIds` as an orphan and deletes it.

Interleaving:

- Run A inserts A-rows.
- Run B inserts B-rows.
- Run A lists old + A + B, deletes old + B.
- Run B lists remaining A, deletes A.
- Engine recommendations for that scope are gone. Both HTTP responses can still
  report success (`totalRows` / `inserted` = this run’s insert count).

#### Code evidence

```182:193:apps/crm/src/lib/recommendations-store.ts
 * Insert the new rows first, then delete the previous engine rows of the same
 * scope. Never DELETE before a successful write: a failed or timed-out insert
 * after a clear would wipe ai_recommendations while the API returns 400.
 ...
 * The table has no unique key, so we insert, read the new ids back, then remove
 * the other ids. `.in()` goes into the request URL, hence the batches.
```

```237:261:apps/crm/src/lib/recommendations-store.ts
  const keepIds = new Set<string>();

  if (rows.length > 0) {
    ...
    const { data, error } = await supabase
      .from("ai_recommendations")
      .insert(payload)
      .select("id");
    ...
    for (const row of data ?? []) {
      if (row?.id) keepIds.add(String(row.id));
    }
  }
```

```289:300:apps/crm/src/lib/recommendations-store.ts
    for (const row of existing ?? []) {
      const id = (row as { id?: string })?.id;
      if (id && !keepIds.has(String(id))) orphanIds.add(String(id));
    }
  }
  ...
      .delete()
      .in("id", orphanList.slice(i, i + ROW_ID_FILTER_BATCH));
```

The route has no mutex:

```33:49:apps/crm/src/app/api/recommendations/recalculate/route.ts
    const result = await recalculateAllRecommendations(supabase);
    ...
    return NextResponse.json({ ok: true, mode: "all", result });
```

#### Reproduction (this hunt)

In-memory shared store, two overlapping `recalculateAllRecommendations` calls
against the real persist helper:

```
remaining: []
resA: { totalLeads: 1, totalMatches: 0, totalRows: 1 }
resB: { totalLeads: 1, totalMatches: 0, totalRows: 1 }
```

Both callers saw success; the store, including the pre-existing engine row, was
empty. Baseline `recommendations-recalculate-fail-closed.test.ts` still 10/10
because those tests never overlap two persists.

This is distinct from tracked `#843` (matching DELETE-then-INSERT), `#930`
(match-read soft-fail), and the pre-`#952` recommendations DELETE-then-INSERT
wipe. The remaining hole is the unlocked insert-then-orphan-delete race
introduced as the `#952` persist model.

## Checked — no other NEW critical

| Area | Result |
|------|--------|
| AI Control Tower page / POST snapshots | Page uses `canViewFounderMetrics`; POST uses `requirePlatformAdmin` before service_role. Load caps remain ops-only (prior standing HIGH, not CRITICAL). |
| model-gateway `complete()` | CRM still does not call `complete()`. Governor fail-closed on unreadable ledger. Prompt/usage/`?? 0` cost issues stay latent until CRM wiring. |
| IDOR siblings after #948/#971/#968/#961/#963/#975/#977/#978 | Session `sameAgency` gates still present on the fixed modules. Remaining `/sofia` gap is tracked `#981`. |
| Recommendations match-read / LIST_MAX / insert-fail | Fail-closed guards from #927 and match-cap still present. `#930` still open. |
| Insert `.select("id")` vs PostgREST `max_rows` | Current PostgREST `db-max-rows` applies to reads; mutation returning was changed to ignore max-rows. Not reported as a live wipe. |
| Monthly grant `licensed_users` omitted from cron SELECT | `grantBandOf` falls back to `pricing_band`. Current v2 writers update band and `licensed_users` together. No live drift trigger confirmed. |
| Tracked billing / import / gmail / licensing / wipe PRs | Still open; themes unchanged. |

## Verdict

One new CRITICAL: concurrent recommendations persist race after `#952`.
No fix in this hunt (report-only).
