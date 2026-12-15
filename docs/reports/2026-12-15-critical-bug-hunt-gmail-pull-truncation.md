# Critical bug hunt 2026-12-15 — gmail-pull list truncation + scoped recheck

Head base: `origin/main` @ `dc65b19e`. Fix branch: `cursor/fix-gmail-pull-list-truncation`.

## Verdict

**gmail-pull 150-cap is CRITICAL and was still present** on `dc65b19e`.

Recommended (and shipped in this branch) single fix: fail-closed multi-page Gmail list.

## CRITICAL — fixed here

### Gmail inbound pull stopped after 150 newest messages and reported success

- **Files:** `apps/crm/src/lib/inbound/gmail-pull.ts` (`PAGE_SIZE=50`, `MAX_PAGES=3`, `listLabeledIds` ~260–273; `markPulled` on `ok: true` in `runGmailInboundPullAll`).
- **Trigger:** Agency has Gmail inbound connected; Revolis label + `newer_than` window (default 3d, max 14d) contain **>150** messages. Cron (GitHub `*/10` when secrets set; Vercel Hobby daily `20 8 * * *`) runs pull.
- **Impact:** Only the newest 150 IDs are considered. Messages 151+ are never posted to `/api/acquire/email`, never marked seen, and stay invisible to later runs while newer mail keeps filling the head. When they age out of `newer_than`, they are **permanently lost**. Pull still returns `ok: true` and `markPulled` clears `last_error`.
- **Why critical:** Silent permanent loss of inbound portal inquiries (revenue / CRM data), with a green success path. Distinct from #911/#902 (token/ciphertext races).
- **Fix:** Paginate up to `GMAIL_LIST_MAX_PAGES=40` (2000 IDs). If `nextPageToken` remains, throw `gmail_list_truncated` → `ok: false` (no false `markPulled`). Unit + verification coverage added.

## CRITICAL — still present, no PR (not fixed this run)

### Dead-lead campaign multi-agency draft insert (noted 2026-12-01)

- **File:** `apps/crm/src/app/api/ai/dead-lead-campaign/route.ts` POST ~68–127.
- **Trigger:** Dual-membership user (RLS via `profile_agencies_for_auth`) POSTs sibling-tenant dead lead IDs; session select returns them; service-role `insertAgentDraft` writes activities under the lead’s `agency_id`.
- **Impact:** Cross-tenant activity pollution on sibling timelines. Approve path still gates send on `lead.agency_id === approver.agencyId`, so send requires a broker in the victim agency (or matching primary).
- **Why critical vs not:** Cross-tenant write via service role is security-class; slightly below gmail-pull for this run because send still needs human approve in the lead’s agency. **Next fix candidate after this PR.**

## Explicitly not re-reported (open PRs)

#988 #987 #986 #985 #984 #983 #981 #969 #967 #966 #965 #960 #953 #946 #945 #942 #934 #933 #930 #924 #923 #911 #902 #843 #859 #881. AI Control Tower unordered LIMIT already judged not critical.

## Cleared / near-misses this pass

| Area | Result |
|------|--------|
| Billing webhook ACK on failed pricing fulfill | Fail-closed 500 still present (good) |
| Classic checkout agency stamp / v2 grant catch-up | Still #985 / #988 |
| `bri-recompute` + `/api/events` BRI side door | `sameAgency` present on main |
| `sofia` alias | Still #981 (no sameAgency) |
| Properties collection PUT/DELETE | `sameAgency` present |
| CSV `/api/import` agency email scope | Present on main |
| AI Control Tower snapshot write | `requirePlatformAdmin` |
| `agents/cleaner` | HMAC + session client + wrong `lead_score` column — latent, not live wipe |
| Scheduled outreach global lead list | Opt-in flag off by default; latent if enabled |
| Autopilot / embeddings index | Session RLS writes; dual-membership integrity only — below bar |
| Starter-pack redeem | Claim-then-grant idempotent |

## Evidence

- Code read on `dc65b19e` before fix; constants `PAGE_SIZE`/`MAX_PAGES=3` confirmed.
- After fix: `npx vitest run src/lib/inbound/__tests__/gmail-pull.test.ts tests/verification/gmail-pull-boundaries.verification.test.ts` (see CI / local log in PR).

## Ranked recommendation

1. **gmail-pull list truncation** — this PR.
2. Dead-lead sameAgency filter before service-role draft insert — next.
3. Continue merging already-open billing/import PRs above.
