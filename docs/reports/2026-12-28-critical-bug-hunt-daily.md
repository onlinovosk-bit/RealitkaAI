# Critical bug hunt 2026-12-28 — daily

Head: `origin/main` @ `38ac3ee9` (includes #999 funnel/privacy). Report-only. No fix PR.

## Verdict

**NONE.** No new CRITICAL beyond tracked open PRs.

## Delta since 2026-12-27

Only merge on `main`: #999 marketing CTA → `/register`, privacy copy, pricing calculator sync with CRM tiers. No CRM API / billing / wipe surface change.

## Surfaces checked this run

| Surface | Result | Notes |
|---------|--------|-------|
| Billing / credits / lifecycle siblings | NONE | Remaining unpaid/replay/paused/stamp paths still open PRs (#998–#933 cluster) |
| IDOR / wipe / truncation | NONE | Matching/recs/import/gmail wipe classes still open or fixed on main |
| Auth / Control Tower / gateway / cron / webhooks | NONE | See `2026-12-28-critical-bug-hunt-auth-idor-billing.md` |
| Portal / grant / redeem / invite / unsub | NONE | Reconfirmed vs 2026-12-27 dismissals |
| Realvia delete, CSV/RealSoft, scoring DELETE+INSERT, send paths, linkProfile ilike, Control Tower spend, guardian auto-resolve | NONE (CRITICAL) | See `2026-12-28-critical-bug-hunt-seven-surfaces.md`. Guardian event/batch auto-resolve is HIGH only (findings, allowlist-gated). |

## MEMORIES cleanup

All tracked CRITICAL PRs still **OPEN** (`gh pr view`). No merge/reject cleanup. No rejected entries older than 30 days to delete. No new bug entry.

## Tracked open CRITICAL PRs (awaiting review)

#998 #997 #996 #995 #994 #993 #992 #991 #990 #989 #988 #987 #986 #985 #984 #983 #981 #969 #967 #966 #965 #960 #953 #946 #945 #942 #934 #933 #930 #924 #923 #911 #902 #859 #881 #843
