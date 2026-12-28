# Balík `agency-isolation-close` — na predloženie, NIČ neaplikované

**Stav:** návrh v PR. Migrácia je v `apps/crm/supabase/migrations/20261228090000_agency_isolation_close.sql` (replay v CI/lokálne ju overuje).
Do PROD ju aplikuje founder osobne po review; merge PR ju do PROD nedostane (migrácie sa v tomto repe aplikujú ručne, nie cez CI).
Stav PROD je **UNVERIFIED** (tento PR nemal prístup do PROD). Migrácia je guardovaná na existenciu objektov a idempotentná, takže tam, kde balíky
B a C (`agency-null-policies-close`, `rls-rest-close`, aplikované ručne 2026-10-13) už niečo zavreli, je daný krok bez efektu.

## Čo zatvára
| # | Nález | Zmena |
|---|---|---|
| 1 | `activities_tenant_select/_write`: vetva `leads.agency_id IS NULL` | politiky bez vetvy (v repe je `leads.agency_id` NOT NULL, takže išlo o latentnú obranu do hĺbky) |
| 2 | `buyer_events_agency`: vetva `lead_id IS NULL` — udalosť po zmazaní leadu (FK `SET NULL`) bola čitateľná a zapisovateľná každým tenantom | politika cez lead alebo cez zámer kupujúceho (intent → lead → agentúra) |
| 3 | `competitor_monitoring`, `competitor_activity_logs` (ALL), `demand_signals`, `strategic_alerts`: politiky pre rolu `public` (aj `anon`) s vetvou `profile_id IS NULL` | rola `authenticated`, vlastník `profile_id` = môj profil; riadok bez vlastníka vidí len service role |
| 4 | pohľad `ai_action_daily_agency` bez `security_invoker` agregoval náklady všetkých agentúr | `security_invoker = true` |
| 5 | SECURITY DEFINER funkcie spustiteľné cez `anon` (verejný kľúč): `add_price_point`, `compute_bri_score`, `get_supply_demand_gap` | `anon` preč; `authenticated` a `service_role` ostávajú. `detect_broker_weakness`, `increment_api_usage`: aj `authenticated` preč, ostáva `service_role` |

## Čo balík NEROBÍ (ostáva otvorené — poctivo)
- `compute_bri_score_v2`, `record_brief_click/open`, `expire_arbitrage_matches`, `rotate_bri_snapshots`: volá ich anon cesta (webhook, cron, e-mailový pixel).
  REVOKE bez zmeny volajúceho rozbije prevádzku. `compute_bri_score_v2` navyše zapisuje do `lead_scores` bez kontroly vlastníctva `p_lead_id`
  → kým sa volajúci nepresunie na service klienta (samostatný PR + deploy) a nepríde REVOKE, **cudzí lead sa dá cez verejný anon kľúč „znečistiť“ skóre**
  (integrita, nie únik čítaním).
- Tela `add_price_point` a `compute_bri_score` neoverujú, že `p_profile_id` patrí volajúcemu (PROD definícia je neznáma; oprava tela patrí do PR, ktorý ju uvidí).
- `search_path` SECURITY DEFINER funkcií (hijack) a `profile_agencies_for_auth` (nikdy nerevokovať).
- `portal_listings`, `listing_price_history`: riadky s `profile_id IS NULL` sú verejné trhové dáta z portálov (nie dáta agentúry); ponechané, rozhodnutie foundera.
- `competition_radar` (`SELECT true` pre `authenticated`) a `developer_api_key_requests` (verejný INSERT) sú zámerné trhové/verejné toky.
- 187 historických riadkov `activities` bez agentúry sa nemažú ani nepriraďujú (vlastník neznámy).
- Grants: migrácia ich nemení. Čistý replay nedáva `authenticated` SELECT na týchto tabuľkách (PROD áno), takže testy bežali naprázdno; parita je v `supabase/seed.sql` (len `db reset`).

## Zmena správania, ktorú treba poznať
Riadky bez vlastníka v `competitor_monitoring`, `demand_signals`, `strategic_alerts` a `buyer_events` bez leadu aj zámeru prestanú byť viditeľné používateľom
(service role ich vidí ďalej, nič sa nemaže). `/api/strategic-alerts` pri prázdnom výsledku vracia ukážkové (seed) upozornenia — to je jeho existujúce správanie.
`verify.sql` riadky 20–24 ukážu, koľko takých riadkov v PROD je.

## Postup (founder)
1. `verify.sql` proti PROD (read-only) → ulož výstup „pred“. Riadky `impact` rozhodnú, či zmena niečo skryje.
2. Aplikovať migráciu v jednej transakcii (`BEGIN; <obsah súboru>; COMMIT;` cez SQL editor / `execute_sql`). `lock_timeout` je 5 s; pri timeoute zopakovať.
3. `verify.sql` znova → všetky riadky `check` majú `ok = true`; ulož výstup „po“.
4. Ručne: dashboard feed a `/activities`, `/api/strategic-alerts`, Nastavenia → export (aby sa overilo, že čítanie vlastných dát funguje).
5. Zápis do `memory/decisions.md` (kto, kedy, výstupy pred/po).
6. Rollback: `rollback.sql` (vráti aj diery; len pri rozbitej prevádzke).

## Dôkaz z lokálnej DB (PG z `supabase start`, replay všetkých migrácií + seed)
- RLS testy `tests/rls/agency-isolation-close-rls.test.ts`: **pred migráciou 5 zlyhaní** (tenant A vidí osirotenú udalosť, riadky bez vlastníka v troch tabuľkách; `anon` volá funkcie),
  **po migrácii všetko zelené**. Celá sada `tests/rls`: 81/81.
- `verify.sql`: po `rollback.sql` zlyhá 7 z 10 kontrol, po migrácii 10/10 `true`.
