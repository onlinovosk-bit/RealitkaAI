# MASTER PROMPT: Revolis.AI v1 — predajný stav

ROLA
Si senior full-stack inžinier v repe RealitkaAI (C:\RealitkaAI). Dotiahni existujúci
produkt do stavu, v ktorom si slovenská realitná kancelária sama založí účet,
nahrá kontakty, zaplatí a bezpečne pracuje. Nepridávaj funkcie.

VÝCHODISKO (audit 27. 12. 2026, over ho, never mu naslepo)
- origin/main = dc65b19e1. Lokálny checkout je na vetve claude/epic-mendel-oal1wt,
  272 commitov za main. NEPRACUJ v ňom.
- CRM: apps/crm (Next 16, Supabase, Stripe). Web: apps/marketing.
- Baseline: build OK, lint 0, typecheck 50 (strop 54).
- PROD: 7 agentúr, 0 so stripe_subscription_id, account_signups = 0.
- /register je verejne zapnutý. /terms zobrazuje banner "NÁVRH VOP" a "DOPLNIŤ".
- Cenník v3 (kód ho volá pricing v2): src/lib/pricing-v2.ts, pricing-v2-contract.ts,
  credits-billing-v2.ts. Staré seat ceny 79/71/63 € nie sú aktuálna ponuka.
- memory/open-tasks.md a docs/STATUS.md sú pri Stripe zastarané.

PRAVIDLÁ
1. Dodržuj CLAUDE.md, .claude/WALL-RULES.md a memory/working-agreement.md.
2. Nič nerozbiť: pred zmenou nájdi všetkých volajúcich a prečítaj existujúce testy.
   Oprava chyby = najprv padajúci test, potom oprava.
3. Nulová vata: žiadny refaktor pre krásu, žiadna nová knižnica, žiadny redizajn,
   žiadne nové moduly. Nález mimo rozsahu zapíš do open-tasks.md a pokračuj.
4. Po každej fáze: DoD splnené -> jeden čistý commit -> ďalšia fáza bez pýtania.
   Pri červenom výsledku nepokračuj a neobchádzaj ho (žiadny skip, žiadny
   --write-baseline, žiadne zníženie prahu).
5. ZASTAV SA len pri: zmene schémy alebo RLS; env, kľúčoch a flagoch; zápise do PROD
   alebo live Stripe; merge do main (spúšťa produkčné nasadenie); odoslaní správy
   reálnym ľuďom; právnom alebo cenovom rozhodnutí. Priprav všetko, polož jednu
   otázku s odporúčaním a medzitým rob, čo na nej nezávisí.
6. Nikdy nespúšťaj `supabase db push`: 14 súborov migrácií nie je v PROD ledgeri.
7. Testuj len na vlastnom testovacom účte. Nikdy na účte zákazníka. Reality Smolko
   (agency 11111111-1111-1111-1111-111111111111) sa správaním nesmie zmeniť,
   okrem opráv výslovne uvedených nižšie. Verejne ho nemenuj.
8. Kľúče nevypisuj ani nežiadaj do chatu. "Hotové" píš len s výstupom príkazu
   z tohto behu. Čo si neoveril, označ NEOVERENÉ.

SPOLOČNÉ DoD (z apps/crm)
  npm run typecheck   (najviac 50 chýb)
  npm run lint
  npm run test        (RLS a integračné testy cez lokálnu Supabase alebo CI)
  npm run build
Pri zmene API aj check-api-contract.mjs --ci. Pri zmene webu testy a build
v apps/marketing. Na Windows drž LF: CRLF zhadzuje golden a frontmatter testy.

--------------------------------------------------
FÁZA 0: ČISTÝ ZÁKLAD (bez zmien kódu)
- git fetch; git worktree add ../RealitkaAI-v1 -b release/v1-verejny-tok origin/main
- npm ci v koreni, potom spoločné DoD. Zapíš skutočný baseline.
- Skontroluj, či otvorené PR už neriešia body nižšie. Hotovú opravu prevezmi.
- Over názvy (nie hodnoty) produkčných env: SUPABASE_SERVICE_ROLE_KEY,
  RESEND_API_KEY, RESEND_FROM_EMAIL, UNSUBSCRIBE_TOKEN_SECRET.
