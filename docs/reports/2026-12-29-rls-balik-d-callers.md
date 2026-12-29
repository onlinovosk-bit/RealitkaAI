# RLS balík D — volajúci na service role, kontrola vlastníctva, REVOKE (PR na review foundera)

**Dátum:** 2026-12-29 · **Vetva:** `cursor/rls-balik-d-callers-4ead` · **Stav:** PR na review, **NEMERGOVAŤ ani neaplikovať v PROD bez GO foundera**. Nič nie je nasadené ani aplikované v PROD.
**Rozhodnutie (Ústava v2):** bezpečnostné zatvorenie existujúcej diery v dátach agentúr — nie nová funkcia. Dôvod: dôvera v oddelenie dát agentúr je podmienka predaja a retencie (Q1); bez uzavretia by tvrdenie o oddelení dát nebolo podložené.
Vzťah k PR #1001: nezávislý PR (vlastná migrácia, vlastný prod balík), pozri nižšie poradie.

## Čo sa zistilo (overené, nie prevzaté z popisu PR #1001)
1. **Volajúci už sú na service role.** `computeBRI` (`lib/bri/engine.ts`), `recomputeBRI` (`lib/events/bri-score.ts`), `addPricePoint`, pixel/klik briefu a oba cron-y (`bri-snapshot`, `arbitrage-scan`) volajú RPC cez `createAdminClient()` od #846 (`ce2be49a`, 2026-10-14). Premisa „webhook/cron/pixel volajú s verejným kľúčom“ platí len pre **databázu z migrácií**, nie pre kód.
2. **Balík D bol v PROD aplikovaný ručne** (`memory/session-summary.md`, „Session 2026-10-14 (GO BALIK-D)“: verify-after 23/23, LIVE-SMOKE 2026-10-16: `record_brief_open` → 204 z `node`), ale **nikdy nebol migráciou v repe**. Čistý replay (CI, lokálna DB, každé nové prostredie) preto nechával všetkých 7 funkcií otvorených pre `anon`, `authenticated` aj `PUBLIC` — lokálne overené (`has_function_privilege` = true). Aktuálny stav PROD je **UNVERIFIED** (zákaz PROD).
3. **Integrita:** `compute_bri_score_v2` aj `compute_bri_score` robia upsert do `lead_scores` podľa `p_lead_id` a prepisujú `profile_id` na `p_profile_id` bez kontroly vlastníctva. Rovnaká trieda chyby už raz vznikla v route (`docs/reports/2026-12-04-critical-bug-bri-recompute-agency-scope.md`); REVOKE zatvára anon, ale nie chybu v budúcej route.
4. **Interakcia s PR #1001:** jeho migrácia robí `GRANT EXECUTE … TO authenticated` na `compute_bri_score` a `add_price_point`. Lokálny replay: po #1001 `authenticated = true`, po tejto migrácii `false`. Preto má táto migrácia neskoršiu časovú značku (`20261229060000` > `20261228090000`) a v PROD sa aplikuje po nej.
5. **Pixel a klik** zapisovali na základe holého UUID bez overenia, že lead patrí do agentúry briefu (cudzí `lead_id_clicked` sa dal podvrhnúť) a bez logovania chyby RPC.

## Čo sa zmenilo
| Vrstva | Zmena |
|---|---|
| DB | `20261229060000_rls_balik_d_close.sql`: `assert_lead_in_profile_agency`, kontrola vložená do `compute_bri_score_v2` a `compute_bri_score` (patch živej definície), REVOKE z `PUBLIC/anon/authenticated` + GRANT `service_role` na 7 funkcií, fixný `search_path`, dôkaz v tej istej transakcii |
| Kód | `lib/morning-brief/track-token.ts` (HMAC podpis), `lib/morning-brief/track.ts` (overenie podpisu + agentúry, striktný service-role klient, logovanie), route `track/open` a `track/click` tenké, `email-html.ts` podpisuje odkazy |
| Balík | `docs/ops/prod-packages/agency-isolation-close-d/` (README, `verify.sql`, `rollback.sql`) |
| Testy | `tests/rls/agency-isolation-close-d-rls.test.ts` (22), `tests/verification/secdef-server-only-callers.verification.test.ts` (8), unit: `track-token` (9), `track` (14), route (8), `email-html-tracking` (2) |

