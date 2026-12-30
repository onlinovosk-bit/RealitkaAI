# Revolis.AI — STAV NA JEDNEJ STRÁNKE

> **2026-12-27 V1 predajný stav, Fáza 1 (web):** titulka vedie na registráciu, nepredáva kredity, akcia po termíne zmizne, ceny nad 20 maklérov podľa A+. Draft PR, PROD nezmenená. VOP čakajú na foundera. Tabuľka % sa NEMENÍ. Posledná aktualizácia SESSION: **2026-12-27**.

> **2026-12-06 platby kartou + odporúčania:** zlúčené #951, #962, #976, #970 (`ddb6348c`) a po zosúladení s #948 aj #944, #952 (`238c6803`); bez migrácií, CI na main zelené, nasadenie READY. GO foundera „GO platby“ a „GO konflikty“. Tabuľka % sa NEMENÍ. Posledná aktualizácia SESSION: **2026-12-06**.

> **2026-12-05 ikony na titulke + Unslop:** emoji na marketingovej titulke nahradené SVG ikonami, skill Unslop v `.claude/skills/unslop/`, oprava dvojitej bodky. #979, GO merge foundera 5. 12. Tabuľka % sa NEMENÍ. Posledná aktualizácia SESSION: **2026-12-05**.

> **2026-11-30 technické SEO:** marketing `robots.ts` menuje crawlerov a opakuje existujúce disallow; layout a články majú JSON-LD; sitemap test viaže `lastmod` na `published: true` a obsahuje URL hypoték 2027. Draft PR #974 na `main` `745a214c`. Merge/deploy/PROD nerobené. Tabuľka % sa NEMENÍ. Posledná aktualizácia SESSION: **2026-11-30**.

> **2026-11-30 Blog hypotéky 2027:** zmergované do `main` ako #973 (`745a214c`). Tabuľka % sa NEMENÍ.

> **2026-11-30 blog publish drafts:** `crm-pre-realitnych-maklerov-ako-vybrat` a `ai-inzerat-nehnutelnosti` na `published: true` + sitemap. Zmergované do `main` ako #972 (`84260fde`). Tabuľka % sa NEMENÍ.

> **2026-11-30 blog Q3:** článok `/blog/ceny-nehnutelnosti-3-stvrtrok-2026-male-byty` + sitemap `lastmod`. Zmergované do `main` ako #972. Tabuľka % sa NEMENÍ.

> **2026-11-23 Main Green Gate:** zmergované do `main` ako #964 (`8d61d2f9`). Code Contract Guard na `f100d7e3` bol success. Tabuľka % sa NEMENÍ.

> **2026-11-17 ADAF:** read-only preflight (13 sekcií) a rozhodovacia brána Ústavy v2: founder „A" → **BACKLOG**, odomkne ho Stripe krok C a prvá platiaca agentúra. Nič nenasadené, PROD nezmenená. Tabuľka % sa NEMENÍ. Posledná aktualizácia SESSION: **2026-11-17**.

> **2026-11-16 Control Tower ledger:** `schema_migrations` 136 → 138 (`20261116120000`, `20261116140000`). DDL už bolo. Snapshoty 0. Tabuľka % sa NEMENÍ. Posledná aktualizácia SESSION: **2026-11-16**.