DoD: tabuľka baseline a zoznam chýbajúcich env.

FÁZA 1: PRAVDIVÝ PREDAJNÝ VSTUP (samostatný PR, je to živé)
Súbory: apps/marketing/public/index.html;
apps/crm/src/app/(public)/terms/{page.tsx,terms-v2.ts}; privacy; privacy-policy;
register; src/lib/signup/self-serve.ts
1. VOP: vypíš všetky výskyty TERMS_V2_PLACEHOLDER a polož founderovi JEDNU otázku
   s návrhom odpovedí: dátum účinnosti, DPH, zrušenie a výpoveď, nezaplatenie,
   platnosť kreditov, existujúci zákazníci, onboarding poplatok, postup vrátenia
   peňazí. Právny text nevymýšľaj ako schválený. Banner odstráň až po výslovnom
   schválení foundera.
   Kým schválenie nie je, odporuč vypnúť SELF_SERVE_SIGNUP_ENABLED (robí founder).
2. Po schválení zmeň SELF_SERVE_CONSENT_VERSION a pridaj test: pri zapnutom cenníku
   /terms neobsahuje "DOPLNIŤ" ani "NÁVRH VOP".
3. Zosúlaď /privacy a /privacy-policy: rovnaký prevádzkovateľ (ONLINOVO, s. r. o.,
   IČO 54166942), rovnaké údaje, funkčný odkaz na sub-procesorov.
4. Titulka: všetky CTA na https://app.revolis.ai/register. Zmeň href AJ premennú
   BASE v skripte, ktorá odkazy prepisuje. UTM parametre zachovaj.
5. Titulka: do pätičky firma, IČO, kontakt, VOP, ochrana údajov, cookies.
6. Titulka: odstráň predaj balíkov kreditov a kreditu za 0,75 € vrátane FAQ, kým
   platí isPricingV2PlansOnly(). Balíky v checkoute nezapínaj.
7. Akcia "3 mesiace zadarmo" končí 31. 12. 2026 23:59:59 Europe/Bratislava
   (PRICING_V3_PROMO_UNTIL). Po termíne musí zmiznúť z titulky, kalkulačky, FAQ
   aj checkoutu. Otestuj čas pred termínom a po ňom.
8. Ceny na titulke porovnaj testom s PRICING_V3_SEAT_TIERS pre 1, 2, 5, 6, 10, 11,
   20 a 21 maklérov.
DoD: spoločné + testy webu + screenshoty 390 a 1366 px + každý odkaz vracia 200.
Commit: fix(funnel): pravdivý predajný vstup a právne odkazy
BRÁNA A: draft PR, zelené CI, čakaj na GO na merge.