## Dôkazy (spustené v tomto behu, lokálna Supabase)
- RLS test: **pred migráciou 18 z 22 zlyhalo**, po migrácii 22/22 (`/opt/cursor/artifacts/rls-balik-d-RED-pred-migraciou.log`, `…GREEN-po-migracii.log`). Cez PostgREST: anon aj prihlásený tenant A dostanú `42501` na všetkých 7 funkciách; service role s cudzím leadom dostane `42501` a skóre agentúry B ostane nezmenené; vlastné dáta prejdú.
- `supabase db reset` (všetky migrácie + seed) prešiel; `tests/rls` 96/96; `verify.sql` 40/40; simulácia PROD (balík D a potom migrácia) 40/40; opakované spustenie migrácie bez efektu; `rollback.sql` odstráni kontrolu aj granty (24 kontrol `false`).
- Unit/verification: 33 nových testov zelených; mutačná kontrola — po prepnutí cronu `bri-snapshot` na session klienta verification test padne.
- Typecheck ratchet 50 ≤ 54 (žiadna nová chyba), lint čistý, build viď PR.

## Čo tento PR NEZATVÁRA (poctivo)
1. **PROD stav je UNVERIFIED.** `verify.sql` pred aplikáciou ukáže, čo PROD naozaj má.
2. **`createAdminClient()` pri chýbajúcom `SUPABASE_SERVICE_ROLE_KEY` potichu použije verejný kľúč.** Po REVOKE to znamená `permission denied` (viditeľné v logoch), nie otvorenú dieru. Sledovanie používa striktný `createServiceRoleClient()`. Zjednotenie ostatných volajúcich je samostatná zmena (dotýka sa desiatok súborov).
3. **`arbitrage-scan` číta `arbitrage_config` cez `createClient()` bez session** (podľa `secdef-callers-close/mapa-ciest.md` vráti pri RLS 0 riadkov) a vtedy skončí **pred** `expire_arbitrage_matches`. Nemenené (zmena by spustila skenovanie a externé volania); `expire_arbitrage_matches` je pripravená na service role.
4. Telá `record_brief_*` a `add_price_point` ownership neoverujú v DB; kontrola je v route/knižnici. Po REVOKE ich spustí len server.
5. Staré e-maily bez tokenu: zápis sa prijíma len pre brief vytvorený pred `2026-12-31` a s kontrolou agentúry; konštantu odstrániť najneskôr 2027-02-01.
6. Tri jednotkové testy zlyhávajú aj na čistom `main` (stash overený): `outreach-contract` (List-Unsubscribe), `auth-email-tests` (2). RLS fixture `guardian_findings` nie je idempotentná pri druhom behu na tej istej DB (CI resetuje DB, takže tam neprekáža).

## Checklist foundera
**PRED merge**
- [ ] Review migrácie a `docs/ops/prod-packages/agency-isolation-close-d/README.md` (zmena správania: prepočet BRI pre lead mimo agentúry profilu zlyhá s `42501`).
- [ ] CI `Lint, test, build` zelené na aktuálnom heade, rebase na `main`, Vercel Preview `Ready`, `npm run test:smoke`.

**PO merge (poradie)**
1. [ ] Vercel Production `Ready`; potvrdené `SUPABASE_SERVICE_ROLE_KEY` a `UNSUBSCRIBE_TOKEN_SECRET`.
2. [ ] `verify.sql` proti PROD → „pred“.
3. [ ] (ak sa aplikuje aj #1001) najprv jeho migrácia, potom táto.
4. [ ] Aplikovať migráciu; `verify.sql` → 40/40; zápis do `memory/decisions.md`.
5. [ ] Ďalší ranný brief: otvorenie a klik sa zapíšu; cron-y bez `failed`.