> **2026-11-16 External Subscription Capacity:** percentuálne pooly na AI Control Tower (Grok weekly shared, Claude session/weekly). Zmergované do `main` ako `b981d704` (#957). DDL na PROD aplikované founderom; ledger opravený. Tabuľka % sa NEMENÍ. Posledná aktualizácia SESSION: **2026-11-16**.

> **2026-11-16 zlúčenie CRM draftov:** starší `crm-pre-realitnych-maklerov` ide do checklistu; `published: false`. Zmergované do `main` ako `41819133` (#956). Tabuľka % sa NEMENÍ. Posledná aktualizácia SESSION: **2026-11-16**.

> **2026-11-16 SEO audit:** interné odkazy `/blog`, homepage meta+JSON-LD, úvod `/blog`, dva draft články. Zmergované do `main` ako `933e65b1` (#954). Tabuľka % sa NEMENÍ.

> **2026-11-12 rolling Friday deadline:** follow-up na draft PR #950. Homepage countdown/sticky/FAQ bez hardcoded `23. 10.`; `fridayDeadline()` Europe/Bratislava. Merge/deploy/PROD nerobené. Tabuľka % sa NEMENÍ.

> **2026-11-12 SEO homepage + robots + draft blog:** draft PR na `cursor/seo-homepage-robots-blog-1a71`. Title/meta homepage, CRM privacy metadata + `robots.ts`, článok `/blog/crm-pre-realitnych-maklerov` ako `published: false`. Merge/deploy/PROD nerobené. Tabuľka % sa NEMENÍ.

> **2026-11-06 (UPTM Governance v1.1 + self-audit):** dokumenty a draft PR #35 v UPTM repe; v Revolise sa mení iba pamäť a blok SESSION. Tabuľka % sa NEMENÍ a je STARÁ (posledný prepočet 2026-10-05). Vercel prod env metadata ukazujú `STRIPE_PRICE_V3_SEAT_MONTHLY` prítomné, takže „Stripe 0 %“ je s nimi v rozpore. Revidované číslo sa neuvádza bez merania (chýba hodnota `pricingV2.enabled`).

> **2026-10-26 BLOG:** `/blog` + prvý článok v `apps/marketing` na draft PR; PRODUCTION nezmenená. Tabuľka % sa NEMENÍ.

> Aktualizuje sa **po každom uzavretom bloku** (jeden riadok zmeny hore + tabuľka). Čísla sú merané, kde je uvedený dôkaz;
> **celkové % je môj odhad** s uvedenými váhami (môžeš ich zmeniť). Posledná aktualizácia: **2026-10-23** (LEDGER-REPAIR: ledger 81 → 136, 3 migrácie na PROD, tabuľka % nepreratúvaná; pôvodne 2026-10-05 GMAIL-CONNECT: pripojenie Gmailu s šifrovaným tokenom a karta v Integráciách sú v kóde, **neaktivované** — % nezmenené).
> **celkové % je môj odhad** s uvedenými váhami (môžeš ich zmeniť). Posledná aktualizácia: **2026-10-02, 20:45 UTC** (opt-in auto-odpoveď: migrácia na PROD + fail-closed #811; `last_contact_at` sa zapisuje #800; „Čakajú na kontakt" prestalo byť celá kniha #804).
> **celkové % je môj odhad** s uvedenými váhami (môžeš ich zmeniť). Posledná aktualizácia: **2026-10-05, 07:55 UTC** (FAIL-OPEN-SWEEP + TRIAL-GATE-CLOSED variant A: po vypršaní trialu je účet read-only, nie otvorený; hlavička prepočítaná z tabuľky 53 % → 51 %).
> **celkové % je môj odhad** s uvedenými váhami (môžeš ich zmeniť). Posledná aktualizácia: **2026-10-02, 08:30 UTC** (EVENTS-WIRE + CRON-ALIVE, zatiaľ nezmergované).
> **2026-10-09 AGENTIC-WAVES:** Vlna 1 (WP-1…WP-6) zmergovaná do `main` (#836–#841): bez 180 000 € fallbackov, čítač `inbound_mail_outcomes`, send-gate, inventár trás, návrh Strážcu follow-upu (BACKLOG), PROD balíky **neaplikované**. Tabuľka nižšie sa NEMENÍ (nič z toho nie je PROD dôkaz). Plán: `docs/plans/2026-10-09-agentic-waves.md`.

> **2026-10-22 (PROD aktivácia doručiteľnosti):** tabuľka sa neprepočítava, produkt ostáva **≈ 51 %** (odhad; tabuľka STARÁ, posledný prepočet 2026-10-05). Migrácia `email_suppressions` je na PROD, kód nasadený; odchádzajúci outreach e-mail je fail-closed, kým founder nenastaví `UNSUBSCRIBE_TOKEN_SECRET`. Posledná aktualizácia: **2026-10-22**.
>
> **2026-10-16 (víkend, bez prepočtu tabuľky):** vážené **≈ 51 %** ostáva meranie z **2026-10-05**. **ZMERANÉ** `git rev-list --count origin/main --since=2026-10-05` na `9168d583` = **34** commitov. SESSION blok nižšie už má body 1, 2, 3, 4, 5, 9 a 10 odškrtnuté s PR na main (#851, #852, #855, #856, #858, #857, #854). Predaj / platby ostáva **0 %**, lebo live Stripe katalóg je v tomto behu **NEZMERANÉ** (žiaden live kľúč, `scripts/ops/stripe-verify-prices.sh` sa nespúšťal). Tabuľka sa neprepočítava, kým nie je živý nákup.
>
> **2026-10-08 SIGNUP-PROD:** migrácie SIGNUP-ARCH a pricing v2 stĺpce sú **aplikované na PROD** (dôkaz v `docs/architecture/2026-10-06-self-serve-signup.md`). Zavreté 2 nové cesty (zápis billing/trial stĺpcov agentúry z prehliadača; zhoda neoverený e-mail → tenant). Tabuľka nižšie sa NEPREPOČÍTAVA, kým nie je aj živý nákup (váha Predaj/platby 30).
>
> **2026-10-06 SIGNUP-ARCH:** kód + migrácia + TEST dôkaz (guard, bootstrap, hardening) pripravené, **na PROD neaplikované → tabuľka nižšie sa NEMENÍ** (percentá rastú až s PROD dôkazom: živé ceny + webhook → „Predaj/platby"; aplikovaná migrácia → „Tenantová izolácia" a „Schéma + nasadenie"). Pozri `docs/architecture/2026-10-06-self-serve-signup.md`.

## Celkom: ≈ 51 %  (odhad, prepočítané z tabuľky nižšie)

> Hlavička predtým hlásila ≈ 53 %, ale vážený súčet z jej VLASTNEJ tabuľky dáva
> 51 % (0×30 + 80×30 + 67×15 + 70×15 + 70×10 = 5155/100). Číslo, ktoré si nesedí
> so svojím zdrojom, je presne tá chyba, ktorú tento týždeň opravujeme na troch
> miestach — tak som ho prepočítal. Váhy sú odhad; ich zmena je founder rozhodnutie.

**Session 2026-10-02: 11 z 12 plánovaných blokov = 92 %** (počet blokov, nie vážené hodnotou; zostáva 1: Stripe krok C — founder).

| blok | váha | stav | skóre | čo blokuje |
|---|---|---|---|---|
| **Predaj / platby (Stripe)** | 30 | **Blokátor zmeraný 2026-10-20:** vo Vercel Production chýba `STRIPE_PRICE_V3_SEAT_MONTHLY` → checkout vracia **503**. Osem `STRIPE_PRICE_V2_*`, ktoré tam sú, **kód už nečíta** (cenník prešiel na v3). `STRIPE_SECRET_KEY` aj `STRIPE_WEBHOOK_SECRET` v produkcii **sú**. PROD: 7 agentúr, **0 so `stripe_subscription_id`** (jediné `active` je ručné `manual_plan`). Kód zelený: 69/69 testov. Rozpis: `docs/reports/2026-10-20-stripe-krok-c-blokator.md` | **0 %** | **founder: vytvoriť v LIVE Stripe `revolis_v3_licence_month` + pridať `STRIPE_PRICE_V3_SEAT_MONTHLY` do Vercelu + redeploy** |
| Príjem e-mailov → lead | 30 | parser ✅ · diagnostika (#743) ✅ · log schránok + trvalá stopa (#774) ✅ **nasadené a funguje** (23 riadkov od 1. 10. 19:41) · `unknown_source` → BACKLOG (dáta nepodporujú) · **Gmail connect** (GMAIL-CONNECT): kód + šifrovaný token + karta Integrácie hotové, **neaktivované** — čaká na Google client, súhlas majiteľa a kľúče | 80 % | nič — čaká na reálne portálové maily |
| AI návrh + odoslanie | 15 | triage ✅ · návrh ✅ · odoslanie ❌ · **opt-in tesní**: migrácia `auto_response_enabled DEFAULT false` aplikovaná na PROD 2026-10-02 (overené `information_schema`, 7 agentúr nedotknutých, rollback v `supabase_migrations`) + fail-closed v kóde (#811, čaká na merge) | 67 % | founder: Resend DNS + reply-to + súhlas referenčného klienta |
| **AI vrstva (BRI, skóre, briefy)** | *(v „Schéma + nasadenie")* | **crony BEŽIA** (meraná stopa v `cron_runs`) · zapisovateľ eventov zapojený (#786) · `events` stále 0 do nasadenia · **`leads.last_contact_at` konečne niekto zapisuje** (#800, bolo 0 z 520 riadkov) · ranný brief už nevydáva počet riadkov za meranie (#804: `pendingContact`/`hotPending` → `number \| null`) | 45 % | merge #786 + nasadenie; prvý reálny kontakt rozbehne stopu |
| Tenantová izolácia | 15 | 28 z 40 ciest zavretých | 70 % | nič naliehavé (zoznam nižšie) |
| Schéma + nasadenie | 10 | schéma ~98 % · nasadenie beží (buildy prechádzajú) · **hypotéza „cron blokuje plán Vercelu" VYVRÁTENÁ meraním** | 70 % | nič — Vercel Pro nie je pre crony potrebné |

## ONLINOVO — Agentic Revenue OS (P08 → P10, mimo Revolis % vyššie)

| časť | stav | dôkaz | čo blokuje ďalší krok |
|---|---|---|---|
| Špecifikácia (P08) + plán (P09) | ✅ | `docs/onlinovo/ONL-AGENTS-P08-*.md`, `P09-*.md` | — |
| 3 agenti (príležitosti, ďalšia akcia, experiment) | ✅ IMPLEMENTED/TESTED, read-only, **iba fixture/unconnected** | mcp-onlinovo 271/271, control-contract 72/72, crm lib/agents 69/69 (po oprave nálezov P11 #1–#6) | živý zdroj dát = UNKNOWN |
| Odoslanie/plánovanie kampane, zápis journey | ⛔ BLOCKED v registri | `onlinovo.campaign.*`, `onlinovo.journey.write` FORBIDDEN, schválenie ich neodomkne | LeadHub API kontrakt = UNKNOWN (čaká odpoveď podpory) |
| Nezávislé overenie | 🟡 P11 #1–#6 našli nálezy (opravené v #812 a #814; #6 bez FAIL nároku, N1–N7 opravené; limity prijaté founderom 2026-10-07, P11 #7 sa nespúšťa) · N8 (UNPAID_RECOVERY a opted_out) čaká na rozhodnutie foundera | `memory/decisions.md` 2026-10-05 | nový overovací agent; **stav nie je VERIFIED** |

*Stav: #807 a #812 zmergované (nie mnou); opravy nálezov P11 #4 sú v #814 (draft). Nič nenasadené. `packages/mcp-onlinovo` nemá CI job (`.github/**` je denylist → rozhodne founder).*

<!-- SESSION:START -->
## Session: postup v % (zdroj pre `.claude/hooks/session-progress.sh`)
Cieľ: A5 – kontrakt a právne podklady
> % = podiel hotových míľnikov (rovnaká váha, nie odhad práce). Míľnik sa odškrtne iba s dôkazom z toho istého turnu.
- [x] Návrh pravidiel a scenáre D1–D6 v [dátovom kontrakte](architecture/action-queue-data-contract.md)
- [x] Návrh zdrojov v [mape 1c](architecture/master-data-sourcing-map.md) a zosúladenie so Seller Trust
- [x] [13 otázok pre právnika](legal/zadanie-pravnik-zakaz-telefonovania-2026.md) a [podklady na rozhodnutie](reports/2026-12-30-action-queue-a5.md)
<!-- SESSION:END -->

## Predchádzajúca session: V1 predajný stav
- [x] Fáza 0: čistý základ a baseline
- [x] Fáza 1a: web a stránky o ochrane údajov (kód a testy, nezlúčené)
- [ ] Fáza 1b: schválené VOP
- [ ] Fáza 2: platby
- [ ] Fáza 3: onboarding
- [ ] Fáza 4: bezpečnosť a stabilita
- [ ] Fáza 5: hlavný tok produktu
- [ ] Fáza 6: release a živý nákup

## Hotové 2026-10-07 — s dôkazom (REALVIA-SEC-01)
- **Realviine prihlasovacie údaje už nekončia v logoch ani v DB.** `collectRequestHeaders` redagovala
  `authorization` a `*secret*`, ale **nie `identifikator`/`identifikator2`** — a tie sú primárna produkčná
  autentifikácia Realvie. Tá istá mapa šla do logu pri každom doručení aj do `realvia_webhook_logs.headers_json`.
  Diera bola pritom **zamknutá testom**, ktorý výpis credentialu priamo prikazoval (`toBe('id1')`).
- **Diagnostika nie je verejná.** `?dump=headers` bol bez autentifikácie (vypisoval Vercel metadáta nasadenia);
  teraz za `CRON_SECRET`, rovnako ako `diag=config`. Verejný health check bez parametra zostáva zámerne.
- **Heartbeat vidí aj spracovanie, nie len prítok.** Dovtedy merel iba to, či webhooky prichádzajú. Doplnené
  pending/failed front, posledný beh workera a properties za 24 h + signály `realvia_queue_failed_jobs`
  a `realvia_worker_stale_2h` (oba len keď tenant Realviu naozaj používa).
- **Dôkaz:** 3205 testov prešlo (8 zlyhaní = nemenná množina RLS/integračných testov vyžadujúcich lokálnu
  Supabase, CI ich nespúšťa), typecheck 49 proti baseline 54 (žiadna pridaná chyba), lint exit 0.
- **Bez vplyvu na tabuľku nižšie** — Realvia prítok nie je ani jeden z piatich vážených blokov, takže % sa nemení.

## Čo potrebujem od teba (zoradené podľa dopadu)
1. **Stripe krok C** — v LIVE Stripe vytvoriť cenu `revolis_v3_licence_month` (tiered graduated, `tax_behavior=exclusive`) podľa `scripts/ops/stripe-v2/revolis-stripe-v2-catalog.json`, pridať jej `price_…` do Vercel Production ako **`STRIPE_PRICE_V3_SEAT_MONTHLY`** a spraviť redeploy. Potom poslať výstup `GET /api/billing/checkout-config` (len booleany a názvy premenných) — čakám `pricingV2.checkoutAvailable: true`. *(+30 bodov, jediný krok, ktorý odblokuje platiaceho klienta)*
2. ~~Merge #774~~ ✅ hotovo (`3dc3119`) a **nasadené v produkcii** (overené: deployment READY, 23 riadkov v `inbound_mail_outcomes`, nové `to_agency_mailbox` v logoch, 0× `mail_outcome_write_failed`).
3. **Vercel**: Pro **netreba kvôli cronom** — tie bežia, dokázané dvoma riadkami v `cron_runs`
   (`recompute-bri` 03:36:49, `morning-brief` 06:30:30, obe 2026-10-02, každý vo svojom okne s posunom 30–57 min).
   Denný limit nasadení riešený **bez platenia**: meranie 100 posledných nasadení ukázalo **88 preview vs 12 produkčných**,
   25 vetiev, jeden agentný workstream sám 30 — teda ~88 % stropu míňali agentné preview buildy, na ktorých
   `Playwright smoke` aj tak končil ako `skipped`. `ignoreCommand` ich odteraz na `claude/*` preskakuje
   (produkcia a `main` nikdy). Ak po tomto strop ešte padne, Pro je oprávnené a bude to vidieť na dátach.
   **Neoverené:** či Vercel Hobby licenčne pokrýva komerčný projekt — ak nie, Pro treba bez ohľadu na buildy.
4. **Resend DNS** (doména `revolis.ai`) + **reply-to** + súhlas Smolka s odosielaním. *(+5 bodov)*

## Hotové 2026-10-02 (docs-only, bez vplyvu na %)
- **RAU Leverage track (L01–L05):** päť read-only promptov v `docs/rau/leverage/` (znalosti foundera → páka → produkt → majetok), sprievodca, položka v Strategic Backlogu
  (predaj promptov ako produktu) a testy. **Nič nenasadené, nič nepredávame, užitočnosť NEMERANÁ** — overená je len štruktúra a ochranné pravidlá (49 testov, mutácie 76/76, dva slepé behy, nezávislý review).
  Podľa Ústavy v2 je to REJECT (skóre ≈ 2/12); GO prišlo pred kontrolou → **čaká na tvoje potvrdenie** (PR #803). Krok C ostáva #1.

## Hotové dnes (2026-10-01) — s dôkazom
- **Príjem:** `to_agency_mailbox` vs `to_unmatched` v logu, deterministický Gmail pull; tabuľka `inbound_mail_outcomes` v PROD (RLS on, 0 politík). Kód čaká na merge (#774).
- **Bezpečnosť (PROD):** únik `activities` zatvorený na všetkých cestách (tabuľka + pohľad × anon + authenticated; overené ako 4 agentúry);
  8/8 pohľadov `security_invoker`, 8/9 politík bez `agency_id IS NULL`, 11 `SECURITY DEFINER` funkcií uzavretých. `anon` čítal 240 rozhodnutí agentov — zatvorené.
- **`activities` agency kľúč (PROD):** nový stĺpec `agency_id` + trigger (doplní agentúru zo session, writery v aplikácii sa nemenia), politiky `activities_agency_select/insert`, zrušená `activities_insert_agency`. Dôkaz: suchý beh v rollbacku (8/8) + reálny stav ako 4 agentúry (3/0/3/0).
- **CI:** duplicitná verzia migrácie (moja chyba) a nekompatibilná migrácia s čistou DB opravené; #774 zmergovaný so zeleným CI.

## Hotové 2026-10-02 — s dôkazom
- **Crony bežia.** Moja predchádzajúca diagnóza („route nikto nedosiahol s platným `CRON_SECRET`") bola **vyvrátená
  meraním**: `cron_runs` má dva riadky, každý job vo svojom okne. Hypotéza o pláne Vercelu ako blokéri padá.
- **Prečo je AI vrstva napriek tomu prázdna:** `public.events` = 0 → BRI zámerne nepočíta (EVENTS-REVIVE-01, správne).
  A `events` bola prázdna preto, že `logEventClient()` nemal ani jedného volajúceho a jediný prehliadačový POST na
  `/api/events` posielal iný tvar, než route čítala — `as` pretypovanie namiesto validácie, chyba do `console.error`,
  odpoveď `ok: true`. Opravené v #786 (zod validácia, 400 bez zápisu, 500 pri zlyhaní, `lead_viewed` zapojené).
- **Druhý blokér nájdený:** `morning-brief` beží, ale `morning_brief_settings` má 0 riadkov — brief si nikto nevytvoril.
  Je to konfigurácia, nie chyba kódu.

## Otvorené, ale NIE naliehavé (v poradí)
- 12 funkcií volaných session/cronom (REVOKE bez testu by mohol rozbiť beh) · 193 riadkov `activities` má `agency_id = NULL` (187 historických bez vlastníka + 6 lead-viazaných) — viditeľné len service role, nemažú sa.
- Retencia 90 dní pre `inbound_mail_outcomes` — mazací cron nebeží.
- `lead_demands`, `demand_property_matches` sú v PROD od 2026-10-02 (overené), prázdne: extrakcia aj matching sú vypnuté flagmi.
- UI `/activities` po zúžení RLS som neotvoril.
- GDPR: posúdiť, či únik cez `anon` bol incident (rozhodnutie foundera).

## Pravidlá práce (aby si sa nemusel „uklikať")
- **Jeden uzavretý blok na jedno GO**, dôkaz priložený. Žiadne priebežné otázky ani správy k notifikáciám.
- Pred návrhom RLS/PROD zmeny najprv zmapovať **všetky** cesty (tabuľka, pohľady, funkcie × `anon`/`authenticated`) a predložiť jeden balík.
- Prioritu určuje Prime Directive: čo nezvyšuje šancu na platiaceho klienta, ide za predajom.

## Dáta z príjmu (prvé dáta po nasadení #774, 23 e-mailov, 14 domén)
- 22× `not_a_lead`, 1× `lead_created` (testovací mail z `revolis.ai`, zdroj Nehnuteľnosti.sk).
- `unknown_source` tvoria firemné/newsletterové domény (`backoffice.sk` 6×, `slovensko.sk` 3×, `kros.sk`, `tchibo.sk`, `lidlplus.sk`…), **žiadny portál**. Do `SOURCE_RULES` sa nič nepridáva; UNKNOWN-SOURCE-KEEP zostáva BACKLOG.
- Poznatok: do príjmu tečie celá pošta schránky agentúry, nielen portálové dopyty (GDPR minimalizácia — riešiť na zdroji preposielania).
