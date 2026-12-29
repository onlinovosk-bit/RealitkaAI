# Balík `agency-isolation-close-d` — „RLS balík D“, na predloženie, NIČ neaplikované

**Stav:** návrh v PR. Migrácia: `apps/crm/supabase/migrations/20261229060000_rls_balik_d_close.sql` (replay v CI a lokálne ju overuje).
Do PROD ju aplikuje founder osobne po nasadení kódu; merge PR ju do PROD nedostane (migrácie sa v tomto repe aplikujú ručne, nie cez CI).
Stav PROD je **UNVERIFIED** (tento PR nemal prístup do PROD). Migrácia je guardovaná na existenciu objektov a idempotentná.

## Prečo existuje
Balík D (`docs/ops/prod-packages/secdef-callers-close/apply.sql`) sa podľa `memory/session-summary.md` (2026-10-14, verify-after 23/23) aplikoval do PROD ručne, ale nikdy nebol migráciou v repe.
Čistý replay (CI, lokálna DB, každé nové prostredie) preto nechával tieto funkcie spustiteľné cez `anon` (verejný kľúč), aj cez `authenticated` a `PUBLIC`.
Všetci volajúci v kóde už idú cez service role (od #846), takže REVOKE nič nerozbije. Táto migrácia stav z PROD **zapisuje do repa** a pridáva to, čo balík D nemal: kontrolu vlastníctva.

## Čo mení
| # | Zmena | Dôvod |
|---|---|---|
| 1 | `assert_lead_in_profile_agency(p_lead_id, p_profile_id)` (SECURITY DEFINER, len service_role): lead musí mať `agency_id` rovnaké ako `profiles.agency_id` profilu, inak chyba `42501` | `compute_bri_score_v2` a `compute_bri_score` robili upsert do `lead_scores` bez kontroly; cez verejný kľúč (alebo chybu v route) sa dalo prepísať cudzie skóre a vlastníka riadku |
| 2 | Obe funkcie na začiatku volajú túto kontrolu. Živá definícia sa **patchuje** (`pg_get_functiondef` + jeden riadok), nepíše sa odznova; keď sa miesto vloženia nenájde, migrácia spadne celá | PROD telo sa môže líšiť od repa (rovnaký postup ako `20261020050000_bri_onconflict_lead_id.sql`) |
| 3 | `REVOKE EXECUTE … FROM PUBLIC, anon, authenticated`, `GRANT … TO service_role` na: `compute_bri_score_v2`, `compute_bri_score`, `add_price_point`, `record_brief_click`, `record_brief_open`, `expire_arbitrage_matches`, `rotate_bri_snapshots` | funkcie volá len server |
| 4 | Fixný `search_path = public, pg_temp` tam, kde chýba | SECURITY DEFINER bez `search_path` je vektor podvrhnutia schémy |
| 5 | Na konci migrácie dôkaz v tej istej transakcii: ak čokoľvek ostalo otvorené pre anon/authenticated/public, migrácia spadne | nikdy polovičný stav |

`add_price_point` je len REVOKE/GRANT (kontrola vlastníctva patrí route). Zaradenie: migrácia z PR #1001 (`20261228090000_agency_isolation_close.sql`) vracia `authenticated` EXECUTE na `add_price_point` a `compute_bri_score`;
táto migrácia beží po nej a stav z balíka D obnoví (overené replayom: po #1001 `authenticated = true`, po tejto migrácii `false`).

## Zmena kódu (rovnaký PR)
- `/api/morning-brief/track/open` a `/click` zapisujú len pri platnom HMAC podpise (`t=…`, `lib/morning-brief/track-token.ts`, tajomstvo `UNSUBSCRIBE_TOKEN_SECRET` s vlastným prefixom správy); klik navyše len keď lead patrí do agentúry profilu, ktorému brief patrí. Pixel vždy vráti GIF a klik vždy presmeruje.
- Odkazy v rannom briefe (`email-html.ts`) sa podpisujú pri odoslaní. E-maily odoslané pred nasadením nenesú token: zápis z nich sa prijíma len pre brief vytvorený pred `LEGACY_UNSIGNED_BRIEFS_BEFORE` (`lib/morning-brief/track.ts`) a stále s kontrolou agentúry.
- Sledovanie používa striktný `createServiceRoleClient()` (bez kľúča nevráti klienta s verejným kľúčom).
- **Kľúč service role:** `createAdminClient()` teraz hľadá `SUPABASE_SERVICE_ROLE_KEY`, inak `SUPABASE_SECRET_KEY` (spoločná funkcia `lib/supabase/service-key.ts`, rovnako ako `createServiceRoleClient()`). Predtým používal len prvý z nich a vo Vercel Production (kde je iba `SUPABASE_SECRET_KEY`) potichu spadol na verejný kľúč — po REVOKE by BRI, pixel, klik a cron-y skončili `permission denied`.
- Volajúci RPC s EXECUTE len pre service_role (`computeBRI`, `recomputeBRI`, `addPricePoint`, cron `bri-snapshot`, `expire_arbitrage_matches`) volajú `createAdminClient({ requireServiceRole: true })`: bez kľúča hneď vyhodia výnimku s jasnou správou. Bežné `createAdminClient()` (desiatky ďalších volajúcich, aj verejné stránky bez try/catch) ostáva s verejným kľúčom ako náhrada, ale vo Vercel Production to ohlási chybou v logu (raz za proces).
- **Podpis odkazov briefu bez `UNSUBSCRIBE_TOKEN_SECRET`:** vo Vercel Production ten nie je. Kľúč podpisu sa vtedy odvodí z kľúča service role (HMAC s pevným štítkom, kľúč sa nikde nezverejní). Podpisuje sa primárnym kľúčom, overuje sa oboma, takže neskoršie nastavenie `UNSUBSCRIBE_TOKEN_SECRET` neznehodnotí odkazy z už odoslaných e-mailov. Rotácia kľúča service role zneplatní len odkazy z posledných dní (sledovanie, nie prístup).

## Čo sa deje v PROD bez `UNSUBSCRIBE_TOKEN_SECRET` (nezávisle od tohto PR)
- Odosielanie outreach e-mailov (`sendApprovedOutreach`) je **fail-closed**: vráti chybu „Chýba UNSUBSCRIBE_TOKEN_SECRET — bez odhlasovacieho odkazu sa neodosiela“ a nič neodošle.
- Ranný brief sa odosiela ďalej; odkaz „Odhlásiť“ v pätičke vtedy vedie na `/settings/notifications` namiesto podpísaného odkazu.
- Podpísané odhlasovacie odkazy sa nedajú ani vyrobiť, ani overiť (`/api/unsubscribe` ich odmietne).
- Odporúčanie: nastaviť `UNSUBSCRIBE_TOKEN_SECRET` (aspoň 32 znakov) — founder vo Vercel, tento PR to nerobí.

## Zmena správania, ktorú treba poznať
Prepočet BRI pre lead, ktorého `agency_id` sa líši od agentúry profilu (napr. lead priradený profilu z inej agentúry cez `assigned_profile_id`), zlyhá s chybou namiesto potichého zápisu.
`verify.sql` riadok `impact` 20 ukáže, koľko takých leadov je v PROD (cron `recompute-bri` by ich po migrácii hlásil ako `failed`).

## Postup (founder) — poradie je povinné
1. **Kód najprv.** Merge PR → Vercel Production `Ready` na tomto commite. Predpoklad (stav k 2026-12-29 podľa founderovej kontroly názvov premenných, hodnoty nikto nečítal): Production má `SUPABASE_SECRET_KEY` a **nemá** `SUPABASE_SERVICE_ROLE_KEY` ani `UNSUBSCRIBE_TOKEN_SECRET`. Kód s týmto stavom počíta (vyššie), takže nič nenastavovať netreba. Overiť po deployi: v logu Production nie je správa `createAdminClient: vo Production chýba …`.
   - **Pozor:** `SUPABASE_SECRET_KEY` musí byť kľúč s rolou service_role (nový `sb_secret_…` z integrácie). Pred REVOKE funguje aj verejný kľúč, takže chybný kľúč by sa prejavil až po migrácii. Dôkaz teda patrí do kroku 6 (zápis `opened_at`/`clicked_at`, cron-y bez `failed`) a pri chybe stačí BLOK B z `rollback.sql`.
   - **Zmena správania mimo tohto PR:** desiatky volajúcich `createAdminClient()` bez REVOKE dnes v Production bežia na verejnom kľúči; po deployi pobežia na service role (RLS sa pri nich neuplatní). Je to zámer pôvodného kódu, ale pozrieť si logy po deployi.
2. `verify.sql` proti PROD (read-only) → ulož výstup „pred“. Riadky `impact` rozhodnú, či zmena niečo odmietne.
3. Ak je PR #1001 tiež na aplikovanie: **najprv jeho migrácia, potom táto** (alebo túto zopakuj — je idempotentná).
4. Aplikovať migráciu v jednej transakcii (`BEGIN; <obsah súboru>; COMMIT;`). `lock_timeout` je 5 s; pri timeoute zopakovať.
5. `verify.sql` znova → všetky riadky `check` majú `ok = true` (40/40); ulož výstup „po“.
6. Smoke: ďalší ranný brief → otvorenie e-mailu a klik na lead sa zapíšu (`morning_briefs.opened_at` / `clicked_at`); cron `bri-snapshot` a `recompute-bri` bez `failed` v `cron_runs`.
7. Zápis do `memory/decisions.md` (kto, kedy, výstupy pred/po).
8. Rollback: `rollback.sql` — BLOK A (iba kontrola vlastníctva) a/alebo BLOK B (vráti EXECUTE; vráti aj bezpečnostnú dieru).

## Dôkaz z lokálnej DB (PG z `supabase start`, replay všetkých migrácií + seed)
- `tests/rls/agency-isolation-close-d-rls.test.ts`: **pred migráciou 18 zlyhaní z 22**, po migrácii 22/22. Celá `tests/rls` po `supabase db reset`: 96/96.
- `verify.sql`: po `rollback.sql` 24 kontrol `false`, po migrácii 40/40 `true`; rovnako 40/40 po balíku D + migrácii (simulácia PROD stavu).
- Opakované spustenie migrácie: bez efektu a bez chyby.