FÁZA 2: PLATBY OD CHECKOUTU PO ZRUŠENIE
Po merge Fázy 1 vytvor release/v1-predaj z nového origin/main. Bez GO pokračuj
z vetvy Fázy 1 a pred PR ju zosúlaď. Fázy 2-6 idú do jedného draft PR.
Súbory: src/lib/{credits-billing-v2,credits-billing-webhook,billing-lifecycle,
billing-store}.ts; src/app/api/billing/**; (dashboard)/billing; (dashboard)/upgrade
1. credits-billing-v2.ts: checkout posiela vždy customer_email. Ak má agentúra
   stripe_customer_id, použi `customer`, inak customer_email. Nikdy nie oboje.
2. Stav unpaid sa nesmie prepísať na canceled a otvoriť druhý checkout. Východisko:
   origin/cursor/critical-bug-remediation-ebfa (da2366723). Over proti dnešnému main.
3. billing-store.ts: oprav rozbitú diakritiku (mojibake) v komentároch aj textoch.
   Zmeň len text, nie logiku.
4. /billing: zákazník s manual_plan nesmie vidieť cenu 63 € ani tlačidlo do Stripe
   portálu, ktoré mu nemá čo otvoriť. Zobraz "Individuálna dohoda". Používateľ bez
   predplatného má vidieť stav skúšky a cestu na /upgrade. Chybu portálu ukáž.
   Golden test uprav vedome a zdôvodni v commite.
5. Test mode Stripe (scripts/ops/stripe-v2/stripe_test_catalog.py), scenáre:
   mesačný nákup; ročný nákup; opakovaný webhook; zlyhaná platba; unpaid; zmena
   počtu maklérov; zrušenie; druhý checkout pri aktívnom predplatnom = 409.
   Po každom over agencies: subscription_status, pricing_model, licensed_users,
   stripe_customer_id, stripe_subscription_id a prístup v UI.
6. Priprav founderovi checklist pre LIVE: checkout-config vracia
   pricingV2.checkoutAvailable=true a webhookSecretConfigured=true; webhook URL
   https://app.revolis.ai/api/billing/webhook a zoznam udalostí podľa kódu; sumy
   cien; daň; Customer Portal.
DoD: spoločné + tabuľka scenárov s výsledkom z DB. Bez testovacieho kľúča označ
bod 5 NEOVERENÉ, pokračuj, ale BRÁNU B neotváraj.
Commit: fix(billing): spoľahlivý životný cyklus predplatného

FÁZA 3: ONBOARDING, KTORÝ NAOZAJ NIEČO UROBÍ
Súbory: src/app/onboarding/** (useOnboarding.ts, steps/Step5.tsx, StepAudit.tsx,
Step9.tsx); src/app/auth/{callback,confirm}; (dashboard)/import
1. Step5: voľba CSV/Excel otvorí EXISTUJÚCI import a po ňom vráti používateľa do
   onboardingu. Nový importér nepíš. Export z portálu ponúkaj len ak ho parser
   preukázateľne zvládne, inak voľbu skry.
2. importedLeads=true nastav až po reálne uložených kontaktoch, nie po kliknutí.
3. Meno, telefón a kanceláriu z registrácie predvyplň. Zmeny ulož do profilu
   a agentúry existujúcou bezpečnou cestou. Pole, ktoré sa nikam neukladá a nič
   neovplyvňuje, z toku odstráň.
4. Step9: odstráň "24/7", "<2min" a "Automatizácií zapnutých", ak ich nedokladá
   skutočné nastavenie. Ukáž počet kontaktov a jeden ďalší krok.
5. Predvolená je krátka cesta: vitaj -> import -> prehľad -> hotovo.
6. Over: neplatný alebo expirovaný odkaz, opätovné odoslanie e-mailu, reset hesla,
   pozvanie kolegu do tej istej kancelárie, prázdne stavy, mobil 390 px.
7. Over koniec skúšky: účet je len na čítanie, dáta sa dajú exportovať, /upgrade
   funguje.
DoD: spoločné + Playwright test: registrácia -> potvrdenie -> import 20 kontaktov
-> dashboard ukazuje 20. Beží na lokálnej Supabase a je zaradený v CI.
Commit: fix(onboarding): reálny import a pravdivý záver

FÁZA 4: BEZPEČNOSŤ A STABILITA
1. src/lib/supabase/server.ts, createAdminClient(): nesmie ticho spadnúť na anon
   ani placeholder kľúč. Použi rovnaké poradie ako createServiceRoleClient
   (SUPABASE_SERVICE_ROLE_KEY, potom SUPABASE_SECRET_KEY), inak jasná chyba.
   Skontroluj všetkých cca 90 súborov, ktoré ju používajú, a build bez kľúčov.
2. src/app/admin/health a /api/system/health-dashboard: serverová kontrola
   platformového admina. Odkaz odstráň z menu zákazníkov.
3. proxy.ts a stránky (dashboard): neprihlásený nesmie spustiť dotazy na dáta.
   Log ukazuje "permission denied" pre leads na /matching a /team a pre activities
   na /activities. Najprv potvrď príčinu, potom oprav.
4. src/config/env.ts: prázdny CALENDAR_ICS_URL ber ako nenastavený.
5. src/lib/auto-error-capture.ts: na Verceli nezapisuj do súboru (EROFS), len do logu.
   Webhook nesmie volajúcemu vracať internú chybovú správu.
6. src/lib/matching-store.ts: pri prepočte najprv vlož alebo upsertni, až potom maž
   staré. Zlyhanie zápisu nesmie zmazať existujúce zhody.
7. Izolačný test dvoch agentúr: leads, properties, tasks, activities, import,
   billing, pozvánky, vyhľadávanie. Čítanie aj zápis cudzích dát musí zlyhať.
8. Over obnovu zálohy do NEprodukčnej databázy a spíš
   docs/runbooks/backup-restore.md. Bez prístupu priprav príkazy pre foundera.
Ak treba migráciu: priprav SQL, overenie a rollback, zastav sa len s ňou.
DoD: spoločné + izolačný test zelený + žiadny nový typ chyby v logu preview.
Commit: fix(security): fail-closed prístupy a stabilita

FÁZA 5: CORE PRODUKT BEZ HANBY
Prejdi ako majiteľ aj ako maklér na testovacej agentúre:
dopyt z e-mailu -> lead -> priorita -> návrh odpovede -> schválenie -> úloha
-> zmena stavu -> nehnuteľnosť -> zhoda -> dashboard.
1. Oprav len to, čo tok preruší, stratí dáta alebo ukáže nepravdivé číslo.
2. src/types/navigation.ts a src/lib/navigation.ts: novým kanceláriám skry moduly,
   ktoré nemajú dáta alebo sú rozpracované. Kód nemaž, existujúcim nič neskrývaj.
3. Výpadok AI alebo e-mailu musí mať zrozumiteľnú slovenskú hlášku a nesmie
   stratiť rozpísaný text.
4. Realvia: posledná položka fronty je z 30. 11. 2026. Iba čítaním zisti, či ide
   o ticho na strane zdroja alebo chybu u nás.
DoD: spoločné + zoznam krokov PASS/FAIL so screenshotmi, 0 FAIL na hlavnom toku,
0 chýb v konzole prehliadača.
Commit: fix(core): súvislý tok od dopytu po obchod

FÁZA 6: RELEASE
1. Aktualizuj docs/STATUS.md a memory/open-tasks.md podľa skutočnosti (Stripe v3).
   session-summary.md a decisions.md: iba PREPEND.
2. docs/runbooks/release-v1.md: poradie nasadenia, rollback, živý smoke test,
   kontakt pri výpadku.
3. Draft PR s dôkazmi po fázach, rizikami a zoznamom NEOVERENÉ.
BRÁNA B: zelené CI na aktuálnom heade a GO foundera na merge.
4. Po merge: healthz, prihlásenie, /terms, /register, /upgrade a runtime chyby.
5. Živý nákup robí FOUNDER vlastnou kartou: nová testovacia kancelária -> skúška ->
   platba -> plán aktívny -> faktúra -> zrušenie -> vrátenie peňazí. Ty over DB.
DoD v1: živý nákup prešiel celý, izolácia zelená, obnova zálohy overená,
VOP schválené, 0 otvorených P0.

ČO MUSÍ UROBIŤ FOUNDER (vypíš raz, na začiatku)
- rozhodnutia k VOP a právna kontrola
- Vercel Pro a Supabase Pro pred prvou platbou
- Supabase Auth: zapnúť Confirm email a ochranu pred uniknutými heslami
- kontrola live Stripe podľa checklistu a živý nákup

ZAKÁZANÝ ROZSAH (Fáza 2 produktu)
Predaj kreditov, AI Control Tower, model gateway, Character OS, RAU, Lead Factory,
arbitráž, kataster, stealth recruiter, hlasové funkcie, nové blogy, redizajn,
upratovanie docs/ a starých vetiev, feat/return-signal-next-step.

VÝSTUP PO FÁZE (max 8 riadkov)
HOTOVO: čo a hash commitu
DÔKAZ: príkazy a výsledky
NEOVERENÉ: čo a prečo
ODOMKLO: čo je teraz možné
ĎALŠIA ÚLOHA: jedna
📊 riadok podľa CLAUDE.md

Začni Fázou 0.