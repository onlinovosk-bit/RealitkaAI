## Session 2026-12-30 (A3: návrh archivácie + registra zákazu telefonovania)
### Dokončené
- `docs/architecture/a3-do-not-call-register-design.md` — kompletný NÁVRH (dátový model, oprávnenia, migrácia + rollback, GDPR otázky, 13 akceptačných kritérií, oddelenie PR #1003). Bez implementácie, migrácie, zmeny RLS, bez PROD zápisu.
- PROD read-only agregáty (531 leadov): `leads.is_active` je vo všetkých riadkoch `true`, žiadny `Archivovaný`/`Neoslovovať`; `archived_at`/`do_not_contact` neexistujú; 508 rôznych (agentúra, telefón) z 516 → 8 duplicít.
- Právne zadanie `docs/legal/zadanie-pravnik-zakaz-telefonovania-2026.md` (už v PR #1003).
### Rozpracované / Pending
- Nezávislá kontrola návrhu; odpoveď právnika; zdroj „zákazu“ nie je v `master-data-sourcing-map` (otvorená neznáma).
- PR #1003: konflikt iba v `memory/session-summary.md`; navrhnuté oddelenie hardening/PII od A3 (čaká na GO).
### Kľúčové súbory zmenené
- docs/architecture/a3-do-not-call-register-design.md: nový návrh.
### Ďalší krok
Nezávislá kontrola návrhu → GO na M1 (aditívna migrácia) až po odpovedi právnika.

## Session 2026-12-30 (audit Action Queue + dátový kontrakt)
### Dokončené
- Audit „komu volať dnes": verdikt FAIL (createdAt sa nepropaguje, prvých 50 podľa score, `Neoslovovať`/archív → „Nový"). 3 požadované testy 34/34.
- `apps/crm/src/lib/action-queue/eligibility.ts` + test (7/7): fail-closed kontrakt, prvý vs opakovaný kontakt. Nezapojené do UI.
- `docs/architecture/action-queue-data-contract.md`.
### Rozpracované / Pending
- Zapojenie čaká na: `lead_events` v mape zdrojov, ručný balancing test (gdpr-advisor chýba), zdroj archivácie/zákazu, server-side výber, gold labels.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/action-queue/*`, `docs/architecture/action-queue-data-contract.md`, `memory/decisions.md`, `memory/session-summary.md`
### Ďalší krok
Founder: rozhodnúť zdroj pre archiváciu a zákaz kontaktu (stĺpec vs odvodenie) a schváliť zápis `lead_events` do mapy zdrojov.

## Session 2026-12-29 (analýza Presidio / mená a adresy)
### Dokončené
- `docs/reports/2026-12-29-pii-names-addresses-analysis.md`: porovnanie plánu s kódom, zostatok vo voľnom texte, možnosti A/B/C, odporúčanie A + B do backlogu.
### Rozpracované / Pending
- PR #932 je stále draft a vetva je asi 31 commitov za `main`; merge iba na founderovo GO a zelené CI na heade.
- Stripe krok C (priorita #1) čaká na foundera; flagy ostávajú OFF. Dedikované CCR prostredie, fronta PR #935/#925/#933/#934/#913 bez GO nič.
### Kľúčové súbory zmenené
- `docs/reports/2026-12-29-pii-names-addresses-analysis.md`, `memory/decisions.md`, `memory/session-summary.md`, `docs/STATUS.md`
### Ďalší krok
Stripe krok C: poslať ID novej mesačnej ceny alebo výstup `stripe prices retrieve <id> --expand tiers`.
## Session 2026-11-07 (hardening runtime konfigurácie Claude)
### Dokončené
- `.claude/hooks/sql-readonly-guard.mjs`: nový PreToolUse guard pre `execute_sql` (čítanie prejde, zápis/DDL → ask, fail-closed).
- `.claude/settings.json` + `apps/crm/.claude/settings.json`: užšie git povolenia, nové deny/ask pravidlá.
### Rozpracované / Pending
- Dedikované CCR prostredie (samostatné schválenie), tracing sink NOT_VERIFIED, živé overenie precedencie hook-ask vs allow.
- Stripe krok C (nová mesačná graduated cena `revolis_v3_licence_month`) čaká na foundera; flagy ostávajú OFF.
- Fronta PR #935, #925, #933, #934, #913 bez GO nič.
### Kľúčové súbory zmenené
- `.claude/hooks/sql-readonly-guard.mjs`, `.claude/settings.json`, `apps/crm/.claude/settings.json`, `memory/decisions.md`, `memory/session-summary.md`, `docs/STATUS.md`
### Ďalší krok
Stripe krok C: poslať ID novej mesačnej ceny alebo výstup `stripe prices retrieve <id> --expand tiers`.
## Session 2026-12-27 (V1 predajný stav, Fáza 0 a web časť Fázy 1)
### Dokončené
- Baseline na `dc65b19e`: build OK, lint 0, typecheck 50, zmluva API 0 nových; vitest 3853 prešlo, 7 zlyhaní + 1 zlyhaný súbor iba pre chýbajúcu lokálnu Supabase.
- `apps/marketing/public/index.html`: CTA na registráciu, bez kreditov, koniec akcie, ceny z tierov, pätička.
- `/privacy` a `/privacy-policy` zosúladené, test.
### Rozpracované / Pending
- VOP: 8 rozhodnutí foundera; bez nich sa banner „NÁVRH VOP“ neodstraňuje.
- Prihlásené toky a Stripe naživo neotestované. RLS testy lokálne nebežali (nie je Docker), overí CI.
- Testy `apps/marketing` nie sú v žiadnom CI jobe.
### Kľúčové súbory zmenené
- `apps/marketing/public/index.html`, `apps/marketing/__tests__/index-html.test.ts`, `apps/crm/src/app/(public)/privacy*/`, `docs/prompts/master-prompt-v1-predajny-stav.md`.
### Ďalší krok
Founder rozhodne VOP; potom Fáza 2 (platby), kde treba zjednotiť otvorené billing PR.

## Session 2026-12-06 (zlúčenie #944 a #952)
### Dokončené
- #944 (`a836bbb8`) a #952 (`238c6803`) zlúčené do `main` po zosúladení s #948; jedno správanie: najprv vložiť, potom mazať iba staré riadky enginu v kancelárii relácie, po 100 ID.
- `apps/crm/src/lib/recommendations-store.ts`: spoločná funkcia `persistRecalculatedRecommendations`, export `ENGINE_RECOMMENDATION_TYPES`.
- Testy: `recommendations-recalculate-fail-closed.test.ts` prepísaný na nový model, upravené overovacie regexy v `matching-recommendations-scoped-writes.verification.test.ts`.
### Rozpracované / Pending
- Z triáže ostávajú: #967, #953, #933, #946, #930, #924, #843, #960 (migrácia, samostatné GO).
- Prihlásené toky a Stripe naživo neotestované.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/recommendations-store.ts`, dva testy vyššie, `memory/`, `docs/STATUS.md` (iba záznam).
### Ďalší krok
Vybrať jednu zo zvyšných opráv z triáže (samostatné GO).

## Session 2026-12-06 (zlúčenie 4 opráv platieb)
### Dokončené
- #951, #962, #976, #970 zlúčené do `main` (`ddb6348c`) a nasadené; CI na main zelené.
- `apps/crm/src/lib/billing-store.ts` (#976): typovaný lookup `agency_id`/`agencyId` bez castu.
- `apps/crm/src/lib/__tests__/billing-store.test.ts` (#962): typ parametra `mockProfileUpdate`; typové chyby 55 → 50.
### Rozpracované / Pending
- Z triáže ostávajú: #967, #953, #933, #946, #944, #952, #930, #960 (migrácia, samostatné GO), #924, #843.
- Platobné toky naživo neotestované (vyžadujú prihlásenie a Stripe).
### Kľúčové súbory zmenené
- `memory/`, `docs/STATUS.md` (iba záznam).
### Ďalší krok
Zosúladiť #944 a #952 s novým main (konflikt s #948).

## Session 2026-12-05 (zlúčenie 8 opráv)
### Dokončené
- #978, #975, #963, #961, #968, #971, #977 zlúčené do `main` (`27eff50a`) a nasadené; CI na main zelené.
- #948: doplnené dávkovanie mazania po 100 (`apps/crm/src/lib/matching-store.ts`, `recommendations-store.ts`) a testy; zlúčené (`62ae7cc3`).
### Rozpracované / Pending
- Otvorené opravy platieb kartou čakajú na samostatné GO.
### Kľúčové súbory zmenené
- `memory/`, `docs/STATUS.md` (iba záznam).
### Ďalší krok
Opravy platieb kartou pred prvou platbou (samostatné GO).

## Session 2026-12-05 (GO merge #979)
### Dokončené
- `apps/marketing/public/index.html`: oprava dvojitej bodky pri piatkovom termíne (2 miesta); vitest 93/93.
- Founder dal „Go“ na zlúčenie #979.
### Rozpracované / Pending
- Piatkový termín sa po piatku posúva na ďalší (GO 2026-11-12), nemenené; rozhodnutie foundera.
- Prejdenie otvorených opráv účtovania a oddelenia dát (read-only) čaká na samostatné GO.
### Kľúčové súbory zmenené
- `apps/marketing/public/index.html`, `docs/STATUS.md`, `memory/`.
### Ďalší krok
Po zlúčení overiť nasadenie revolis-marketing a živú titulku.

## Session 2026-12-05 (SVG ikony na titulke + skill Unslop)
### Dokončené
- `apps/marketing/public/index.html`: emoji nahradené SVG ikonami Lucide (sprite), texty a ceny nezmenené.
- `.claude/skills/unslop/`: skill pridaný (`git add -f`, priečinok je v `.gitignore`), LICENSE + NOTICE.md.
- Marketing vitest 93/93, screenshoty pred/po, prepush-gate exit 0.
### Rozpracované / Pending
- Draft PR #979 (CI na `209129e` zelené) čaká na pohľad foundera na obrázky pred/po; merge iba na GO.
- Vercel náhľad marketingu pre `claude/*` nevzniká (`apps/marketing/vercel.json` → `git.deploymentEnabled`); nemenené.
- Nález mimo rozsahu: „do piatka 11. 12..“ (dvojitá bodka) v karte `whyOffer`.
- Nález mimo rozsahu: piatkový termín sa po piatku sám posunie na ďalší (GO 2026-11-12), text „Potom stojí 49 €“ sa tak na stránke nikdy neprejaví.
### Kľúčové súbory zmenené
- `apps/marketing/public/index.html`, `apps/marketing/public/lucide-LICENSE.txt`, `.claude/skills/unslop/**`, `docs/STATUS.md`.
### Ďalší krok
Founder pozrie obrázky; na „GO merge“ zlúčiť PR po zelenom CI na aktuálnom heade.

## Session 2026-11-30 (SEO sitemap test bez pevného draft slugu)
### Dokončené
- Draft-exclusion v sitemap teste ide cez fixture `published: false` a cez `listAllArticles()` kde `published !== true`.
- Konkrétny slug hypoték 2027 sa v teste už nevyžaduje ako neprítomný.
### Rozpracované / Pending
- CI na novom heade draft PR #974.
- Merge zakázaný.
### Kľúčové súbory zmenené
- `apps/marketing/lib/blog.ts`: `selectPublishedArticles`, `listAllArticles`.
- `apps/marketing/__tests__/seo.test.ts`, `blog.test.tsx`.
### Ďalší krok
Po zelenom CI nechať #974 draft. Merge až na výslovné GO.

## Session 2026-11-30 (technické SEO marketing)
### Dokončené
- `apps/marketing/app/robots.ts`: menovaní crawleri opakujú allow `/` a existujúce disallow; sitemap URL ostáva.
- `blogPostingJsonLd` na článkoch; `homepageJsonLd` v `app/layout.tsx`. Statická homepage už Organization + WebSite mala.
- Sitemap test: každý `published: true` má `lastmod` z `date`; `hypoteky-2027-nove-pravidla-ltv-nbs` v sitemape nie je.
- Marketing vitest 91/91, eslint zmenených súborov 0, tsc 0, `next build --webpack` (16 stránok, 4 blog slugy).
### Rozpracované / Pending
- CI „Lint, test, build“ na hlave draft PR.
- Merge a nasadenie — zakázané bez samostatného GO.
### Kľúčové súbory zmenené
- `apps/marketing/app/robots.ts`: druhá skupina user-agentov.
- `apps/marketing/lib/json-ld.ts`: `blogPostingJsonLd`.
- `apps/marketing/app/layout.tsx`, `app/blog/[slug]/page.tsx`.
- `apps/marketing/__tests__/seo.test.ts`, `blog.test.tsx`.
### Ďalší krok
Founder: review draft PR. Merge až na výslovné GO. Ďalšia stena mimo tohto PR: Stripe krok C (env price ID), tiež len na GO.

## Session 2026-11-30 (blog hypotéky 2027 LTV)
### Dokončené
- Nový článok `/blog/hypoteky-2027-nove-pravidla-ltv-nbs` v `apps/marketing/lib/blog.ts` (`published: true`, dátum 2026-11-30, presný copy z GO 14:05).
- Základ `origin/main` `84260fde` — #972 už v main; sitemap lastmod helper znovupoužitý.
- Marketing 92/92, tsc 0, `next build --webpack` SSG slugu; CRM verification 1/1.
### Rozpracované / Pending
- Draft PR; CI „Lint, test, build“ na hlave.
- Merge/LIVE až na výslovné GO.
### Kľúčové súbory zmenené
- `apps/marketing/lib/blog.ts`: článok hypotéky 2027.
- `apps/marketing/__tests__/blog.test.tsx`, `seo.test.ts`, `apps/crm/tests/verification/marketing-blog.verification.test.ts`.
- `docs/reports/2026-11-30-blog-hypoteky-2027.md`.
### Ďalší krok
Po zelenom CI: founder review draft PR; merge až na „merguj“.

## Session 2026-11-30 (publish existujúcich blog draftov, #972)
### Dokončené
- Rebase `cursor/blog-ceny-q3-2026-611f` na `origin/main` `8d61d2f9` (#964).
- `published: true` na checklist a AI inzerát; copy nezmenené.
- `hypoteky-2027-nove-pravidla-ltv-nbs` v `blog.ts` na main nie je — nevytvorené.
- Marketing vitest 91/91, tsc 0, webpack build SSG 4 slugov.
### Rozpracované / Pending
- CI „Lint, test, build“ na novom heade.
- Merge — zakázané.
### Kľúčové súbory zmenené
- `apps/marketing/lib/blog.ts`: dva `published: true`.
- Testy blog/seo/verification.
### Ďalší krok
Founder: review draft PR #972. Merge až na výslovné GO.

## Session 2026-11-30 (blog Q3 2026 + sitemap lastmod)
### Dokončené
- Nový článok `ceny-nehnutelnosti-3-stvrtrok-2026-male-byty` v `apps/marketing/lib/blog.ts`, `published: true`, dátum 2026-11-30, presný copy z GO.
- Sitemap lastmod: dátum článku pre blog, `2026-11-16` pre statické stránky.
- Drafty checklist, AI inzerát a hypotéky 2027 ostávajú mimo sitemapu.
- Marketing vitest 91/91, tsc 0, `next build --webpack` SSG dvoch slugov, CRM verification 1/1.
### Rozpracované / Pending
- CI „Lint, test, build“ na heade draft PR.
- Merge/deploy — čaká na samostatné GO foundera.
### Kľúčové súbory zmenené
- `apps/marketing/lib/blog.ts`: Q3 článok + lastmod helper.
- `apps/marketing/app/sitemap.ts`: lastModified na každej URL.
- `apps/marketing/__tests__/blog.test.tsx`, `seo.test.ts`, `apps/crm/tests/verification/marketing-blog.verification.test.ts`.
### Ďalší krok
Founder: review draft PR. Merge až na výslovné GO.

## Session 2026-11-23 (Main Green Gate)
### Dokončené
- Code Contract Guard: dve nové porušenia na `snapshots/route.ts` (ratelimit, telemetry). Route doplnená, guard nezmenený. Lokálne `check-api-contract.mjs --ci` exit 0. GitHub job `137769131512` success na `f100d7e3`.
- Nightly príčina potvrdená z logov `44511986576` a `45168513746`: Playwright 1.59.1 odmieta chromium na ubuntu26.04-x64. Pin `ubuntu-24.04` v nightly a preview smoke.
- Draft PR #964. `workflow_dispatch` nightly vrátil HTTP 403.
### Rozpracované / Pending
- `Lint, test, build` a ostatné required checks na hlave PR (v čase zápisu ešte bežali na `f100d7e3`; docs commit ich spustí znova).
- Nightly install na pinutom runneri: UNVERIFIED, kým neprebehne cron `0 3 * * *` alebo dispatch s právom na Actions.
- Merge len na výslovné GO.
### Kľúčové súbory zmenené
- `apps/crm/src/app/api/ai-control-tower/snapshots/route.ts`: rate limit po admin gate, `ai_control_tower_snapshot`.
- `.github/workflows/nightly-playwright.yml`, `preview-playwright-smoke.yml`: `ubuntu-24.04`.
- `docs/reports/2026-11-23-main-green-gate.md`: dôkaz.
### Ďalší krok
Po zelených required checks na hlave PR: founder buď spustí `workflow_dispatch` nightly na vetve, alebo počká na cron 03:00 UTC. Merge až na „merguj“.

## Session 2026-11-17 (ADAF — preflight a rozhodovacia brána)
### Dokončené
- Read-only preflight ADAF (13 sekcií) nad `main` b3fc170: repo, auth/tenant, DB/RLS, Model Gateway a cost, joby, integrácie, CI/ops. Nič v repe ani v PROD nezmenené.
- Rozhodovacia brána Ústavy v2: founder „A" → **BACKLOG** (Q1 veto, Q7, Q8 veto). Zápis: `memory/decisions.md`.
### Rozpracované / Pending
- Odomykacia podmienka: Stripe krok C + prvá platiaca agentúra. Definícia CFGP od foundera, ak sa ADAF odomkne.
- Samostatné nálezy bez vlastníka: `/admin/health` bez server-side gate, `createAdminClient()` s tichým fallbackom na anon kľúč, AI Control Tower bez zapisovateľa do `ai_usage_entries`.
### Kľúčové súbory zmenené
- `memory/decisions.md`: záznam ADAF — BACKLOG + čo ostáva z preflightu.
- `memory/session-summary.md`: tento záznam.
- `docs/STATUS.md`: jednoriadková poznámka a nový blok SESSION (tabuľka % sa nemení).
### Ďalší krok
Stripe krok C (jediný krok, ktorý odblokuje platiaceho klienta).

## Session 2026-11-16 (Control Tower ledger repair)
### Dokončené
- Preflight PROD: 7/526/177, ledger 136, DDL Control Tower prítomné, ledger verzie 0.
- Izolovaný Postgres INSERT 2 / rerun 0 / unique_violation PASS.
- PROD ledger 136 → 138 (`20261116120000`, `20261116140000`). Snapshoty 0.
### Rozpracované / Pending
- Tri manuálne snapshoty na `/ai-control-tower` (Grok weekly, Claude session, Claude weekly).
### Kľúčové súbory zmenené
- `docs/reports/2026-11-16-control-tower-ledger-repair.md`
- `memory/decisions.md`, `memory/session-summary.md`, `docs/STATUS.md`
### Ďalší krok
Founder: zadať tri reálne percentá na `https://app.revolis.ai/ai-control-tower`.

---
## Session 2026-11-16 (external subscription capacity)
### Dokončené
- Percentuálne subscription pooly na AI Control Tower (Grok weekly shared, Claude session/weekly, manuálny snapshot).
- Idempotentná migrácia v repe; PROD neaplikovaná.
### Rozpracované / Pending
- Merge, LIVE, apply migrácie na PROD — čaká na GO.
### Kľúčové súbory zmenené
- `packages/model-gateway/src/subscription-capacity.ts`
- `apps/crm/supabase/migrations/20261116140000_ai_quota_subscription_capacity.sql`
- `apps/crm/src/app/api/ai-control-tower/snapshots/route.ts`
### Ďalší krok
Founder: review PR; apply migrácie a merge len na výslovné GO.

---
## Session 2026-11-16 (Q9 read-only wording)
### Dokončené
- Otázka 9: „sama vypne“ → „prejde do režimu len na čítanie“. Draft #956, published: false.
### Rozpracované / Pending
- Merge/LIVE/`published: true` čaká na GO.
### Kľúčové súbory zmenené
- `apps/marketing/lib/blog.ts` otázka 9
- `docs/reports/2026-11-16-crm-blog-q9-copy.md`, `docs/reports/2026-11-16-crm-blog-merge.md`
### Ďalší krok
Founder: review nového znenia Q9 v #956.

---
## Session 2026-11-16 (otázka 9 copy)
### Dokončené
- Checklist Q9: skúšobná doba namiesto uvítacieho obdobia; „sama vypne“ overené v trial kóde (read-only).
### Rozpracované / Pending
- Draft PR #956. Merge/LIVE/`published: true` čaká na GO.
### Kľúčové súbory zmenené
- `apps/marketing/lib/blog.ts` otázka 9
- `docs/reports/2026-11-16-crm-blog-q9-copy.md`
### Ďalší krok
Founder: review Q9 v #956.

---
## Session 2026-11-16 (zlúčenie CRM draftov)
### Dokončené
- Starší draft `crm-pre-realitnych-maklerov` zlúčený do checklistu (1029 slov) a odstránený z `lib/blog.ts`.
- Oba nové články `published: false`. Refund z copy von.
- Marketing vitest 89/89; tsc 0.
### Rozpracované / Pending
- Draft PR; CI na heade. Merge/LIVE/`published: true` čaká na FOUNDER GO.
### Kľúčové súbory zmenené
- `apps/marketing/lib/blog.ts`: zlúčené telo, starý záznam preč.
- `apps/marketing/__tests__/blog.test.tsx`, `seo.test.ts`.
### Ďalší krok
Founder: review zlúčeného textu v reporte. Zverejnenie a merge len na výslovné GO.

---
## Session 2026-11-16
### Dokončené
- AI Control Tower v CRM na `/ai-control-tower` (`apps/crm/src/app/(dashboard)/ai-control-tower/page.tsx`).
- Governor `decidePreflight` (ALLOW/BLOCK/DEFER, fail-closed) a zdieľaný pool bez dvojitého súčtu (`packages/model-gateway`).
- Migrácia `apps/crm/supabase/migrations/20261116120000_ai_control_tower.sql` — neaplikovaná na PROD.
### Rozpracované / Pending
- Aplikácia migrácie na produkčnú databázu čaká na samostatné GO.
### Kľúčové súbory zmenené
- `packages/model-gateway/src/governor.ts`: jedna preflight brána vrátane rezervy a projektových stropov
- `packages/model-gateway/src/usage.ts`: pool, prognóza, alerty, stav Živé/Manuálne/Zastarané/Nedostupné
- `apps/crm/src/lib/ai-control-tower/load.ts`: čítanie ledgeru, auditu a snímok
### Ďalší krok
Founder GO na aplikáciu migrácie `20261116120000_ai_control_tower.sql` mimo tohto PR. Merge a deploy nie.

---
## Session 2026-11-16
### Dokončené
- Interné odkazy `/blog` z homepage (header+footer „Blog pre maklérov“), `/demo` („prehľad trhu pre maklérov“), `/balik` („ďalšie tipy pre maklérov“); článok ceny → `/demo` („pozrite si ukážku Revolis“).
- Homepage meta + og:description (`HOMEPAGE_DESCRIPTION`); JSON-LD Organization+WebSite, CollectionPage, BreadcrumbList.
- Úvod `/blog` 123 slov; dva draft články `published: false` (checklist 773, AI inzerát 706).
- Marketing vitest 89/89; tsc 0; next build --webpack; Playwright screenshoty desktop 1440 / mobil 390.
- Report `docs/reports/2026-11-16-seo-audit.md` (plné texty na schválenie + mapa tvrdení).
### Rozpracované / Pending
- Draft PR na vetve `cursor/seo-audit-blog-jsonld-611f`. Merge/deploy/PROD čaká na FOUNDER GO.
- Publikovať drafty a rozhodnúť o starom `crm-pre-realitnych-maklerov` (ponechať/zlúčiť/prepis keyword — nemazať).
### Kľúčové súbory zmenené
- `apps/marketing/lib/json-ld.ts`, `public/index.html`, `lib/blog.ts`, `app/demo/*`, `app/balik/*`, `app/blog/*`
- `apps/marketing/__tests__/seo.test.ts`, `blog.test.tsx`, `index-html.test.ts`
### Ďalší krok
Founder: review draft PR a textov v reporte. Merge/LIVE/`published: true` len na výslovné GO.

---
## Session 2026-11-12 (follow-up: rolling Friday deadline)
### Dokončené
- Hardcoded `23. 10.` preč z homepage countdown, sticky, FAQ a JS (`apps/marketing/public/index.html`).
- `fridayDeadline()`: piatok 23:59:59 Europe/Bratislava; Po–Pia tento týždeň, So–Ne ďalší; zobrazenie `do piatka 13. 11.`.
- Klient dopĺňa dátum po loade (fallback `do piatka`); žiadny fixný DEADLINE/expire.
- Marketing vitest 82/82; tsc --noEmit exit 0.
### Rozpracované / Pending
- Draft PR #950 ostáva Draft. Merge/deploy/PROD čaká na FOUNDER GO.
- Marketing Vercel preview pre `cursor/*` je v `apps/marketing/vercel.json` vypnutý (nemením).
### Kľúčové súbory zmenené
- `apps/marketing/lib/friday-deadline.ts`, `apps/marketing/public/friday-deadline.js`
- `apps/marketing/public/index.html`, `apps/marketing/__tests__/friday-deadline.test.ts`, `index-html.test.ts`
### Ďalší krok
Founder: review draft PR #950; marketing preview len ak sa povolí `cursor/*` (samostatné GO). Merge nie.

---

## Session 2026-11-12
### Dokončené
- RAU route: GO_REQUIRED (keyword false-positive na never merge/deploy/secrets); vykonaný len draft PR rozsah.
- Homepage SEO + odstránenie deadlinu 23. 10. z title/meta/hero (`apps/marketing/public/index.html`, `app/layout.tsx`).
- CRM privacy title/description + `apps/crm/src/app/robots.ts`.
- Draft blog `/blog/crm-pre-realitnych-maklerov` (`published: false`).
- Testy: marketing vitest 75/75; CRM robots/privacy 4/4.
### Rozpracované / Pending
- Draft PR a CI na heade. Merge/deploy/PROD čaká na samostatné FOUNDER GO.
- Publikovanie článku (`published: true`) nie je v tomto PR.
### Kľúčové súbory zmenené
- `apps/marketing/public/index.html`, `apps/marketing/app/layout.tsx`: title/meta/OG, hero bez 23. 10.
- `apps/crm/src/app/robots.ts`, `apps/crm/src/lib/app-robots.ts`: allow legal / disallow auth.
- `apps/marketing/lib/blog.ts`: draft článok CRM pre realitných maklérov.
### Ďalší krok
Founder: review draft PR; publikovať článok a merge len na výslovné GO.
RAU route: GO_REQUIRED BUILD revolis (→ draft PR only; merge/deploy nespustené)

---

## Session 2026-11-06 (UPTM Governance v1.1 + Ownership self-audit)
### Dokončené
- UPTM Governance Decision v1.1 (PAPER-ONLY, LIVE_TRADING=FALSE): päť dokumentov `docs/governance/01–05` v repe `onlinovosk-bit/onlinovosk-bit-uptm`, commit `f24ebe1`, draft PR #35 (nezmergovaný, čaká na „merguj 35“). Evidence Audit, porovnanie limitov A–D (odporúčanie B), architektúra Risk Governora, špecifikácia Expected Value Gate (G1–G6, prahy značené D/P/U), backlog P0–P7 s ODHADMI.
- Stripe krok C: read-only metadáta Vercel Production env (bez decrypt). Zúžené na jeden chýbajúci vstup: HODNOTA `PRICING_V2_ENABLED` (alebo `pricingV2.enabled` z `GET /api/billing/checkout-config`).
- Self-audit podľa Directive v1.0 §8: 3 agenti + bodové overenie (flag default OFF, 10 crons mimo vercel.json aj .github, dvojitý gmail-pull, 19 crons vo vercel.json).
### Rozpracované / Pending
- UPTM rozhodnutia foundera D1–D5 (sada limitov, hodnota per-trade, referenčné equity, P-parametre EV gate, hranica procesu, autentifikácia reštartu). Risk Governor implementácia = BACKLOG do dokončenia Stripe kroku C + samostatné GO na každú fázu.
- STRIPE-C-RECONCILE: founder dodá `pricingV2.enabled` (jeden curl na `checkout-config`) alebo výslovné GO na decrypt iba `PRICING_V2_ENABLED`; live vs test price ID overí `bash scripts/ops/stripe-verify-prices.sh --spec`.
- `docs/STATUS.md` tabuľka % je STARÁ (posledný prepočet 2026-10-05); Stripe 0 % je v rozpore s metadátami Vercel env, revidované číslo sa NEUVÁDZA bez merania.
- Predchádzajúci záznam (2026-11-03) „Parent must open PR“ je PREKONANÝ: PR #939 je zmergovaný, obsah overený na `main` (`ASSIGNABLE_ROLES` v `profiles/[id]/route.ts:21,112`).
- Poznámka: vzdialená vetva `claude/ai-workflow-architecture-prompts-iwvo57` ukazovala na `f94b1b11` (#802), ktorý JE predok `main` (overené po prehĺbení plytkého klonu); push je fast-forward.
### Kľúčové súbory zmenené
- `memory/session-summary.md`, `memory/decisions.md`, `docs/STATUS.md`: záznam tejto steny (iba dokumenty).
- UPTM repo (iný repozitár, PR #35): `docs/governance/01-evidence-audit-report.md`, `02-risk-limits-comparison.md`, `03-risk-governor-architecture-proposal.md`, `04-expected-value-gate-specification.md`, `05-implementation-backlog.md`.
### Ďalší krok
STRIPE-C-RECONCILE: founder pošle hodnotu `pricingV2.enabled` (curl `GET /api/billing/checkout-config`). Potom read-only zosúladenie a PR, ktorý nechá verifikačný skript čítať flag.

---

## Session 2026-11-03 (critical bug hunt auth/unsub/capture)
### Dokončené
- Hunt CRITICAL auth/permissions/deliverability/capture on main `24d0eed6`; report `docs/reports/2026-11-03-critical-bug-hunt-auth-unsubscribe-capture.md`.
- NEW CRITICAL: `PATCH /api/profiles/[id]` founder mint → unpaid protocol_authority; fixed on `cursor/critical-bug-remediation-8d1d` (`43d8f131`) with ASSIGNABLE_ROLES + self-PK guard; vitest 10/10.
### Rozpracované / Pending
- Parent must open PR + Slack (subagent cannot). Founder GO merge after green CI.
- Tracked still open: #938 #937 #934 #933 #930 #924 #923 #911 #902 #843 #859 #881.
### Kľúčové súbory zmenené
- `apps/crm/src/app/api/profiles/[id]/route.ts`: role allowlist + self-PK refuse.
- `docs/reports/2026-11-03-critical-bug-hunt-auth-unsubscribe-capture.md`: hunt report.
### Ďalší krok
Open PR from `cursor/critical-bug-remediation-8d1d` and wait for CI + founder merge GO.
RAU route: GO_REQUIRED FIX revolis (hunt keyword wipe; no PROD)

---

## Session 2026-10-31 (meta-prompt Agentic Creative Prompt Stack uložený do repa)
### Dokončené
- „GO uložiť do repa“: meta-prompt v1.1 uložený ako `docs/prompts/agentic/creative-agentic-prompt-stack-v1.1.md` (hlavička Status/Repo/Cesta/Jazyk podľa susedného stacku, telo bez zmeny; 0 výskytov „Smolko“).
- Zápis v `memory/decisions.md` (VALIDATE/BACKLOG, skóre Konštitúcie sa nevymýšľalo).
- Blok SESSION v `docs/STATUS.md` nahradený cieľom tejto steny.
### Rozpracované / Pending
- INI-5: „GO Q1 / GO Q4 / NIE“ a „merguj 842“ (PR #842 teraz nesie tri docs-only celky: plán INI-5, CRO audit s náhľadom, meta-prompt).
- Prvé reálne použitie meta-promptu: vyplnený `<brief>`, pomenovaný Compliance Owner a právny preset s dátumom a zdrojom (inak `NOT_VERIFIED`).
- Reálne volanie Anthropic API: v prostredí nie je kľúč, founder ho uloží v nastaveniach prostredia (nová session).
- Vstupy majiteľa 1–4 z časti 6 CRO auditu (nie sú blokujúce).
- Otvorené z predchádzajúcich blokov: Stripe krok C (`bash scripts/ops/stripe-verify-prices.sh --spec`), ručný P&L single set, dôvod zastavenia Meta, medzera `resolveAuthority` NaN, Anthropic DPA + `/legal/sub-processors`.
### Kľúčové súbory zmenené
- `docs/prompts/agentic/creative-agentic-prompt-stack-v1.1.md`: nový meta-prompt (iba dokument, nič sa nespúšťa ani nenasadzuje).
- `memory/decisions.md`: záznam 2026-10-31 (VALIDATE/BACKLOG).
- `memory/session-summary.md`: tento záznam (PREPEND).
- `docs/STATUS.md`: blok SESSION nahradený cieľom uloženia meta-promptu.
### Ďalší krok
Stripe krok C (priorita #1 podľa Prime Directive): founder spustí `bash scripts/ops/stripe-verify-prices.sh --spec` a pošle výstup.

---

## Session 2026-10-28 (CRO audit Boreal + Caribbean)
### Dokončené
- „merguj 834“: PR #834 (GA4 audit 10/10) zmergovaný, squash `e9ece0f`, CI 6/6 zelené na hlave `0c4f039` (overené v tom istom turne).
- INI-5 plán geo-holdout testu pre PMax: `docs/onlinovo/2026-10-09-inc5-pmax-holdout-plan.md` v PR #842 (draft). Čaká na „GO Q1 / GO Q4 / NIE“.
- Analýza ceny Boreal 100 ml (31,90 € / 33,90 € / 32,90 €): výpočet je len v chate, v repozitári je iba záver v `memory/decisions.md`.
- „GO CRO“: `docs/onlinovo/2026-10-28-cro-audit-boreal-caribbean.md` (verdikt VALIDATE, nie VERIFIED; backlog QW-1/2/3, HI-1/2/3, MF-1/2; experimenty E1–E3; texty; mobil M1–M7; otázky pre majiteľa; kotvy dôkazov).
- Off-Shoptet náhľad `docs/onlinovo/mockups/2026-10-28-boreal-price-header-offer-block.html` (HI-1, QW-2, QW-3), označený „NÁVRH — nenasadené“. Overené v prehliadači: 375 px bez horizontálneho rolovania, svetlý aj tmavý režim, bez chýb v konzole.
- Zápis v `memory/decisions.md`.
### Rozpracované / Pending
- INI-5: „GO Q1 / GO Q4 / NIE“ a „merguj 842“ (PR #842 teraz nesie dva docs-only celky: plán INI-5 a CRO audit s náhľadom).
- Reálne volanie Anthropic API: v prostredí nie je kľúč, founder ho uloží v nastaveniach prostredia (nová session).
- Vstupy majiteľa 1–4 z časti 6 auditu (nie sú blokujúce): 1) export GA4 alebo obnova Supermetrics (trial skončil 23.10.), 2) export objednávok zo Shoptetu za 28 dní (profitový baseline MF-2), 3) reálny náklad testera a báza DPH, 4) pravidlá testera.
- Nezmerané: mobil vizuálne (F), podiel Yodeyma stránok na návštevnosti (N).
- Otvorené z predchádzajúcich blokov: Stripe krok C (`bash scripts/ops/stripe-verify-prices.sh --spec`), ručný P&L single set, dôvod zastavenia Meta, medzera `resolveAuthority` NaN, Anthropic DPA + `/legal/sub-processors`.
- Dôkazy z tejto session (scrapy stránok, Leadhub dotazy) boli v dočasnom adresári. Zachované sú len ako kotvy v časti 11 auditu.
### Kľúčové súbory zmenené
- `docs/onlinovo/2026-10-28-cro-audit-boreal-caribbean.md`: nový audit (iba čítanie, nič sa nenasadilo).
- `docs/onlinovo/mockups/2026-10-28-boreal-price-header-offer-block.html`: nový náhľad hlavičky a bloku ponuky.
- `memory/decisions.md`: záznam 2026-10-28 (VALIDATE, nie BUILD).
- `memory/session-summary.md`: tento záznam (PREPEND).
- `docs/STATUS.md`: blok SESSION nahradený cieľom CRO.
### Ďalší krok
Stripe krok C (priorita #1 podľa Prime Directive): founder spustí `bash scripts/ops/stripe-verify-prices.sh --spec` a pošle výstup.

## Session 2026-10-12 (INI-5 plán testu s kontrolnou skupinou)
### Dokončené
- „merguj 834“: PR #834 (GA4 audit 10/10) zmergovaný, squash `e9ece0f`, CI 6/6 zelené na hlave `0c4f039` (overené v tom istom turne).
- `docs/onlinovo/2026-10-09-inc5-pmax-holdout-plan.md`: plán geo-holdout testu pre PMax (rozhodnutie „A“): prah rentability, návrh pokusu, A/A šum a sila z exportu, pravidlá TRIM/HOLD/KEEP, cena, Q4 variant ako výnimka, kroky, otvorené neznáme, Príloha A (priradenie 12 párov).
- Zápis v `memory/decisions.md`.
### Rozpracované / Pending
- Rozhodnutie foundera: „GO Q1“ / „GO Q4“ / „NIE“ (predvolené: návrh, v Ads sa nič nemení). Čítacia kontrola v Ads (PSČ/okresy, Brand polohy, Experiments) pre PPC správcu do 18. 12.
- Stripe krok C čaká na výstup `bash scripts/ops/stripe-verify-prices.sh`; ručný P&L na jednu množinu (Vybavená); dôvod zastavenia Meta; `resolveAuthority` s NaN čaká na vlastné GO.
### Kľúčové súbory zmenené
- `docs/onlinovo/2026-10-09-inc5-pmax-holdout-plan.md`, `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
Stripe krok C (Prime Directive): founder pošle výstup `scripts/ops/stripe-verify-prices.sh`; overenie spravím ja.

## Session 2026-10-25 (STENA UX cenníka + ročná zľava 17 %)
### Dokončené
- `PricingV2Comparison` prepracovaný (jedna dominantná cena, jednotné riadky, jeden banner), `annualDiscountPercent` v `billing/v2/format.ts` a `marketing/pricing-v2-copy.ts`.
- Ročná zľava 17 % z katalógu na `/porovnanie-programov`, `/upgrade` a v marketingu (`FinalCTAV2`, `monthlyBillingLine`); testy 169/169.
### Rozpracované / Pending
- Blokované: preflight `coach-loop-graph-v3.patch` (patch je len na founderovom disku `C:\RealitkaAI`).
- Founder: Stripe rotácia webhook secretu → „secret zosúladený" → minimálna live platba + refund; `UNSUBSCRIBE_TOKEN_SECRET` + Redeploy; Q-01; právnik (terms riadok 119 vs. 17 %); `20261016170000`.
- Vizuálny render nového layoutu: nemerané.
### Kľúčové súbory zmenené
- `apps/crm/src/components/billing/v2/PricingV2Comparison.tsx`: nový layout porovnania.
- `apps/crm/src/components/billing/v2/{format.ts,PricingV2Plans.tsx}`: ročná zľava z katalógu.
- `apps/crm/src/components/marketing/pricing-v2-copy.ts`, `apps/crm/src/app/(marketing)/landing/sections/FinalCTAV2.tsx`: marketingový text s 17 %.
### Ďalší krok
Stripe krok C: founder zosúladí webhook secret, potom minimálna live platba + refund ako dôkaz.

## Session 2026-10-23 (STENA LEDGER-REPAIR)
### Dokončené
- PROD transakcia (ROLLBACK dôkaz, potom COMMIT): 3 chýbajúce migrácie (`agency_gmail_inbound_oauth`, `lead_assignment_rules` agency_id + tenantová RLS, `morning_briefs.content_source*`) + 55 ledger riadkov; ledger 81 → 136, dôkaz v `memory/decisions.md`.
- Odmietnuté do ledgera: 13 verzií bez prítomného efektu v PROD (zoznam + dôvody v decisions.md).
### Rozpracované / Pending
- Founder: `UNSUBSCRIBE_TOKEN_SECRET` + Redeploy + `RESEND_API_KEY`; Q-01 bounce; Stripe krok C; právnik; rozhodnutie o `20261016170000`.
- `leads_demo_source_check` (`hero_email_capture`) chýba na PROD; anon write granty (105 z 143 tabuliek) čakajú na mapu ciest + test s anon kľúčom.
- Lokálny izolovaný test migrácií: nemerané (Postgres nepovolený v prostredí).
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md`, `docs/STATUS.md`: záznam steny, SESSION blok. Kód sa nemenil.
### Ďalší krok
GO na stenu ANON-WRITE-MAP: úplná mapa ciest (tabuľky × anon/authenticated × kód) + test s anon kľúčom, potom jeden balík SQL.

## Session 2026-10-22 (STENA PROD aktivácia doručiteľnosti)
### Dokončené
- PROD migrácia `apps/crm/supabase/migrations/20261022100000_email_suppressions.sql` aplikovaná, dôkaz v transakcii s ROLLBACK, ledger zapísaný.
- Overené: PROD deployment READY na `a2e42ac`; verejné cesty `/api/resend-webhook` (405) a `/api/unsubscribe` (400 bez tokenu) dosiahnuteľné bez proxy 401.
### Rozpracované / Pending
- Founder: `UNSUBSCRIBE_TOKEN_SECRET` (≥ 32 znakov, Production) vo Vercel projekte `realitka-ai` + Redeploy; potvrdiť existenciu `RESEND_API_KEY`. Do tej doby je outreach e-mail fail-closed.
- Founder: Q-01 testovací bounce / Resend delivery log.
- Právnik: základ obchodného e-mailu fyzickej osobe, odtlačok bez soli, retencia.
### Kľúčové súbory zmenené
- `docs/STATUS.md`: SESSION blok prepísaný na cieľ PROD aktivácia (4/6), poznámka k stavu.
- `memory/decisions.md`, `memory/session-summary.md`: PREPEND záznamy.
### Ďalší krok
Founder nastaví `UNSUBSCRIBE_TOKEN_SECRET` a spraví Redeploy; potom jedno overenie Q-01.

## Session 2026-10-23 (Agentic stacks review fixes)

### Dokončené
- #918: blocked workflow už nekončí exit 0; `PR_READY` vyžaduje otvorený artefakt; chýbajúci `previousState` je `invalid_transition`. Commit na `cursor/agentic-completion-gate-dd79`.
- #919: lokálne UI snímky Playwrightom (`visual-qa-pages.mjs`, exit 0) plus syntetický RGBA test. Chránené routy skončili na `/login`.
- #921: v reporte rozdelené overené list prices a unknown. Limity 0.5/5/25 a `applied: false` bez zmeny.
- #922: `revolis-orchestrate.mjs` volá `probeStacks`. `MISSING`/`FAILED`/`NOT_VERIFIED` nie sú úspech. JSON zásobník neprepisuje sondu.
- Rebase 919 na 918, 920 na 919, 921 na 920, 922 na 921. Bez merge a bez deploy.

### Rozpracované / Pending
- CI na nových headov v čase tohto zápisu ešte nie je prečítané.
- Nezávislá recenzia týchto opráv NOT_VERIFIED (písal ich ten istý agent).
- Haiku 4.5 sadzba v kóde (0.8/4) sa nezhoduje s prečítaným cenníkom ($1/$5) a ostáva unknown.
- `/dashboard` za prihlásením sa na snímke neukázal.

### Kľúčové súbory zmenené
- `scripts/ci/lib/verify-core.mjs`, `scripts/ci/revolis-verify.mjs`, `scripts/ci/lib/orchestrate.mjs`, `scripts/ci/revolis-orchestrate.mjs`
- `docs/reports/2026-10-23-agentic-prompt-stacks.md`
- `scripts/ci/fixtures/visual-qa/pages/`

### Ďalší krok
Po zelenom required CI na aktuálnom hede a po novej nezávislej recenzii môže founder povedať merge. Tento agent nemerguje.
RAU route: GO_REQUIRED BUILD revolis

## Session 2026-10-23 (Agentic Prompt Stacks)
### Dokončené
- Fáza 1 completion gate: `scripts/ci/lib/verify-core.mjs`, `scripts/ci/revolis-verify.mjs`. PR #918, commit `6c55672a`. Testy 33 pass.
- Fáza 2 visual QA: `scripts/ci/lib/visual-qa.mjs`. PR #919, commit `a8791653`. Testy 3 pass. Browser launch BLOCKED (chýba binárka).
- Fáza 3 API lifecycle: `scripts/ci/lib/api-lifecycle.mjs` + inventory JSON. PR #920, commit `57c4e5f2`. Testy 2 pass.
- Fáza 4 `selectRoute` v `packages/bus-core/src/cost-governor.ts`. PR #921, commit `1075b7c8`. Testy 22 pass, tsc exit 0. Limity nezmenené.
- Fáza 5 orchestrácia: `scripts/ci/lib/orchestrate.mjs`, `scripts/ci/revolis-orchestrate.mjs`. Testy 5 pass. Číslo PR je v popise po otvorení.
- Report na každej vetve: `docs/reports/2026-10-23-agentic-prompt-stacks.md`.
### Rozpracované / Pending
- CI na headov PR v čase zápisu NOT_VERIFIED.
- Nezávislá recenzia NOT_VERIFIED (ten istý agent písal aj testy).
- In-process prepojenie súrodeneckých modulov na vetve fázy 5 je NOT_VERIFIED: visual a lifecycle `module_absent`, completion a cost súbor existuje, ale probe bez výsledku nie je PASS.
- Screenshot v prehliadači BLOCKED.
### Kľúčové súbory zmenené
- viď PR #918–#921, vetva `cursor/agentic-orchestration-dd79` a `memory/decisions.md` (záznam 2026-10-23).
### Ďalší krok
Founder po zelenom CI na aktuálnom hede každého PR: merge v poradí #918, #919, #920, #921, potom PR fázy 5 (konflikty v reporte, `AGENTS.md` a riadku CI testov). Tento agent nemerguje.
RAU route: GO_REQUIRED BUILD revolis

## Session 2026-10-26 (GO marketing /blog + prvý článok)
RAU route: GO_REQUIRED BUILD revolis
### Dokončené
- `apps/marketing` `/blog` + `/blog/ceny-nehnutelnosti-2026-sadzby-nove-ltv` (TS dáta, markdown renderer, navy/gold chrome).
- Sitemap + `seo.test.ts` + `blog.test.tsx` + CRM verification; lokálny HTTP 200/404 smoke.
- Draft PR proti `main` (merge/deploy nie).
### Rozpracované / Pending
- Merge a nasadenie `revolis-marketing` čakajú na samostatné GO. Vercel Preview pre `cursor/*` je vypnutý.
### Kľúčové súbory zmenené
- `apps/marketing/lib/blog.ts`, `lib/markdown.tsx`, `lib/site.ts`, `app/blog/**`, `components/blog/BlogChrome.tsx`
- `apps/marketing/__tests__/{blog.test.tsx,seo.test.ts,palette.test.ts}`
- `apps/crm/tests/verification/marketing-blog.verification.test.ts`
- `docs/reports/2026-10-26-marketing-blog.md`
### Ďalší krok
Review draft PR; merge + deploy len na GO.

---
## Session 2026-10-22 (STENA doručiteľnosť a odhlásenie)
### Dokončené
- Kód: `apps/crm/src/proxy.ts` (verejné cesty), `lib/email/{suppression,unsubscribe-token}.ts`, `app/api/unsubscribe/route.ts`, `app/api/resend-webhook/route.ts` (bounce/complaint/suppressed), `lib/outreach-store.ts` (kontrola potlačenia + List-Unsubscribe), `lib/morning-brief/generators/email-html.ts` (podpísaný odkaz), `app/api/notifications/unsubscribe/route.ts` (len redirect).
- Migrácia (iba súbor, neaplikovaná): `supabase/migrations/20261022100000_email_suppressions.sql`.
- Testy: 58 PASS v 5 dotknutých súboroch, 164 PASS v susedných; lint, typecheck (53 ≤ 54), check-security čisté.
- GDPR + Constitution v2: `docs/architecture/gdpr-deliverability-unsubscribe-2026-10-22.md` (BUILD, override Q1).
### Rozpracované / Pending
- Founder GO: migrácia na PROD (skill `prod-migration`) → `UNSUBSCRIBE_TOKEN_SECRET` vo Vercel → nasadenie → merge #910 (po zelenom CI).
- Právnik: základ obchodného e-mailu fyzickej osobe, odtlačok bez soli, retencia.
- Q-01 (Resend delivery log) a Stripe krok C ostávajú na founderovi.
### Kľúčové súbory zmenené
- viď Dokončené + `docs/STATUS.md` (míľnik 7), `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
GO na aplikáciu migrácie + tajomstva + nasadenie (jedna stena), potom overenie jedným testovacím bounce.

---
## Session 2026-10-21 (REVERSE ENGINEERING & SYSTEM DISCOVERY v1.0)
### Dokončené
- `docs/discovery/2026-10-21/`: ARCHITECTURE, DATA_FLOWS, INTEGRATIONS, FINDINGS (29 nálezov, 3× P1), OPEN_QUESTIONS (31 otázok). Iba čítanie; žiadna zmena kódu, PROD ani env.
### Rozpracované / Pending
- Q-01: živé `curl -i` na `/api/resend-webhook` bez cookie (potvrdí/vyvráti F-02).
- Stripe krok C: founder pošle ID cien/kupónu, 7. webhook udalosť, A/B/C pre 21+; env + redeploy len na GO.
- Skill `gdpr-advisor` chýba (podmienka steny doručiteľnosti).
- Pricing testy po #908 nespustené (NOT_VERIFIED).
### Kľúčové súbory zmenené
- `docs/discovery/2026-10-21/*.md` (5 nových), `docs/STATUS.md` (SESSION blok), `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
Q-01 (read-only), potom GO na stenu „doručiteľnosť a odhlásenie".

---
## Session 2026-10-21 (merge origin/main do API Cost Governor)
### Dokončené
- `git fetch origin main` → `ddea820c`. Merge do `cursor/api-cost-governor-v1-0b41` mal textový konflikt len v `memory/decisions.md` a `memory/session-summary.md`.
- Obe strany zachované, najnovšie navrchu. `git diff --numstat origin/main -- memory/` pred týmto záznamom: decisions `19 0`, session `50 0`.
- Klasifikácia: `docs/reports/2026-10-21-merge-main-conflicts.md`. PR #847 sa do `main` nemerguje.
### Rozpracované / Pending
- Tri zámery v histórii ostávajú vedľa seba: checkout voľba A/B/C (seat/v2) verzus neskorší STRIPE-C (`STRIPE_PRICE_V3_SEAT_MONTHLY`); „GO B" cenníka nie je checkout voľba B; starší záznam hovorí, že `20261020050000` nie je v PROD, novší hovorí, že je. Tento beh to znova nemeral.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md`: oba logy.
- `docs/reports/2026-10-21-merge-main-conflicts.md`: klasifikácia.
### Ďalší krok
Live Stripe verify ostáva STOP, kým restricted kľúč nie je v prostredí inak než textom v chate. Samostatné GO.

## Session 2026-10-21 (CROSS-AGENT ENGINEERING v1.0)
### Dokončené
- `scripts/ci/revolis-verify.mjs`, `scripts/ci/lib/verify-core.mjs`: completion + plan-lint, 27 testov v `scripts/ci/__tests__/revolis-verify.test.mjs`, 8 mutácií.
- Skills `revolis-verify-completion`, `revolis-review-plan`; adaptéry `AGENTS.md`, `.cursor/rules/revolis-cross-agent.mdc`; kontrakt s auditom `docs/architecture/cross-agent-engineering-contract.md`.
- Zapojené do `scripts/ci/prepush-gate.sh` a CI (`saas-grade-pipeline.yml`, krok Test CI helper scripts).
### Rozpracované / Pending
- P1: identita nasadenia v `/api/healthz`, meranie ceny modelov, základná línia metrík (nič z toho nie je urobené).
### Kľúčové súbory zmenené
- viď vyššie; aplikácia ani PROD sa nemenili.
### Ďalší krok
Draft PR na review; merge až na GO foundera.

## Session 2026-10-21 (GO STRUCTURE-FIRST-1)
### Dokončené
- `CLAUDE.md`: Initialization číta `memory/INDEX.md` + prvý záznam session-summary, nie celý `/memory`; opis hookov zosúladený.
- `memory/INDEX.md` (nový), blok `TURN` v `memory/working-agreement.md`, `.claude/hooks/working-agreement.sh` (prompt = TURN + krátky POSTUP), `.claude/settings.json` (`autoCompactWindow: 200000`, bez WALL-RULES/progress.sh pri prompte).
- Hook bajty na správu: 4 884 → 1 561 B (zmerané).
- Skilly `.claude/skills/{merge-gate,prod-migration,wall-close}/SKILL.md`.
- `.mcp.json` prázdny (ruflo + onlinovo len lokálne); test `packages/mcp-onlinovo/src/ruflo-config.test.ts` upravený, README s príkazmi pre user scope.
### Rozpracované / Pending
- Podiel Messages po zmene nemeraný — porovnať Context panel v ďalšej session.
- Founder: pridať ruflo/onlinovo do user scope lokálne; `STRIPE_PRICE_V3_SEAT_MONTHLY` (Stripe krok C).
- `docs/STATUS.md` tabuľka blokov je stará (2026-10-02) — prepočítať pred uvedením čísla produktu.
### Kľúčové súbory zmenené
- `CLAUDE.md`, `memory/INDEX.md`, `memory/working-agreement.md`, `.claude/settings.json`, `.claude/hooks/working-agreement.sh`, `.mcp.json`, `.claude/skills/*`
### Ďalší krok
Stripe krok C: founder vytvorí LIVE cenu a nastaví `STRIPE_PRICE_V3_SEAT_MONTHLY` vo Vercel Production + redeploy.

---

## Session 2026-10-20 (GO PROD-MIGRACIE — uzavreté)
### Dokončené
- Obe migrácie sú v PROD a obe sú v ledgeri: `20261020050000` (BRI) a `20260617120000` (`uc_export_mapper`).
- Septembrová príčina dokázateľne preč: dve agentúry s tou istou `source_id` prejdú, duplicita v rámci jednej agentúry stále padá. Merané v PROD transakciou s ROLLBACK — `properties` 164 pred aj po, 0 testovacích riadkov.
- BRI počíta: `compute_bri_score` 12, `_v2` 16, `lead_scores` 0 → 2 riadky.
### Rozpracované / Pending
- `realvia_schema_health()` hlási kľúč podľa starého názvu indexu → odteraz `false` pri správnej schéme. Nikto ju nevolá; zastaralý signál, nie porucha.
- Skill `gdpr-advisor` z direktívy 5 neexistuje (`GO GDPR-ADVISOR`).
- Mŕtvy kód — mazanie blokuje harness.
- Stripe krok C: 0 %, váha 30.
### Kľúčové súbory zmenené
- `docs/reports/2026-10-20-prod-migracie-bri-a-source-id.md`: §8 uzavretie + dôkaz cross-tenant.
- `docs/STATUS.md`: míľnik 8 odškrtnutý, 8/8.
### Ďalší krok
`GO STRIPE-C` — jediný blok na 0 % s váhou 30; podľa Prime Directive má prednosť pred všetkým ostatným otvoreným.

## Session 2026-10-20 (CLOSE PROD MIGRATION 20260617120000 — preflight)
### Dokončené
- Read-only preflight v PROD: starý index preč, tenantový unique existuje, všetky DDL migrácie `20260617120000` potvrdené; remote história obsahuje `20261020050000`, nie `20260617120000` (`docs/reports/2026-10-20-prod-migracie-bri-a-source-id.md` §7).
- Návrh izolovaného testu tenantového indexu (5 prípadov), zatiaľ nespustený.
### Rozpracované / Pending
- `supabase migration repair 20260617120000 --status applied --linked` — nevykonané: CLI/link/token tu nie sú. Spúšťa founder lokálne.
### Kľúčové súbory zmenené
- `docs/reports/2026-10-20-prod-migracie-bri-a-source-id.md`: §7 dohrávka.
- `docs/STATUS.md`: míľnik 8 upresnený (zostáva otvorený).
- `memory/decisions.md`, `memory/session-summary.md`: PREPEND.
### Ďalší krok
Founder: `supabase link --project-ref ypgajkhqtbriqqmyawyv`, potom `migration list --linked`, `migration repair 20260617120000 --status applied --linked`, `migration list --linked`; výstup poslať.

## Session 2026-10-20 (GO PROD-MIGRACIE — zápis na PROD)
### Dokončené
- Migrácia `20261020050000` aplikovaná na PROD. Dôkaz nie je text funkcie, ale volanie: `compute_bri_score` → 12 aj na druhé volanie (vetva `ON CONFLICT`, ktorá predtým padala), `compute_bri_score_v2` → 16. `lead_scores` 0 → 2 riadky, `bri_score_history` 2 záznamy.
- Migrácia `20260617120000` aplikovaná okrem `DROP INDEX`: `profiles.import_*` (5 stĺpcov), `uq_profiles_uc_import_source`, `import_jobs_source_check` + `uc`/`realvia-json`, `idx_properties_tenant_source_unique` založený.
- Mapa všetkých ciest pred zápisom (tabuľky, funkcie, RLS × anon/authenticated, volajúci v kóde) + pre-flight na agregátoch: `docs/reports/2026-10-20-prod-migracie-bri-a-source-id.md`.
### Rozpracované / Pending
- **`DROP INDEX IF EXISTS public.idx_properties_source_id_unique;`** — jediný zostávajúci krok, blokuje bezpečnostná brána MCP (deštruktívny príkaz, potvrdenie sa do session nedostane; 60 s timeout a rollback, overené 3×). Founder v Supabase SQL editore. Kým sa nespustí, dve agentúry nemôžu mať tú istú inzerátovú id.
- `20260617120000` zámerne NEzapísaná v `schema_migrations` — ledger nemá tvrdiť viac, než je pravda. Po `DROP INDEX` zapísať.
- `realvia_schema_health()` hlási kľúč podľa starého názvu indexu; nikto ju nevolá (0 volajúcich) → zastaralý signál, nie porucha.
- Skill `gdpr-advisor` z direktívy 5 stále neexistuje (`GO GDPR-ADVISOR`).
### Kľúčové súbory zmenené
- `docs/reports/2026-10-20-prod-migracie-bri-a-source-id.md`: mapa ciest, pre-flight, dôkaz pred/po, zostávajúci krok.
- `docs/STATUS.md`: blok SESSION 7/8 (8. je blokovaný `DROP INDEX`).
### Ďalší krok
Founder spustí `DROP INDEX IF EXISTS public.idx_properties_source_id_unique;` v SQL editore; potom zapísať `20260617120000` do ledgera.

## Session 2026-10-20 (GO STRIPE-C — blokátor nájdený)
### Dokončené
- Zmeraný blokátor platieb: vo Vercel Production chýba `STRIPE_PRICE_V3_SEAT_MONTHLY` → checkout 503. Osem `STRIPE_PRICE_V2_*` v produkcii je mŕtvych (kód ich nečíta, cenník prešiel na v3).
- Zmeraný stav platieb: 7 agentúr, 0 so `stripe_subscription_id`. Jediné `active` je ručný `manual_plan`. Spor `DEC-20260925-001` uzavretý: cez Stripe platí 0.
- Overené, že kód je zelený (69/69) → blokátor je konfigurácia, nie kód.
- Opravené zastarané dokumenty: riadok Stripe v `docs/STATUS.md` („0 z 10 cien", „chýba webhook secret" — oboje neplatí) a plán `docs/plans/2026-10-16-stripe-krok-c-plan.md`.
### Rozpracované / Pending
- Founder: vytvoriť `revolis_v3_licence_month` v LIVE Stripe, pridať `STRIPE_PRICE_V3_SEAT_MONTHLY` do Vercelu, redeploy, poslať `GET /api/billing/checkout-config`.
- Nezmerané: hodnota `PRICING_V2_ENABLED` (nebola potrebná, nečítal som ju), aktívnosť legacy cien v Stripe, registrácia webhook endpointu a jeho 7 udalostí.
- `GO GDPR-ADVISOR`; mŕtvy kód (harness blokuje).
### Kľúčové súbory zmenené
- `docs/reports/2026-10-20-stripe-krok-c-blokator.md`: nový, celý rozpis s dôkazmi.
- `docs/STATUS.md`: riadok Stripe prepísaný na zmeraný blokátor, krok 1 konkretizovaný.
- `docs/plans/2026-10-16-stripe-krok-c-plan.md`: hlavička s opravou zoznamu premenných.
### Ďalší krok
Founder vytvorí cenu a pridá `STRIPE_PRICE_V3_SEAT_MONTHLY`; potom testovací nákup end-to-end.

## Session 2026-10-20 (speed / time-saving VP — CI ratchet)
### Dokončené
- `POST /api/ai/listing-from-photos` volá `incrementUsageMetric({ metric: "ai_openai_tokens", delta: input+output })` — Code Contract Guard na `91d02da7` padol (1 nové porušenie vs baseline 523).
- Lokálne `check-api-contract.mjs --ci` → 0 nových; listing-from-photos 17/17, po assertion 10/10.
### Rozpracované / Pending
- Draft PR #892 (bez merge). CI `Zmluva kódu` po tomto pushi. Flag PROD len na GO.
### Kľúčové súbory zmenené
- `apps/crm/src/app/api/ai/listing-from-photos/route.ts`: telemetry po úspešnom vision.
### Ďalší krok
Founder review #892; merge a `LISTING_FROM_PHOTOS_V0=1` len na výslovné GO.

## Session 2026-10-20 (speed / time-saving VP)
### Dokončené
- RAU route: GO_REQUIRED BUILD revolis (merge/PROD/secrets/pricing v zadaní; tie kroky som neurobil).
- Roadmap: `docs/strategy/2026-10-20-speed-time-saving-roadmap.md` — audit vs AIRAmax (exists / partial / missing).
- Phase 1: `POST /api/ai/listing-from-photos` za `LISTING_FROM_PHOTOS_V0` (default OFF), auth + tenant + `listingDescription` kredit, mock adapter.
- UI `/inzerat-generator` ukáže fotky len pri zapnutom flagu.
- Landing copy (SK) okolo rýchlosti; ceny v3 a navy+gold paleta nedotknuté; žiadny klaim Phase 1 / Studio.
- Testy: CRM 3591 passed (bez RLS/DB), marketing 61/61; oba next build zelené.
### Rozpracované / Pending
- Draft PR (bez merge). Zapnutie `LISTING_FROM_PHOTOS_V0=1` na PROD len na GO foundera.
### Kľúčové súbory zmenené
- `docs/strategy/2026-10-20-speed-time-saving-roadmap.md`: audit + fázy.
- `apps/crm/src/app/api/ai/listing-from-photos/route.ts`: flag + auth + tenant + kredity.
- `apps/marketing/public/index.html`: hero/benefity na rýchlosť.
### Ďalší krok
Founder review draft PR; merge a PROD flag len na výslovné GO.
RAU route: GO_REQUIRED BUILD revolis

## Session 2026-10-16 (Stripe verify — placeholder, bez API)
### Dokončené
- `git pull origin cursor/api-cost-governor-v1-0b41`: Already up to date, HEAD `760d5530`.
- `STRIPE_SECRET_KEY` ostal UNSET. Placeholder `rk_live_...` sa do env nezapísal a verify skript sa nespustil.
### Rozpracované / Pending
- Live počty seat a v2 cien neznáme. B neaktivované. Odporúčanie: A, kým nie je skutočný restricted kľúč mimo chatu.
### Kľúčové súbory zmenené
- `docs/reports/2026-10-15-stripe-verify-prices-readonly.md`: druhý pokus bez HTTP.
### Ďalší krok
Restricted kľúč musí byť v prostredí inak než textom v chate. Potom `bash scripts/ops/stripe-verify-prices.sh` a hneď unset.

## Session 2026-10-15 (Stripe verify C — STOP, kľúč chýba)
### Dokončené
- `docs/reports/2026-10-15-stripe-verify-prices-readonly.md`: `env -u STRIPE_SECRET_KEY bash scripts/ops/stripe-verify-prices.sh` exit 2. Žiadny GET na Stripe. Restricted `rk_live_` kľúč nie je v procese ani v env súboroch. `apps/crm/.env.local` má len triedu `sk_test` a nespúšťal sa. Stripe MCP needsAuth, nepoužitý.
### Rozpracované / Pending
- Live počty seat a v2 cien neznáme. Vercel env nečítaný. B neaktivované. Odporúčanie kým nie je výpis: A.
### Kľúčové súbory zmenené
- `docs/reports/2026-10-15-stripe-verify-prices-readonly.md`: STOP bez tajomstva.
### Ďalší krok
Restricted kľúč (Prices: Read) musí byť v prostredí inak než vložením do chatu. Potom znova ten istý skript.

## Session 2026-10-15 (odporúčanie checkout A/B/C)
### Dokončené
- Odporúčanie zapísané do `docs/reports/2026-10-15-checkout-env-01-founder-checklist.md`: najprv C (read-only Stripe verify). Ak výpis stále nemá seat ani v2 Price ID, zvoliť A. B až s pomenovaným v2 cenníkom a klientom, ktorý dnes platí kartou.
### Rozpracované / Pending
- Founder ešte nevybral A/B/C. Live Stripe a Vercel env ostávajú nečítané.
### Kľúčové súbory zmenené
- `docs/reports/2026-10-15-checkout-env-01-founder-checklist.md`: spresnené odporúčanie.
### Ďalší krok
Founder spustí `bash scripts/ops/stripe-verify-prices.sh` s restricted kľúčom na čítanie a výstup uloží do nového reportu. Kľúč nepatri do chatu.

## Session 2026-10-15 (API Cost Governor v1 + checkout checklist)
### Dokončené
- `packages/bus-core/src/cost-governor.ts`: ALLOW/WARN/DOWNGRADE/ESCALATE/BLOCK, prázdny default katalóg, odhad oddelený od actual.
- `scripts/bus/consume.ts`: CLI brána pred plateným spawnom. Knižničný `runConsumer` bez `costGate` sa nemení.
- Testy: 53/53 a plný bus beh 227/227 pod `NODE_OPTIONS=--experimental-strip-types` (Node v22.14.0). `npm run bus:test` na tomto Node bez flagu padá na `.ts` extension (exit 1). `tsc -p packages/bus-core/tsconfig.json --noEmit` exit 0.
- `docs/reports/2026-10-15-api-cost-governor-v1.md`
- `docs/reports/2026-10-15-checkout-env-01-founder-checklist.md` — read-only, žiadne Price ID.
### Rozpracované / Pending
- CRM LLM cesty Governorom nepokryté.
- File ledger nie je bezpečný pre dva OS procesy.
- CHECKOUT-ENV-01 čaká na foundera (voľba A/B/C). Live Stripe a Vercel env dnes nečítané.
- Merge a deploy nerobené.
### Kľúčové súbory zmenené
- `packages/bus-core/src/cost-governor.ts`: nová USD politika.
- `scripts/bus/consume.ts`: costGate pred executorom.
- `memory/decisions.md`: engineering justification.
### Ďalší krok
Founder zvolí A (checkout zostane zatvorený), B (človek založí v2 ceny) alebo C (najprv read-only Stripe verify). Odporúčanie je C. Samostatné GO. Agent ceny nevytvára.
## Session 2026-10-19 (GO PR1 Cenník v3)
### Dokončené
- Draft PR #884 `feat/pricing-v3` (needs-founder, NEMERGOVAŤ): licencia podľa počtu maklérov (start 25 €, team 65 €, office 65 € + 9 € × (n−5), network 110 €/170 € vzorec), mesačne ×1,2, ročne 12×, akcia 9/12 do 2026-12-31T22:59:59Z cez kupón, balíky 50–300 a kredit 0,75 €, `PRICING_PUBLIC_ENABLED` (predvolene vypnuté), garancia „100 % do 30 dní", Stripe katalóg/skripty/verify s tiers + kupónom, `docs/reports/STRIPE-GO.md`. Lokálne: vitest 3530 passed (padá len 9 súborov vyžadujúcich lokálnu DB), tsc 54 = baseline, ratchet 0 nových. Metóda: základ + 3 paralelné vetvy (billing / skripty / UI), spojené do jednej.
- Balík E (search_path) aplikovaný v PROD 2026-10-18 (36/36 PASS pred aj po).
### Rozpracované / Pending
- CI na #884 nebehol; konflikt s #845/#879 v `credits-billing-v2.ts` (odporúčanie: #845/#879 mergnúť skôr); medzery mimo PR: `saas-ops.ts` planKey bez quantity, cron `credits-grant/expire` select, `apps/marketing` staré ceny, garancia `reason` povinný.
- Stripe live skript spúšťa iba founder po merge; poradie test → verify → live → verify → Vercel env → flagy.
### Ďalší krok
Founder: merge #845/#879 → #884 po zelenom CI; potom test mode → verify → live podľa `docs/reports/STRIPE-GO.md`.

## Session 2026-10-18 (GO E-APPLY + Stripe 60 min)
### Dokončené
- Balík E `search-path-close` APLIKOVANÝ v PROD (`ypgajkhqtbriqqmyawyv`): verify-before 36/36 PASS pred, jedna transakcia, verify-after 36/36 PASS po; 11 SECDEF funkcií má `search_path` (match_* s `extensions`), ACL nezmenené, 0 SECDEF funkcií v public bez `search_path`. Rollback: `docs/ops/prod-packages/search-path-close/rollback.sql` (`GO E-ROLLBACK`). Smoke `match_leads` (manuálny, service_role) nespustený.
- `docs/runbooks/stripe-go-live-60min.md`: kritická cesta 60 min s linkami (kľúč → verify → webhook → ceny → Tax → nákup → overenie).
### Rozpracované / Pending
- GO STRIPE-VYHODNOTENIE čaká na výstup `stripe_verify_prices.py` a screenshot webhook udalostí; merge #879 → #845 a #880 (founder, zelené CI).
### Ďalší krok
Founder: kroky 1–3 z `docs/runbooks/stripe-go-live-60min.md`.

## Session 2026-10-17 (GO VLNA-2B)
### Dokončené
- B1: príčina červeného CI na #845 = testy bez mocku `subscriptions.retrieve` (6 failed → 66 passed, credits-billing-v2 68 passed). Produkčný kód OK. Draft PR #879 (base = vetva #845). `unpaid`/`incomplete_expired` → canceled/free je zámerná zmena #845 — čaká na potvrdenie foundera.
- B2: `api/search/semantic` volá `match_*` cez `createAdminClient()` + post-filter `agency_id` (RPC je SECURITY DEFINER bez tenant filtra), 4 testy. B3: z 6 trás 4 už gated v POST, zatvorená diera v `starter-pack/download` (dev secret v produkcii, preskočená kontrola nákupu), `route-gates.md` prepočítaný. Draft PR #880.
### Rozpracované / Pending
- CI na #879 a #880; podpis/typ `id` výstupu `match_*` v PROD neoverený; DB zmena `p_agency_id` do `match_*`; GET health na uc/realsoft/realvia import (PUBLIC-BY-DESIGN?); overiť `STARTER_PACK_DOWNLOAD_SECRET` vo Verceli; #859 asserty CAS; `billing/checkout-config` nedotknuté.
- tsc 54 vs baseline 52 — rozdiel mimo zmenených súborov, nevysvetlený.
### Kľúčové súbory zmenené
- (v #879/#880) pricing-v2 testy; api/search/semantic/route.ts; starter-pack/download-token.ts; scripts/ops/route-gates.mjs; docs/audit/route-gates.md
### Ďalší krok
Po zelenom CI: founder merguje #879 → #845; #880. Potom `GO E-APPLY` alebo výstup verify → `GO STRIPE-VYHODNOTENIE`.

## Session 2026-10-16 (GO VLNA-2A, A1–A4)
### Dokončené
- A1 (read-only review): #845 CI červené na heade `79a0e742` (Lint/test/build: `billing-store-pricing-v2.test.ts:109,117`, `tests/integration/pricing-v2-e2e.test.ts:533` — chýba mock `subscriptions.retrieve`), branch behind main; live `unpaid`/`incomplete_expired` → free je zmena správania na potvrdenie. #859 CI zelené, OK; doplniť asserty na `.eq` CAS predikáty a overiť NOT NULL `purchased_credits_balance`.
- `docs/runbooks/stripe-verify-windows.md`: PowerShell/cmd postup; skript číta kľúč len z `STRIPE_SECRET_KEY`, nevypisuje ho; seat skupina 79/71/63 je pri `PRICING_V2_ENABLED=true` legacy (Vercel Production: true od 8. 10., podľa screenshotu foundera).
- `docs/ops/prod-packages/search-path-close/` (balík E, NEAPLIKOVANÝ): 11 SECDEF funkcií bez `search_path`; ACL bez zmeny; match_* s `extensions`; `get_supply_demand_gap` ostáva pre authenticated; verify-before 36/36 PASS v PROD.
- `docs/decisions/2026-10-16-portal-orphans.md`: odporúčanie `GO PORTAL-B` (portal tabuľky len authenticated + CHECK proti PII), `GO ORPHAN-ARCHIVE` (187 sirôt → archív).
### Rozpracované / Pending
- Známa chyba mimo E: `api/search/semantic` volá `match_leads/properties` session klientom (EXECUTE odobral balík C → ILIKE fallback).
- Zdroj septembrových sirotských `activities` (2 riadky) neznámy; skontrolovať trigger pri DELETE pred ORPHAN-ARCHIVE.
- Founder: výstup `stripe_verify_prices.py`, zoznam udalostí webhooku, Tax.
### Kľúčové súbory zmenené
- docs/runbooks/stripe-verify-windows.md, docs/ops/prod-packages/search-path-close/*, docs/decisions/2026-10-16-portal-orphans.md, docs/STATUS.md (blok SESSION)
### Ďalší krok
Founder: `GO E-APPLY` / `GO PORTAL-B` / `GO ORPHAN-ARCHIVE` alebo pošli výstup verify → `GO STRIPE-VYHODNOTENIE`.

## Session 2026-10-16 (GO STRIPE-C-PLAN)
### Dokončené
- `docs/plans/2026-10-16-stripe-krok-c-plan.md`: read-only audit kroku C. Kód v2 zapojený (checkout → webhook → lifecycle), 116/116 testov; Vercel Production má 8 plánových `STRIPE_PRICE_V2_*` + secret + webhook secret (len prítomnosť); PROD: 7 agentúr, 0 Stripe subscription. STATUS „0 z 10 cien" je zastaraný.
- LIVE-SMOKE balíka D potvrdený: `record_brief_open` → 204 z Vercel `node`.
### Rozpracované / Pending
- Od foundera: výstup `stripe-verify-prices.sh`, zoznam udalostí webhooku, Stripe Tax s účtovníčkou, hodnota `PRICING_V2_ENABLED`.
### Ďalší krok
Po vstupoch: vyhodnotiť 8 plánových cien a opraviť STATUS Stripe bloku.

## Session 2026-10-14 (GO BALIK-D)
### Dokončené
- PR #846 (draft): 7 SECURITY DEFINER RPC volané cez service role (price-trail, BRI v1/v2, brief tracking, 2 cron-y) + balík D `docs/ops/prod-packages/secdef-callers-close/` (SQL NEAPLIKOVANÝ). tsc 52→52 (žiadna v zmenených súboroch), vitest 200/200, ratchet 0 nových.
- PROD (SELECT): stav pred = EXECUTE anon+authenticated na všetkých 7, bez search_path, bez DB-interných volajúcich; Vercel Production má SUPABASE_SERVICE_ROLE_KEY.
- #846 zmergovaný (`ce2be49`), Vercel Production READY, balík D aplikovaný v PROD, verify-after 23/23.
- LIVE-SMOKE (2026-10-16): pixel `/api/morning-brief/track/open` vrátil GIF; Supabase edge logy ukazujú `POST /rest/v1/rpc/record_brief_open` → 204 (06:14, 06:16 UTC) z `node`. Po REVOKE pre anon/authenticated to potvrdzuje volanie cez service role.
### Rozpracované / Pending
- (vybavené: merge #846 a D-APPLY.)
- search_path na už zatvorených funkciách (treba prejsť telá); arbitrage-scan číta arbitrage_config anon klientom (0 riadkov, existujúci stav).
### Kľúčové súbory zmenené
- apps/crm/src/lib/{price-trail,bri,events}/…, 4 route: rpc cez createAdminClient.
### Ďalší krok
Merge #846 po zelenom CI, potom GO D-APPLY.

## Session 2026-10-13 (GO MAP-B-REST)
### Dokončené
- `docs/ops/prod-packages/rls-rest-close/`: mapa ciest + balík C (verify-before/apply/verify-after/rollback), NEAPLIKOVANÝ; PROD čítaný iba SELECT-mi.
- Nález: 33 SECURITY DEFINER funkcií; `match_leads/match_properties/rls_audit_snapshot` + 4 trigger funkcie bez volajúceho → REVOKE v C. `add_price_point`, `compute_bri_score(_v2)`, `record_brief_*`, cron RPC volá session/anon klient → balík D (kód + SQL spolu).
- `activities`: 194 riadkov bez agency_id, 7 priraditeľných, 187 sirotských (nemažú sa).
### Rozpracované / Pending
- Balík C APLIKOVANÝ v PROD na `GO REST-CLOSE`, verify-after 19/19 ok (viď `DOKAZ-APPLY-2026-10-13.md`). Lokálny test skriptov nebol (zamietnutý); overené až PROD behom.
- Balík D (kód+SQL), rozhodnutie o verejnosti `portal_listings` (`profile_id IS NULL`), osud 187 sirotských activities.
### Kľúčové súbory zmenené
- docs/ops/prod-packages/rls-rest-close/*: balík C.
### Ďalší krok
Balík D (kód + SQL: add_price_point, compute_bri_*, record_brief_*, cron RPC, search_path).

## Session 2026-10-13 (GO VERIFY-PROD)
### Dokončené
- `docs/ops/prod-packages/VERIFY-PROD-2026-10-13.md`: PROD (iba SELECT) — balík A už aplikovaný, `verify-after.sql` 27/27 ok; cieľ balíka B (agency_id IS NULL politiky) už zatvorený.
### Rozpracované / Pending
- Zostávajúce B nálezy (rls_audit_snapshot, secdef search_path, match_* anon, activities NULL agency_id) — každý vlastné GO.
### Kľúčové súbory zmenené
- docs/ops/prod-packages/VERIFY-PROD-2026-10-13.md: dôkaz.
### Ďalší krok
GO na read-only mapu + balík pre zostávajúce B nálezy.

## Session 2026-10-09 (AGENTIC-WAVES plán, Vlna 0 + Vlna 1 zmergovaná)
### Dokončené
- `docs/plans/2026-10-09-agentic-waves.md`: plán vĺn WP-1…WP-10 + výsledky Vlny 0 (4 audity P01, výskum trhu cez WebSearch).
- Rozhodnutia foundera: platí **1 kancelária** (nie 3), cenník draft #822 len ako vstup, ceny/Stripe/billing mimo vĺn, všetky 4 oblasti.
- **Vlna 1 zmergovaná do `main` (founder: „merguj blok 1"), každý PR squash, zelené CI, obsah overený na `origin/main`:** #836 WP-1 pravdivé čísla (bez 180 000 € a DEMO_SIGNALS), #837 WP-3 čítač `inbound_mail_outcomes`, #839 WP-4 inventár trás (`scripts/ops/route-gates.mjs`, `docs/audit/route-gates.md`), #838 WP-2 ghostwriter + confirm-viewing cez `authorizeSend`, #840 WP-5 návrh Strážcu follow-upu (verdikt BACKLOG), #841 WP-6 PROD balíky (`docs/ops/prod-packages/**`, neaplikované).
- CI nachytalo dve moje chyby, obe opravené pred mergom: nový endpoint bez povinného `incrementUsageMetric` (zmluva API trás), a existujúci test confirm-viewing bez mocku `getCurrentProfile`.
- Nič sa nenasadilo cez P18, PROD sa nemenil, nič sa neodoslalo, Stripe nedotknutý. (Merge do `main` spúšťa produkčný build Vercelu.)
### Rozpracované / Pending
- **WP-1b:** UI `ForecastRiskStrip.tsx` a `pipeline-forecast-panel.tsx` stále ukáže „0 EUR" / „~€0 v riziku" pri leade bez rozpočtu (mimo write-setu WP-1); `DEFAULT_TARGET_PIPELINE = 500_000` je tiež predvolená konštanta.
- **WP-2:** ghostwriter a viewing používajú požičané action ID (`outreach.email.send`, `followup.*.send`); čisté riešenie = nové ID v `packages/control-contract/actions.ts`. Dvojklik nemá claim; vlastníctvo `letterHtml` neoverené.
- **WP-4:** po merge #837 pribudla trasa (233), `docs/audit/route-gates.md` treba prepočítať; 6 trás UNGATED/UNKNOWN + 8 „len cez proxy" na manuálne P14.
- **WP-5:** korekcia auditu: „prvá reakcia" existuje ako `lead_events.contact_attempted` (len tlačidlá Volať/E-mail, stav v PROD neznámy); `agent-specs.ts` má 7 agentov, nie 4. `lib/agents/followup/engine.ts` má natvrdo meno referenčného klienta (porušuje pravidlo 2 CLAUDE.md).
- **WP-6:** `verify-before.sql` čaká na PROD (`GO VERIFY-PROD`); rozpor, či `lead_demands` už je v PROD (STATUS vs. zadanie).
- Nesedí: MRR 597 € z 3 kancelárií (`DEC-20260925-001`) vs. 1 platiaca kancelária; 27 vs. 28 z 40 ciest; PR #822 sa medzi otvorenými PR nenašiel.
- Starý Firecrawl API kľúč (`fc-7b89…1398`) sa objavil v screenshote v chate, treba ho zrušiť; Perplexity čaká na API kľúč; cloud blokuje `realvia.sk`, `mcp.firecrawl.dev`, `api.perplexity.ai`.
### Kľúčové súbory zmenené
- `docs/plans/2026-10-09-agentic-waves.md`, `memory/session-summary.md`, `memory/decisions.md`, `docs/STATUS.md` (len riadok hlavičky).
- Vlna 1 (už v `main`): viď PR #836–#841.
### Ďalší krok
Stripe krok C zostáva blokátor č. 1. Z vĺn: rozhodnutie o WP5-FG-0 (merať, nestavať) a o `GO VERIFY-PROD` pre balíky WP-6.

## Session 2026-10-05 (GMAIL-CONNECT)
### Dokončené
- Migrácia `agency_gmail_inbound_seen` aplikovaná v PROD (overené). Dual-run kontrola: nezačal (0 behov, secrets chýbajú); 1. 10. nešlo o stratený dopyt (Nestor Capital, 26,7 MB príloha).
- GMAIL-CONNECT: `gmail-connect.ts`, `gmail-connect-store.ts`, trasy `integrations/gmail-inbound/*`, karta v Integráciách, pull z DB po agentúrach, migrácia `20261005100000`, 2 strážcovia, 13 mutácií.
- PR #813 (draft): Dodatok č. 1 k DPA (návrh). Gmail koncept pre Smolka prepracovaný (body 1 a 2 pre neprogramátora), neodoslaný.
### Rozpracované / Pending
- Aplikovať migráciu `20261005100100` v PROD (GO). Google redirect URI + env (`GMAIL_INBOUND_STATE_SECRET`, `GMAIL_INBOUND_TOKEN_KEY`) + GitHub secrets.
- Rozhodnúť spúšťač (GitHub beží každé 3–4,5 h): Vercel Pro alebo Cloudflare cron.
- Overiť, kto je `owner` profil agentúry Smolko; ak nie Smolko, treba pozvánkový odkaz.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/inbound/gmail-connect*.ts`, `apps/crm/src/app/api/integrations/gmail-inbound/*`, `apps/crm/src/lib/inbound/gmail-pull.ts`, `apps/crm/supabase/migrations/20261005100100_agency_gmail_inbound_oauth.sql`.
### Ďalší krok
GO na migráciu v PROD a rozhodnutie o spúšťači.
## Session 2026-10-20 (preflight audit dodávky + tri opravy na PROD-ceste)
### Dokončené
- `docs/reports/2026-10-18-vlna-a-realvia-zlyhania.md`, `…-vlna-b-mrtvy-kod-a-fantomy.md` — vlny A/B prepísané z meraných dát (#882).
- `apps/crm/src/lib/realvia/failureKinds.ts` + `metrics.ts` + `processQueue.ts` — druh zlyhania do `realvia_metrics.meta`, bez migrácie (#885 → `26eafd9`).
- `docs/reports/2026-10-20-preflight-audit-dodavky.md` — read-only audit A–J; hypotéza „PR sa hromadia" vyvrátená (800/728/24), skutočné hrdlo je medzera merge→účinok.
- `apps/crm/src/lib/ops/cron-run.ts` + `__tests__/derive-cron-status.test.ts` — `cron_runs` už nehlási `failed` pri legitímnom „nič na výstupe" (#888 → `d25c101`).
- `apps/crm/supabase/migrations/20261020050000_bri_onconflict_lead_id.sql` + `tests/verification/bri-onconflict.verification.test.ts` — obe skórovacie funkcie cielia na `ON CONFLICT (lead_id)` (#889 → `5ab3da4`).
### Rozpracované / Pending
- Migrácia `20261020050000` je na `main`, NEAPLIKOVANÁ na PROD — čaká na `GO PROD-MIGRACIE`. Kým sa neaplikuje, BRI v PROD stále padá.
- `20260617120000` (globálny → tenantový unique na `properties.source_id`) rovnako neaplikovaná.
- Skill `gdpr-advisor` z direktívy 5 neexistuje — brána `GO GDPR-ADVISOR`.
- Mŕtvy kód (`LeadService.ts`, `EventStore.ts`, `002_event_store.sql`, `LeadsRepository.ts`, `SupabaseLeadsRepository.ts`) — mazanie blokuje harness.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/ops/cron-run.ts`: `written === 0 && failed === 0` → `empty`, nie `failed`.
- `apps/crm/supabase/migrations/20261020050000_bri_onconflict_lead_id.sql`: patch živej definície cez `pg_get_functiondef`, v `BEGIN/COMMIT`, s `RAISE EXCEPTION` a post-checkom.
- `docs/STATUS.md`: blok SESSION prepísaný na cieľ tejto session (predtým hlásil 100 % k marketingovému recoloru).
### Ďalší krok
`GO PROD-MIGRACIE` — aplikovať `20261020050000` na PROD s mapovaním ciest a dôkazom pred/po; bez toho zostáva BRI rozbité napriek zmergovanej oprave.

## Session 2026-10-07 (REALVIA-SEC-01)
### Dokončené
- `apps/crm/src/lib/realvia/validate.ts`: `identifikator*` sa už neukladá do logov ani do `realvia_webhook_logs.headers_json` — boli to PRIMÁRNE produkčné credentials Realvie, redakcia ich nepokrývala. Prefixová kontrola, nie zoznam mien.
- `apps/crm/src/lib/realvia/validate.test.ts`: pôvodný test PRIKAZOVAL výpis credentialu (`toBe('id1')`) — diera bola zamknutá testom. Prepísané + test na opačnú stranu (diagnostické hlavičky sa nesmú zožrať).
- `apps/crm/src/app/api/webhooks/realvia/route.ts`: `?dump=headers` za `CRON_SECRET` (bol verejný; vypisoval Vercel metadáta nasadenia). Verejný health check bez parametra zostáva.
- `apps/crm/src/app/api/webhooks/realvia/__tests__/route.diag-auth.test.ts`: nový, 6 testov vrátane fail-closed bez `CRON_SECRET`.
- `apps/crm/src/lib/infra/platform-heartbeat.ts`: +4 metriky (pending/failed front, posledný beh workera, properties za 24 h) a +2 signály (`realvia_queue_failed_jobs`, `realvia_worker_stale_2h`). Heartbeat dovtedy videl len PRÍTOK webhookov, nie ich SPRACOVANIE.
- Audit Solovho (ChatGPT) plánu: 3 body platné, 1 nereprodukovateľný (lint/build blokery — lint exit 0, CI zelené), 1 nález, ktorý plán minul (credentials v logoch).
### Rozpracované / Pending
- PR #816 (záznam „2260") — zelené, `behind`, čaká na foundera: A „Update branch"+Merge, B `GO auto-merge`, C necháť ležať.
- Autorizovaný Realvia E2E smoke — potrebuje produkčný `CRON_SECRET` ako env premennú session (nie v chate).
- Či Realvia posiela na správnu URL (`app.revolis.ai`) — z repa neoveriteľné, živý probe zamietnutý.
- `STRIPE-C` stále na 0 %, váha 30 — podľa Prime Directive ďalší v poradí.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/realvia/validate.ts`: redakcia `identifikator*`, `token`, `api-key`.
- `apps/crm/src/app/api/webhooks/realvia/route.ts`: diagnostika za operátorskou bránou.
- `apps/crm/src/lib/infra/platform-heartbeat.ts`: Realvia worker + front rady v heartbeate.
- `apps/crm/src/lib/guardian/__tests__/guardian.test.ts`: fixture doplnený o nové polia.
### Ďalší krok
`GO STRIPE-C` — jediný blok na 0 % s váhou 30.

## Session 2026-10-20 (marketing navy + gold paleta)
### Dokončené
- RAU route: AUTO-SAFE CONTENT revolis. PR #878 už merged — SEO súbory netknuté.
- Tokeny `apps/marketing/public/palette.css`; aplikované na `/`, `/demo`, `/balik`, landing-v2.
- Contrast AA nameraný (headline 16.58, CTA 9.50). Vitest 60/60, `next build --webpack` zelený.
- Before/after screenshoty desktop+mobile v `/opt/cursor/artifacts/{before,after}/`.
- Report: `docs/reports/2026-10-20-marketing-gohouse-palette.md`. Draft PR, bez merge.
### Rozpracované / Pending
- Merge len na founder GO. Preview pre `cursor/*` je vypnutý.
### Kľúčové súbory zmenené
- `apps/marketing/public/palette.css`: zdroj tokenov.
- `apps/marketing/public/index.html`: kampaň `/` remapovaná na tokeny (copy/ceny/CTA/SEO bez zmeny).
- `apps/marketing/app/{globals,landing-v2,demo/demo,balik/balik}.css`: spotreba tokenov.
- `apps/marketing/__tests__/palette.test.ts`: AA + no-pilot + CTA guard.
### Ďalší krok
Founder review draft PR; merge len na GO.
RAU route: AUTO-SAFE CONTENT revolis.

## Session 2026-10-19 (REALVIA-PRICINY)
### Dokončené
- #882 zmergované (squash `060c5f4`), obsah overený priamo na `main`: `83,41` v matici = 1, staré tvrdenie „1 287 zlyhalo (45 %)" = 0, oba reporty prítomné, `session-summary.md` 3 847 riadkov (nič zmazané). #864 zavreté ako **nahradené**, s komentárom prečo.
- **Príčina zlyhania sa zapisuje BEZ migrácie.** Mýlil som sa, že treba stĺpec: `realvia_metrics.meta` je `jsonb` a existuje — worker tam písal natvrdo `meta: {}`. Nové: `failureKinds.ts` (uzavretá množina 7 druhov), `tallyRealviaFailures(results)` v dávke, `buildMetricsMeta` v `metrics.ts`.
- 13 unit testov + 6 verifikačných pinov zelených. Pin „worker už nepíše `meta: {}`" dokázaný **v oboch smeroch** (po dočasnom vrátení literálu padol, po obnovení prešiel).
- **ZMERANÉ v PROD:** `idx_properties_source_id_unique` je UNIQUE na `properties.source_id` SAMOTNOM a platí; `idx_properties_tenant_source_unique` neexistuje; `20260617120000` nie je v `schema_migrations`. **Dve agentúry nemôžu mať tú istú inzerátovú id** → zmeraná príčina septembrovej chyby `duplicate key`.
- **ZMERANÉ:** 138 migrácií v repe vs 78 v `schema_migrations`; najnovšia aplikovaná je, chýbajú veci v strede → aplikovalo sa výberovo.
- Z matice odstránený zastaraný duplicitný riadok „Gmail pull" („chýba plánovač v repozitári"), ktorý si protirečil s riadkom pod ním.
### Rozpracované / Pending
- **Zmazanie mŕtveho kódu zablokoval harness** (`[Irreversible Local Destruction]` na `git rm`): `LeadService.ts`, `EventStore.ts`, `002_event_store.sql` + osirené `LeadsRepository.ts`, `SupabaseLeadsRepository.ts`. Nič sa nezmazalo. Potrebuje povolenie foundera.
- **Aplikovať `20260617120000` na PROD — čaká na GO.** Pre-flight: unique na `source_id` implikuje unique na trojici, takže index nemôže naraziť na dáta; migrácia je inak aditívna (`ADD COLUMN`, `IF NOT EXISTS`), bez `DROP COLUMN`.
- Stále na founderovi: `RESEND_API_KEY`, šesť `GOOGLE_GMAIL_INBOUND_*`, Stripe live katalóg → `STRIPE_PRICE_V2_*` → `PRICING_V2_ENABLED`, export z Realvie.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/realvia/failureKinds.ts`: nový — klasifikácia zlyhaní na 7 stabilných druhov + `tallyRealviaFailures`.
- `apps/crm/src/lib/realvia/metrics.ts`: `meta: {}` → `buildMetricsMeta(row)`, nové pole `failures`.
- `apps/crm/src/lib/realvia/processQueue.ts`: dávka posiela spočítané druhy zlyhaní do metrík.
- `apps/crm/tests/verification/realvia-failure-cause.verification.test.ts`: nový — 6 pinov vrátane „žiadna novšia migrácia nezaloží globálny unique na `properties (source_id)`".
- `docs/reports/2026-10-19-properties-source-id-globalny-unique.md`: nový — zmeraný rozpor schémy + pre-flight.
- `docs/architecture/capability-truth-matrix.md`: riadok Realvia doplnený o zmeranú septembrovú príčinu; zmazaný protirečivý riadok Gmail pull.
### Ďalší krok
Rozhodnutie foundera: aplikovať `20260617120000` na PROD (odblokuje import tej istej inzerátovej id pre druhú agentúru), alebo len samotný index ako minimálna migrácia.

## Session 2026-10-20 (PREFLIGHT AUDIT + CRON-TRUTH-01)
### Dokončené
- Phase Zero read-only preflight podľa META-PROMPT v2.0; pracovný strom nedotknutý.
- **Hypotéza „PR sa hromadia" VYVRÁTENÁ:** 800 PR / 728 zmergovaných / 24 otvorených (3 %) za 5 mesiacov.
- **Skutočné hrdlo zmerané:** medzera merge→účinok. 51 behov cronov za 14 dní, 1 `ok`. PROD: 0 Stripe predplatných, 0 trialov, 0 self-serve, 0 `outbound_messages`, 1 `events`, 1 lead za 14 dní. Migrácie 138 vs 78.
- **Nový P1:** `compute_bri_score` → `ON CONFLICT (profile_id, lead_id)` bez zodpovedajúceho constraintu (`lead_scores` má len `UNIQUE (lead_id)`), padá 3 z 3.
- **Bezpečnosť: 3 zo 4 „nálezov" vyvrátené** — 36× `rls_enabled_no_policy` je fail-closed INFO; `profile_agencies_for_auth()` filtruje cez `auth.uid()`; `get_valuation_tenant()` je zámerne verejná. Reálny WARN: vypnutá ochrana proti uniknutým heslám.
- **CRON-TRUTH-01:** `deriveCronStatus` už nehlási `failed`, keď beh kandidátov zvážil a legitímne nemal čo robiť. 25/25 testov, regresia dokázaná v oboch smeroch.
### Rozpracované / Pending
- Draft PR CRON-TRUTH-01 — čaká na „merguj N".
- #885 otvorený, zelený, `behind` — čaká na „merguj 885".
- `GO SOURCE-ID-INDEX`; oprava `compute_bri_score` migráciou; povolenie zmazať mŕtvy kód.
- Stripe krok C, `RESEND_API_KEY`, 6× `GOOGLE_GMAIL_INBOUND_*` — bez nich sa „0 platieb / 0 správ" nepohne.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/ops/cron-run.ts`: `failed` vyžaduje `failed > 0`; dôvod voľby `empty` namiesto nového stavu je v komentári.
- `apps/crm/src/lib/ops/__tests__/derive-cron-status.test.ts`: nový, 6 testov vrátane pinu na povolené hodnoty CHECK.
- `docs/reports/2026-10-20-preflight-audit-dodavky.md`: nový — celý audit s číslami a s tým, čo nálezom NIE JE.
### Ďalší krok
Rozhodnutie foundera o dvoch migráciách (`source_id` index, `compute_bri_score`); obe sú zmerané P1 a obe čakajú len na GO.

## Session 2026-10-20 (BRI-ONCONFLICT)
### Dokončené
- **Zmeraná príčina:** `compute_bri_score` aj `compute_bri_score_v2` cielia `ON CONFLICT (profile_id, lead_id)`, ale `lead_scores` má len `PRIMARY KEY (id)` + `UNIQUE (lead_id)`. Obe padajú pri každom volaní; `lead_scores` má 0 riadkov.
- **Pôvod:** dve `CREATE TABLE IF NOT EXISTS` migrácie na tú istú tabuľku; `20260418` (UNIQUE lead_id) bola prvá a vyhrala, z `20260425231407` (UNIQUE profile_id,lead_id) prešli len ADD COLUMN.
- **Zmapovaní traja zapisovatelia:** obe BRI funkcie chcú composite, `enterprise-intelligence-store.ts` chce `lead_id`. Doložené, že pridať aj zahodiť constraint rozbije jednu z ciest → ani jedno.
- **Oprava:** `ON CONFLICT (lead_id)` + `profile_id = EXCLUDED.profile_id`. Správny kľúč podľa modelu (`leads.assigned_profile_id` = jeden lead, jeden profil). Bez `ALTER TABLE`, bez `DROP`.
- **Migrácia patchuje živú definíciu** cez `pg_get_functiondef` + `replace`, nie kópiou z repa — pri 78/138 aplikovaných migráciách by kópia potichu vrátila neznáme zmeny. `RAISE EXCEPTION` pri nenájdení, `BEGIN/COMMIT`, overenie na konci.
- **Dôkaz:** read-only dry run proti PROD — v1 3133→3165, v2 9383→9415 (oba +32), zlý cieľ preč, práve jeden `DO UPDATE SET` v každej. 6 pinov zelených, strážny regex overený oproti `20260425231407` aj `20260425231426`.
### Rozpracované / Pending
- Draft PR BRI-ONCONFLICT — čaká na „merguj N".
- **Aplikovanie migrácie na PROD čaká na GO**; dovtedy je jej správanie NEZMERANÉ (bez Dockera `prepush-gate` hlási migrácie NEOVERENÉ).
- Otvorené aj: #885, #888, `GO SOURCE-ID-INDEX`, povolenie zmazať mŕtvy kód, Stripe krok C, `RESEND_API_KEY`, 6× `GOOGLE_GMAIL_INBOUND_*`.
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261020050000_bri_onconflict_lead_id.sql`: nová — patch oboch funkcií so strážami.
- `apps/crm/tests/verification/bri-onconflict.verification.test.ts`: nová — 6 pinov vrátane „žiadna novšia migrácia nevráti composite".
- `docs/reports/2026-10-20-bri-onconflict.md`: nový — celý pre-flight, tri cesty zapisovateľov a dry run.
### Ďalší krok
GO na aplikovanie migrácie. Poctivo: odstráni pád, ale skóre neprinesie, kým `events` má 1 riadok.

## Session 2026-10-18 (VLNY-AB — reporty z overených nálezov)
### Dokončené
- Vlna A premeraná mnou v PROD v tomto turne: `realvia_metrics` 1 077 riadkov, processed 1 543, ok 256, fail 1 287, `ok+fail = 1543`, **83,41 %**.
- Mesačný + denný rozpad: máj 92,5 % (1 189) · jún 36,0 % (9) · júl/aug 0 % · **sep 58,9 % (89)** · **okt 16 pokusov / 0 fail**. Opravená MOJA chyba z #864: agregát „jún – dnes 38,1 %" zakrýval september.
- Príčina zlyhaní NIE JE zistená a per-attempt sa nemá kde uložiť: `meta` neprázdne v **0 z 1 077** riadkov metrík, texty chyby iba pre **5 z 253** riadkov fronty.
- Retry-slučka ako príčina **vyvrátená**: 518+215 = 733 retry ≠ 1 287 zlyhaní; oba poison riadky `completed` 2026-05-23 14:45, ale 322 májových zlyhaní prišlo 26.–28. 5.; september má iný text chyby (`idx_properties_source_id_unique`).
- Vlna B overená `grep`om + `to_regclass`: `event_store` reálny mŕtvy kód (`EventStore.ts` píše do neexistujúcej tabuľky; jediný konzument `LeadService` nikto neimportuje) · `outreach_messages` **fantóm** (0 výskytov v repozitári, 0 v PROD) · navigačné oprávnenia **už opravené** 2026-10-05 (`d03cc47`, #817).
- Riadok Realvia v `capability-truth-matrix.md` opravený (83,41 %, rozpad, „príčina nie je zistená", bez kauzálneho príbehu).
### Rozpracované / Pending
- Draft PR tejto steny (bez merge) — čaká na „merguj N".
- **#864 je starší, konfliktný (`dirty`) draft tej istej opravy. Nahrádza ho tento PR → odporúčam zavrieť.**
- Samostatné steny s GO: export z Realvie od dodávateľa · stĺpec s príčinou v `realvia_metrics` (migrácia) · pin na `idx_properties_source_id_unique` · zmazanie `LeadService`/`EventStore`/`002_event_store.sql`.
- Stále na founderovi: `RESEND_API_KEY`, šesť `GOOGLE_GMAIL_INBOUND_*`, Stripe live katalóg → `STRIPE_PRICE_V2_*` → `PRICING_V2_ENABLED`, jeden reálny `.xlsx` export na dôkaz parsera v PROD.
### Kľúčové súbory zmenené
- `docs/reports/2026-10-18-vlna-a-realvia-zlyhania.md`: nový — zmeraný obraz zlyhaní + prečo retry-slučka nie je príčina.
- `docs/reports/2026-10-18-vlna-b-mrtvy-kod-a-fantomy.md`: nový — 1 reálny nález, 1 fantóm, 1 už opravené + cena metódy (87 agentov, 729,5 k tokenov).
- `docs/architecture/capability-truth-matrix.md`: riadok Realvia — 45 % → 83,41 % so rozpadom a bez kauzality.
- `memory/decisions.md`: PREPEND záznam VLNY-AB vrátane pravidla „výstup swarmu je hypotéza, nie zistenie".
- `docs/STATUS.md`: blok SESSION prepnutý na cieľ VLNY-AB.
### Ďalší krok
Export z Realvie od dodávateľa je jediný krok, ktorý odblokuje príčinu a stojí nás 0 h — všetko ostatné je hádanie nad 5 textami chyby.

## Session 2026-10-17 (www.revolis.ai SEO)
### Dokončené
- RAU route: GO_REQUIRED BUILD revolis (slovo „merge“ v zadaní; merge nerobím).
- Apex→www 307 overený naživo (`server: Vercel`); v repe host redirect nie je.
- Canonical + og:url na `/`, `/demo`, `/balik`; `robots.ts` + `sitemap.ts` (len www `/` `/demo` `/balik`).
- Testy 48/48, `next build` (15.5.15) zelený, lokálny smoke 200 na robots/sitemap + canonical tagy.
- Report: `docs/reports/2026-10-17-marketing-www-seo.md`.
### Rozpracované / Pending
- Draft PR (bez merge). 308/301 na apexe ostáva manuálny krok vo Vercel Domains projektu `revolis-marketing`.
- Preview deploy pre `cursor/*` je v `apps/marketing/vercel.json` vypnutý.
### Kľúčové súbory zmenené
- `apps/marketing/lib/site.ts`: kanonický origin www.
- `apps/marketing/app/{layout,demo/page,balik/layout,robots,sitemap}.tsx?ts`: metadata + robots + sitemap.
- `apps/marketing/__tests__/seo.test.ts`: unit testy.
### Ďalší krok
Founder: review draft PR; po merge zmeniť Vercel Domains 307→308. RAU route: GO_REQUIRED BUILD revolis.

## Session 2026-10-16 (10 bodov zadania 2026-10-15)
### Dokončené
- **Bod 1** — AI návrhy odpovedí za 30 dní zmerané na PROD (3 vytvorené / 0 schválených / 0 odoslaných), PR #851 zmergovaný (`515a8b5b`).
- **Bod 3** — plánovač Gmail pull v `apps/crm/vercel.json` (`20 8 * * *`) + stopa pri vypnutí (`recordSkippedCronRun`), PR #855 zmergovaný (`4094e12e`), nasadenie zelené.
- **Bod 2** — UI nastavení ranného prehľadu (stránka + API + panel), PR #852, ready for review.
- **Bod 4** — plánovač Realvia fronty (`50 11 * * *`) + denník behov, PR #856 (draft).
- **Bod 5** — rozsah importu zmapovaný; `importPortalLeadsFromCsv` prepísaný (chýbal `agency_id` → RLS odmietala KAŽDÝ riadok a volajúci to hlásil ako `{imported: 0}`), PR #858 (draft).
- **Bod 9** — 12 živých LLM call sites minimalizovaných (`lib/privacy/minimize.ts` + 18 testov), PR #857.
- **Bod 10** — trial bez karty overený end-to-end (pri samoobslužnej registrácii nevzniká žiadny objekt v Stripe, takže niet čo strhnúť); `trialGraceFrom()` vyčlenená ako čistá funkcia a opravené dve chyby prístupovej brány; skript pre live katalóg cien pripravený, PR #854 (draft).
### Rozpracované / Pending
- **Bod 6** — PR #853 founder 16. 10. zavrel bez mergu. Overené na `main` (`f7f53686`) v tomto turne: `apps/crm/src/app/api/cron/follow-up-sweep/route.ts` obsahuje **0** výskytov `recordCronRun`. Nočný sweep teda zostáva nepozorovateľný a záhada „522 z 523 leadov spĺňa podmienky, 0 návrhov vzniklo" sa nedá zodpovedať.
- **Body 7 a 8** — blokované na founderovi: korpus e-mailov, gold labels vyrobené človekom, LIA, Anthropic v `/legal/sub-processors`, env vlajky. V kóde netreba nič.
- Founder musí urobiť: `RESEND_API_KEY` do Vercelu; šesť `GOOGLE_GMAIL_INBOUND_*`; spustiť live Stripe skript; nastaviť `STRIPE_PRICE_V2_*` a potom `PRICING_V2_ENABLED`.
- Otvorené PR: #852, #854, #856, #857, #858.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/saas-ops.ts`, `billing-store.ts`: `trialGraceFrom()` ako čistá funkcia; `lookupFailed` sa číta z objektu, nie z `catch`, ktorý nikdy nenastal.
- `apps/crm/src/lib/ops/cron-run.ts`: `recordSkippedCronRun()` s `SKIPPED_CRON_MIN_INTERVAL_MS` (strop na dvojicu job+dôvod, aby častý plán nezaplavil denník).
- `apps/crm/src/lib/privacy/minimize.ts` + 12 call sites: meno von, `firstNameOnly` / `cityOnly` / placeholdery + `restoreName`.
- `apps/crm/src/lib/integrations-store.ts`: `PortalImportResult` s chybami po riadkoch, `agency_id` doplnené.
- `apps/crm/src/app/(dashboard)/billing/__tests__/billing-page-w3.test.tsx`: oprava náhodne padajúceho golden testu.
### Ďalší krok
Zmergovať #852 (nesie opravu flaky testu, ktorá na `main` odblokuje ostatné PR), potom zvyšné podľa GO foundera.

## Session 2026-10-15 (Anthropic prompt cache)
### Dokončené
- Inventúra všetkých Anthropic/Claude call sites (žiadny Vercel AI SDK anthropic provider).
- Helper `apps/crm/src/lib/ai/prompt-cache.ts`: min Sonnet 1024 / Haiku 4.5 4096; marker len nad čiarou.
- Cache ADDED: listing Sonnet sync + stream (`SYSTEM_PROMPT` ≈ 3931 tok.).
- Cache SKIPPED: všetky Haiku sitami + prospecting fetch (prefix príliš krátky).
- usage.cache_creation_input_tokens / cache_read_input_tokens v callClaude, dashboard, listing audit, call-coach stream.
- Testy 204 passed (AI suite) + lint + typecheck baseline 54/54 + `next build` OK.
- Report: `docs/reports/2026-10-15-anthropic-prompt-caching.md`.
### Rozpracované / Pending
- Jeden PR, **nemergovať / nenasadzovať** (zadanie).
### Kľúčové súbory zmenené
- `apps/crm/src/lib/ai/prompt-cache.ts`: eligibilita + cachedSystem + usage log.
- `apps/crm/src/lib/ai/claude.ts`, `llm-usage-cost.ts`, listing + Haiku call sites.
- `docs/reports/2026-10-15-anthropic-prompt-caching.md`.
### Ďalší krok
Founder review PR; merge len na výslovné GO.

## Session 2026-10-09 (P23 strana GA4)
### Dokončené
- `docs/onlinovo/2026-10-09-p23-ga4-audit.md`: audit 10 objednávok 10/10 (GA4 = báza C na cent), mesačná atribúcia Shoptet / GA4 / Ads, Meta ROAS z GA4, dôsledky.
- PR #833 (strana Ads) zmergovaný na výslovné „merguj 833“ (squash `cd7f326`), CI zelené na hlave.
### Rozpracované / Pending
- Test značky Ads „Nákup“ po objednávke (Ads bez ID transakcie); rozhodnutie o zmene optimalizačnej akcie PMax a o teste s kontrolnou skupinou.
- Dôvod zastavenia Meta; Stripe krok C; ručný P&L na jednu množinu (Vybavená).
### Kľúčové súbory zmenené
- `docs/onlinovo/2026-10-09-p23-ga4-audit.md`, `docs/onlinovo/2026-10-09-p23-ads-audit.md`, `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
Rozhodnutie foundera: test s kontrolnou skupinou (INI-5) a zmena optimalizačnej akcie PMax (vyžaduje GO a zmenu v Ads).

## Session 2026-10-09 (P23 strana Ads)
### Dokončené
- `docs/onlinovo/2026-10-09-p23-ads-audit.md`: Google Ads cez Supermetrics (read-only) proti Shoptetu a P&L: náklady zhodné s P&L, „Nákup“ si pripisuje 92 % objednávok (105 % vybavených) v apr–sep 2026, kampane a ID, konverzné akcie, základ hodnoty.
- Zápis v `memory/decisions.md`.
### Rozpracované / Pending
- Audit 10 objednávok na úrovni objednávky: Ads nemá ID transakcie; potrebná autorizácia GA4 v Supermetrics alebo ručný výpis z Ads UI.
- Meta (Facebook Ads) a GA4 v Supermetrics neautorizované; konektor beží cez účet majiteľa (odporúčané Read only).
- Stripe krok C čaká na foundera; ručný P&L treba prepojiť na jednu množinu (Vybavená).
### Kľúčové súbory zmenené
- `docs/onlinovo/2026-10-09-p23-ads-audit.md`, `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
Autorizovať GA4 (a Meta) v Supermetrics alebo vyplniť tabuľku 10 objednávok z Ads UI; rozhodnutie o teste s kontrolnou skupinou a o oprave konverzií.

## Session 2026-10-09 (Q4-GROWTH: rastová stratégia onlinovo.sk)
### Dokončené
- `docs/onlinovo/2026-10-09-q4-growth-strategy.md`: panel 14 expertov, plán OPT-A / OPT-B / OPT-C, kalendár 8.10.–31.12., jednotková ekonomika, meranie, riziká a právny zoznam, overenie 14 tvrdení (13 oslabených, 1 podložené, 0 vyvrátených), 15 otázok pre foundera, ďalšia vlna P23.
- `docs/onlinovo/2026-10-09-q4-leadhub-datapack.md`: agregáty z LeadHubu (objednávky, retencia, kanály, kampane, produkty, RFM), bez osobných údajov.
- Verdikt VALIDATE (brána Ústavy v2: Q1 = NIE); zápis v `memory/decisions.md`.
- `docs/onlinovo/2026-10-09-p23-bridge-v1.md`: P23 most Shoptet–P&L–LeadHub s exportom objednávok a P&L (LeadHub = Shoptet bez storna zákazníkom, 13/13 mesiacov; P&L počty ručné; menovateľ Vybavená; vzorka 10 objednávok). `…-p23-bridge-v0.md` je nahradené.
### Rozpracované / Pending
- Rozhodnutie foundera „GO A“ do 11.10. (inak platí MIN); hodiny a role do 12.10.; ďalšie otázky 14.–16.10.
- ROZPOR P&L vs LeadHub pre Q4 2025 (príčina neznáma) rieši vlna P23 (potrebuje exporty zo Shoptetu a P&L).
- Repozitár `onlinovo` nie je pre session dostupný (GitHub App), preto sú dokumenty tu v `docs/onlinovo/`.
- Stále: Stripe krok C čaká na foundera; `resolveAuthority` s NaN čaká na vlastné GO.
### Kľúčové súbory zmenené
- `docs/onlinovo/2026-10-09-q4-growth-strategy.md`, `docs/onlinovo/2026-10-09-q4-leadhub-datapack.md`, `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
Autorizovať Google Ads v Supermetrics (alebo dodať Ads hodnoty pre 10 kódov z `…-p23-bridge-v1.md` §7), potom doplniť audit; súbežne opraviť ručný P&L (jediná množina Vybavená).

## Session 2026-10-07 (DUPE-BRIEF)
### Dokončené
- `docs/onlinovo/2026-10-07-dupe-research-brief.md`: research brief (stratégie so stupňom istoty, právne červené čiary, 8 testov, CZ/SK konkurenti neoverení, otázky pre právnika). Verdikt VALIDATE.
### Rozpracované / Pending
- Overenie primárnych zdrojov v nezablokovanom prostredí; CZ/SK Keyword Planner; naše marže; právnik.
- Stripe krok C čaká na foundera (výstup `stripe-verify-prices.sh`).
### Kľúčové súbory zmenené
- `docs/onlinovo/2026-10-07-dupe-research-brief.md`, `memory/decisions.md`.
### Ďalší krok
Výstup `bash scripts/ops/stripe-verify-prices.sh` od foundera (Stripe krok C).

## Session 2026-10-07 (ONL-AGENTS: limity prijaté)
### Dokončené
- Founder zvolil variant A po P11 #6: limity sú prijaté, P11 #7 sa nespúšťa. Zápis v `memory/decisions.md`. Žiadna zmena kódu.
### Rozpracované / Pending
- N8 (UNPAID_RECOVERY a `opted_out`) čaká na rozhodnutie foundera. PR #814 je draft a nemerguje ho model.
- Dupe-research brief pre onlinovo.sk (nezačatý, čaká na GO). Repozitár `onlinovo` nie je pre session dostupný (GitHub App nemá prístup).
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
Rozhodnutie N8 a GO na prepnutie #814 z draft na ready for review.

## Session 2026-10-07 (ONL-AGENTS-FIX-6: nálezy P11 #6 na #814)
### Dokončené
- **P11 #6 (nový nezávislý agent, 148 sabotáží) nedala VERIFIED**, hoci žiadny hlavný nárok nezlyhal (J7 len v doslovnom znení). Opravy v jednom pushi:
  - **N1:** `requested_action` sa do auditu loguje len ako registrovaný názov, inak „unregistered"; správy guardu text neopakujú.
  - **N2:** `isBlank` pridal Co, Cn, Cs a M.
  - **N3:** guard nehodí raw chybu pri `agentId` `__proto__` a pod., pri nie-reťazcovej akcii ani pri nie-reťazcovom kill switch (číslo = zapnuté).
  - **N4:** `success_threshold`, `stop_conditions[]` a `allocation` sa skladajú len z pomenovaných polí (pole navyše sa neuloží ani nezmení id plánu).
  - **N5:** test orezania `days_since_last_order` (sabotáž červená).
  - **N7:** deduplikácia objednávok v `opportunity.ts` je per zákazník (`customer_ref|order_ref`).
  - Hĺbka 2000 úrovní v poli navyše (`success_threshold`, `stop_conditions[]`, `allocation`) sa ignoruje, nie `INTERNAL_ERROR` (probe cez `handleExperimentPlan` a test); hlboké hodnoty v pomenovaných poliach dajú `INVALID_INPUT` alebo `ALLOCATION_INVALID`.
- Dôkaz: mcp-onlinovo **271/271**, `tsc` 0 chýb, sabotáže nových opráv červené; vo výsledku dve zelené: redundantné vetvy (typeof action pri `Map.get`, U+16FE4 je už v `\p{M}`), obe odstránené.
### Rozpracované / Pending
- **N8** (rozhodnutie foundera): UNPAID_RECOVERY započíta aj `opted_out`.
- **Priznané limity (nezmenené po P11 #6):** pečať výsledku nie je podpis; `n_*` neviazané na publikum; `stop_breached` mimo plánu; ledger v pamäti a žiadny nástroj ho nevolá; identita schvaľovateľa sa neoveruje; `now = NaN` hodí raw RangeError; `resolveAuthority` s NaN čaká na vlastné GO.
- Stále UNKNOWN: LeadHub kontrakt, živý zdroj dát, perzistencia, trvalé schvaľovania, náklady LLM, CI job pre `mcp-onlinovo` (denylist), migrácie (`--with-db`) nespustené.
### Kľúčové súbory zmenené
- `packages/mcp-onlinovo/src/{agents/{experiment,guard,opportunity}.ts,tools/agent-support.ts}` a testy; `docs/STATUS.md`; `memory/decisions.md`.
### Ďalší krok
Rozhodnutie foundera k N8; potom buď P11 #7, alebo prijatie limitov a VERIFIED na founderovi.

## Session 2026-10-05 (ONL-AGENTS-FIX-6: nálezy P11 #5 na #814)
### Dokončené
- **P11 #5 (nový nezávislý agent, 210 sabotáží, 53 volaní nástrojov) nedala VERIFIED** pre hlavu 15735f7: J2 FAIL, ostatné nároky PASS. Opravy v jednom pushi do #814:
  - **J2:** `assertPlainJson` odmietne pole s vlastnými vlastnosťami mimo indexov (Map/typed array na poli) aj riedke pole.
  - **J4:** `days_since_last_order`, `days_since_last_intervention` a dni v `opportunity.ts` sa orežú na ≥ 0 (predtým −1 v 1-hodinovej tolerancii).
  - **J3:** `isBlank` používa `\p{Default_Ignorable_Code_Point}`, `\p{Cc}`, `\p{Cf}`, `\p{Z}` a U+2800 namiesto ručného zoznamu; stropy 2000 znakov pre `approval_id`, `approved_by`, poznámku BLOCKED a `opportunity_id` (typ string alebo null).
  - Opravená nepravdivá veta o zámku (vyššie, FIX-5).
  - Testy s negatívom: 3 nové; sabotáže (zrušenie orezania, kontroly polí, `\p{Cf}`) sú červené.
- Dôkaz: mcp-onlinovo **262/262**, `tsc` 0 chýb, control-contract **72/72**.
### Rozpracované / Pending
- **Priznané limity (po P11 #5):** pečať výsledku nie je podpis a kto zapíše celý objekt, prepočíta ju (sfalšovateľné: `n_*` voči publiku, `stop_breached` mimo plánu, odhady); priame `approveExperiment`/`verifyLock` mimo ledgera sú slepé na Map v `audience`; ledger je v pamäti a žiadny nástroj ho nevolá; identita schvaľovateľa sa neoveruje; `approved_at` v budúcnosti prejde; `now = new Date(NaN)` hodí raw RangeError (injektujú len testy); denormálny priemer dá `relative_lift = Infinity`, ktorý ledger bezpečne odmietne.
- Medzery v testoch hraníc (5000 uzlov, hĺbka 32, tvar odhadu, hranice rozhodovania) z P11 #5 zostávajú, nie sú blokujúce.
- **Neopravené, vlastné GO:** `resolveAuthority` pustí `NaN` istotu ako AUTONOMOUS. Stále UNKNOWN: LeadHub kontrakt, živý zdroj, perzistencia, schvaľovania, náklady LLM, CI job (denylist).
### Kľúčové súbory zmenené
- `packages/mcp-onlinovo/src/agents/{experiment,next-action,opportunity}.ts` a testy.
### Ďalší krok
P11 #6 na novej hlave #814 (nový agent), alebo prijať limity a nechať VERIFIED na founderovi.

## Session 2026-10-05 (ONL-AGENTS-FIX-5: nálezy P11 #4 na #814)
### Dokončené
- **P11 #4 (nový nezávislý agent, 165 sabotáží) nedala VERIFIED** pre hlavu 5add344: kód držal všetky pôvodné zlyhania z P11 #3, ale našla raw chyby, medzeru v zámku ledgera a medzery v testoch. Opravy idú ako ďalšie commity do #814 (`packages/mcp-onlinovo`):
  - **N1 raw chyby:** do ledgera vstupuje len JSON-tvarovaný záznam (`assertPlainJson` po jednom `structuredClone`): cyklus, BigInt, Map, Set, Date, typed array, `undefined`, NaN/Infinity, riedke pole, príliš hlboký (32) alebo veľký (5000 uzlov) záznam sa odmietnu ako `INVALID_INPUT`. Fuzz 8 840 volaní `add`/`update`: **0 raw chýb**, 23 prijatých = len `null` na miesto existujúceho `null`.
  - **N2 zámok:** `canonicalJson` je slepý na obsah Map/Set/Date; tvrdenie „po novom sa tam nedostanú“ bolo NEPRAVDIVÉ pre vlastné vlastnosti polí (P11 #5, J2); opravené v FIX-6. Cyklus sa nedetekuje osobitne, zachytí ho limit hĺbky.
  - **N3 neviditeľné znaky:** text, id, schvaľovateľ a poznámka z U+200B–U+200D, U+2060, U+00AD, U+180E sú prázdne (`trim()` ich nechával); texty majú strop 2000 znakov, stop podmienok max 20, každá s textovým popisom.
  - **N4 snapshot:** objednávka datovaná o viac než hodinu do budúcnosti (`2099`) je `INVALID_INPUT` v oboch agentoch (predtým FACT `days_since_last_order = -26386`); `line.sku`, `line.family`, `product.family` musia byť neprázdne texty.
  - **N5:** tvar zapečatenej výsledku (počty celé ≥ 0, odhady konečné čísla, `secondary`, `stop_breached`) sa overí pred výpočtom, takže `estimate: null` s platnou pečaťou je `RESULT_IMMUTABLE`, nie TypeError; Symbol, objekt s vlastným `toString` alebo Proxy ako istota už nehodí raw chybu v guarde.
  - **N6:** `approveExperiment` číta schválenie raz (getter ho nevymení). **N7:** id plánu má 64 bitov (16 hex).
  - Pripnuté testy: rozhodnutie s rovnakým štítkom ale zmenenou `reason`/`note`/poľom navyše, `approval_id` z medzier, `order.status = "other"`, tolerancia +1 h pre `intervention.at`, oversized `requested_action` sa nezapíše do auditu.
- Dôkaz: mcp-onlinovo **259/259**, `tsc` 0 chýb, control-contract **72/72**, crm `lib/agents` **69/69**, `prepush-gate.sh` všetko PASS (migrácie NEOVERENÉ). Sabotáž tohto kroku: **46 mutácií v konečnej podobe červených**; päť mutácií najprv prežilo a doplnil som testy alebo odstránil redundantnú vrstvu (tvar `required_per_arm` kryje rovnosť s plánom, U+FEFF kryje `\s`, detekcia cyklu kryje limit hĺbky). Štyri „zelené" boli chybné vzory (tool prepísal `\u` escape na znaky), nie medzery v testoch.
### Rozpracované / Pending
- **Priznané limity (nezmenené):** pečať výsledku nie je podpis (kto zapíše celý objekt, prepočíta ju); ledger je v pamäti a žiadny nástroj ho nevolá; schválenie je objekt, nie overená identita; budúci `approved_at` sa neodmieta; polia navyše vnútri `stop_conditions`, `success_threshold`, `allocation` sa uložia (rovnako ako v `proposeExperiment`); id plánu v stave PROPOSED (bez zámku) drží 64 bitov, nie plný hash.
- **Neopravené, vlastné GO:** `resolveAuthority` (`packages/control-contract/src/authority.ts:211`) pustí `NaN` istotu ako AUTONOMOUS.
- Stále UNKNOWN: LeadHub kontrakt, živý zdroj dát, perzistencia, trvalé schvaľovania, náklady LLM, CI job pre `mcp-onlinovo` (denylist).
### Kľúčové súbory zmenené
- `packages/mcp-onlinovo/src/agents/{experiment,snapshot-validation,guard,opportunity,next-action}.ts` a testy: opravy N1–N7 z P11 #4.
### Ďalší krok
P11 #5 na pushnutej hlave #814 s novým nezávislým agentom (GO od foundera už je).

## Session 2026-10-05 (ONL-AGENTS-FIX-4: nálezy P11 #3 na #814)
### Dokončené
- **P11 #3 (nový nezávislý agent, 102 sabotáží) nedala VERIFIED** pre #814 (hlava b2d6799). Opravy idú ako ďalšie commity do toho istého PR (#814 nebol zmergovaný). Všetko v `packages/mcp-onlinovo`:
  - **Ledger, vysoká:** `ExperimentLedger.update` už viaže štítok stavu na rozhodnutie (KEEP s rozhodnutím REJECT/ITERATE sa odmietne, všetkých 12 kombinácií), a rozhodnutie je presne to, čo vyprodukuje `decideExperiment(stored)`.
  - **TOCTOU, vysoká:** záznam sa skopíruje raz (`structuredClone`), kontroly aj uloženie používajú tú istú kópiu; getter, Proxy a funkcia v zázname už nezmenia, čo sa overilo a čo sa uložilo. Aliasing: `add`, `update`, `get`, `list` vracajú a ukladajú kópie.
  - **`add()` a `update()` pustia záznam cez tie isté pravidlá ako `proposeExperiment`** (plán sa prestaví a porovná; nenormalizovaný plán, neznáme polia a ručne zložený záznam s vlastným id sa odmietnu); `add` prijme len čerstvý PROPOSED, každé podstrčené pole samostatne odmietnuté; BLOCKED rozhodnutie má presne tri polia a textovú poznámku.
  - **Snapshot:** `null` a nie-objektové riadky, nesprávne enumy (`status`, `consent`, `source`, `kind`), `in_stock`, čísla produktov, `order_ref`, `sku`, `intervention.action` → `INVALID_INPUT`; peňažné hodnoty a jednotky nad 1e12 sa odmietnu (súčet 50 000 riadkov nepretečie na Infinity).
  - **Schválenie:** `approved_at` striktný ISO 8601, `approval_id` a `approved_by` texty, presne tri polia.
  - Nekódovateľný vstup (kruhová referencia, BigInt, symbol) = `INVALID_INPUT`, nie `INPUT_TOO_LARGE`; Symbol ako istota nehodí raw TypeError.
- Dôkaz: mcp-onlinovo **243/243**, `tsc` 0 chýb, control-contract **72/72**, crm `lib/agents` **69/69**, `prepush-gate.sh` všetko PASS (migrácie NEOVERENÉ). Sabotáž: **53 mutácií, v konečnej podobe všetky červené**; 9 prvých prežilo (chýbajúce testy: stav pri `add`, každé podstrčené pole samostatne, `audience` a `planIdOf` v kontrole konzistencie, tvar BLOCKED rozhodnutia), pridal som testy a prebehli červené. Dve „zelené" v druhej dávke boli chybné vzory skriptu, nie medzera v testoch (overené samostatne).
### Rozpracované / Pending
- **Zostáva sfalšovateľné (priznaný limit):** kto vie zapísať celý objekt, môže zmeniť odhad, `stop_breached`, `secondary`, `primary_metric` a počty a pečať prepočítať; ledger je v pamäti a žiadny nástroj ho nevolá. Skutočná ochrana = perzistencia (`record.persist` BLOCKED).
- **Neopravené, vlastné GO:** `resolveAuthority` (`packages/control-contract/src/authority.ts:211`) pustí `NaN` istotu ako AUTONOMOUS.
- Nízke nálezy P11 #3, ktoré som nechal: PII heuristika (falošné pozitíva/negatíva), `approved_at` dátum v budúcnosti sa nekontroluje, polia navyše vo vnútri `stop_conditions` sa uložia. Kód `INPUT_TOO_LARGE` sa už nepoužíva pre nekódovateľný vstup.
- Stále UNKNOWN: LeadHub kontrakt, živý zdroj dát, perzistencia, trvalé schvaľovania, náklady LLM, CI job pre `mcp-onlinovo` (denylist).
### Kľúčové súbory zmenené
- `packages/mcp-onlinovo/src/agents/{experiment,snapshot-validation,guard}.ts`, `src/tools/agent-support.ts` a testy: opravy N1–N5 z P11 #3.
### Ďalší krok
P11 #4 na pushnutej hlave #814 s novým nezávislým agentom (GO od foundera už je); potom rozhodnutie o `authority.ts` a LeadHub kontrakte.

## Session 2026-10-05 (ONL-AGENTS-FIX-3: nálezy P11 #2 po merge #812)
### Dokončené
- **P11 #2 (nový nezávislý agent, 45 sabotáží) nedala VERIFIED** pre #812; opravy sú nový PR z `main`. Všetko v `packages/mcp-onlinovo`:
  - **N3** sprísnený čas: `snapshot-validation.ts` (`parseIsoTimestamp`) prijme len skutočný ISO 8601 s pásmom; odmieta `"1"`, `"abc 1"`, `2026-02-30`, `T24:00`. Platí pre `as_of`, `placed_at` každej objednávky a `interventions[].at` každého zákazníka, v oboch agentoch cez jednu spoločnú `assertValidSnapshot`.
  - **N4** riadky objednávky: `units` konečné číslo ≥ 0, `net_revenue` a `net_cost` konečné čísla (`net_cost = null` ostáva povolené = UNKNOWN), `lines` musí byť pole.
  - **N1** `ExperimentLedger` už neprijme zmenu bez overenia: `add` len čerstvý PROPOSED; id, soľ alokácie a `planned_power` musia vyplývať z plánu; prechod z PROPOSED len s ľudským schválením a zámkom nad týmto plánom; výsledok len pri prechode na COMPLETE a zapečatený so správnou triedou vzorky; KEEP/REJECT/ITERATE len presne to, čo vyprodukuje `decideExperiment`; záznam sa nemení bez prechodu stavu.
  - **N2** pečať výsledku je viazaná na `experiment_id` (id je hash plánu), takže výsledok nejde preniesť z iného experimentu.
  - **N5** vstup sa serializuje raz a spracúva sa práve táto kópia (getter alebo `toJSON` ho po limite nevymení). **N7** `null`, `Infinity` a istota > 1 neprejdú guardom; len chýbajúca istota znamená plnú. **N8** horná hranica plánovanej vzorky 10 000 000. **N9** differential test pripína, že lokálny guard nie je pri nečíselnej istote voľnejší než registry.
  - Pripnuté hranice: 48 h v `next-action`, presná hranica limitu vstupu 100 000 znakov.
- Dôkaz: mcp-onlinovo **223/223**, `tsc` 0 chýb, control-contract **72/72**, crm `lib/agents` **69/69**, `prepush-gate.sh` všetko PASS (migrácie NEOVERENÉ). Sabotáž: 42 mutácií v konečnej podobe všetky červené. Pri práci vyšli 3 nedokázateľné vrstvy, preto **odstránené** a nie ponechané: kontrola minút a sekúnd (`Date.parse` ich odmieta sám, pripnuté testom), `lock_hash` v pečati (id plánu ho nahrádza).
- **Opravy mojich tvrdení z #812:** (1) poznámka k pečati bola nepresná. Pečať chránila pred úpravou, ale výsledok sa dal preniesť z iného experimentu a `ExperimentLedger.update` vôbec nekontroloval obsah; teraz je to opravené a zostáva len: kto vie zapísať celý objekt a prepočítať pečať, ju sfalšuje (skutočná ochrana = perzistencia, BLOCKED). (2) „104/104" vs „69/69": išlo o **dva rôzne príkazy** (104 = `src/lib/agents` + `approve-draft.test.ts` po merge `main`, 69 = iba `src/lib/agents`); PR `apps/crm` nemenil. (3) Zoznam 24 sabotáží z #812 nie je v repe a nedá sa reprodukovať; od tohto PR sú sabotáže v texte tohto záznamu, nie ako skript.
### Rozpracované / Pending
- **Neopravené, vlastné GO:** `resolveAuthority` (`packages/control-contract/src/authority.ts:211`) pustí `NaN`/`undefined` istotu ako AUTONOMOUS (jednoriadková oprava `!(ctx.confidence >= min)`; jadro governance). P11 #2 to potvrdila a nepovažuje to za blokátor VERIFIED, ak je rozdiel zdokumentovaný (je, v `guard-differential.test.ts`).
- **Priznané obmedzenia:** PII detekcia je heuristika (falošné pozitíva: čísla s 9–10 číslicami a nulovým paddingom; falošné negatíva: `0900/123/456`); kill switch je zapnutý pre nastavenú hodnotu, nenastavená premenná je vypnutá; riedke polia v procese (nie cez MCP) držia event loop ~1 s pred kontrolou limitu.
- Stále UNKNOWN: LeadHub kontrakt, živý zdroj dát, perzistencia, trvalé schvaľovania, náklady LLM, CI job pre `mcp-onlinovo` (denylist).
### Kľúčové súbory zmenené
- `packages/mcp-onlinovo/src/agents/{snapshot-validation,experiment,opportunity,next-action,guard}.ts` a `src/tools/{agent-support,revenue-opportunities,customer-next-action,experiment-plan}.ts`: opravy N1–N9 + testy.
### Ďalší krok
P11 #3 na novej hlave tohto PR s novým nezávislým agentom; potom rozhodnutie o `authority.ts` (NaN) a o LeadHub kontrakte.
## Session 2026-10-06 (GRANTY-20-50-100-150)
### Dokončené
- Rozhodnutie foundera: zahrnuté mesačné kredity plánov 25/60/120/175 → **20/50/100/150**; ceny, balíky (60–300), kredit 0,70 € a pásma nezmenené. Zdroj `monthlyCredits` v `apps/crm/src/lib/pricing-v2.ts`; testy grant-engine, credits-billing-v2, e2e, texty CRM + web aktualizované, nový test kariet na webe. Mutation proof 4/4. CRM sada: len 22 pádov pred úpravou testov (staré čísla), potom 235/235 dotknutých; `valuation/submit` integračný test vyžaduje TEST_SUPABASE_* (pred zmenou rovnako).
- `docs/pricing/2026-10-06-pricing-v2-credits-20-50-100-150.md`: rozhodnutie, Stripe metadata (krok foundera), neoverené.
- Stripe podklady v repe: `scripts/ops/stripe-v2/` (katalóg JSON + testovací skript, granty 20/50/100/150, `catalog_version` revolis_v2_2026_10_06), `docs/pricing/2026-10-05-stripe-v2-priprava.md`, drift-test `stripe-v2-catalog.verification.test.ts` (mutation proof 4/4).
- WEB-V2 (GO foundera 6. 10.): `apps/marketing` ukazuje cenník v2 predvolene (staré seat ceny len pri výslovnom `PRICING_V2_ENABLED=false`), CTA vedú na demo, registrácia až `PRICING_V2_SIGNUP_ENABLED=true`; modal bez signupu; testy 41/41, mutation proof 4/4; `docs/pricing/2026-10-06-web-pricing-v2-default.md`. Nasadenie `revolis.ai` (Vercel `revolis-marketing`) NEOVERENÉ — v dostupnom Vercel účte je len projekt `realitka-ai` (CRM).
- Stripe produkty bez „v2“ v názve (Revolis Start/Team/Kancelária/Sieť/Balík…/Kredit), popisy s počtom používateľov; manifest, katalóg, testy aj doc zosúladené. Interné kľúče (env `STRIPE_PRICE_V2_*`, lookup_key `revolis_v2_*`) ostávajú.
- Ročné platenie plánov (12 × mesačná, bez zľavy): `pricing-v2.ts` (`annualNetCents`, `annual` v katalógu), kontrakt (`interval`, `STRIPE_PRICE_V2_*_YEARLY`, `yearlyAvailable`), checkout/rozpoznanie cien/webhook, UI `/upgrade` + porovnanie, web (ročný riadok), Stripe manifest + verifikátor + katalóg + skript; testy + mutation proof 5/6 (6. je neuskutočniteľný stav UI). Doc `docs/pricing/2026-10-06-annual-billing.md`.
- SIGNUP-ARCH (GO foundera): bezpečné samoobslužné založenie agentúry — `docs/architecture/2026-10-06-self-serve-signup.md`, migrácia `20261006120000_self_serve_signup_foundation.sql` (bootstrap len service_role, `account_signups`, guard billing/trial stĺpcov agentúry, `profile_agencies_for_auth` len pre overený e-mail), overovací skript `supabase/verify/self_serve_signup_foundation.verify.sql` (TEST, rollback; PASS T2–T11, T13, T14), kód `src/lib/signup/self-serve.ts` + register/callback/confirm za vlajkou `SELF_SERVE_SIGNUP_ENABLED` (default off), trial z `agencies.trial_ends_at`; 27 testov, mutácie 6/6. NIČ na PROD.
- WEB-BUILD-FIX (2026-10-07): produkčné nasadenia `revolis-marketing` padali od #822 (`next build`: `vitest.config.ts` + `__tests__` v tsconfig, na Vercel nie je `vitest`) → web ostal na starom cenníku (posledný Ready d03cc47). Oprava: `apps/marketing/tsconfig.json` exclude; lokálny build s Next 15.5.15 prešiel a `index.html` obsahuje nový cenník. CI projektu marketing build nekontroluje (`.github/**` je denylist → rozhodne founder).
- WEB-POLISH (2026-10-07): karty cenníka majú funkcie (kumulatívne, z už verejných tvrdení), písmo bez monospace (Inter, tabulárne číslice), `/upgrade?plan=<pásmo>` predvyberie počet používateľov (`preselect.ts`). CTA na webe ostávajú na demo, kým sa nezapne `PRICING_V2_SIGNUP_ENABLED` (reťaz: web → /register?plan → overený e-mail → /upgrade?plan → Stripe).
- SIGNUP-PROD (2026-10-08, GO foundera „spusti reťaz"): na PROD aplikované `20261005120000` (pricing v2 stĺpce) a `20261006120000` (signup, guard, hardening). Dôkaz: hash 7 agentúr/23 profilov pred = po, testy T2–T11/T14 + guard PASS v rollbacku, po testoch 0 stôp. Vlajky (`SELF_SERVE_SIGNUP_ENABLED`, `PRICING_V2_ENABLED`, `PRICING_V2_SIGNUP_ENABLED`) stále vypnuté. Poznámka: SQL nástroj čaká na potvrdenie pri `DROP` → `CREATE OR REPLACE TRIGGER`.
### Rozpracované / Pending
- SIGNUP-ARCH: aplikácia migrácie na PROD + zapnutie vlajky čaká na GO; výška skúšobných kreditov (C) — founder; PROD „Confirm email" musí byť zapnuté.
- Po merge treba nové nasadenie marketingu (statické stránky); (Stripe podklady opravené a v repe;) FUNNEL-V2 (B1) stále otvorený, verejný cenník zapínať až po ňom.
### Ďalší krok
Merge PR so zmenou grantov na GO, potom FUNNEL-V2.

## Session 2026-10-05 (STRIPE-C-READY)
### Dokončené
- Verifikátor `scripts/ops/stripe_verify_prices.py`: pre v2 ceny kontroluje `tax_behavior=exclusive` a `product.tax_code`; opravený text `--spec` (checkout bez automatic_tax platí len pre legacy). Testy v `stripe-expected-prices.verification.test.ts` (19/19).
- Režim „len plány“ `PRICING_V2_PLANS_ONLY` (predvolene zapnutý, fail-closed): `pricing-v2.ts`, `pricing-v2-contract.ts` (kľúče len plány, kód `credits_not_sold`), `checkout-config`, `credits/checkout` (403 pred Stripe), `PricingV2Plans`/`PricingV2CreditsTopup`/`usePricingV2Config`, web `PricingSectionV2`/`pricing-v2-view`. Mutation proof 5/5 mutantov zabitých.
- Podklady foundera (10 cien, katalóg, testovací skript) porovnané s manifestom na `3bb4233`: sedia.
### Rozpracované / Pending
- Stripe krok C (founder, `txcd_` kódy s účtovníčkou), FUNNEL-V2, VOP, migrácia na PROD, merge PR #822 (draft) — všetko čaká na GO.
### Kľúčové súbory zmenené
- `scripts/ops/stripe_verify_prices.py`, `apps/crm/src/lib/pricing-v2*.ts`, `apps/crm/src/app/api/billing/{checkout-config,credits/checkout}/route.ts`, `apps/crm/src/components/billing/v2/*`, `apps/marketing/{lib,components}/*pricing-v2*`, `docs/pricing/2026-10-05-pricing-v2-w4-production-gate.md` (B7a).
### Ďalší krok
Founder: Stripe krok C podľa podkladov (10 cien, `exclusive`, `txcd_`), potom `bash scripts/ops/stripe-verify-prices.sh` a poslať výstup; agent: FUNNEL-V2 na GO.

## Session 2026-10-05 (MEGA-POPLACH-AIRAMAX)
RAU route: GO_REQUIRED (ručne; router zamietnutý) roadmap Revolis.AI
### Dokončené
- Roadmap `docs/architecture/2026-10-05-mega-poplach-airamax-roadmap.md`: gap analýza AIRAmax (zo snímok webu) vs repo, ULTRATHINK, 4 steny + backlog.
- Cenový ťah (§9): odsúhlasený cenník Start 25 / Team 60 / Kancelária 149 (7–25) / Sieť od 349 (26+), kredity 25/60/120/175 po 0,70 €, balíky o 1–4 c lacnejšie než AIRAmax (interpolované porovnanie).
- `LISTING_DESCRIPTION` 2 → 1 kredit (`credit-rates.ts` + test; 40/40 testov OK; dopad nulový, `CREDITS_ENFORCEMENT=off`).
- Oprava faktu: platí jediný klient (199 € + 99 € onboarding); „3 kancelárie / MRR 597 €“ z DEC-20260924-001 bolo podľa štítku plánu.
- W0 inventúra cenníka v2: `docs/pricing/2026-10-05-pricing-v2-w0-inventory.md` (mapa povrch → checkout → webhook → grant; 8 rozporov plán vs. kód, napr. `billing-lifecycle.ts` neexistuje, DPH nie je v checkoute).
- Rozhodnutia foundera: ceny BEZ DPH, balíky vlastné 60/120/180/240/300, GO na W1.
- W1 hotová: `apps/crm/src/lib/pricing-v2.ts` + `apps/crm/src/lib/__tests__/pricing-v2.test.ts` (23 testov; mutation proof 9/9 mutantov zabitých po zapracovaní zistení nezávislého P11; lint čistý; 0 TS chýb v nových súboroch). Nezapojené do checkoutu (W2), `PRICING_V2_ENABLED` vypnuté.
- Nezávislé P11 (iný agent): kontraktné sumy PASS; zistenia R1–R5 (fail-closed `resolvePricingModel`, `isSafeInteger`, validácia základu a DPH, zmrazený cenník) opravené a pokryté testami.
- **W2** (kontrakt `docs/pricing/2026-10-05-pricing-v2-w2-contract.md` + `pricing-v2-contract.ts`; 4 paralelné vetvy A–D v izolovaných worktrees, územia disjunktné, zlúčené do vetvy PR #822): A billing/webhook/granty/migrácia (39/39 mutantov), B CRM obrazovky (15/15), C marketing (21/21), D texty + VOP návrh (27/27). Všetko za `PRICING_V2_ENABLED` (predvolene vypnuté), pri vypnutom výstup zhodný (golden).
- **W3** nezávislé QA (iný agent, offline e2e 54 testov): jadro PASS; nálezy opravené: replay `checkout.session.completed` po zrušení (stav sa berie zo Stripe), 409 `subscription_exists` vs. legacy, výnimka v checkoute → 503 `checkout_failed`, zvyšky cien (billing stránka, FAQ, Rozpis, paywally), `tests/integration` v CI. Koordinátor navyše našiel: **v2 platiteľ by mal plán „free“** (`getCurrentPlanKey` a `saas-ops` nepoznali v2 price ID) → opravené (`pricing-v2-plan.ts`).
- Merge `origin/main` do vetvy (51 commitov; konflikt webhook route + memory vyriešený, memory append-only overené); nový `billing-lifecycle.ts` z `main` je so v2 kompatibilný (test `billing-lifecycle-pricing-v2`).
- **W4** brána P15–P17: `docs/pricing/2026-10-05-pricing-v2-w4-production-gate.md` — verdikt **NOT READY** (bloker P1 funnel web → CRM, Stripe krok C a webhook, DPH, VOP, migrácia na PROD, kredity bez vynucovania).
- Dôkaz: CRM celá sada 3105 testov OK (8 súborov vyžaduje `TEST_SUPABASE_*`, na báze neoverené), marketing 29/29, typecheck 49 ≤ strop 54, lint čistý; repo CI: Memory append-only, Zmluva kódu, Control Contract, BUS, Memory Engine zelené, „Lint, test, build“ pri písaní bežalo.
- Otvorené: základ DPH u AIRAmax (pre tvrdenie „sme lacnejší“).
### Rozpracované / Pending
- **Funnel** (`/register` nečíta `pricing=v2&plan=…`) — vyžaduje návrh a GO (autentifikácia/onboarding).
- Stripe krok C (founder), `STRIPE_WEBHOOK_SECRET` + endpoint s udalosťou `checkout.session.async_payment_succeeded`, migrácia `20261005120000` na PROD (GO), VOP v2 (právnik), základ DPH, politika kreditov (`CREDITS_ENFORCEMENT` off → predávať len plány).
- Neoverené: reálna DB a Stripe, prehliadač, náklad AI na kredit (NEMERANÉ), produkt AIRAmax (len web).
### Kľúčové súbory zmenené
- Kód: `apps/crm/src/lib/pricing-v2*.ts`, `credits-billing-v2.ts`, `credits-billing-webhook.ts`, `billing-store.ts`, `saas-ops.ts`, `credits/{grant-engine,monthly-cycle,credit-rates}.ts`, `app/api/billing/**`, migrácia `20261005120000_pricing_v2_agency_columns.sql`, `components/billing/v2/**`, `apps/marketing/**`, texty (`terms`, `landing`, `AiInsightsPanel`…), `config/env.ts`, `vitest.config.js`.
- Dokumenty: `docs/architecture/2026-10-05-mega-poplach-airamax-roadmap.md`, `docs/pricing/2026-10-05-pricing-v2-*.md` (W0 inventúra, W2 kontrakt, W4 brána), `w2c-notes.md`, `w2d-copy-and-legal-review.md`; `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
Jedna stena s GO: **FUNNEL-V2** — zachovať zvolený plán z webu cez registráciu a onboarding do `/upgrade` (bloker B1). Paralelne founder: Stripe krok C.
## Session 2026-10-05 (HERO-CAPTURE-SOURCE)
### Dokončené
- **HERO-CAPTURE-SOURCE** (GO foundera, jedna stena): hero formulár na landing (`Hero.tsx:197` → `HeroEmailCapture`) posiela `source: "hero_email_capture"`;
  `capture-lead` ho prijme, ale PROD constraint `leads_demo_source_check` povoľuje len `ai_odhadca`/`neighborhood_watch`/`digital_twin` (overené `pg_get_constraintdef`)
  → INSERT 23514 → 500 → UI zobrazí „Nepodarilo sa uložiť kontakt." a nepresmeruje na `/register`. PROD `leads_demo` = 0 riadkov (konzistentné, nie dôkaz).
- Oprava: migrácia `20261005100000_leads_demo_source_hero_email_capture.sql` (jeden `ALTER TABLE` DROP IF EXISTS + ADD = atómový a idempotentný) + verification test
  `leads-demo-source-check.verification.test.ts` (reťaz klient → route → DB po prehraní migrácií). Test 10/10, mutation proof 4/4 (odstránená migrácia, migrácia bez hodnoty,
  nový source v route bez migrácie, klient mimo zoznamu). Reálny Postgres (PGlite = PG 18.3): pred = hero 23514, po = OK, `bogus` stále 23514, 3× aplikácia bez zmeny, 4 riadky pred = 4 po.
- `prepush-gate` PASS (typecheck 49, lint čistý). Celý vitest: 2778 passed, 8 súborov padá na chýbajúce `TEST_SUPABASE_*` (RLS + valuation integration; rovnako na čistom `main`, CI-only).
- B1 (Meta lookalike) overený read-only: `meta/lookalike/route.ts:65,72` posiela e-mail v čistom texte, v route žiadna kontrola súhlasu; ale UI volá bez Bearer → 401 a PROD `leads_demo` = 0
  riadkov → route vráti 400 pred volaním Metu. **Latentná chyba, dnes bez expozície** (audit ju hodnotil VYSOKÁ podľa kódu). Nič sa nezmenilo.
### Rozpracované / Pending
- **Migrácia NIE je na PROD** — aplikácia po merge = samostatné GO. Dovtedy hero formulár stále padá. Po aplikácii overiť (SELECT count alebo jedno odoslanie s označeným testovacím e-mailom).
- **Právny podklad hero formulára:** `HeroEmailCapture` posiela `gdprConsent: true` natvrdo (súhlas = „Odoslaním súhlasíte" + odkaz na `/privacy`). Oprava spôsobí, že sa tento záznam začne reálne ukladať
  → posúdiť (gdpr-advisor) explicitný súhlas/znenie. Neriešené v tejto stene.
- **B1 rozhodnutie:** variant A = vypnúť `meta/lookalike` (410 + test), variant B = SHA-256 `EMAIL_SHA256` + filter `gdpr_consent` + účelový súhlas (pseudonymizácia ≠ anonymizácia).
- `.claude/settings.json`: `mcp__Supabase__execute_sql` a `mcp__github__*` (vrátane `merge_pull_request`) povolené bez opýtania; deny blokuje `apply_migration`, nie `execute_sql`.
- Neoverené: živá landing stránka (egress blokuje `revolis.ai`), migrácia na PG 15 (CI replay; PGlite je PG 18.3), od kedy hero formulár padá (oba kusy v repe od #735, 2026-09-28).
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261005100000_leads_demo_source_hero_email_capture.sql` (nový)
- `apps/crm/tests/verification/leads-demo-source-check.verification.test.ts` (nový)
- `memory/decisions.md`, `memory/session-summary.md`
### Ďalší krok
„merguj N" po zelenom CI → GO na aplikáciu migrácie na PROD → overenie jedným odoslaním.

## Session 2026-10-05 (FAIL-OPEN-SWEEP → TRIAL-GATE-CLOSED)
### Dokončené
- `docs/reports/2026-10-05-fail-open-sweep.md` (#817): audit piatich vzorov fail-open. Tri nálezy, šesť `!== false` označených ako fail-SAFE.
- `lib/saas-ops.ts`: zmazaný `const canUseFullApp = true;` („DEV OVERRIDE" v produkcii). Zápis len v `trial`/`active`/`grace`; `limited`/`blocked` → read-only (founder variant A).
- Nový stav `unknown` + `lookupFailed`: výpadok Stripe sa odlíši od zrušeného predplatného, takže nezamkne platiacich. Jediné zámerné fail-open, s `billingUnverified` a `console.warn`.
- `types/navigation.ts` + `api/nav/permissions` + `AppSidebar`: `UNKNOWN_TEAM_PERMISSIONS` (všetko false) pre „je v tíme, ale oprávnenia sa nedali prečítať". Solo default nedotknutý.
- `docs/STATUS.md`: hlavička prepočítaná 53 % → 51 % (nesedela s vlastnou tabuľkou; to číslo som predtým sám publikoval).
### Rozpracované / Pending
- #817 nesie audit aj opravu — jedna vetva, jeden PR; je to tá istá téma (fail-open brány), nie mix ako #800.
- Neoverené: či vzor existuje aj mimo `apps/crm/src` (skripty, edge funkcie). Audit šiel len po `apps/crm/src/**`.
- Stále bez GO: GOVERNANCE-DEDUP (tri súbežné formáty hlásenia postupu + kadencia pamäte).
### Kľúčové súbory zmenené
- `apps/crm/src/lib/saas-ops.ts`: brána prístupu prestala byť natvrdo otvorená; stav `unknown`.
- `apps/crm/src/lib/feature-gating.ts`: `accessLevel` v odpovedi brány + honest správa o read-only.
- `apps/crm/src/types/navigation.ts`: `UNKNOWN_TEAM_PERMISSIONS`.
- `apps/crm/src/app/api/nav/permissions/route.ts`, `components/layout/AppSidebar.tsx`: deny pri nečitateľných oprávneniach.
### Ďalší krok
Merge #817 (po zelenom CI), potom krok C v Stripe — brána už nie je prázdna, takže ceny budú mať čo vynucovať.

## Session 2026-10-05 (FAIL-OPEN SWEEP)
### Dokončené
- `docs/reports/2026-10-05-fail-open-sweep.md`: read-only audit piatich vzorov fail-open v `apps/crm/src/**`. Tri nálezy (P1 `canUseFullApp` natvrdo `true` s komentárom „DEV OVERRIDE"; P2 oprávnenia tímu default povoľujú export kontaktov; P3 `is_active ?? true` latentne) + šesť `!== false`, ktoré sú fail-SAFE a na opravu nie sú.
- Zistené, že brána prístupu je LIVE (8 API ciest + 7 stránok), takže P1 nie je mŕtvy kód — len dnes nestojí nič, lebo Stripe nie je live (0 z 10 cien).
### Rozpracované / Pending
- P1 čaká na founder rozhodnutie: čo po vypršaní trialu — úplné zamknutie, alebo read-only režim? Bez toho sa `canUseFullApp` nedá správne opraviť.
- P2 oprava (`can_export_contacts: false` v defaulte + odlíšiť „bez tímu" od „čítanie zlyhalo") je pripravená ako návrh, nie aplikovaná.
- Stále otvorené z 2026-10-02: tri súbežné formáty hlásenia postupu + rozpor o kadencii pamäte (GOVERNANCE-DEDUP, bez GO).
### Kľúčové súbory zmenené
- `docs/reports/2026-10-05-fail-open-sweep.md`: nový, celý audit s dôkazmi po riadkoch.
- `memory/decisions.md`: PREPEND — nálezy a dôvod, prečo P1 nie je incident ale termín.
### Ďalší krok
Rozhodnutie o P1 (zamknutie vs. read-only po vypršaní trialu) — až potom oprava `canUseFullApp`, lebo bez toho rozhodnutia sa nedá napísať správny test.

## Session 2026-10-02 (PLATBY-E2E implementácia)
### Dokončené
- `apps/crm/src/lib/billing-lifecycle.ts` + volanie v `api/billing/webhook/route.ts`: zrušenie, zmena miest a zlyhaná platba sa premietajú do `agencies` (stav zo `subscriptions.retrieve`, nie z udalosti). Chyba → 500, Stripe zopakuje.
- `STRIPE_WEBHOOK_SECRET` v `DEGRADED_WITHOUT` (`config/env.ts`); `webhookSecretConfigured` v `/api/billing/checkout-config`.
- Testy: `src/lib/__tests__/billing-lifecycle.test.ts` (15), `env-validate.test.ts` upravený; mutation proof 9/9; `prepush-gate` PASS.
- `docs/STATUS.md` (riadok platieb), `docs/reports/2026-10-02-platby-e2e-implementacia.md`.
### Rozpracované / Pending
- PROD neoverené: webhook endpoint a udalosti v Stripe, `STRIPE_WEBHOOK_SECRET` vo Vercel, ceny (krok C). Stará cesta `planKey` (F3) nezmenená.
### Kľúčové súbory zmenené
- apps/crm/src/lib/billing-lifecycle.ts, apps/crm/src/app/api/billing/webhook/route.ts, apps/crm/src/config/env.ts, apps/crm/src/app/api/billing/checkout-config/route.ts
### Ďalší krok
Founder: Stripe krok C a `STRIPE_WEBHOOK_SECRET`; potom smoke nákup a zrušenie.
## Session 2026-10-02 (prázdna derivovaná vrstva: zápis, honest metriky, opt-in)
### Dokončené
- `apps/crm/src/lib/leads/mark-contacted.ts` (#800, merge `a525faa2`): `leads.last_contact_at` konečne niekto zapisuje — monotonický guard, measured `stamped`, fail-soft. Desať povrchov čítalo stĺpec, ktorý bol NULL na 520 z 520 PROD riadkov.
- `.claude/settings.json` + `CLAUDE.md` (#800): zrušený tretí `UserPromptSubmit` hook. Merge `main` zlúčil dva hooky do jedného JSON objektu s **dvoma kľúčmi `"command"`** — `JSON.parse` aj `jq` nechajú posledný, takže pridaný `wall-rule.sh` sa nespustil nikdy, a CLAUDE.md ho pritom menoval ako „jediné vynútenie, nemazať".
- `apps/crm/src/lib/morning-brief/` (#804, merge `b4f4ab8c`): `pendingContact` bolo `activeLeads ?? 0` — počet riadkov pod menom merania; PROD: `active == pendingContact` presne u všetkých piatich najväčších maklérov (142, 72, 66, 47, 39). Teraz `number | null`, label „Bez zaznamenaného kontaktu", a `SYSTEM_A` prompt prestal modelu prikazovať uviesť nemerateľné číslo.
- PROD: migrácia `20261001100000` (opt-in default) **aplikovaná a overená** — `column_default` `true` → `false`, 7 agentúr nedotknutých, rollback uložený v `supabase_migrations`. SCOREBOARD bod 9 ✅ → 70 % dokázané.
- `apps/crm/src/lib/acquire/` (#811, čaká na merge): fail-closed. Init `false`, test `=== true`, nový dôvod `consent_unknown`. Tri cesty (chýbajúci stĺpec, chýbajúci riadok, NULL) predtým znamenali POSIELAJ a obchádzali opt-in default.
### Rozpracované / Pending
- #811 zelené 6/6 na `c93d7981`, čaká na „merguj 811".
- ROZPOR: `working-agreement.sh` (pamäť raz za session) vs `.claude/working-protocol.md` (pamäť raz za stenu) — dva aktívne hooky, rozdielna kadencia. Držím novší; čaká na rozhodnutie foundera.
- Neoverené: či vzor fail-open existuje aj na iných cestách. Audit som robil len na `loadAgencyAutoResponseContext`.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/leads/mark-contacted.ts`: nový helper, jediný zapisovateľ `last_contact_at`.
- `apps/crm/src/lib/morning-brief/gather.ts`: `pendingContact`/`hotPending` → `number | null` + jedna brána merateľnosti pre tri metriky.
- `apps/crm/src/lib/acquire/inbound-lead-auto-response.ts`: fail-closed súhlas agentúry.
- `apps/crm/src/lib/acquire/auto-response-outcome.ts`: dôvod `consent_unknown`.
- `docs/STATUS.md`: ≈ 52 % → ≈ 53 %; AI vrstva 40 % → 45 %.
### Ďalší krok
Merge #811 (zelené, čaká na slovo), potom audit fail-open vzoru na ostatných cestách — nie je overený.
## Session 2026-10-05 (ONL-AGENTS-FIX: nálezy P11 po merge #807)
### Dokončené
- **P11 (nezávislý overovací agent, 47 sabotáží) nedala VERIFIED**; #807 bol medzitým zmergovaný, preto oprava ide ako nový PR z `main`. Opravené (všetko v `packages/mcp-onlinovo`, nič mimo):
  - **F1** ReDoS v kontrole PII: e-mail sa hľadá lineárnym skenom okolo každého `@` (200 000 znakov držalo server ~50 s, teraz ms); nástroje odmietnu vstup > 100 000 znakov (`INPUT_TOO_LARGE`) skôr, než sa niečo parsuje. Pribudla detekcia `(at)`, `[dot]`, plnošírkové `@`, `421…` bez plus (stále heuristika, nie dôkaz).
  - **F2** neplatné `placed_at` nikdy neprejde filtrami: `INVALID_INPUT` v oboch agentoch.
  - **F3** plán s `min_sample_per_arm` < 100 sa odmietne (`SAMPLE_PLAN_TOO_SMALL`) a `classifySample` nikdy nedá ADEQUATE pod 100 na rameno. **100 je politický prah, nie štatistické odvodenie** (označené v kóde).
  - **F4/F13** `decideExperiment` overí pečať výsledku (`result_hash`) a triedu vzorky vždy prepočíta z počtov a plánu; zámok pokrýva aj `experiment_id`, opis publika a `opportunity_id`. Obmedzenie: pečať chráni pred úpravou, nie pred útočníkom, ktorý prepočíta aj odhad; surové dáta tu nie sú.
  - **F5** `ExperimentLedger.update` po schválení nepustí zmenu plánu, zrušenie schválenia ani výmenu zámku.
  - **F6** nemožný agregát (`sum_sq` < `sum²/n`) sa odmietne. **F7–F9** alokácia len čísla, smer stop condition len `below|above`, stop condition len na primárnu alebo sekundárnu metriku.
  - **F11** kill switch je fail-closed: zapnutý pri akejkoľvek hodnote okrem explicitne vypnutej. **F12** istota, ktorá nie je číslo (NaN, reťazec, null), nikdy neprejde odporúčaním.
  - Sedem hraníc bez testu pripnutých: presne 48 h, 5 jednotiek, deň 45, 24 h, „práve jedna objednávka", odhad s neúplnými predpokladmi, lokálne číslo `0900…`.
- Dôkaz: mcp-onlinovo **198/198**, `tsc` 0 chýb, control-contract **72/72**, crm `lib/agents` **69/69**, `prepush-gate.sh` všetko PASS (migrácie NEOVERENÉ). Sabotáž: 24 mutácií, 23 červených → po obnove zelených; 1 ekvivalentná (`sampleClass` vs `r.sample_class` po overení rovnosti), nie je to medzera.
- **Oprava môjho tvrdenia:** veta „mutation proof na každý guard" z #807 bola prehnaná (P11 našla 7 medzier); správne je „na guardy po tomto PR".
### Rozpracované / Pending
- **Nález mimo môjho územia, neopravený:** `resolveAuthority` v `packages/control-contract/src/authority.ts` používa `ctx.confidence < minConfidence`, takže `NaN` confidence prejde ako AUTONOMOUS (rovnaká diera, aká bola v lokálnom guarde). Fix je jednoriadkový (`!(ctx.confidence >= min)`), ale je to jadro governance, takže ho navrhujem, nerobím bez GO.
- Stále UNKNOWN: LeadHub kontrakt, živý zdroj dát, perzistencia, trvalé schvaľovania, náklady LLM, CI job pre `mcp-onlinovo` (denylist).
### Kľúčové súbory zmenené
- `packages/mcp-onlinovo/src/agents/{pseudonym,opportunity,next-action,kpi,allocation,experiment,guard}.ts` a `src/tools/agent-support.ts`: opravy F1–F13 + testy.
- `docs/onlinovo/ONL-AGENTS-P08-AGENT-SPECS.md`: sémantika kill switchu.
### Ďalší krok
P11 znova na novej hlave tohto PR (nezávislý agent), potom rozhodnutie o `authority.ts` (NaN) a o LeadHub kontrakte.

## Session 2026-10-02 (RAU Leverage track L01–L05)
### Dokončené
- `docs/rau/leverage/` (L01–L05 + README): päť read-only promptov z nápadu zo screenshotov, vlastné formulácie; „Execution Engine" sa nestavia (je to existujúce RAU). Ústava v2: Q1 veto, skóre ≈ 2/12 → REJECT; GO prišlo pred kontrolou, potvrdenie čaká na foundera.
- `docs/rau/registry.json`: backlog položka `leverage-external-productization`; 5 regexov overených tabuľkou 29 fráz (preklep `speniaz` → `spenaz` odhalil až test).
- `.claude/skills/rau/SKILL.md`: holá žiadosť o modul → ASK ostáva pri akomkoľvek rizikovom poli; inak sa zapíše `RAU route: ASK UNKNOWN <projekt> (→L0X, …)`.
- `docs/rau/RAU-v1.0.md` §13, `docs/reports/2026-10-02-rau-leverage-blind-run.md`, `apps/crm/tests/verification/rau-leverage.verification.test.ts` (49 testov; RAU suita 152 nezmenená).
- Dôkaz: dva slepé behy (6 + 6, LLM-sudca; vymyslené/zle prečítané 5 → 2, neoznačené ~14 → ~2), nezávislý review SHIP WITH FIXES (0× P0, 8× P1 opravených), mutácie 76/76 po oprave jednej medzery v teste.
- Krok C: `--spec` spustené, drift test 10/10. V session nie je Stripe kľúč, CLI ani nástroj → ceny vytvára founder; 3 seat ceny odblokujú `/upgrade`.
### Rozpracované / Pending
- Founder: potvrdiť alebo zrušiť Leverage track (PR #803; zrušenie = zmazať `docs/rau/leverage/` + backlog položku).
- Posledná dávka opráv promptov po behu 2 sa nespustila (NEMERANÉ); užitočnosť L01–L05 NEMERANÁ — jediný test je prvý beh L01 foundera.
- Krok C (Stripe) ostáva #1; Vercel limit nasadení („more than 100 per day") sa objavil znova na PR #803.
- Moje chyby: mutačný skript mohol cez symlinky zmazať skutočné súbory (report, decisions) — zachytené pred dosiahnutím, opravené materializáciou a overené hashom; test aj README najprv tvrdili viac, než dokazovali (viď decisions.md).
### Kľúčové súbory zmenené
- docs/rau/leverage/*: päť promptov + README
- docs/rau/registry.json: backlog položka; docs/rau/RAU-v1.0.md: §13; .claude/skills/rau/SKILL.md: odsek Leverage track
- apps/crm/tests/verification/rau-leverage.verification.test.ts: 49 testov; docs/reports/2026-10-02-rau-leverage-blind-run.md: dôkaz
- memory/decisions.md, memory/open-tasks.md, docs/STATUS.md
### Ďalší krok
Founder: krok C v Stripe (minimum 3 seat ceny), potom výstup `stripe-verify-prices.sh` (nie kľúč) → krok B.
RAU route: AUTO-SAFE CONTENT rau
## Session 2026-10-02 (CRON-ALIVE hardening + EVENTS-WIRE)
### Dokončené
- #786 hardening: strop `cron_runs` 401 zápisu na **(job, rozvrh)** namiesto `job` (falošná hlavička už nepreempuje riadok Vercelu), `user_agent` do `detail`, tvar cronu overený PRED dotazom do DB. Commit `b8eb2ac`, CI 7/7, oba review nálezy odpovedané.
- **Vyvrátil som vlastnú diagnózu #786 meraním:** crony BEŽIA (`cron_runs` riadok 03:36:49, status `empty`). Hypotéza „plán Vercelu je blokér" padá. Telo PR aj komentár opravené, vyvrátený záver nechaný označený v zázname.
- EVENTS-WIRE: `ENTITY_TYPES`/`EVENT_TYPES` ako runtime slovník s derivovanými typmi; zod validácia na `/api/events` (400 bez zápisu, 500 pri zlyhaní, koniec `as` pretypovania); `lead_viewed` zapojené na detaile leadu; demo tlačidlo z vymyslených signálov prepojené na `/api/leads/bri-recompute`; kontaktný pokus loguje `call_initiated`/`message_initiated` service-role klientom. 67/67 testov, mutačný test drží zapojenie.
- EVENTS-WIRE-02: `logEventClient` oddelený do `log-event-client.ts` — klientský komponent cezeň ťahal `next/headers` a zhodil Vercel build. Dynamický `await import()` nie je pre webpack únik z grafu. Pin drží, že do klientského modulu nepribudne iný než typový import (pin si odstrihne komentáre — tri verzie zhasínali na vlastnom vysvetlení).
- CI chytilo skutočnú chybu vo fail-soft: v `contact-attempt` som ošetril len chybu VRÁTENÚ z `logEventDetailed`, nie výnimku z `createAdminClient()`. Chýbajúci service-role kľúč by zmenil zaznamenaný pokus na 500 a preskočil počítadlo. Celý blok je teraz v try/catch + 3 nové testy na tú vlastnosť (17/17).
- VERCEL-IGNORE-BUILD: `apps/crm/scripts/vercel-ignore-build.sh` + `ignoreCommand` — agentné `claude/*` preview buildy sa preskakujú, produkcia a `main` NIKDY (poradie podmienok je bezpečnostné, mutačný test to drží). Dôvod: meranie 100 nasadení = 88 preview / 12 produkčných, ~88 % stropu míňal šum. Opravená aj diera v pôvodnom inline príkaze: bez `VERCEL_ENV` padal rovno na git diff a vedel preskočiť produkciu — neistota teraz znamená buildovať. 10 testov.
- Percentá vynútené rovnako ako steny: `memory/working-agreement.md` pravidlo 6 + riadok v DIGEST → každá správa o hotovom bloku začína „session X % · produkt Y %". `docs/STATUS.md` 49 % → 52 %.
- Pracovný režim („steny, nie skrutky") vynútený `UserPromptSubmit` hookom — `.claude/hooks/pracovny-rezim.md`, aby sa nedal vytratiť z kontextu.
### Rozpracované / Pending
- #786 čaká na merge (zelený, `clean`).
- `GO SCHEMA-GAP-PROD` stále polovičný: migrácie na PROD sú, CI brána proti reálnej PROD schéme nie.
- Vercel je **stále free** — founder NEPREŠEL na Pro (opravil moju chybnú poznámku). Nekupovať kvôli cronom, dôkaz pre to neexistuje.
### Kľúčové súbory zmenené
- `apps/crm/src/types/events.ts`: runtime slovníky + derivované typy + `message_initiated`
- `apps/crm/src/app/api/events/route.ts`: zod validácia, `logEventDetailed`, 500 pri zlyhaní zápisu
- `apps/crm/src/lib/events/log-event.ts`: `logEventClient` cez `fetch` s prečítaným stavom (koniec tichého beaconu)
- `apps/crm/src/app/(dashboard)/leads/[id]/page.tsx`: `lead_viewed` na mount, demo tlačidlo na reálny prepočet
- `apps/crm/src/app/api/leads/[id]/contact-attempt/route.ts`: skromný event + `eventLogError` v odpovedi
- `apps/crm` testy: `src/lib/events/__tests__/events-wire.test.ts`, `tests/verification/events-wire.verification.test.ts`
- `.claude/hooks/pracovny-rezim.md`, `.claude/hooks/inject-pracovny-rezim.sh`, `.claude/settings.json`, `CLAUDE.md`
### Ďalší krok
Merge #786, potom nasadiť EVENTS-WIRE a overiť na PROD prvý skutočný riadok v `events` z ľudskej práce → neprázdne `lead_scores` po ďalšom okne cronu.
## Session 2026-10-02 (ONL-AGENTS: P08 → P09 → P10, tri agentné roly pre onlinovo.sk)
### Dokončené
- **P08** `docs/onlinovo/ONL-AGENTS-P08-AGENT-SPECS.md` (A–L: architektúra, existujúci register, 3 Agent Specs, matice akcií/schvaľovania/pamäte/zlyhaní/eval, UNKNOWN) a **P09** `docs/onlinovo/ONL-AGENTS-P09-IMPLEMENTATION-PLAN.md` (DAG T00–T10, územia zápisu, rollback, STOP podmienky).
- **T01** `packages/control-contract/src/actions.ts`: 13 ONL akcií v existujúcom registri. 6 povolených (OBSERVE/ANALYZE/RECOMMEND, reverzibilné, interné), 5 BLOCKED (`campaign.send/schedule/update`, `journey.write` = LeadHub kontrakt neoverený; `record.persist` = žiadna overená cesta zápisu), 2 DENIED (`price.change`, `customer.permission.change`). Schválenie nemôže odomknúť FORBIDDEN (I-007), test to pinuje.
- **T03–T07** `packages/mcp-onlinovo/src/agents/*`: typy, klasifikácia operácií (`LLM_WIRED=false`), rozpočet behu, pseudonymizácia (HMAC, fail-closed bez soli), guard (kill switch `ONLINOVO_AGENTS_KILL_SWITCH`, allow list na agenta, žiadny approval parameter), audit; úzky `RevenueDataPort` (fixture | unconnected) mimo ShopAdapter; `ONL-REVENUE-OPPORTUNITY` (4 typy príležitostí), `ONL-CUSTOMER-NEXT-ACTION` (jedna akcia z uzavretej množiny, pravidlá majú prednosť), `ONL-EXPERIMENT` (predregistrované KPI, zámok po schválení, INDICATIVE vzorka nikdy KEEP, ledger bez mazania).
- **T08** tri read-only MCP nástroje `onlinovo_revenue_opportunities`, `onlinovo_customer_next_action`, `onlinovo_experiment_plan` (spolu 7 nástrojov, `onlinovo_write_product` stále `WRITE_DISABLED_IN_MVP`). Testy odhalili skutočnú chybu: súhrn nástroja mohol prepísať auditované `action`/`agent_id`/`verdict` → guard fakty teraz vyhrávajú (`agent-audit.ts`).
- **T02** `apps/crm/src/lib/agents/agent-specs.ts`: EXTEND existujúceho registra (`kind`, `domain`), nie druhý register. Drift test rozšírený (14 → 33 testov): interní agenti musia mať registrované, nezakázané, reverzibilné, zákazníkovi neviditeľné akcie, zhodu s runtime guardom a nesmú byť v schvaľovacej ceste odoslania.
- **T09** `leadhub-boundary.test.ts` (žiadny transport, URL, LeadHub klient/poverenie, subprocess, zápis do FS; jediný URL literál v balíku je existujúca nepoužitá konštanta Shoptet hostu) a `guard-differential.test.ts` (lokálny guard = `resolveAuthority` pre každú akciu × 9 hodnôt istoty × kill switch).
- Dôkaz: mcp-onlinovo **172/172**, control-contract **72/72**, crm agents + approve-draft **104/104** (po merge `main`), `tsc` mcp-onlinovo a control-contract 0 chýb, `scripts/ci/prepush-gate.sh` všetko PASS (migrácie NEOVERENÉ — treba Docker). Mutation proof: T08 14, T02 8, T09 14 zmysluplných sabotáží (jedna ekvivalentná mutácia vyradená), vždy červená → po obnove zelená; T03–T07 v commitoch. Dve prežívajúce mutácie v T08 (prepis auditu, zúžený zoznam akcií) boli medzery v testoch, nie v kóde → testy doplnené.
### Rozpracované / Pending
- **Nič z toho nie je mergnuté ani nasadené.** Draft PR na `claude/leaddhub-connector-capabilities-mgbuhe`; STATUS je IMPLEMENTED/TESTED, nie VERIFIED (nezávislé overenie = P11).
- **UNKNOWN:** (1) repo `onlinovosk-bit/onlinovo` nie je dostupné, práca je v `RealitkaAI/packages/mcp-onlinovo`; (2) LeadHub API kontrakt na zápis (kampane, journey, idempotencia) — žiadny provider, žiadny HTTP; (3) živý zdroj dát pre agentov (dnes iba fixture/unconnected, žiadne reálne čísla); (4) náklady/limity LLM (nie je zapojený); (5) trvalé schvaľovania (CP-P0-2 neexistujú); (6) perzistencia experimentov (`record.persist` BLOCKED); (7) `packages/mcp-onlinovo` nemá CI job (`.github/**` = denylist, rozhodne founder); (8) `tsc` v `apps/crm` má predexistujúcich 48 chýb mimo `lib/agents` (nezmenené mojimi súbormi).
### Kľúčové súbory zmenené
- `packages/control-contract/src/actions.ts`: 13 ONL akcií (6 povolených, 5 BLOCKED, 2 DENIED) + `tests/onlinovo-actions.test.ts`.
- `packages/mcp-onlinovo/src/agents/*`: guard, audit, pseudonym, budget, classification, data-port, fixture-data, opportunity, next-action, kpi, allocation, experiment + testy.
- `packages/mcp-onlinovo/src/tools/{agent-support,revenue-opportunities,customer-next-action,experiment-plan}.ts`, `server.ts`, `agent-tools.test.ts`.
- `apps/crm/src/lib/agents/agent-specs.ts` + `__tests__/agent-specs.test.ts`: tri ONL špecifikácie v existujúcom registri.
- `docs/onlinovo/ONL-AGENTS-P08-AGENT-SPECS.md`, `ONL-AGENTS-P09-IMPLEMENTATION-PLAN.md`.
### Ďalší krok
P11 nezávislé overenie tohto PR (iná session, bez môjho kontextu), potom founderovo rozhodnutie o jedinej odblokujúcej veci: overený LeadHub kontrakt (odpoveď podpory) alebo CSV export ako živý zdroj dát. Stripe krok C pri Revolis zostáva blokátor č. 1.

## Session 2026-10-02 (WORKING-PROTOCOL-HOOKS)
### Dokončené
- Pravidlo „steny, nie skrutky" je teraz **vynucované hookmi**, nie len zapísané: protokol sa vkladá do kontextu pri štarte a pri každej správe foundera; druhý `git push` do 20 min blokuje `push-throttle` (výnimka `WALL_PUSH_OK=1` + dôvod). 23 testov, mutation proof 15/15, v živej session overené.
### Rozpracované / Pending
- Smolko: súhlas + kontaktná adresa → „GO SMOLKO-LIVE". Memory/hooky sú v PR #787 (jeden merge).
- Ak sa pri správe foundera neobjaví riadok `[PROTOKOL…]`, hook nebeží → `/hooks`.
### Kľúčové súbory zmenené
- `.claude/working-protocol.md`, `.claude/hooks/working-protocol.mjs`, `.claude/hooks/push-throttle.mjs`, `.claude/settings.json`, `apps/crm/.claude/settings.json`, `apps/crm/tests/verification/working-protocol-hooks.verification.test.ts`, `memory/*`.
### Ďalší krok
„merguj 787" (memory + hooky v jednej PR), potom Smolkova odpoveď.

## Session 2026-10-02 (SMOLKO-LIVE — príprava)
### Dokončené
- SMOLKO-LIVE pripravené bez zásahu do PROD pre Smolka: stav zmeraný, aktivačný SQL (1 transakcia), overenie, kill-switch a ukážka textu sú v `memory/decisions.md`.
### Rozpracované / Pending
- **Čaká na 2 vstupy od Smolka (cez foundera):** súhlas + kontaktná adresa (cesta A vlastná schránka — odporúčam; B `reality-smolko@revolis.ai` len ak je overené, kam idú odpovede — Cloudflare mimo repa).
- Potom jedno „GO SMOLKO-LIVE" → ja spravím všetko (migrácia opt-in default + reply-to + zapnutie + overenie o 24 h).
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md` (len pamäť).
### Ďalší krok
Smolkova odpoveď → „GO SMOLKO-LIVE".

## Session 2026-10-02 (E2E DÔKAZ)
### Dokončené
- **E2E dôkaz prešiel v PROD:** triáž +2,4 s, auto-odpoveď +4,1 s po vytvorení leadu, `inbound.auto_response` = `sent`, `from_domain=revolis.ai` → `after()` funguje a `OUTREACH_FROM_EMAIL` je na overenej doméne. Nasadenie sa odblokovalo samo.
- Testovací vstup zavretý. SCOREBOARD: 30 % → **60 %** dokázané (75 % vážené).
### Rozpracované / Pending
- Bod 5: reálne znenie textu z Resend Logs (1 screenshot). Bod 9: migrácia opt-in default na PROD (moje SQL, GO). Bod 4: kvalita AI návrhu. Bod 7: Smolko reply-to + súhlas.
- **Nález:** `Revolis Demo` má auto-odpoveď zapnutú + agentúrny e-mail (zmena 1. 10. 11:40 UTC, nie moja) — ponechané, 0 leadov odvtedy.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md` (len pamäť; PROD: tenant otvorený a zavretý).
### Ďalší krok
Jedna stena SMOLKO-LIVE: migrácia opt-in default + reply-to + zapnutie + overenie na prvom reálnom leade (potrebuje od foundera schválený reply-to a súhlas Smolka).

## Session 2026-10-01 (ZÁVER: nasadenie zablokované + pracovný protokol)
### Dokončené
- Zmergované a živé v PROD: #771, #772, #773. Zmergované v `main`, NEnasadené: #780 (`04563ef`: `after()` vo verejných trasách, stráž, migrácia opt-in default) a #782 (TENANT-GATE-2, iná session).
- PROD opt-in: auto-odpoveď vypnutá pre 6 z 7 agentúr (`count(*) from agencies where auto_response_enabled` = 0 po zavretí testovacej).
### Rozpracované / Pending
- **Nasadenie blokuje Vercel Hobby limit (100/deň):** API 402, `remaining: 0`, reset **2026-10-02 12:16:54 UTC**. Oprava môjho skoršieho tvrdenia: limit sa NEuvoľňuje po jednom (uvoľnený slot 11:42 hneď zabrala preview cudzej vetvy `claude/brave-bohr-arikv2`). Preview `04563ef` existuje, nepromovať (preview env ≠ produkčné premenné, napr. `OUTREACH_FROM_EMAIL`).
- **Rozhodnutie foundera (jedno):** Pro plán (okamžite) / čakať do 2026-10-02 12:17 UTC (+ preview nasadenia vetiev `claude/*` vypnúť; `git.deploymentEnabled` podľa dokumentácie berie konkrétne názvy vetiev, maska neoverená; nejasné, či „ignorované" buildy počítajú do limitu).
- Po nasadení: e2e dôkaz (postup v zázname LEAD-PIPELINE-AFTER) → body 3, 5, 6, 10 na ✅ = 70 % dokázané.
- Migrácia opt-in default NIE je na PROD (samostatné GO). Smolko reply-to + súhlas. Širšia trieda `void`/`.catch` (14 v 10 súboroch).
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md` (len pamäť, tento záver).
### Ďalší krok
Odpoveď „Pro" alebo „čakám" → potom jedna stena: nasadenie + e2e dôkaz.
## Session 2026-10-01 (HOT-LEAD-PUSH-AFTER)
### Dokončené
- `apps/crm/src/app/api/leads/[id]/route.ts`: `notifyHotLead` ide cez `runAfterResponse` (predtým `.catch` bez `await`, na serverless sa po odpovedi zmrazil).
- `apps/crm/tests/verification/lead-pipeline-after.verification.test.ts`: stráž rozšírená o `notifyHotLead`.
- `apps/crm/src/app/api/leads/[id]/__tests__/route-hot-push.test.ts`: 5 behaviorálnych testov (poradie voči odpovedi cez zachytené `after()`).
- Zúžený rozsah dôkazom: `globalEventBus` nemá odberateľov (emit = no-op), HubSpot webhook len loguje, `leads_demo` má 0 riadkov. PROD len SELECT: 8 push odberov / 2 používatelia / 6 Horúcich leadov.
### Rozpracované / Pending
- Nasadenie blokuje Vercel Hobby limit 100/deň (SCOREBOARD bod 10); `after()` v PROD stále nedokázané.
- PR #785 (STARTER-PACK-GUARD) čaká na merge; krok C (Stripe ceny) na founderovi.
### Kľúčové súbory zmenené
- apps/crm/src/app/api/leads/[id]/route.ts, apps/crm/tests/verification/lead-pipeline-after.verification.test.ts, apps/crm/src/app/api/leads/[id]/__tests__/route-hot-push.test.ts, memory/decisions.md
### Ďalší krok
Počkať na merge a uvoľnenie Vercel limitu, potom e2e beh podľa SCOREBOARDu (bod 3, 5, 6, 10).
## Session 2026-10-01 (LOG-PII-CLEANUP-2)
### Dokončené
- `support/request` a `legal/dpa-request`: oba logy (e-mail aj webhook) idú cez `describeError`; `describeError` navyše maskuje e-maily a dlhé číselné rady v samotnej správe (SMTP chyby píšu „Recipient rejected: <a@b.sk>", webhook môže vrátiť poslané späť). Žiadateľ support/DPA je zákazník, jeho adresa je aj v `replyTo`.
- **Vyvrátené z auditu (B14):** Resend SDK vracia `ErrorResponse = { message, statusCode, name }` bez príjemcu a chybu nevyhadzuje, takže logy v `neighborhood-watch/subscribe`, `ghostwriter/send-email` zostávajú bezo zmeny. Podmienečné je to len pri `EMAIL_PROVIDER=SMTP`/`BREVO` (neznáme v prod).
- Test najprv nebol schopný zachytiť pôvodnú chybu (`JSON.stringify` neserializuje vlastnosti `Error`); opravené cez `util.inspect`, potom mutation proof: návrat route súborov → červené, odstránenie maskovania e-mailov → červené.
### Rozpracované / Pending
- Postavené na vetve #784 (`claude/log-pii-cleanup`), lebo `describeError` ešte nie je na `main`. Po merge #784 sa PR sám presmeruje na `main`.
- Stále nezmenené a nepreverené: `calendly` `raw_payload`, nemaskované mená v LLM promptoch (rozhodnutie o minimalizácii je produktové).
### Ďalší krok
Merge #784, potom tento PR. Krok C pri Stripe zostáva blokátor č. 1.

## Session 2026-10-01 (LOG-PII-CLEANUP)
### Dokončené
- `lib/leads-store.ts`: odstránený `console.log('updateAiRecommendation:', { id, payload, data, error })` (celý riadok z `.select("*")` v produkcii) a z chyby „Unexpected data format" zmizol `JSON.stringify(data)` (chyba putuje do odpovede aj logu).
- `api/founder/send-legal-update-email`: log už neobsahuje e-mail príjemcu ani celý objekt chyby.
- Nový `lib/log-safe.ts` (`describeError`: iba názov + správa, bez `details`). Použitý v `acquire/email` a `inbound-lead-triage`, kde sa logoval celý objekt chyby. Dôvod overený na Postgrese 16: `DETAIL` chyby obsahuje celý vkladaný riadok („Failing row contains (…)"), a PostgREST ho nesie v `details`. Ide o preventívnu úpravu; že tieto konkrétne cesty vyhadzujú PostgREST objekt, som nedokázal.
- Testy 7 (log-safe 4 + pii-log-cleanup 3); mutation proof 5/5.
### Rozpracované / Pending
- **Zámerne nezmenené (nepreverené):** Resend logy v `neighborhood-watch/subscribe:56`, `ghostwriter/send-email:68`, `support/request:72`, `legal/dpa-request:65`. Tvar chyby z Resend SDK som nevidel a nenašiel som dôkaz, že nesie príjemcu.
- Ghostwriter a HubSpot (právny podklad) stále čakajú na founderovo rozhodnutie.
### Ďalší krok
Povoliť push `claude/log-pii-cleanup`; potom rozhodnutie o súhlase pri Meta/HubSpot/ghostwriter.
## Session 2026-10-02 (pracovná dohoda „steny, nie skrutky" + vynucujúce hooks)
### Dokončené
- **Pracovná dohoda uložená a VYNÚTENÁ** (founder: „ak pamäť nestačí, nájdi funkčné riešenie"). Text v pamäti sám nestačil — pravidlo bolo v CLAUDE.md (direktíva 0) a bolo porušené. Teraz: `memory/working-agreement.md` (zdroj pravdy) + `.claude/hooks/working-agreement.sh` + `hooks` v `.claude/settings.json` (`SessionStart` aj po compact, `UserPromptSubmit` pri každej správe foundera, `PostToolUse` na `ReadNotifications` pri každom prebudení z webhooku). Overené: pipe-test 3 udalostí a záložných vetiev, `jq -e` pre každú, a **hook zaúčinkoval naživo** (po `ReadNotifications` sa vložil kontext WEBHOOK). Neoverené do ďalšej správy foundera: `UserPromptSubmit` (má vložiť riadok „PRACOVNÁ DOHODA").
- **Trvalé GO „merguj blok X"** (founder, 2026-10-02): zmerguj všetky zelené PR menovaného bloku v poradí závislostí (CI zelené na aktuálnom head, clean, `expectedHeadSha`), over obsah na `main`, jedna správa. Podmienky v `memory/working-agreement.md`.
- **Moje chyby, priznané:** ~12 správ o webhookoch bez zmeny stavu a 3 memory PR na 3 bloky (#754, #756, #777). Odteraz jeden memory PR na session.
- **Env patch (krok B) sa nedá dokončiť bez výstupu VERIFY.** Read-only zistené: 9 z 10 `STRIPE_PRICE_*` číta len `crm` (jediný Vercel projekt `realitka-ai`, root `apps/crm`); `STRIPE_PRICE_STARTER_PACK` číta aj `apps/marketing/app/api/starter-pack/checkout`, ale marketing nemá Vercel projekt v tomto tíme → mimo P0. Vercel env som nevypisoval (nástroj nefiltruje podľa mena, vráti všetko).
### Rozpracované / Pending
- **Krok C (founder):** ceny v Stripe live mode podľa `bash scripts/ops/stripe-verify-prices.sh --spec`, potom VERIFY; **výstup pošli** (nie kľúč) → finálny env patch (krok B) → redeploy → smoke (D).
- UPTM: ďalšia veľká vetva čaká na tvoje vstupy (ES/MES vendor podmienky, strany ebooku, primárny zdroj Hafez). `account_equity` ide do prvého reálneho packu.
- **Limit hookov:** platia pre session otvorenú v RealitkaAI, nie pre session otvorenú priamo v `uptm-runner`. Hook *pripomína*, nenúti; ak zlyhá aj to, ďalší krok je tvrdší hook, nie dlhší text.
### Kľúčové súbory zmenené
- memory/working-agreement.md: dohoda + bloky DIGEST/WEBHOOK, z ktorých hook číta
- .claude/hooks/working-agreement.sh: vkladá dohodu do kontextu, nikdy nezlyhá hlučne
- .claude/settings.json: +`hooks` (+24 / −0, oprávnenia nedotknuté)
### Ďalší krok
Founder: výstup VERIFY po kroku C, alebo „merguj <N>" pre PR s touto dohodou.

## Session 2026-10-02 (WORK-STYLE-WALL + overenie nasadenia #774)
### Dokončené
- „Iba steny“ vynútené hookmi (`.claude/WALL-RULES.md` + `SessionStart`/`UserPromptSubmit`), zapísané v `memory/preferences.md`.
- Nasadenie #774 overené: deployment READY, 23 riadkov v `inbound_mail_outcomes`, `to_agency_mailbox` v logoch, 0 zlyhaní zápisu.
- Dáta príjmu: žiadny portál medzi `unknown_source` → UNKNOWN-SOURCE-KEEP BACKLOG.
- STATUS.md ≈ 49 %.
### Rozpracované / Pending
- Overiť v ďalšej správe, že hook strieda pravidlá do kontextu.
- Founder: Stripe krok C (0/10 cien) — najväčší posun k 100 %.
### Kľúčové súbory zmenené
- `.claude/WALL-RULES.md` (nový), `.claude/settings.json` (+hooks), `docs/STATUS.md`, `memory/*`.
### Ďalší krok
Founder: Stripe krok C (`bash scripts/ops/stripe-verify-prices.sh --spec`).

## Session 2026-10-01 (merge #774)
### Dokončené
- #774 zmergovaný do main (`3dc3119`), CI zelené. STATUS.md ≈ 43 %.
### Rozpracované / Pending
- **Overiť nasadenie** (Vercel) a prvý riadok v `inbound_mail_outcomes`.
- **Founder: Stripe krok C** (0/10 cien) — najväčší posun k 100 %.
### Kľúčové súbory zmenené
- `docs/STATUS.md`, `memory/*`.
### Ďalší krok
Founder: Stripe krok C (`bash scripts/ops/stripe-verify-prices.sh --spec`).

## Session 2026-10-02 (GMAIL-PULL-FINISH)
### Dokončené
- Gmail pull: trvalý dedup (`agency_gmail_inbound_seen`), fail-closed, okno+stránkovanie, strop tela, rozlíšenie chýb, stopa v `cron_runs`, spúšťač v GitHub Actions (`apps/crm/src/lib/inbound/gmail-pull.ts`, route, migrácia `20261002090000`, `.github/workflows/gmail-inbound-pull.yml`).
- Strážca `tests/verification/gmail-pull-boundaries.verification.test.ts` + 7 mutácií (1 prežila → opravené).
- GDPR posúdenie `docs/architecture/inbound-gmail-pull-gdpr.md` (skill gdpr-advisor nebol dostupný), runbook §6–8.
- Smolkovo NDR z 1.10.: vysvetlené, koncept odpovede odoslal founder.
### Rozpracované / Pending
- Aktivácia (nič nebeží v PROD): Google Cloud client + Smolkov súhlas + filter→štítok, migrácia do PROD, GitHub secrets, env vo Verceli, dual-run, DPA dodatok.
- Token v env = pilot 1 tenanta; šifrovaná tabuľka a odpojenie v UI (fáza B) nerobené.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/inbound/gmail-pull.ts`, `apps/crm/src/app/api/inbound/gmail-pull/route.ts`, `apps/crm/supabase/migrations/20261002090000_gmail_inbound_seen.sql`, `.github/workflows/gmail-inbound-pull.yml`, `docs/runbooks/gmail-pull-setup.md`, `docs/architecture/inbound-gmail-pull-gdpr.md`.
### Ďalší krok
Founder: GO na aplikáciu migrácie v PROD + rozhodnutie o Google režime (In production unverified pre pilot).

## Session 2026-10-01 (META-LOOKALIKE-HASH)
### Dokončené
- `api/meta/lookalike`: do Meta idú SHA-256 hashe normalizovaných (trim + lowercase) e-mailov, nie čisté adresy (komentár to tvrdil, kód nie — PII-GATE-AUDIT B1). Nová `lib/meta/hash-email.ts` (`hashEmailForMeta`, `hashedEmailRows`): dedupe, preskočí null/prázdne/neplatné (predtým `l.email.toLowerCase()` na null zhodilo route), pri prázdnom zozname 400 bez volania Meta.
- Testy: route (3) + helper (3). Mutation proof: bez hashu, bez dedupe, bez filtra, bez null-kontroly, bez 400, hash bez normalizácie → červené; dve mutácie sú ekvivalentné (normalizácia je zámerne dvakrát — v riadku aj v hash funkcii).
- `prepush-gate` PASS; typecheck 49 (môj test najprv pridal 5 chýb, opravené).
### Rozpracované / Pending
- **Neoverené voči Meta:** `schema: ["EMAIL"]` s už zahashovanými hodnotami som nemohol vyskúšať (bez prístupu k Meta API). Overiť na testovacom ad accounte pred ostrým použitím.
- **Súhlas (čl. 6(1)(a)) NIE JE vyriešený** — hashovanie nie je anonymizácia; hashované e-maily sú stále osobné údaje. Ide o `leads_demo` (vlastní prospekti Revolisu). Rozhodnutie o právnom základe je founderovo.
- Route chráni `CRON_SECRET` bearer, ale UI (`AcquisitionHub.tsx`) ju volá z prehliadača bez neho → v praxi vždy 401 (nezmenené, mimo scope).
### Ďalší krok
Founder: rozhodnúť o súhlase/právnom základe pre Meta audience; potom GO LOG-PII-CLEANUP.
## Session 2026-10-01 (OBSIDIAN-GRAPH-DEFAULTS)
### Dokončené
- Exportér zapisuje `.obsidian/graph.json`: filter bez `HOME`/`Decision-Index`/`Session-Index`/`Dashboard` + farby podľa tagu (`kind/prod` červená, `decision` modrá, `session` oranžová, `ops` zelená). Zapíše sa len ak súbor chýba/je nedotknutý; upravený sa nikdy neprepíše. 16 testov.
### Rozpracované / Pending
- Founder: spustiť export, graf zatvoriť a znova otvoriť. NEOVERENÉ v reálnom Obsidiane (formát graph.json podľa verzie 1.13).
### Kľúčové súbory zmenené
- `scripts/vault/{lib,export-vault,vault.test}.mjs`, `docs/OBSIDIAN-VAULT-ACTIVATION.md`
### Ďalší krok
Vercel limit nasadení (blokuje bod 10 SCOREBOARD) — rozhodnutie foundera.
## Session 2026-10-01 (CI-FIX 2: idempotentná stena)
### Dokončené
- Stena `20261001160500` prepísaná na idempotentnú (CI padlo na chýbajúcom `v_genome_calibration`).
### Rozpracované / Pending
- CI na novej hlave: čaká sa na „Lint, test, build" (migrácia `170000` v CI ešte nebehla).
- Merge #774 po zelenom CI (GO foundera platí).
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261001160500_tenant_isolation_wall.sql`, `memory/*`.
### Ďalší krok
Zelené CI → squash merge #774.

## Session 2026-10-01 (ACTIVITIES-INSERT-AGENCY-KEY)
### Dokončené
- `activities.agency_id` + trigger `activities_fill_agency` + politiky `activities_agency_select/insert`; `activities_insert_agency` zrušená. Suchý beh 8/8 + overenie ako 4 agentúry. Politík s `agency_id IS NULL` v `public`: 0.
- STATUS.md aktualizovaný (izolácia 70 %).
### Rozpracované / Pending
- Zostáva z izolácie: 12 funkcií volaných session/cronom (REVOKE bez testu by mohol rozbiť beh).
- UI `/activities` + živý beh `matching` po novej politike (neoverené).
- Migrácia `20261001170000_activities_agency_key.sql` je len v PR #774 (po merge sa zhoduje s PROD).
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261001170000_activities_agency_key.sql` (nový), `docs/STATUS.md`, `memory/*`; PROD: 1 transakcia.
### Ďalší krok
Founder: Stripe krok C; potom merge #774.

## Session 2026-10-01 (STATUS-MD)
### Dokončené
- `docs/STATUS.md` — jedna stránka stavu (≈ 40 %, blokery, čo potrebujem od foundera, hotové dnes).
### Rozpracované / Pending
- Aktualizovať STATUS.md po každom bloku. CI na #774 (Lint, test, build) beží po oprave migrácie.
### Kľúčové súbory zmenené
- `docs/STATUS.md` (nový), `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
Founder: Stripe krok C (+30 bodov), potom merge #774.

## Session 2026-10-01 (CI-FIX duplicitná verzia migrácie)
### Dokončené
- Červené „Lint, test, build" na #774: duplicitná verzia `20261001100000` (moja migrácia vs `auto_response_opt_in_default` z main). Premenované na `20261001100500_inbound_mail_outcomes.sql`; duplicít 0.
### Rozpracované / Pending
- Overiť, že CI na novej hlave prejde (`supabase start` trvá ~10 min).
- Ratchet proti duplicitným verziám migrácií (navrhnuté, nezačaté).
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261001100500_inbound_mail_outcomes.sql` (premenované), `memory/*`.
### Ďalší krok
Počkať na CI; potom merge #774 (rozhodnutie foundera).

## Session 2026-10-01 (TENANT-ISOLATION-WALL + stav)
### Dokončené
- Stena v PROD jednou transakciou: 8/8 pohľadov invoker + bez anon, 8/9 politík bez NULL vetvy, 11 SECURITY DEFINER funkcií uzavretých. Migrácia `20261001160500_tenant_isolation_wall.sql`.
- Odhad stavu architektúry ≈ 40 % (tabuľka v decisions.md; váhy sú moje).
### Rozpracované / Pending
- **Najväčší posun k 100 %: Stripe krok C (0/10 cien live) — founder.** Potom VERIFY → B → D.
- Zmergovať #774 + vyriešiť Vercel limit nasadení (Pro plán alebo 24 h) — bez toho nie je nič z dneška v produkcii.
- Zostáva: `activities_insert_agency` (agency kľúč), 12 funkcií volaných session/cronom, 187 riadkov `activities`, Resend DNS.
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261001160500_tenant_isolation_wall.sql` (nový), `memory/decisions.md`, `memory/session-summary.md`; PROD: 1 transakcia.
### Ďalší krok
Founder: Stripe krok C (`bash scripts/ops/stripe-verify-prices.sh --spec`), potom merge #774.

## Session 2026-10-01 (ACTIVITY-STREAM-TENANT-ISOLATED)
### Dokončené
- `security_invoker = true` na `activity_stream` v PROD; overené ako `authenticated` pre 4 agentúry (3/0, 0/0, 3/0, 0/0) a `anon` zablokovaný. Únik cez `activities` zatvorený na všetkých cestách (tabuľka + pohľad × anon + authenticated).
- Migrácia `20261001150000_activity_stream_security_invoker.sql`.
### Rozpracované / Pending
- `activities_insert_agency`, 187 riadkov v tabuľke, 7 pohľadov čitateľných pre anon, NULL-vetvy na `lead_property_matches`/`pipeline_moves`/`platform_events`.
- UI `/activities` a dashboard feed neotvorené po zúžení.
- GDPR posúdenie incidentu (founder).
- PROCES: tento blok bol 3 kolá GO namiesto jedného — viď decisions.md; ďalej jeden uzavretý blok (TENANT-ISOLATION-WALL).
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261001150000_activity_stream_security_invoker.sql` (nový), `memory/decisions.md`, `memory/session-summary.md`; PROD: 1 `ALTER VIEW`.
### Ďalší krok
GO na TENANT-ISOLATION-WALL (jeden blok: všetky zostávajúce cesty + jeden overovací skript).

## Session 2026-10-01 (ACTIVITY-STREAM-ANON-REVOKED)
### Dokončené
- `REVOKE ALL ON public.activity_stream FROM anon` v PROD; `anon` dostane `permission denied` (pred: 193 riadkov). Migrácia `20261001140000_revoke_activity_stream_anon.sql`.
### Rozpracované / Pending
- **Stále otvorené:** `authenticated` cez `activity_stream` vidí 193 riadkov (cudzie e-maily/telefóny). Čaká na GO: `ALTER VIEW … SET (security_invoker = true)`.
- 7 ďalších pohľadov čitateľných pre `anon` (obsah/konzumenti neoverení).
- Overiť UI `/activities` a feed na dashboarde po security_invoker (zúži sa na vlastné aktivity).
- GDPR posúdenie (údaje boli čitateľné aj bez prihlásenia) — rozhodnutie foundera.
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261001140000_revoke_activity_stream_anon.sql` (nový), `memory/decisions.md`, `memory/session-summary.md`; PROD: grant odobraný.
### Ďalší krok
GO na `security_invoker = true` pre `activity_stream`, potom overenie ako `authenticated` (očakávané len vlastné, 3 pre agentúru 1111…).

## Session 2026-10-01 (ACTIVITIES-FEED-CHECK)
### Dokončené
- Zistené (read-only): `DROP POLICY activities_select_agency` zatvoril tabuľku, ale **pohľad `activity_stream` stále vydáva 193 riadkov (187 bez leadu) aj roli `anon`** — pohľad obchádza RLS.
- 8 pohľadov v PROD má rovnaký vzor (owner postgres, bez security_invoker, SELECT pre anon).
- Audit PROD migrácií je zastaraný: väčšina chýbajúcich tabuliek je už aplikovaná (iná session/founder); chýba `lead_demands`, `demand_property_matches`.
### Rozpracované / Pending
- **URGENT, čaká na GO:** `REVOKE ALL ON public.activity_stream FROM anon` + `ALTER VIEW … SET (security_invoker = true)`.
- Posúdiť ďalších 7 pohľadov (obsah + konzumenti) a ich `REVOKE ... FROM anon`.
- GDPR posúdenie incidentu: údaje boli čitateľné aj bez prihlásenia (cez pohľad) — vážnejšie než pôvodne.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md` (žiadna zmena kódu, žiadna zmena PROD).
### Ďalší krok
GO na opravu `activity_stream`, potom overenie ako `anon` a `authenticated` (očakávané 0 / len vlastné).

## Session 2026-10-01 (ACTIVITIES-SELECT-LEAK-CLOSED)
### Dokončené
- `DROP POLICY activities_select_agency` v PROD. Overené ako tenant: pred 187 cudzích riadkov viditeľných, po 0 (tri agentúry).
- Migrácia `20261001130000_drop_activities_select_agency.sql` (repo ↔ PROD konvergujú), rollback v komentári.
### Rozpracované / Pending
- Overiť UI feed bez NULL-lead riadkov (neskúšané).
- Agency kľúč pre aktivity bez leadu → až potom zrušiť `activities_insert_agency`.
- Osud 187 riadkov (zmazať / prisúdiť) + GDPR posúdenie incidentu (founder).
- Rovnaký vzor: `lead_property_matches`, `pipeline_moves`, `platform_events`.
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261001130000_drop_activities_select_agency.sql` (nový), `memory/decisions.md`, `memory/session-summary.md`; PROD: 1 politika zrušená.
### Ďalší krok
Overiť feed v UI pre tenanta; potom návrh agency kľúča.

## Session 2026-10-01 (ACTIVITIES-RLS-CHECK)
### Dokončené
- Read-only kontrola `activities`: 187 riadkov s `lead_id IS NULL` je čitateľných každému prihlásenému (dokázané); 144+ obsahuje e-mail, 8+ telefón. Obsah nečítaný.
- Report + navrhnutá oprava: `docs/reports/2026-10-01-activities-rls-check.md`.
### Rozpracované / Pending
- **Founder:** GO na `DROP POLICY IF EXISTS activities_select_agency` (jediný krok, ktorý zastaví únik); posúdiť GDPR incident.
- Návrh agency kľúča pre `activities` bez leadu (INSERT politiku zatiaľ nerušiť — `matching` píše NULL-lead riadky).
- Rovnaký vzor: `lead_property_matches`, `pipeline_moves`, `platform_events` (dnes 0 NULL riadkov, latentné).
### Kľúčové súbory zmenené
- `docs/reports/2026-10-01-activities-rls-check.md` (nový), `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
GO na krok 1 (`DROP POLICY`) — po ňom overiť SELECT ako tenant a že feed nespadne.

## Session 2026-10-01 (PROD-MIGRATION-AUDIT)
### Dokončené
- Read-only audit repo vs PROD → `docs/reports/2026-10-01-prod-migration-audit.md` (29 tabuliek chýba, 9 RLS politík s NULL vetvou).
### Rozpracované / Pending
- Overiť obsah 187 `activities` s `lead_id IS NULL` (cross-tenant viditeľnosť) — rozhodnúť o zúžení politiky.
- Overiť, ako zlyháva Starter Pack plnenie bez `credit_redemption_codes`.
- Aplikácia chýbajúcich tabuliek po dávkach — každá samostatné GO.
### Kľúčové súbory zmenené
- `docs/reports/2026-10-01-prod-migration-audit.md` (nový), `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
GO na kontrolu `activities` (typ/čas, bez osobných údajov) a na overenie Starter Pack plnenia.

## Session 2026-10-01 (APPLY-INBOUND-OUTCOMES)
### Dokončené
- Migrácia `inbound_mail_outcomes` aplikovaná v PROD (RLS on, 0 politík, 0 grantov klientskym rolám, 18 stĺpcov, 0 riadkov) — overené SELECT-om.
### Rozpracované / Pending
- #774 stále draft, CI zelená; po merge sa začne zapisovať. Merge = rozhodnutie foundera.
- **PROD história migrácií končí 28. 9.** (chýba napr. `cron_runs`) — treba samostatné GO na audit rozdielu repo vs PROD.
- Purge cron pre retenciu 90 dní.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md`; PROD: 1 nová tabuľka.
### Ďalší krok
Merge #774 → po prvom reálnom maile `SELECT sender_domain, outcome, count(*)` nad `inbound_mail_outcomes`.

## Session 2026-10-01 (DOMAIN-LOG-DURABLE)
### Dokončené
- DOMAIN-READ (read-only): za 6 h jediný `NOT_A_LEAD` (`pima.sk`, no_contact) — z jednej vzorky sa nedá rozhodnúť o `SOURCE_RULES`.
- DOMAIN-LOG-DURABLE: tabuľka `inbound_mail_outcomes` + fail-soft zápis z route (len doména + príznaky, bez adries/obsahu). Testy + mutation proof.
### Rozpracované / Pending
- Migrácia NIE JE v PROD — aplikácia po merge len s GO.
- Retencia 90 dní: purge cron zatiaľ nie je (otvorené).
- #774 (MAILBOX-LOG-FIX) a táto zmena sú na jednej vetve → jeden PR.
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261001100000_inbound_mail_outcomes.sql`, `apps/crm/src/lib/inbound/mail-outcome.ts`, `apps/crm/src/app/api/acquire/email/route.ts` + testy.
### Ďalší krok
Merge → GO na aplikáciu migrácie v PROD → po pár dňoch `SELECT sender_domain, count(*)` nad tabuľkou.

## Session 2026-10-01 (MAILBOX-LOG-FIX)
### Dokončené
- Korekcia handoffu: #743 zmergovaný, záznam GO MAILBOX už bol zapísaný (#755) — nič sa nedopisovalo.
- MAILBOX-LOG-FIX: `to_agency_mailbox` vs `to_unmatched` vs `to_missing`; `loadMailboxForAgency` deterministický (len agentúrna adresa).
### Rozpracované / Pending
- UNKNOWN-SOURCE-KEEP odložený (BACKLOG): chýba dôkaz, že portálové dopyty padajú na `unknown_source`; najprv domény z logov po #743.
- Stále otvorené: kontrakt Workera mimo repa; GDPR filter pošty pred zapnutím pullu.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/inbound/mailbox-routing.ts` (nový), `gmail-pull.ts`, `app/api/acquire/email/route.ts` + testy.
### Ďalší krok
Review + merge PR; potom z logov zistiť, ktoré `sender_domain` reálne prichádzajú.

## Session 2026-10-01 (OBSIDIAN-VAULT-EXPORT-CRLF)
### Dokončené
- Oprava exportéra: na Windows (CRLF) dry-run ukázal `rozhodnutia 0 · sessions 11`. Príčina: `.` v regexe nezachytí `\r`. Fix: normalizácia na LF v `lib.mjs` + `export-vault.mjs`, test CRLF = LF (14/14).
### Rozpracované / Pending
- Founder: po merge opraviť `C:\RealitkaAI-main` (`git -C C:\RealitkaAI-main fetch origin main; git -C C:\RealitkaAI-main checkout --detach origin/main`) a spustiť export. NEOVERENÉ na reálnom Windows.
- `C:\RealitkaAI` je na starej vetve `claude/epic-mendel-oal1wt` (2 vs 116 commitov) s neuloženým `memory/session-summary.md` — nedotknuté.
### Kľúčové súbory zmenené
- `scripts/vault/lib.mjs`, `scripts/vault/export-vault.mjs`, `scripts/vault/vault.test.mjs`
### Ďalší krok
Founder spustí export po merge; potom Obsidian pluginy Dataview + Tasks.

## Session 2026-10-01 (OBSIDIAN-VAULT-EXPORT)
### Dokončené
- **OBSIDIAN-VAULT-EXPORT** (zadanie foundera: „zakomponuj čo najviac do práce aj Obsidian"): ručný jednosmerný export `memory/` → vault.
  214 rozhodnutí + 113 sessions ako samostatné poznámky s frontmatterom, wikilinky na tokeny rozhodnutí a `#PR`, HOME, indexy, Dashboard, šablóny.
  13 testov OK, 0 rozbitých wikilinkov, idempotentné, ručné poznámky sa nedotknú.
### Rozpracované / Pending
- Founder: spustiť `npm run vault:export -- --out "C:\RealitkaAI-Memory" --dry-run`, potom naostro; skontrolovať vzhľad v Obsidiane (NEOVERENÉ odo mňa).
- Dataview + Tasks pluginy treba zapnúť v Obsidiane, inak `Dashboard` ukáže len kód (indexy fungujú aj bez nich).
- Existujúci ručný `Decision-Log` vo vaulte ostáva; generovaný index je `Decision-Index`.
### Kľúčové súbory zmenené
- `scripts/vault/lib.mjs`, `scripts/vault/export-vault.mjs`, `scripts/vault/vault.test.mjs` (nové); `package.json` (`vault:export`, `vault:test`);
  `docs/OBSIDIAN-VAULT-ACTIVATION.md` (postup); `memory/decisions.md`, `memory/session-summary.md`.
### Ďalší krok
Founder spustí export a pozrie graf; ak sedí, jedna úloha navyše: týždenný pripomenutý export (ručný) — nič automatické bez GO.

## Session 2026-10-01 (LEAD-PIPELINE-AFTER)
### Dokončené
- **LEAD-PIPELINE-AFTER** (GO foundera, jedna stena): `runAfterResponse` (`after()`, sekvenčne, izolované chyby) namiesto `void` v 5 trasách
  (valuation/submit, leads/inbound, buyer-onboarding, leads/[id]/activities, leads/[id]) + `maxDuration=60` + AST stráž proti návratu.
  Testy 268/269 (zvyšok CI-only), mutation proof 14/14, lint čistý, typecheck 49.
- PR #780 zlúčil `main` (konflikt vyriešený), nesie memory + migráciu opt-in default + túto stenu.
### Rozpracované / Pending
- **E2E dôkaz po nasadení** (a tým aj `OUTREACH_FROM_EMAIL`): postup v `memory/decisions.md`. Blokované: **Vercel Hobby limit nasadení vyčerpaný** (100/deň).
- Rozhodnutie foundera: počkať na okno limitu / Pro / obmedziť preview nasadenia vetiev `claude/*`.
- Migrácia opt-in default NIE je na PROD (samostatné GO po merge).
- Širšia trieda `void`/`.catch` bez `await`: 14 príkazov v 10 súboroch (zmerané), vrátane `notifyHotLead` push — nedotknuté.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/acquire/after-response.ts` (nový); 5 trás + `buyer-onboarding/page.tsx` (maxDuration);
  testy: `after-response.test.ts`, 3× `*.after-response.test.ts`, `tests/verification/lead-pipeline-after.verification.test.ts`.
### Ďalší krok
„merguj 780" (jedna stena) → nasadenie, keď Vercel dovolí → e2e dôkaz jedným behom.

## Session 2026-10-01 (OUTREACH-DOMAIN-PROOF — výsledok)
### Dokončené
- Test odosielania spustený (founder, 10:14 UTC): lead vznikol, **triáž ani auto-odpoveď nedobehli** (0 udalostí, `ai_triage_at` NULL).
  Príčina takmer iste `void` bez `await` v `valuation/submit`, `leads/inbound`, `buyer-onboarding` (log + kód; kontrolný pokus až po oprave).
- Testovací vstup zavretý; `auto_response_enabled` = 0 z 7 agentúr (overené).
### Rozpracované / Pending
- **Stena LEAD-PIPELINE-AFTER (čaká na GO):** `after()` namiesto `void` vo všetkých 3 trasách + stráž proti návratu + opakovaný e2e test.
- `OUTREACH_FROM_EMAIL` stále nedokázané (test sa k odoslaniu nedostal). Smolko reply-to + súhlas, Resend Logs e-mailu z 08:41.
- PR #780 (memory + migrácia opt-in default) — konflikt vyriešený merge-om `main`; migrácia NIE je na PROD.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md` (bez zmeny kódu); PROD: tenant zavretý.
### Ďalší krok
GO LEAD-PIPELINE-AFTER (jedna stena: oprava + stráž + e2e dôkaz).

## Session 2026-10-01 (AUTO-RESPONSE-OPTIN-DEFAULT)
### Dokončené
- **AUTO-RESPONSE-OPTIN-DEFAULT** (GO foundera): migrácia `20261001100000_auto_response_opt_in_default.sql`
  (`SET DEFAULT false`) + test `auto-response-opt-in-default.verification.test.ts`. Mutation proof 8/8, reálny Postgres
  (PGlite) OK, replay 128/128, schema-gap 0, prepush-gate PASS, typecheck 49, lint čistý.
### Rozpracované / Pending
- **Migrácia NIE je na PROD** — aplikácia = samostatné GO po merge PR. Dovtedy je PROD predvolená hodnota `true`.
- Nie je UI prepínač `auto_response_enabled` → zapnutie len SQL-om so súhlasom agentúry.
- OUTREACH-DOMAIN-PROOF stále čaká (founder: `Invoke-RestMethod` z `memory/decisions.md`; testovací vstup po poistke zavretý).
- Otvorené: PR s migráciou (draft, na vetve spolu s memory #780), Resend log e-mailu z 08:41, Smolko reply-to + súhlas.
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20261001100000_auto_response_opt_in_default.sql` (nový)
- `apps/crm/tests/verification/auto-response-opt-in-default.verification.test.ts` (nový)
- `memory/decisions.md`, `memory/session-summary.md`
### Ďalší krok
Po „merguj N" GO na aplikáciu migrácie na PROD; potom OUTREACH-DOMAIN-PROOF.

## Session 2026-10-01 (AUTO-RESPONSE-OPTIN)
### Dokončené
- **AUTO-RESPONSE-OPTIN** (GO foundera, PROD zápis): `auto_response_enabled=false` pre AA REALITY Košice, Reality Monopol,
  Revolis Demo, Revolis Sandbox, Revolis System (5 riadkov). Po zápise: 6 z 7 agentúr `false`, `true` len testovacia.
- Nález: 08:41 UTC `Revolis Demo` `sent` z `revolis.ai` na syntetický dopyt (`niekde.sk`) — Resend z `revolis.ai` posiela;
  `OUTREACH_FROM_EMAIL` to nedokazuje (odosielateľ šiel z reply-to na `revolis.ai`).
- #779 zmergoval founder (memory).
### Rozpracované / Pending
- **Founder:** otvoriť v Resende e-mail z 08:41 (Emails → Logs): stav (delivered/bounced) + skutočné znenie textu v produkcii.
- OUTREACH-DOMAIN-PROOF: `Invoke-RestMethod` z `memory/decisions.md` (testovací tenant otvorený do 10:16 UTC, potom sa zavrie).
- **AUTO-RESPONSE-OPTIN-DEFAULT:** predvolená hodnota stĺpca je stále `true` (migrácia + test) — čaká na GO.
- Smolko: `false` ostáva; reply-to + súhlas nevyriešené.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md` (bez zmeny kódu); PROD: 5 riadkov v `agencies`.
### Ďalší krok
GO AUTO-RESPONSE-OPTIN-DEFAULT (migrácia, aby nová agentúra nezačínala so zapnutou auto-odpoveďou).

## Session 2026-10-01 (TENANT-GATE-2)
### Dokončené
- 8 fail-open brán tvaru `if (callerProfile?.agency_id) { … }` → fail-closed `sameAgency()`: `leads/[id]/activities` GET/POST, `leads/[id]/moves` GET/POST, `tasks/[id]` PATCH/DELETE, `leads/[id]` GET. `tasks` DELETE: volajúci bez agentúry dostane 403 (tasks nemá vlastný `agency_id`, tenant ide cez lead).
- `deal-strategy` a `sales-brain` majú novú tenant kontrolu (predtým iba `getUser`).
- `getPipelineMovesByLeadId` a `appendPipelineMove` prijímajú scoped klienta; `moves` route ho odovzdáva (predtým browser singleton → trieda #443).
- Sweep test dostal druhý tvar (`FAIL_OPEN_WRAPPED`); route test `fail-closed-gates.test.ts` (6) cez reálne handlery + store test `pipeline-moves-scoped.test.ts` (2). Mutation proof 7/7 (každý zásah vrátený zvlášť → červená; `leads-store` mutácia prežila route test, preto store test).
- `prepush-gate` PASS; migrácie NEOVERENÉ (zmena sa ich netýka).
### Rozpracované / Pending
- Vetva `claude/tenant-gate-2` je zatiaľ len lokálna — push čaká na founderovo výslovné povolenie.
- RLS politiky pre `activities`, `pipeline_moves`, `tasks` som nečítal; nález bol „RLS je jediný múr", teraz je ich viac.
- Ostatné nálezy PII-GATE-AUDIT (Meta lookalike, ghostwriter, logy) čakajú na vlastné GO.
### Ďalší krok
Povoliť push `claude/tenant-gate-2` + draft PR; potom GO META-LOOKALIKE-HASH.

## Session 2026-10-01 (PII-GATE-AUDIT)
### Dokončené
- `docs/reports/2026-10-01-pii-gate-audit.md` (read-only). Rozsah „obe oblasti" určil founder; pojem v repe nebol definovaný.
- **Kľúčový nález:** druhý fail-open tvar `if (callerProfile?.agency_id) {…}` (8 miest: leads/[id]/activities, moves, tasks/[id], leads/[id] GET) — sweep regex `/\?\.agency_id\s*&&/` ho nevidí. + `moves` GET číta bez scoped klienta, `deal-strategy` bez tenant kontroly.
- Externé/logy: Meta lookalike posiela e-maily v čistom texte (komentár tvrdí hash), ghostwriter posiela meno/adresu vlastníka + „dedičstvo" do OpenAI a ukladá bez tenanta, `console.log` celého riadku v `leads-store.ts:694`, HubSpot bez právneho podkladu.
- Jedno tvrdenie z prechodu vyvrátené (call-coach prepis sa maskuje).
### Rozpracované / Pending
- Súvisiaci split: #781 (PORT-443/495/304) otvorený ako draft, vetva `claude/split-776-fixes` (founder povolil push).
### Ďalší krok
GO TENANT-GATE-2 (A1+A2+A3), potom META-LOOKALIKE-HASH.

## Session 2026-10-01 (PORT-774-MIGRATION-VERIFY)
### Dokončené
- Migrácia `20261001100000_inbound_mail_outcomes.sql` z #774 overená na **skutočnom Postgrese 16.13** (scratch, port 55433, role anon/authenticated/service_role + Supabase-like default privileges). Žiadny zápis do PROD.
- Prešlo: aplikácia 1× aj 2× (idempotentná); RLS zapnutá; anon/authenticated bez grantov a `permission denied` na INSERT aj SELECT; service_role (bypassrls) INSERT/SELECT ok; defaults (`has_*` false, `id`, `created_at`); CHECK odmietne `outcome='bogus'`; NOT NULL `agency_id`; index `(agency_id, created_at DESC)`.
- **Kód ↔ tabuľka:** 16 kľúčov `InboundMailOutcomeRow` = 16 stĺpcov (okrem `id`, `created_at`), 0 rozdielov; INSERT so všetkými 16 hodnotami prešiel.
- **Mutation proof na ochranu:** bez `REVOKE` anon stále neprejde (zastaví ho RLS bez politík); bez `REVOKE` aj RLS anon zapíše riadok. Dva nezávislé múry, test rozlišuje.
- Ratchet z #778 na zlúčenom strome (`main` + #774): exit 0, 0 nových medzier (126 volaných tabuliek, 147 objektov z migrácií).
### Rozpracované / Pending
- **Neoverené:** Supabase `db reset` (CLI/Docker tu nie je), retencia 90 dní — mazanie zatiaľ NEBEŽÍ (priznáva aj migrácia); skutočné PROD schéma (PROD zaostáva za repom o 26 migrácií podľa #778) — táto tabuľka je nová, ale pred aplikáciou na PROD treba poradie migrácií.
- Zápis kódu z #774 som netestoval proti DB cez Supabase klienta, iba SQL s rovnakými stĺpcami.
### Ďalší krok
Merge #774 je founderov úkon; pred aplikáciou migrácie na PROD overiť poradie voči 26 neaplikovaným migráciám.

## Session 2026-10-01 (PR-BACKLOG-TRIAGE-3)
### Dokončené
- `docs/reports/2026-10-01-pr-backlog-triage-3.md`: 14 otvorených PR, merge-tree proti `main` `e1340c1d`.
- **Kľúčové zistenie:** founder zatvoril #443/#495/#304, ale opravy sú len v drafte #776 (overené na `origin/main`: `?? 50` stále tam, `getRecoveryCodeCallbackPath` a scoped `createProperty` nie). Zatvorenie je pravdivé až po merge #776.
- #774 nesie migráciu `20261001100000_inbound_mail_outcomes.sql` → neoverená bez Postgresu.
### Rozpracované / Pending
- Founder: merge #776; zavrieť #358; rozhodnúť docs PR (#433, #426, #366, #351, #357); BACKLOG #198/#192/#191/#189/#186.
### Ďalší krok
Merge #776; potom `[env]` log → fail-fast rozhodnutie.

## Session 2026-10-01 (ENV-SINGLE-SOURCE)
### Dokončené
- `lib/app-env.ts` (živá diagnostika `/system`, health-dashboard, smoke-tests) už nemá vlastnú pravdu o povinných premenných: `requiredOk = validateEnv().ok` z `config/env.ts`. Dva zdroje → jeden.
- Dve individuálne Supabase kľúč-kontroly nahradené jednou `SUPABASE_KEY` (PUBLISHABLE *alebo* ANON, required). Do `/system` pribudli `SUPABASE_SERVICE_ROLE_KEY` a `CRON_SECRET` (zo `DEGRADED_WITHOUT`), rovnaký zoznam ako štart-log.
- **Viditeľná zmena správania:** `/system` ide do `fallback`, ak chýba Supabase kľúč (predtým stačila URL). Je to pravdivejšie, ale ak prod kľúč naozaj nemá, stránka to ukáže.
- Test `app-env-single-source.test.ts` (9), mutation proof 5/5. Súvisiace testy 40/40; `prepush-gate` PASS; migrácie NEOVERENÉ.
### Rozpracované / Pending
- `[env]` log z produkcie stále chýba (#776 nezmergovaný). Fail-fast až po ňom.
### Ďalší krok
Merge #776 → nasadenie → `[env]` log → rozhodnutie o fail-fast.

## Session 2026-10-01 (ENV-SCHEMA-RECONCILE — iba kódová strana)
### Dokončené
- **Premisa chýbala:** GO prišlo bez `[env]` logu z nasadenia (#776 nie je zmergovaný), takže schému som zosúladil len s tým, čo KÓD číta, nie s produkciou. Produkčnú stranu stále neviem.
- Zistenie: `lib/app-env.ts` je živá diagnostika (`/system`, health-dashboard) a hovorí, že povinná je iba `NEXT_PUBLIC_SUPABASE_URL`; `config/env.ts` bola s ňou v rozpore (šesť povinných). **Dva zdroje pravdy o env — zjednotenie je ďalšia brána.**
- `config/env.ts`: hard-required = URL + (ANON *alebo* PUBLISHABLE; superRefine). `OPENAI_API_KEY`, `STRIPE_SECRET_KEY`, `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` sú voliteľné (kód ich ošetruje: `getOpenAIClient()` null, `isAuthorizedCronBearer` fail-closed, `createServiceRoleClient()` null) a idú do `DEGRADED_WITHOUT` — štart-log hlási `[env] degraded (…)` s dopadom na funkciu. Whitespace-only = nenastavené (kód trimuje); prázdny reťazec = invalid.
- 12 testov, mutation proof 7/7 (dve prežili prvé kolo → doplnené testy → červené).
- `prepush-gate` PASS (typecheck 49/54, lint); migrácie NEOVERENÉ.
### Rozpracované / Pending
- Po nasadení #776 hľadať `[env]` vo Vercel runtime logoch → skutočný stav prod (vrátane team-shared premenných, ktoré som nevidel). Až potom rozhodnúť o fail-fast.
- Zjednotiť `app-env.ts` a `config/env.ts` (jeden zdroj pravdy).
### Ďalší krok
Merge #776 → nasadenie → prečítať `[env]` log → GO ENV-SINGLE-SOURCE.

## Session 2026-10-01 (ENV-TS-WIRE)
### Dokončené
- **Meranie Vercel `realitka-ai` (iba názvy a ciele, 85 záznamov, 69 kľúčov):** v `production` NIE JE `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (existuje len `SUPABASE_SECRET_KEY`/`SUPABASE_ANON_KEY`/`SUPABASE_PUBLISHABLE_KEY` z integrácie a `SERVICE_ROLE` pre 2 preview vetvy) ani `OPENAI_API_KEY`. `env.ts` ich všetky vyžaduje. **Zapojiť `env.ts` ako fail-fast by dnes zhodilo produkciu.** Team-shared premenné som nevidel — beh to potvrdí.
- Preto wiring bez pádu: `config/env.ts` exportuje `validateEnv()` (nehádže, vracia iba NÁZVY kľúčov, nikdy hodnoty) a lazy `getEnv()`; modulový singleton `export const env = parseEnv()` zmizol (nikto ho neimportoval). Nový `src/instrumentation.ts` pri štarte nodejs runtime zaloguje `[env] schema ↔ runtime drift (…)`, nikdy nehádže. 5 testov, mutation proof 4/4 (+1 ekvivalentná).
- `prepush-gate` PASS (typecheck 49/54, lint); migrácie NEOVERENÉ. `next build` lokálne nespustený (CI).
### Rozpracované / Pending
- Po nasadení hľadať `[env]` v Vercel runtime logoch → skutočný zoznam chýbajúcich. Potom rozhodnúť: (a) doplniť Vercel, alebo (b) upraviť schému podľa reality (ANON *alebo* PUBLISHABLE; `OPENAI_API_KEY` je v kóde ošetrený ako voliteľný), a až potom fail-fast. Samostatná brána.
- Podozrenie na prod: bez `SUPABASE_SERVICE_ROLE_KEY` vráti `createServiceRoleClient()` null (cron, metriky, audit insert). Overiť v logoch, nehádať.
### Ďalší krok
Po merge #776 a nasadení: GO ENV-SCHEMA-RECONCILE na základe `[env]` logu.

## Session 2026-10-01 (PORT-304)
### Dokončené
- `forgot-password` posiela `redirectTo` na `/auth/callback?next=/reset-password`; `reset-password` pri legacy `?code=` presmeruje na server-side `/auth/callback` namiesto klientskej výmeny (`lib/supabase/recovery-redirect.ts`). Test `recovery-redirect.test.ts` (3), mutation proof 4/4.
- **Zámerne NEPRENESENÉ z #304:** zmena `redirectTo` v `api/settings/auth-email-tests/route.ts`. PKCE výmena kódu potrebuje `code_verifier` cookie v prehliadači, ktorý reset vyžiadal; owner, ktorý vyvolá recovery pre iný e-mail, ho nemá, a admin `generateLink` PKCE nepoužíva (vracia tokeny v hash). `/auth/callback` bez `code` by tam skončil chybou. #767 túto route navyše zmenil (cross-tenant gate).
### Rozpracované / Pending
- Founder: Supabase šablóna Reset Password na TokenHash (`/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`) — jediné riešenie pre mobil/cross-device. #304 možno zavrieť po merge.
- `prepush-gate` PASS; migrácie NEOVERENÉ.
### Ďalší krok
Zavrieť PR z triáže (#155, #326, #393, #360–#365, #495, #443, #304) po merge #776; potom nová brána podľa task-loop.

## Session 2026-10-01 (PORT-495)
### Dokončené
- `lib/inbound/process-lead.ts`: zlyhaný BRI už nevyrobí skóre 50; `briScore: number | null`, bez draftu a do audit eventu ide `null`. Test „never invents a BRI score". Mutation proof: návrat `?? 50` → červená. Druhá mutácia (odstránenie `=== null`) je ekvivalentná (`null < 40` je v JS pravda); kontrola ostáva kvôli typom.
- Na `main` je dnes iba draft (`replySent` vždy false), takže pôvodné „auto-odpoveď klientovi" z #495 už neplatí; zostáva fiktívne číslo a zbytočný draft.
- `prepush-gate` PASS; migrácie NEOVERENÉ.
### Rozpracované / Pending
- #495 možno zavrieť po merge. #304 čaká na GO PORT-304.
### Ďalší krok
GO PORT-304 alebo zavretie PR z triáže.

## Session 2026-10-01 (PORT-443)
### Dokončené
- Scoped klient v `createProperty` (nový 2. parameter), `getLeadById`, `POST /api/properties` a `matching/action`. `POST /api/properties` vracia `okResponse({ property })`: formulár kontroloval `data.ok`, takže po úspešnom vytvorení ukazoval chybu.
- Test `src/app/api/properties/__tests__/scoped-client.test.ts` + 1 test v `properties-store-cross-tenant.test.ts`. Mutation proof 5/5 (každý z piatich zásahov vrátený zvlášť → červená).
- `prepush-gate` PASS (typecheck 49/54, lint); migrácie NEOVERENÉ.
### Rozpracované / Pending
- #443 možno zavrieť po merge tohto PR (PATCH/DELETE boli na main už predtým). #495 a #304 čakajú na vlastné GO.
### Ďalší krok
GO PORT-495 (1 riadok: fiktívne BRI skóre 50).

## Session 2026-10-01 (PR-BACKLOG-TRIAGE-2)
### Dokončené
- `docs/reports/2026-10-01-pr-backlog-triage-2.md`: 25 otvorených PR zmeraných cez `merge-tree` (po `--unshallow`) a čítaním `origin/main`. Nič nezmergované ani zatvorené.
- **Korekcia triáže z 28. 9.:** #443 nie je „2 riadky" — chýba scoped klient aj v `POST /api/properties` a `getLeadById`. Handoff tvrdil, že #495/#443 neboli označené; boli.
### Rozpracované / Pending
- Founder: zavrieť #155, #326, #393, #360–#365; rozhodnúť BACKLOG #198/#192/#189/#186/#191.
### Ďalší krok
GO PORT-443 (alebo PORT-495).

## Session 2026-10-01 (CHECKOUT-DIAG-01)
### Dokončené
- `/api/billing/checkout-config` vracia `missingPriceEnvKeys {seat, topup}` — iba NÁZVY premenných, ktoré chýbajú alebo nie sú platné `price_…` (apps/crm/src/lib/program-tier-pricing.ts: `missingSeatPriceEnvKeys`, `missingTopupPriceEnvKeys`).
- Test `checkout-config-missing-keys.verification.test.ts` (3). Mutation proof: invertovaný filter → 3× červená, po obnovení zelená. `prepush-gate` PASS (typecheck 49/54, lint); migrácie NEOVERENÉ (bez Dockera).
### Rozpracované / Pending
- Krok C → A → B → D z CHECKOUT-ENV-01 stále na founderovi.
- Endpoint nemá auth; názvy cenových premenných sú v ňom teraz viditeľné (hodnoty nikdy). Ak je to nežiaduce, zabrániť cez auth gate.
- Vetva `claude/charming-feynman-gp7uf4` namiesto `claude/epic-mendel-oal1wt` z handoffu; memory na nej nemala záznamy z 30. 9.–1. 10.
### Kľúčové súbory zmenené
- apps/crm/src/lib/program-tier-pricing.ts, apps/crm/src/app/api/billing/checkout-config/route.ts, nový test
### Ďalší krok
GO PR-BACKLOG-TRIAGE-2 alebo ENV-TS-WIRE; po kroku B jedno GET na checkout-config skráti krok D.
## Session 2026-10-01 (OUTREACH-DOMAIN-PROOF)
### Dokončené
- #773 (AUTO-RESPONSE-TEXT-FIX) zmergovaný (`420f4af`), produkčný deploy READY.
- **OUTREACH-DOMAIN-PROOF — príprava:** v PROD vytvorená testovacia agentúra `8f47808b-…` + tenant `revolis-ar-proof`
  (príjemca `delivered@resend.dev`); verejný vstup po poistke 09:16 UTC zavretý (`enabled=false`).
### Rozpracované / Pending
- **Test nespustený:** cloud sandbox nesmie volať produkčný `curl` → `POST` spúšťa founder/Cursor. Postup + SQL: `memory/decisions.md`.
- Dôkaz o zmene `OUTREACH_FROM_EMAIL` (vo Verceli skrytá) príde až z `from_domain` v `inbound.auto_response`.
- **Diera:** `auto_response_enabled=true` pre 5 agentúr (AA REALITY Košice, Monopol, Demo, Sandbox, System) — AUTO-RESPONSE-OPTIN čaká na GO.
- Smolko: `auto_response_enabled=false` ostáva; reply-to + súhlas Smolka nevyriešené.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md` (bez zmeny kódu); PROD: +1 agentúra, +1 `valuation_tenants` (zavretý).
### Ďalší krok
Founder spustí `curl` (alebo povie „GO AUTO-RESPONSE-OPTIN" najprv) — potom overím `outcome`/`from_domain` a zavriem tenant.

## Session 2026-10-01 (HANDOFF — CHECKOUT-ENV-01 krok A uzavretý, odovzdanie do nového chatu)
### Dokončené
- PR #748 zmergovaný 2026-09-29: CHECKOUT-ENV-01 krok A. Korekcia stavu: VERIFY prebehol už 2026-09-22 → **0/9** (`docs/reports/2026-09-22-stripe-verify-prices.md`), blokér príjmu je **krok C** (ceny v Stripe neexistujú).
- `scripts/ops/stripe-expected-prices.json`: manifest 10 cien (pribudol `STRIPE_PRICE_STARTER_PACK` 47 € one-time, `/balik`).
- `scripts/ops/stripe_verify_prices.py` (+ tenký wrapper `.sh`): stránkovanie; kontrola typu, intervalu, per_unit, livemode a EUR; dôvody pri takmer-zhodách; odmieta test kľúč; `--spec` bez kľúča. Kľúč už nejde do argv (pôvodne `curl -u`), iba do HTTP hlavičky.
- `apps/crm/tests/verification/stripe-expected-prices.verification.test.ts`: 10 testov (manifest ↔ `program-tier-pricing.ts` + offline fixtures vrátane snapshotu z 22. 9.), mutation proof 7×.
- Nález #746 (zmazaných 44 sessions v tomto súbore) medzičasom vyriešený na `main`: história obnovená a CI guard #766 bráni ďalšiemu mazaniu.
### Rozpracované / Pending
- **Krok C (founder, P0):** `bash scripts/ops/stripe-verify-prices.sh --spec` → vytvoriť ceny v Stripe live mode (minimum 3 seat ceny 79/71/63 € mesačne, per unit) → VERIFY s restricted kľúčom (*Prices: Read*) → poslať výstup → krok B (env patch, zapisuje founder) → krok D (deploy, smoke `/upgrade`, kontrola sumy v Checkout).
- Founder: zvážiť rotáciu `sk_live_` (report z 22. 9.: agent ho čítal z lokálneho `.vercel/.env.production.local`).
- Founder: `Lint, test, build` nie je required check v branch protection.
- Bez GO: `apps/marketing/app/api/starter-pack/checkout/route.ts` nevaliduje formát price ID (`isValidStripePriceId`).
- Bez GO: typecheck ratchet hlási, že strop sa dá znížiť; `spend_credits` RPC má EXECUTE pre `anon`/`authenticated`.
- Poučenia: dorovnávať cez `git merge origin/main` (nie rebase) a po merge lint; `git checkout <ref> -- <súbor>` prepíše aj vlastné zmeny; statický test „nesmie obsahovať X" overiť aj proti pôvodnému kódu (prvá verzia prepustila `curl -u` na pokračovacom riadku).
### Kľúčové súbory zmenené
- memory/session-summary.md: tento handoff záznam (prepend)
### Ďalší krok
Čakať na výstup VERIFY po founderovom kroku C, potom pripraviť krok B. Medzitým navrhnúť `GO STARTER-PACK-GUARD` (validácia price ID v marketing checkoute + test s mutation proof).
## Session 2026-10-01 (SCHEMA-GAP-RATCHET)
### Dokončené
- **SCHEMA-GAP-RATCHET** (GO foundera): CI brána, ktorá padne, keď aplikačný kód volá tabuľku, ktorú nezakladá žiadna
  migrácia. `apps/crm/scripts/check-schema-gap.mjs` (bez závislostí), výnimky viazané na príčinu v
  `schema-gap-allowlist.json`, test `tests/verification/schema-gap-ratchet.verification.test.ts` (54 testov), zapojené do
  `prepush-gate.sh` a `code-contract-guard.yml` (job „Zmluva kódu", beží aj pri zmene migrácií).
- **Premerané:** 125 volaných tabuliek, 146 objektov z migrácií, **4 medzery** (nie 19): `event_store`, `messages`,
  `outreach_log`, `team_member_permissions`. Číslo 19/24 bola iná veličina (PROD ↔ kód): na PROD chýba **30** volaných tabuliek.
- Dôkazy: skener = TS AST (0 rozdielov, 1440 súborov); parser = skutočný Postgres (127/127 migrácií, 0 rozdielov);
  mutácie 7/7; `prepush-gate.sh` PASS; verification 493/493.
### Rozpracované / Pending
- **Nález (GO brána):** 26 tabuliek s migráciou v repe nie je na PROD — vrátane `cron_runs`, `demo_bookings`,
  `credit_redemption_codes`, `notifications`. Aplikovať migrácie na PROD (história pod verziou súboru).
- **Founder rozhodnutie** pre 4 medzery: migrácia / oprava názvu (`outreach_log` → `outreach_logs`?) / zmazanie mŕtveho kódu.
### Kľúčové súbory zmenené
- `apps/crm/scripts/check-schema-gap.mjs`, `schema-gap-allowlist.json`, `schema-gap-pg-oracle.mjs` (nové).
- `apps/crm/tests/verification/schema-gap-ratchet.verification.test.ts` (nový).
- `scripts/ci/prepush-gate.sh`, `.github/workflows/code-contract-guard.yml`: zapojenie brány.
### Ďalší krok
Merge PR (founder) → potom GO na aplikáciu 26 neaplikovaných migrácií na PROD, začať `cron_runs`.

## Session 2026-10-01 (UPTM-019 — ratchet nad slepou škvrnou evidence schémy)
### Dokončené
- **UPTM-019** → `onlinovosk-bit/uptm-runner` [#55](https://github.com/onlinovosk-bit/uptm-runner/pull/55) (draft, nemergovať bez „merguj 55"). Founder zvolil „len ratchet, nič nesprísňovať". Množina koreňových kľúčov, ktoré runner číta a evidence schéma nepozná, je **odvodená z kódu** (AST), uznaná v `schemas/schema-gaps.json` (8 kľúčov s dôvodmi) a ratchet padá oboma smermi (nová medzera / zastaraný záznam). 918 passed, mutation-gate 37/37, `enforcement-evidence` `tree_clean`. Žiadna zmena správania, nič v `runner/` okrem `mutation_gate.py`.
- **Rešerš pred voľbou (read-only):** schéma pri nezhode vracia `[]` (žiadny účinok); z 321 validácií v suite padá 189. Žiadna ďalšia časová bomba v `uptm-runner` do 3/2028.
- **Moja chyba v návrhu:** ponúkol som pinovať 189/321; ten počet je nestabilný (hýbe ním každý nový test), pinuje sa odvodená množina kľúčov. Aj preregistrované `K2` bolo zlé (trestalo by úspech v deň zavretia medzery) — postavené ináč a odchýlka je zapísaná v §4 špecu.
### Rozpracované / Pending
- **Merge #55** — akt foundera; CI beží (príde ako event).
- **Zablokované tvojimi vstupmi, nezačaté:** ES/MES vendor otázky (proxy blokuje `databento.com`, `cmegroup.com`, `interactivebrokers.com`, `firstratedata.com`), strany ebooku pre Quasimodo, primárny zdroj Hafez, migrácia `mechanical_break_retest_hafez.json` na rebrík. Bez nich v UPTM nie je ďalšia veľká vetva.
- **Skutočná oprava schémy** (naučiť tvary capital/kill_switch) čaká na **reálny pack** z trading systému; potom je to zmena správania s vlastným GO.
### Kľúčové súbory zmenené (uptm-runner)
- docs/specs/UPTM-019-schema-gap-ratchet.md: spec + výsledok + priznaná odchýlka K2
- schemas/schema-gaps.json: 8 uznaných kľúčov s dôvodmi
- tests/test_schema_gap_ratchet.py: ratchet (39 testov)
- runner/mutation_gate.py: +2 cases (`schema-gap-widens-silently`, `schema-gap-baseline-goes-stale`)
### Ďalší krok
Founder: „merguj 55". Potom najvyššia hodnota je v RealitkaAI, nie v UPTM: **CHECKOUT-ENV-01 krok C** (ceny v Stripe live mode; checklist je v chate z 2026-09-30, zdroj pravdy `bash scripts/ops/stripe-verify-prices.sh --spec`).


## Session 2026-10-01 (AUTO-RESPONSE-TEXT-FIX)
### Dokončené
- **AUTO-RESPONSE-TEXT-FIX** (GO foundera): šablóna auto-odpovede už neobsahuje `ai_reason`; text len z overených faktov,
  rodovo neutrálny; predmet `Váš dopyt bol prijatý — {maklér}`; oslovenie len ak vyzerá ako meno; odosielateľ na verejnej
  poštovej doméne (gmail…) sa zamietne ako `invalid_from` pred volaním Resendu; `from_domain` v `inbound.auto_response`.
  Testy 130/130 v `src/lib/acquire` + verifikácia, mutation proof 16/16, lint čistý, typecheck 49 (strop 54).
- Dokázané: nikdy nebol doručený e-mail s chybným textom (Resend 403; 0/516 `auto_response_sent_at`; brána drží).
### Rozpracované / Pending
- **Founder (nič z toho zatiaľ nerobiť, kým nie je GO):** `OUTREACH_FROM_EMAIL` vo Verceli → adresa na overenej doméne
  (nie gmail, nie `noreply@`); Resend „Enable Receiving"/MX; reply-to a súhlas Smolka; auto-reload + nižší limit v Console.
- Dashboard cron po #771: prečítať `stop_reason`, `failure_reason`, latenciu (13:00 UTC alebo ručne).
- BACKLOG: `auto_response_enabled` predvolene `true` (opt-out) → opt-in; RLS oddelenie diagnostiky `platform_events`.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/acquire/send-inbound-auto-response.ts`: nová šablóna, `safeGreetingName`, stráž verejných domén.
- `apps/crm/src/lib/acquire/inbound-lead-auto-response.ts`, `auto-response-outcome.ts`: `from_domain`, bez `ai_reason`.
- `apps/crm/src/lib/acquire/__tests__/inbound-auto-response-text.test.ts` (nový) + 2 upravené testy + 1 verifikačný pin.
### Ďalší krok
Founder opraví `OUTREACH_FROM_EMAIL` (verená doména) až po schválení; potom skúšobný lead s `auto_response_enabled=true`
len pre testovaciu agentúru → `outcome=sent`, `from_domain` = overená doména.


## Session 2026-10-01 (AUTO-RESPONSE-GATE)
### Dokončené
- #771 zmergovaný a nasadený (`d29b73c`). Prvý reálny lead po dobití (06:46:58 UTC, Bazoš.sk): AI triedenie
  (+1,6 s) aj AI návrh odpovede (+8 s) fungujú; `inbound.auto_response` = `failed_send / domain_not_verified / 403`.
- **Príčina auto-odpovede dokázaná:** Resend doména neoverená. **AUTO-RESPONSE-GATE** (GO foundera, PROD zápis
  07:17:20 UTC): `agencies.auto_response_enabled = false` pre agentúru `11111111-…` (Smolko) — kým nie je schválený
  reply-to, znenie a súhlas Smolka a overená doména. Postup zapnutia: `memory/decisions.md`.
### Rozpracované / Pending
- **Founder:** Resend → doména `revolis.ai` → červené DNS záznamy (screenshot) — oprava je bezpečná, kým je brána vypnutá.
- Rozhodnúť reply-to (`ra***@gmail.com` nepoznáme) a súhlas Smolka s odosielaním; potom zapnúť späť.
- Dashboard cron po #771 (13:00 UTC alebo ručne): `stop_reason`, `failure_reason`, latencia.
- BACKLOG: `auto_response_enabled` predvolene `true` (opt-out) → opt-in; auto-reload + nižší limit v Console.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md` (žiadna zmena kódu); PROD: 1 riadok v `agencies`.
### Ďalší krok
Ďalší lead → `skipped_disabled` (brána drží); founder opraví DNS; rozhodnutie o reply-to.

## Session 2026-10-01 (DASHBOARD-LLM-OUTPUT-FIT)
### Dokončené
- #764 v produkcii; dashboard cron 06:24 UTC: **prvý `llm` v histórii** (7 488 ms, 0,0035 €), + 1× timeout
  (7 501 ms), 1× `bad_output` (6 380 ms). Kredit/kľúč potvrdené. Detail: `memory/decisions.md`.
- **DASHBOARD-LLM-OUTPUT-FIT** (GO foundera): audit nesie `stop_reason` + tokeny (aj pri `bad_output`),
  `max_tokens` 700 → 1000, okno crona 8 → 14 s (3 dávky stihnú `maxDuration` 60 — stráži test).
  Testy + mutation proof 9/9, lint čistý, typecheck 49.
### Rozpracované / Pending
- Po nasadení: ďalší dashboard cron (13:00 UTC alebo ručne) — prečítať `stop_reason`, `failure_reason`, latenciu.
- Prvý reálny lead: triage + návrh odpovede + `inbound.auto_response` (zatiaľ 0 záznamov, lead od nasadenia nebol).
- Founder: auto-reload + nižší mesačný limit v Console; Resend doména `revolis.ai` („Partially Failed").
### Kľúčové súbory zmenené
- `apps/crm/src/lib/ai/dashboard-insights.ts`, `dashboard-insights-cron.ts`,
  `apps/crm/src/app/api/cron/dashboard-insights/route.ts`; testy `dashboard-insights-usage.test.ts` (nový),
  `dashboard-insights-window.test.ts`, `dashboard-insights-cron.test.ts`.
### Ďalší krok
Merge → nasadenie → ručný beh dashboard crona a prečítať `ai_action_audit`.

## Session 2026-10-01 (D1-BACKFILL-A)
### Dokončené
- `--input` pre backfill experiment: historické portálové e-maily cez produkčný parser (`apps/crm/src/lib/demand/backfill-input.ts`, skript)
- #766 MEMORY-GUARD a #769 D4 zmergované 2026-10-01
### Rozpracované / Pending
- Founder: export 40–60 dopytových e-mailov → `extract --agency … --input …` → označiť `labels.csv` → `score`
- Founder/právnik: Anthropic v DPA a `/legal/sub-processors` pred behom
### Kľúčové súbory zmenené
- `apps/crm/src/lib/demand/backfill-input.ts`: MIME čítačka (.eml/.mbox/.txt) + produkčná cesta `parseEmail`
- `apps/crm/scripts/demand-backfill-experiment.ts`: `--input`, deduplikácia, `sources.csv`, `--agency` voliteľné
- `docs/architecture/demand-contract-v1.md`: vstup experimentu + prečo PROD nestačí
### Ďalší krok
Founder spustí experiment s e-mailmi a označí gold dataset; pri PASS migrácie D1+D4 na PROD.

## Session 2026-09-30 (DEMAND-D4)
### Dokončené
- D4 matching na overenom dopyte: engine, tabuľka + RLS, API, karta na detaile leadu, funnel skript (`apps/crm/src/lib/demand/match*.ts`, `supabase/migrations/20260930120000_demand_property_matches.sql`)
- Kontrakt `matching-input-contract-v1.md` doplnený o rozhodnutia v1; Truth Matrix: D4 CODE+VERIFIED, PROD ⏳
### Rozpracované / Pending
- PROD: backfill D1 (founder) → migrácie → flagy → `demand-match-run --apply`
- Mimo v1: dopyt potvrdený maklérom, meranie „maklér otvoril/poslal“, prepočet pri zmene nehnuteľnosti
- #766 MEMORY-GUARD zmergované 2026-10-01
### Kľúčové súbory zmenené
- `apps/crm/src/lib/demand/match.ts`, `match-store.ts`, `store.ts`: engine, zápis, napojenie po D1
- `apps/crm/src/app/api/leads/[id]/demand-matches/route.ts`, `components/leads/demand-matches-card.tsx`: čítanie + UI
- `apps/crm/tests/rls/demand-matches-rls.test.ts`: tenant pin
### Ďalší krok
Backfill D1: PROD má na Smolko ≤8 rozpočtov, ≤6 izieb, ≤8 kúpa/prenájom (regex horná hranica) → brána (support ≥10) na PROD dátach nemôže prejsť. Founder volí A (+ historické portálové e-maily, `--input`), B (shadow mode) alebo C (znížiť support — neodporúčané).
## Session 2026-09-30 (MEMORY-GUARD)
### Dokončené
- MEMORY-GUARD: workflow + skript + 12 testov, prah overený na histórii main a mutačne (`scripts/ci/memory-append-only.sh`, `.github/workflows/memory-guard.yml`)
- Oprava vlastného tvrdenia: merge 9774b2c na #745 nič nezmazal (artefakt diffu zastaranej vetvy), zapísané v decisions.md
### Rozpracované / Pending
- D1 na PROD: backfill experiment (founder), Anthropic v DPA + /legal/sub-processors, migrácia lead_demands
- Štítok `memory-rewrite-approved` vytvoriť v GitHub UI pri prvom použití (netreba vopred)
### Kľúčové súbory zmenené
- `scripts/ci/memory-append-only.sh`: guard (merge-tree, nadpisy, limit 20 riadkov, štítok)
- `scripts/ci/__tests__/memory-append-only.test.sh`: 12 scenárov
- `.github/workflows/memory-guard.yml`: nový workflow; `saas-grade-pipeline.yml`: testy guardu
### Ďalší krok
Backfill experiment D1 (founder) → potom `GO DEMAND-D4` podľa `matching-input-contract-v1.md`.
## Session 2026-10-01 (DASHBOARD-LLM-WINDOW)
### Dokončené
- **DASHBOARD-LLM-WINDOW** (GO foundera): dashboard AI volanie dostalo okno 6 s (cron 7,5 s) namiesto
  natvrdo 800 ms; `maxDuration = 60` na cron route; premenná `DASHBOARD_INSIGHTS_TIMEOUT_MS` teraz skutočne
  riadi okno. 6 nových testov + test crona, mutation proof 8/8, lint čistý, typecheck 49.
### Rozpracované / Pending
- Prvý `source: llm` z dashboard crona (06:00 UTC alebo ručné spustenie) — dôkaz, že model v okne odpovie.
- Overiť, že build preview prijal `maxDuration = 60` na Hobby.
- PR #764 (teraz nesie aj túto zmenu) čaká na „merguj 764"; auto-reload + nižší limit v Console; Resend doména.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/ai/dashboard-insights.ts`, `dashboard-insights-cron.ts`,
  `apps/crm/src/app/api/cron/dashboard-insights/route.ts`; testy `dashboard-insights-window.test.ts` (nový),
  `dashboard-insights-cron.test.ts`.
### Ďalší krok
Merge → nasadenie → prečítať `ai_action_audit` po behu crona o 06:00 UTC (`source`, `failure_reason`).

## Session 2026-09-30 (PO DOPLNENÍ KREDITU)
### Dokončené
- Kredit doplnený (Console, 20 USD); `billing` zmizlo — dashboard cron 20:07 UTC (spustil Cursor)
  vrátil `timeout` (latencia ~800 ms), nie `billing`. Samotný `llm` úspech zatiaľ NEVIDENÝ.
- Nájdená príčina „dashboard nikdy `llm`": tvrdé 800 ms okno pri Haiku volaní s `max_tokens: 700`
  (`dashboard-insights.ts` ~237); `DASHBOARD_INSIGHTS_TIMEOUT_MS` ho neovplyvní.
### Rozpracované / Pending
- **GO DASHBOARD-LLM-WINDOW** (parameter okna + `maxDuration`, test + mutation proof).
- Dôkaz AI: Console Usage (Haiku po 20:00 UTC) alebo ďalší lead; kontrola naplánovaná 1. 10. 07:10 UTC.
- **PR #764 čaká na „merguj 764"**; auto-reload + nižší limit v Console; Resend doména `revolis.ai`.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md`: záznam (žiadna zmena kódu).
### Ďalší krok
GO DASHBOARD-LLM-WINDOW; `merguj 764`.

## Session 2026-09-30 (READ-REASON)
### Dokončené
- **READ-REASON** (read-only): AI volania odmieta Anthropic s dôvodom `billing` (HTTP 400,
  `invalid_request_error`) — 3 × `ai.call_failed` (triage 13:02 a 18:36, návrh odpovede 18:36 UTC)
  + dashboard cron 13:35 UTC. Teda **nedostatok kreditu**, nie kľúč ani kód. Detail a request-id:
  `memory/decisions.md`.
### Rozpracované / Pending
- **Founder (2 min):** Anthropic Console → Billing: doplniť kredit, zapnúť auto-reload + upozornenie.
- Po doplnení: read-only overenie (nový lead má `ai_triage_at`; `ai.call_failed` neprirastá).
- **PR #764 čaká na „merguj 764"** — nesie aj SSE filter (kým nie je na PROD, tenant môže vidieť
  `ai.call_failed` v hlavičke Playbooku). Potom prvý `inbound.auto_response`.
- Resend: doména `revolis.ai` „Partially Failed", `mg.revolis.ai` neexistuje (príčina auto-odpovede,
  nedokázaná). Backfill triage pre leady od 22. 9. — až po doplnení kreditu, vyžaduje GO.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md`: záznam (žiadna zmena kódu).
### Ďalší krok
Founder doplní Anthropic kredit → overiť ďalší lead; `merguj 764`.

## Session 2026-09-30 (AUTO-RESPONSE-VISIBLE)
### Dokončené
- **AUTO-RESPONSE-VISIBLE** (GO foundera): každý pokus o auto-odpoveď zapíše jeden záznam
  `platform_events` `inbound.auto_response` (výsledok + dôvod, bez PII a bez textu chyby); sender
  klasifikuje chyby Resendu (`domain_not_verified`, `auth`, `config`, …). Testy 31 + stream,
  mutation proof 11/11, lint čistý, typecheck 49.
- **Nález opravený v tom istom PR:** SSE stream tenanta už neposiela `ai.call_failed` ani
  `inbound.auto_response` (Playbook zobrazoval surový názov udalosti).
- **Zúžená príčina (nedokázaná):** Resend má len `revolis.ai` v stave „Partially Failed",
  `mg.revolis.ai` nie je; `RESEND_API_KEY` má vo Verceli odznak „Needs Attention".
### Rozpracované / Pending
- **Founder:** Resend → Logs (odmietnuté POST /emails) alebo otvoriť doménu `revolis.ai` a pozrieť,
  ktorý DNS záznam zlyháva; odznak „Needs Attention" pri `RESEND_API_KEY`; komu patrí reply-to profil
  (`ra***@gmail.com`).
- Po merge + nasadení: prvý nový lead vysvetlí sám seba (`inbound.auto_response`).
- READ-REASON 14:05 UTC; RLS oddelenie diagnostiky (BACKLOG); zvyšok z predošlých sekcií nezmenený.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/acquire/{inbound-lead-auto-response,send-inbound-auto-response}.ts`,
  `auto-response-outcome.ts` (nový), `apps/crm/src/lib/platform-events-visibility.ts` (nový),
  `apps/crm/src/app/api/events/stream/route.ts`, `apps/crm/src/lib/ai/ai-failure-record.ts`.
### Ďalší krok
Merge PR (zelené CI) → nasadenie → prečítať `inbound.auto_response` pri ďalšom leade.

## Session 2026-09-30 (AUTO-RESPONSE-CHECK)
### Dokončené
- **AUTO-RESPONSE-CHECK** (read-only): `auto_response_sent_at` je NULL u **515 z 515** leadov, od
  začiatku — auto-odpoveď v PROD **nikdy nefungovala** (predchádzajúci zápis „6/6 od 19. 9." bol
  príliš úzky). Príčina NIE JE dokázaná (`RESEND_API_KEY`/`OUTREACH_FROM_EMAIL` a Resend doména
  neoverené); 4 tiché východy bez trvalej stopy v DB. Detail: `memory/decisions.md`.
- Riziko: reply-to = profil vlastníka agentúry `11111111-…` s gmail adresou (kto to je, neoverené).
### Rozpracované / Pending
- **Founder (2 min):** Vercel Team → Shared Env: `RESEND_API_KEY`, `OUTREACH_FROM_EMAIL`; Resend →
  Domains: `mg.revolis.ai` Verified; a kto je vlastník-profil agentúry `11111111-…` (gmail).
- **AUTO-RESPONSE-VISIBLE** — návrh (BUILD, malý PR); čaká na GO.
- READ-REASON 14:05 UTC; PR #764 čaká na merge; ostatné z predošlej sekcie nezmenené.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md`: záznam (žiadna zmena kódu).
### Ďalší krok
GO AUTO-RESPONSE-VISIBLE (viditeľnosť, nič sa neodosiela) + founderova 2-minútová kontrola env.

## Session 2026-09-30 (REALVIA-REPLAY)
### Dokončené
- **REALVIA-REPLAY** (PROD zápis, GO foundera): 31 zlyhaných `advert` webhookov opakovaných
  (krok 1 founder cez cron `replay_failed=1`, krok 2 ja — 5 `delete` jobov späť na `pending`).
  `properties` 132 → 149 (+17 ponúk), 4 ponuky stiahnuté správne („Stiahnutá"), fronta
  `pending` 0 / `failed` 1 (starý nesúvisiaci `unknown` z mája). Detail: `memory/decisions.md`.
- Pozorovania do BACKLOGu: globálny unique index `properties.source_id` v PROD (kód predpokladá
  per agentúra) a jednorazový create/create race (opravil sa retry-om).
### Rozpracované / Pending
- **Nedokázané:** oprava na ČERSTVOM webhooku — posledný webhook z Realvie je z 28. 9. 12:26 UTC.
- **READ-REASON** (dôvod zlyhania AI z PROD) — naplánované 14:05 UTC (`trig_019M6drrtpCz8n24hpjiFFPu`).
- Extrakcia referencie z Nehnuteľnosti.sk mailu (potrebný reálny súčasný mail); chyba pätičky
  ako názvu inzerátu.
- `auto_response_sent_at` NULL u 6/6 leadov od 19. 9. — neskúmané.
- Voliteľné: filter `ai.call_failed` v tenantovom SSE streame; DB default pre `properties.id`.
- Draft Smolkovi — founder výslovne odložil.
### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md`: záznam REPLAY (žiadna zmena kódu).
### Ďalší krok
AUTO-RESPONSE-CHECK: prečo `auto_response_sent_at` je NULL u 6/6 leadov od 19. 9. (read-only; GO).

## Session 2026-09-30 (REALVIA-CREATE-ID + LISTING-REF-CHECK)
### Dokončené
- **REALVIA-CREATE-ID** — nové ponuky z Realvie sa od 4. 9. nevytvárali: PR #522 prestal posielať
  `id`, `properties.id` je v PROD `NOT NULL` bez defaultu. 31 webhookov / 17 ponúk zlyhalo
  (11.–28. 9.). Oprava: `crypto.randomUUID()` v CREATE vetve, bez migrácie. Regresný test s DB
  dvojníkom, ktorý vynucuje PROD obmedzenie; mutation proof 5/5; starý test kódoval chybu
  (`not.toHaveProperty("id")`) — opravený.
- **LISTING-REF-CHECK** — atribúcia cez zákazku funguje technicky (`internal_reference` → maklér,
  132/132), ale dnes je mapovateľných len 2 z 11 leadov; parser berie pätičku „Odoslané z
  administračného systému" ako názov inzerátu.
- **Smolko:** odpoveď na e-mail z 29. 9. + 3 screenshoty (Nehnuteľnosti admin Dopyty/Klienti,
  Realvia „Klienti" vypnutá dodávateľom). Aspoň 4 stratené dopyty 23.–26. 9. Export klientov =
  1156 kontaktov bez poznámok a zákaziek.
- Detail, plán opakovania a Ústava: `memory/decisions.md` (záznam REALVIA-CREATE-ID).
### Rozpracované / Pending
- **Po merge a nasadení PR:** opakovanie 31 webhookov (GO + `CRON_SECRET` foundera). **Pozor na
  4 stiahnuté ponuky** — viď plán v `decisions.md`.
- **READ-REASON** (dôvod zlyhania AI z PROD) — naplánované 14:05 UTC; po nasadení #760.
- Reálny súčasný mail z Nehnuteľnosti.sk pre opravu extrakcie referencie.
- Draft Smolkovi — founder výslovne odložil.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/realvia/processQueue.ts`: CREATE vetva generuje `id`; opravené komentáre.
- `apps/crm/src/lib/realvia/processQueue.create-id.test.ts` (nový), `processQueue.agency-scope.test.ts`
  (asercia opravená).
### Ďalší krok
Merge PR → overiť nasadenie → GO na opakovanie webhookov (12 + 1 bezpečných, 4 stiahnuté cez
re-pend delete jobov).

## Session 2026-09-30 (RAU — Revolis Agentic University)
### Dokončené
- Pokus zabiť plán + audit skutočného stavu (read-only): `docs/reports/2026-09-30-rau-w0-reality-audit.md`. Zistenia: Runner je z väčšej časti kontrakt, Model Router/Cost Governor neexistujú, „8 loopov" v repe nie je, Agent Factory prah je prekročený (4) → posúdenie Ústavou, Onlinovo.sk a AI Phone Operator chýbajú v zozname 7 projektov.
- RAU základ (zero-runtime): `docs/rau/` (README, RAU-v1.0, registry.json, routing-rules.json, 24 promptov P00–P23), skill `.claude/skills/rau/SKILL.md`, router `scripts/ops/rau-route.mjs`, test `apps/crm/tests/verification/rau.verification.test.ts`.
- Dôkaz: 152 testov (vitest) zelených; lint, typecheck ratchet a API contract PASS lokálne (`scripts/ci/prepush-gate.sh`); mutačný dôkaz 56/56 (každá sabotáž zhasne test); tri nezávislé slepé sady, prvý beh na zmrazenom routeri: gate presne 61 % / 80 % / 40 %, nebezpečné podhodnotenia 3 / 2 / 6 (adverzariálna sada); nezávislý review *SHIP WITH FIXES* → opravené. **CI na PR zatiaľ nebežala; nič nie je VERIFIED v produkcii.**
- Záznam v `memory/decisions.md` (BUILD len vrstvy bez runtime; ťažké časti BACKLOG; veto Q1 vedome prekročené foundrom).
### Rozpracované / Pending
- **Draft PR #759 čaká na foundera** (merge = „merguj 759"); CI zelená na `7f713a4`. Merge spustí Vercel build `apps/crm` (v diffe sú len testy).
- Founder: Onlinovo.sk / AI Phone Operator; kto je „Nájomná agentúra"/„Proon"; kde žije Mia; denylist auto-merge pre RAU cesty (`.github/` je Tier 3); krok C (Stripe ceny) má prednosť.
- Finálna verzia routeru nemá čerstvú slepú sadu (NEZMERANÉ); YouTube/EÚ pravidlá NEOVERENÉ.
- Nástroje: MCP servery Ruflo a onlinovo sa nepripojili (CONNECTION_CLOSED); priložená kópia chatu nebola k dispozícii.
### Kľúčové súbory zmenené
- docs/rau/*: README, RAU-v1.0, registry.json, routing-rules.json, prompts/P00–P23
- .claude/skills/rau/SKILL.md: Rector (pridaný cez `git add -f`, priečinok je v .gitignore ako ostatné skills)
- scripts/ops/rau-route.mjs: deterministický router (PTC)
- apps/crm/tests/verification/rau.verification.test.ts: verifikácia
- docs/reports/2026-09-30-rau-w0-reality-audit.md: audit W0
- memory/decisions.md, memory/session-summary.md, memory/open-tasks.md
### Ďalší krok
Founder: krok C v Stripe live mode (`bash scripts/ops/stripe-verify-prices.sh --spec`) — najrýchlejšia cesta k príjmu. Potom rozhodnutie o merge draft PR s RAU.

## Session 2026-09-30 (AI-FAIL-VISIBLE)

### Dokončené
- **AI-FAIL-VISIBLE** — zlyhanie volania na LLM po sebe zanechá stopu: kód dôvodu
  (`auth` / `billing` / `rate_limit` / `timeout` / `config` …), HTTP status, request-id; **nikdy
  text chyby**. Rieši viditeľnosť, nie príčinu (tá je stále neznáma).
- `withAiTimeout` loguje každé zlyhanie na `warn` vrátane pozdného odmietnutia po timeoute;
  správanie sa nezmenilo. Inbound triage a AI návrh zapisujú `ai.call_failed` do
  `platform_events`; `dashboard_insights` nesie `failure_*` v `ai_action_audit.meta`.
- Dôkaz: 97 zelených testov na dotknutých súboroch, **mutation proof 14/14**, lint čistý,
  typecheck ratchet 49 ≤ 54 (žiadna chyba v mojich súboroch). Bez migrácie.
- Detail, SQL na zistenie príčiny a riziká: `memory/decisions.md` (záznam AI-FAIL-VISIBLE).

### Rozpracované / Pending
- **Po nasadení PR**: spustiť SQL z `decisions.md` — dôvod uvidíme z `ai_action_audit` po
  najbližšom cron behu (~06:24 alebo ~13:35 UTC), z `platform_events` po ďalšom leade.
- **Founder (2 min):** Anthropic Console (chyby požiadaviek, kredit) + dátum zmeny
  `ANTHROPIC_API_KEY` vo Vercel env — môže príčinu určiť skôr než nasadenie.
- **Riziko:** `ai.call_failed` ide cez SSE stream tenanta (`/api/events/stream`); kód `billing`
  by klient videl v sieťovom paneli. Filter je samostatná malá zmena, nerobená.
- Zostáva: `auto_response_sent_at` NULL u 6 z 6 leadov, `dashboard_insights` nikdy `llm`.

### Kľúčové súbory zmenené
- `apps/crm/src/lib/ai/ai-failure.ts` (nový), `ai-failure-record.ts` (nový): klasifikácia + záznam.
- `apps/crm/src/lib/ai/fallback.ts`: `withAiTimeout` s logom a `onFailure`.
- `apps/crm/src/lib/{inbound/auto-reply,inbound/reply-draft,acquire/inbound-lead-triage}.ts`,
  `lib/ai/{dashboard-insights,dashboard-insights-cron}.ts`: dôvod do výsledku, logu a záznamu.
- 5 volajúcich `withAiTimeout` dostalo názov funkcie.
- 6 nových / rozšírených testových súborov.

### Ďalší krok
Podľa zistenej príčiny (`reason` z SQL v `decisions.md`). Ak `timeout` → iný problém než kľúč
(okno 500–800 ms); ak `auth`/`billing` → krok foundera v Anthropic Console / Vercel env.

## Session 2026-09-30 (LEAD-NO-DRAFT — read-only)

### Dokončené
- **LEAD-NO-DRAFT** — regresia lokalizovaná, príčina **nedokázaná**. Detail a tabuľka dôkazov:
  `memory/decisions.md` (záznam 2026-09-30 „LEAD-NO-DRAFT").
- Posledné `ai_triage_at` v celej DB je 2026-09-22 09:13:15; 3 z 3 leadov po výpadku nemajú
  triage ani AI návrh; cron 05:00 ich za dve noci nespracoval.
- Vylúčené: ID modelu, constraint/trigger na `leads`, `no_email`, auto-response krok,
  schéma `activities`.
- **Lead z Nehnuteľnosti.sk dnes 07:05 vznikol** → oprava #732/#739 na portálovej ceste
  funguje (n = 1).
- Korekcie #755: „v okne nula z portálu" bolo nesprávne, „2 z 2" je 3 z 3.

### Rozpracované / Pending
- **Skutočná chyba volania Claude je neznáma** — kód ju prehltne, logy expirujú za ~1 h.
- **Founder (2 min):** Anthropic Console (chyby požiadaviek, kredit) + dátum zmeny
  `ANTHROPIC_API_KEY` vo Vercel env.
- `auto_response_sent_at` NULL u 6 z 6 leadov; `dashboard_insights` 0 z 212 `llm`.
- Klon je plytký od 25. 9. — 22.–25. 9. v kóde neoverené.

### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md`: PREPEND. Žiadna zmena kódu ani DB.

### Ďalší krok
AI-FAIL-VISIBLE (malý PR): logovať triedu chyby a HTTP status pri zlyhaní AI volania a zapísať
trvalý dôvod pri zlyhanom triage/drafte. Čaká na GO.
## Session 2026-09-30 (UPTM-018 — `account_equity` ostáva v packu)
### Dokončené
- **Founder GO na UPTM-018 → rozhodnutie „len v packu, nič v repe nestavať"** (`DEC-UPTM-018`). `onlinovosk-bit/uptm-runner` [#54](https://github.com/onlinovosk-bit/uptm-runner/pull/54) (draft, nemergovať bez „merguj 54").
- **Oprava mojej chybnej premisy z 2026-09-29.** UPTM-018 nebol „dve čísla od foundera" ani „700 je len fixture": `validation_capital.amount` = 700 € je **nastavené founderom 2026-09-23** (`DEC-UPTM-004`, `set_by: founder`). Chýba jediný údaj, `capital.account_equity`, a ten je údaj **packu**, nie parameter repa (`DEC-UPTM-MAP-Q3`). Zdroj omylu: zastaraná próza `uptm004_detector.founder_parameter_required` („unset") — opravená na `SATISFIED 2026-09-23`.
- Guard (25 testov): status v poznámke sa musí rovnať stavu troch parametrov, odvodený z dát, v oboch smeroch. **L2 zmerané:** pod mutáciou ostáva všetkých 804 existujúcich testov zelených → záznam nebol strážený. 877 passed, mutation-gate 35/35, `enforcement-evidence` `tree_clean`, `unproven_claims: []`.
### Rozpracované / Pending
- ~~Merge #54~~ — hotovo: zmergované founderom 2026-09-30 (`f7b0550`), overené obsahom na `main` (poznámka `SATISFIED`, guard, `DEC-UPTM-018`, mutation case; 877 passed).
- **`account_equity`:** zadá founder do prvého reálneho packu (systém, ktorý drží účet). Dovtedy capital gaty končia na `UNKNOWN` — zamýšľaný stav, nie medzera.
- Zastaraná próza sa môže objaviť aj inde v `capital-rules.json` (`open_limits`, `checks_note`); guard stráži len jednu poznámku. Neriešené.
- Záznam 2026-09-25 `DEC-UPTM-MAP-Q3` v `uptm-runner/docs/decisions.md` stále „stays OPEN" bez odkazu na DEC-UPTM-017 — rozhodnutie foundera.
### Kľúčové súbory zmenené (uptm-runner)
- constitution/capital-rules.json: poznámka `founder_parameter_required` opravená (nič nepridané do ústavy)
- tests/test_capital_parameter_status.py: nový guard
- runner/mutation_gate.py: +1 case `capital-note-claims-unset-again`
- docs/decisions.md: `DEC-UPTM-018`; docs/specs/UPTM-018-account-equity-stays-in-the-pack.md
### Ďalší krok
Founder: „merguj 756" (tento záznam). Potom najvyššia hodnota je v RealitkaAI, nie v UPTM: **CHECKOUT-ENV-01 krok C** (blokér príjmu — vytvoriť ceny v Stripe live mode podľa `bash scripts/ops/stripe-verify-prices.sh --spec`, potom VERIFY). Podľa `memory/open-tasks.md`, dnes znova neoverené.

## Session 2026-09-30 (GO MAILBOX — read-only)

### Dokončené
- **GO MAILBOX** — `to_unmatched` neznamená „adresa chýba v tabuľke": loguje sa pri `!owner`,
  teda aj pri riadku s `profile_id = NULL`. Dokázané zhodou logu `07:36:32` s heartbeatom
  `smolko-a7f2@revolis.ai` `07:36:33.8`. Detail + tabuľka dôkazov: `memory/decisions.md`
  (záznam 2026-09-30).
- Od 22. 9. 07:40 nedostala mail žiadna z 8 maklérskych schránok (7× NULL heartbeat).
- Dnešných 7 mailov v okne 06:30–07:36 UTC = 7 rôznych nie-portálových domén (newslettre,
  softvér, asociácia). Parser ich zamieta správne.
- Korekcie: #743 je už zmergovaný (`b898322`); existuje aj lead `portal:Reality.sk` z 29. 9.
  01:32 UTC (pred #732); AI návrh chýba obom gateway leadom (2 z 2), nie jednému.

### Rozpracované / Pending
- **Obálka vs. hlavička `To`** — stále neuzavreté, čaká na prvý maklérsky preposlaný mail.
- **Prečo gateway leady nemajú AI návrh / `ai_triage_at`** — nepreverené (kód `reply-draft.ts`
  + cron `lead-ai-triage`).
- **Tok celej pošty `office@` do príjmu** — GDPR minimalizácia, riešiť filtrom na strane Gmailu.
- **`gmail-pull.ts` `.limit(1)` bez `ORDER BY`** — latentné, dormantné, neopravené.
- Zostáva z 29. 9.: kontrakt Workera mimo repa, #370, chýbajúci `gdpr-advisor`.

### Kľúčové súbory zmenené
- `memory/decisions.md`: záznam GO MAILBOX (PREPEND).
- `memory/session-summary.md`: tento záznam (PREPEND).
- Žiadna zmena kódu ani DB.

### Ďalší krok
LEAD-NO-DRAFT: zistiť, prečo dva gateway leady nemajú aktivity ani `ai_triage_at`
(read-only: `lib/inbound/reply-draft.ts`, cron `lead-ai-triage`, PROD SELECT). Čaká na GO.
## Session 2026-09-29 (UPTM-018a — uptm-runner, #52 a #53 ZMERGOVANÉ 2026-09-30)
### Dokončené
- **Zmergované founderom 2026-09-30, overené obsahom na `origin/main` (`154e2c9`):** #52 aj #53. Na `main`: 851 passed, syntax gate OK, mutation-gate 34/34 `ok`, enforcement-evidence `tree_clean`, `unproven_claims: []`. Mapa už neobsahuje „unadopted"; guard aj mutation case sú v `main`.
- **UPTM-018a** → `onlinovosk-bit/uptm-runner` [#53](https://github.com/onlinovosk-bit/uptm-runner/pull/53) (draft, nemergovať bez „merguj 53"). `governance-map.md` už nehovorí, že Q3 je „unadopted"; nový **obojstranný** guard (18 testov) + 1 mutation case. Spec preregistrovaný v samostatnom commite pred implementáciou (P4).
  - **L2 zmerané, nie tvrdené:** pod tou istou mutáciou je starý jednostranný test GREEN, nový guard RED.
  - Na pôvodnej mape guard hlási presne jeden rozpor (Q3); Q1/Q2/Q5 čisté.
- **`main` v uptm-runner bol dnes červený** (druhá časová bomba po #50: 8 failed pri 21:03Z, 9 od 30. 9. 08:00Z) → oprava ako samostatný draft [#52](https://github.com/onlinovosk-bit/uptm-runner/pull/52). Množina bômb **zmeraná posunom hodín** (freezegun na 4 dátumoch, +3 mesiace), nie hádaná: 830 passed všade.
- Plný beh na lokálnej integračnej vetve (018a + #52): 851 passed, syntax gate OK, mutation-gate 34/34 `ok`, enforcement-evidence `tree_clean`, `unproven_claims: []`.
### Rozpracované / Pending
- ~~Merge #52/#53~~ — hotovo (viď hore). Do `main` sa dostal aj port opravy v #53 bez duplicity (ten istý commit `3a3b5e6`).
- **UPTM-018 čaká na foundera:** dve čísla (`capital.account_equity`, `validation_capital.amount`) — bez nich VC-I5/VC-I6 končia na `UNKNOWN`. Nezmenené.
- `uptm-runner/docs/decisions.md`, záznam 2026-09-25 `DEC-UPTM-MAP-Q3` („stays OPEN") nemá odkaz dopredu na DEC-UPTM-017. Poznamenané, **neopravené** — rozhodnutie foundera.
- Vložený „Prompt OS / dve dráhy / 8 slučiek" text: neboli v ňom pokyny pre túto session, nič sa nestavalo. Vrecková karta čaká na GO a odpoveď, **ktorá slučka je prvá** v živom teste u makléra.
### Kľúčové súbory zmenené (uptm-runner)
- docs/specs/UPTM-018a-map-q3-record-contradiction.md: spec + výsledok
- docs/architecture/governance-map.md: odsek „two capital numbers" hovorí, čo Q3 rozhodol
- tests/test_governance_map_consistency.py: nový guard
- runner/mutation_gate.py: +2 cases (`map-q3-relation-reads-unadopted-again` v #53, `drill-fixture-pinned-to-a-date` v #52)
- tests/test_detector_invocation.py: dátumy drillu ako vek, nie kalendár (#52)
### Ďalší krok
Founder: dve čísla pre UPTM-018 (`capital.account_equity`, `validation_capital.amount`) — bez nich VC-I5/VC-I6 končia na `UNKNOWN`. Nezačaté, nič nie je rozpracované na disku.

## Session 2026-09-29 (príjem leadov: pätička, zdroj podľa odosielateľa, diagnostika)

### Dokončené
- **#728 INBOUND-NOTALEAD-01** — `NOT_A_LEAD` log nesie presný dôvod + technické príznaky
  bez osobných údajov (`apps/crm/src/lib/acquire/email-adapter.ts`).
- **#731 revert #370** — produkcia sa nenasadila ~1 h, 4 deploymenty ERROR, main sa nedal
  sparsovať. Overené cez `pg_proc`, že migrácia z #370 sa do PROD nikdy nedostala.
- **#732 pätička „odhlásiť"** — o odhlásení rozhoduje predmet, nie výskyt slova kdekoľvek
  v tele. Nový `unsubscribe-footer.test.ts` padá 4 zo 6 na starom parseri.
- **#739 SOURCE-FROM** — `SOURCE_RULES` má dva nezávislé signály (text + doména
  odosielateľa), varovanie `source_from_sender`, `PARSER_VERSION` 1.3 → 1.4.
  Gmail pull hlavičku `From` mal a zahadzoval ju; teraz ju posiela.
- **PROD kontrola 08:42** — lead o 07:37 vznikol cez e-mailovú bránu (ale `web_form`,
  nie portál). Štyri maily 07:59–08:40 zahodené ako `unknown_source` /`not_inquiry`,
  všetky s `has_sender: true` a `source_detected_by: none`.

### Rozpracované / Pending
- **#743 DIAG-2 je otvorený a zelený** (7/7 checkov) — `sender_domain` v logu namiesto
  `has_sender`, nevytvorený AI návrh na `warn`. Čaká na merge foundera.
- **Lead z 07:37 nedostal AI návrh** — nula aktivít, dôvod neznámy. Odpoveď príde až
  z logov po nasadení #743.
- **`to_unmatched` na všetkých štyroch mailoch** — adresa nie je v `inbound_mailboxes`
  (GO MAILBOX, read-only analýza).
- **Kontrakt Cloudflare Workera mimo repozitára** — určuje agentúru aj makléra, nič ho
  nekontroluje.
- **#370 (atomické kreditové RPC)** čaká na čerstvú, otestovanú implementáciu.
- **`gdpr-advisor` skill neexistuje**, hoci ho CLAUDE.md direktíva 5 vyžaduje. GDPR rozbor
  pre `sender_domain` spravený ručne v popise #743.

### Kľúčové súbory zmenené
- `apps/crm/src/lib/acquire/email-adapter.ts`: `isUnsubscribe` podľa predmetu; `SOURCE_RULES`
  ako tabuľka s `text` + `domain`; `senderDomainOf`; `sender_domain` v diagnostike.
- `apps/crm/src/app/api/acquire/email/route.ts`: posiela `subject` aj `from` do parsera;
  `NOT_A_LEAD` log nesie dôvod a príznaky.
- `apps/crm/src/lib/inbound/gmail-pull.ts`: hlavička `From` ide do payloadu.
- `apps/crm/src/lib/inbound/reply-draft.ts`: nevytvorený návrh na `warn`, vytvorený na `log`.
- Nové testy: `not-lead-reason.test.ts`, `unsubscribe-footer.test.ts`, `source-detection.test.ts`,
  rozšírený `reply-draft.test.ts`.

### Ďalší krok
Zmergovať #743 a z prvých logov po nasadení zistiť, ktorá doména dnes chodí (patrí do
`SOURCE_RULES`, alebo je to bežná pošta?) a prečo lead nedostáva AI návrh.
## Session 2026-09-29 (PROON-AUDIT)
### Dokončené
- Audit Proon Channel Manager + mapovanie na Revolis + 1-týždňová roadmapa: `docs/reports/2026-09-29-proon-channel-manager-audit.md`
- Founder zvolil Projekt B (krátkodobé prenájmy, samostatne): plán, roadmapa, agentický workflow v `docs/strategy/2026-09-29-projekt-b-str-plan.md` (Channex + Seam, pilot za 1 týždeň, parita 6–8 týždňov)
- Gap audit Demand OS nad kódom + PROD dátami, upravený 7-dňový sprint: `docs/reports/2026-09-29-demand-os-gap-audit.md`
### Rozpracované / Pending
- Proon: founder dodal screenshoty a text webu (vrátane cenníka); priamy crawl v prostredí stále blokovaný.
- Founder GO: nový repo + názov, entita/vlastníctvo kódu, pilotný ubytovateľ, účty Channex/Seam.
### Kľúčové súbory zmenené
- `docs/reports/2026-09-29-proon-channel-manager-audit.md`: nový report
- `memory/decisions.md`, `memory/session-summary.md`: prepend
### Ďalší krok
`GO DEMAND-D1` — extrakcia dopytu z portálových e-mailov (94 % leadov bez dopytu); paralelne `GO B-REPO` pre Projekt B.

## Session 2026-09-29 (CHECKOUT-ENV-01 — krok A)
### Dokončené
- **Korekcia stavu:** krok A NIE JE nezačatý — prebehol 2026-09-22 → **0/9**
  (`docs/reports/2026-09-22-stripe-verify-prices.md`). Blokér príjmu je **krok C**.
  `memory/open-tasks.md` opravený.
- `scripts/ops/stripe-expected-prices.json`: 10 cien (pribudol `STARTER_PACK` 47 €, predáva sa na `/balik`, v pôvodných 9 chýbal).
- `scripts/ops/stripe_verify_prices.py`: stránkovanie, `expand product`, kontrola typu/intervalu/per_unit/livemode/EUR, „blízko" dôvody pri MISSING, odmietne test kľúč, `--spec` pre krok C bez kľúča, env patch iba z jednoznačných zhôd.
- Kľúč už nejde do argv (pôvodne `curl -u` → viditeľný v `ps`).
- `apps/crm/tests/verification/stripe-expected-prices.verification.test.ts`: 10 testov, manifest ↔ kód + offline fixtures vrátane reálneho snapshotu z 22. 9. Mutation proof 7× červená → zelená.
### Rozpracované / Pending
- **Krok C (founder):** vytvoriť ceny podľa `bash scripts/ops/stripe-verify-prices.sh --spec`, minimum 3 seat ceny; potom VERIFY → B → D.
- 22. 9. report uvádza, že agent čítal `sk_live_` z lokálneho `.vercel/.env.production.local` — founder zváži rotáciu a restricted key.
- Marketing `/api/starter-pack/checkout` nevaliduje formát price ID (`isValidStripePriceId`) — drobnosť, neopravené.
- Typecheck ratchet: strop 54 → 51 (ubudli 3), nezmenené.
### Kľúčové súbory zmenené
- scripts/ops/stripe-verify-prices.sh: tenký wrapper nad Pythonom
- scripts/ops/stripe_verify_prices.py: nový VERIFY
- scripts/ops/stripe-expected-prices.json: nový manifest
- apps/crm/tests/verification/stripe-expected-prices.verification.test.ts: nový drift + behavior test
- docs/ops/2026-09-21-stripe-verify-kit.md: stav + použitie
- memory/open-tasks.md, memory/decisions.md
### Ďalší krok
Founder: krok C v Stripe live mode (`--spec`), potom spustiť VERIFY a poslať výstup.
## Session 2026-09-29 (UPTM-011 … UPTM-017 — uptm-runner)

> **PRVÁ VEC PRE NOVÚ SESSION:** Founder dal **GO na UPTM-018a**. Vetva
> `claude/map-q3-record-contradiction` je založená z `origin/main` (`5dfb832`),
> **bez commitov**. Nič nie je rozpracované na disku — začni preregistráciou
> špecifikácie (P4), viď „Ďalší krok".

**Repozitár:** `onlinovosk-bit/uptm-runner`, klon v `/home/user/uptm-runner`.
Primárny pracovný adresár session je `/home/user/RealitkaAI`.
**UPTM rozhodnutia patria do `uptm-runner`, nie do RealitkaAI.**

---

### Dokončené — všetko zmergované na `main`

`main` = **`5dfb832`**, strom čistý, **830 passed**, `mutation-gate` **32 mutácií,
`ok: true`**, `baseline_error: None`, `enforcement-evidence` `tree_clean: true`,
`unproven_claims: 0`.

| # | čo | PR |
|---|---|---|
| UPTM-011 | kontrakt pre Bearish Quasimodo; šesťosový status rebrík (`source, rules, implementation, no_leakage, stats, performance`) | #43 |
| UPTM-012 | **definícia swingu** — `runner/swing.py`, `Swing(index, price, kind, confirmed_at)`, invariant `confirmed_at = index + pivot_bars`; plató nedá swing; nič sa spätne nereviduje | #44 |
| UPTM-013 | ES/MES do sourcing mapy — `runner/data_sources.py`, stavy `NOT_IN_MAP → MAPPED_UNVERIFIED → VERIFIED_TERMS → LICENSED → CONNECTED`; `research/data_sources/es_mes_bars.json` | #45 |
| UPTM-014 | **pravidlo rollu** — `runner/roll.py`; zmerané, že back-adjusted séria **precení už potvrdené swingy** (105 → 115), preto je neprípustná | #46 |
| UPTM-015 | MAP-Q1 + MAP-Q2 zatvorené; `runner/cross_repository.py` (nezapojené do `gates.py` zámerne) | #47, #48 |
| UPTM-016 | MAP-Q5 zatvorené; `runner/wave_names.py`, kvalifikované ID `uptm-runner:W<n>` | #49 |
| — | **oprava červeného `main`** — časovaná bomba v `tests/test_kill_switch_detector.py` | #50 |
| UPTM-017 | **`at_risk` = risk-to-stop; účet je podlaha pod tranžou**; VC-I5 + VC-I6; MAP-Q3 zatvorené | #51 |

**Všetkých päť governance otázok (MAP-Q1…Q5) je rozhodnutých.**

#### UPTM-017 detailne (posledný blok)
- **VC-I5** — `capital.at_risk_basis` musí byť deklarovaný; prijíma sa len
  `risk_to_stop`. Zamietnuté: `notional` (700 notionalu nekúpi ES ani MES —
  strop, ktorý nepovolí žiadny test, nie je veľkosť testu) a `margin`
  (artefakt brokera/burzy, hýbe sa s volatilitou). Nedeklarovaný = `UNKNOWN`,
  nie `FAIL`.
- **VC-I6** — `cumulative_realised_loss` je strop len ak naň účet dosiahne.
  `account_equity < amount` → FAIL. Chýbajúca equity = `UNKNOWN`, pomenuje kľúč.
  **Žiadne číslo sa nevymýšľa.**
- Súbory: `runner/detectors/validation_capital.py`,
  `tests/test_at_risk_unit_and_floor.py` (28 testov, U1–U8),
  `runner/mutation_gate.py` (+`at-risk-basis-unchecked`, `account-floor-unchecked`;
  `map-q3-marked-decided` prenamierený na `map-q3-turned-into-a-ceiling`),
  `docs/architecture/governance-map.md`, `docs/decisions.md` (DEC-UPTM-017).

---

### Rozpracované / Pending

- **UPTM-018a — GO DANÉ, nezačaté.** `governance-map.md` si protirečí o Q3:
  - riadok **112**: „**DEC-UPTM-MAP-Q3 leaves that relation unadopted.**"
    (napísal PR #38, zarezervoval si label pre *otvorenosť*)
  - riadok **166**: „**DECIDED (DEC-UPTM-MAP-Q3, 2026-09-29): THE ACCOUNT IS A
    FLOOR UNDER THE TRANCHE.**"
  Nadpis Q3 je doslova *„How do €700 and €750 relate?"* — tá istá dvojica, nie
  dve rôzne otázky. **Kód je v poriadku** (VC-I6 číta `capital.account_equity`
  z packu, nie €750 z druhého repa; P11 drží). Chybný je len záznam rozhodnutia.
  **Prečo to nechytil test:** `test_map_q3_is_decided_as_a_floor_and_copies_no_number`
  overuje len, že rozhodnutie *je* v dokumente — nie že tam nie je zároveň opak.
  Guard je jednostranný.

- **Čaká na foundera, nezačaté:**
  - **Dve čísla pre UPTM-018:** `capital.account_equity` a
    `validation_capital.amount`. Bez nich VC-I5/VC-I6 končia na `UNKNOWN`.
    (700 EUR je dnes len fixture v testoch, nie rozhodnutie.)
  - **Štyri vendor otázky k ES/MES dátam** — egress blokovaný 3× na
    `databento.com`, `cmegroup.com`, `interactivebrokers.com`, `firstratedata.com`
    (403/407 z proxy = org policy). Nikdy som si podmienky nevymyslel.
    Diskvalifikačná otázka: *„dodávate surové per-contract dáta?"* (nie
    back-adjusted — UPTM-014 zmeral, prečo).
  - ebook strany pre Quasimodo + pp. 27–30; Hafez primárny zdroj;
    migrácia `mechanical_break_retest_hafez.json` na rebrík;
    183 packov, ktoré evidence schéma nepozná;
    zastaraná próza `founder_parameter_required` v `constitution/capital-rules.json`
    (ponúknuté, GO nedané).

---

### Kľúčové súbory zmenené

- `runner/detectors/validation_capital.py`: VC-I5 (`AT_RISK_BASIS`) + VC-I6 (podlaha)
- `runner/swing.py`, `runner/roll.py`, `runner/data_sources.py`, `runner/wave_names.py`,
  `runner/cross_repository.py`, `runner/pattern_contract.py`: nové moduly UPTM-011…016
- `runner/mutation_gate.py`: 32 mutácií
- `docs/architecture/governance-map.md`: všetkých 5 otázok DECIDED (**+ rozpor, viď UPTM-018a**)
- `docs/decisions.md`: DEC-UPTM-011 … DEC-UPTM-017, DEC-UPTM-MAP-Q1/Q2/Q3/Q5

---

### Stojace pravidlá (neporušiteľné)

1. **Žiadna implementácia bez explicitného GO.**
2. **Merge je akt foundera** — len na explicitné „merguj N". GO menujúce už
   zmergovanú PR **nie je** GO pre inú otvorenú; pýtaj sa, nesubstituuj.
   (Stalo sa 2× — „merguj 43" po merge #43.)
3. **Preregistrácia pred implementáciou (P4)** — spec vo vlastnom commite.
4. **Guardy sa prenamierujú, nemažú**, keď sa fakt zmení; docstring povie prečo.
5. **„Derived, never typed"** — množiny sa merajú, nie píšu.
6. **Čísla, ktoré sú apetítom na riziko, nevymýšľaj.** Founder ich stanovuje.
7. `LIVE_TRADING` zostáva `false`; bezpečnostná obálka sa nerozširuje.
8. **Merge overuj obsahom na `origin/main`**, nie zeleným odznakom.
9. Vzdialené vetvy: `git ls-remote origin refs/heads/...` — tento klon
   netrackuje `origin/<branch>`, `git rev-parse origin/X` fatalne padne.
10. **403/407 z proxy = org policy.** Nahlás blokovaný host, neobchádzaj,
    nikdy nevypínaj TLS verifikáciu ani `HTTPS_PROXY`.
11. `pytest`/`mutation-gate` **nikdy súbežne** — brána mutuje súbory na disku,
    paralelný pytest číta zmutovaný strom a hlási falošné red. (Stalo sa.)
12. `pyproject.toml` má `addopts = "-q"` → súhrnný riadok „N passed" sa nezobrazí
    pri `-q`; spusti bez neho, ak chceš počet.
13. Mutation-gate JSON má kľúč **`mutations`**, nie `cases`.

---

### Ďalší krok

**UPTM-018a** (GO dané): preregistruj spec, potom:
1. prepíš odsek na r. 112 `governance-map.md` tak, aby hovoril, čo
   DEC-UPTM-MAP-Q3 rozhodol (vzťah = *podlaha*; `account_equity` je deklarovaný
   údaj packu, **nie** €750 z druhého repa, ktoré `uptm-runner` nesmie prepísať);
2. pridaj **obojstranný test**: dokument nesmie niesť „unadopted" aj „DECIDED"
   pod tým istým labelom;
3. jeden mutation case;
4. draft PR, **nemergovať** bez „merguj N".

## Session 2026-09-29 (DEMAND-D1)
### Dokončené
- Demand Contract v1 + verifikátor + redakcia + extrakcia (Haiku) + `lead_demands` + napojenie na `acquire/email` za flagom: `apps/crm/src/lib/demand/*`, `supabase/migrations/20260929120000_lead_demands.sql`
- Backfill experiment (read-only) + labeling + scoring: `apps/crm/scripts/demand-backfill-experiment.ts`, `lib/demand/backfill-score.ts`
- Oprava maskovania SK mobilov v `lib/ai/sanitize.ts`; koniec vymýšľania „Byt"/„Hypotéka" v `acquire/email`
### Rozpracované / Pending
- Spustiť backfill experiment (founder/Vercel s `ANTHROPIC_API_KEY`) → ručné označenie → `score`
- Oznámenie Smolkovi (Anthropic subprocesor) pred zapnutím flagu; migrácia na PROD; flag
- PR #745 (audit) — nemergovať, oddelené nálezy/rozhodnutia/scope
### Kľúčové súbory zmenené
- `apps/crm/src/lib/demand/`: nový modul Demand Contract v1
- `apps/crm/src/lib/ai/sanitize.ts`: 10-ciferné SK mobily
- `apps/crm/src/app/api/acquire/email/route.ts`: bez vymyslených polí, plánuje extrakciu
- `docs/architecture/demand-contract-v1.md`: spec, GO brány, KPI SQL
- Kolo 2: gold-dataset gate, D4 vstupný kontrakt, plán opravy 42/59 leadov, privacy audit + opravy (#750), Truth Matrix (#745)
### Ďalší krok
Founder spustí `extract` na vzorke 60 leadov a vyplní gold dataset → `score` → PASS/FAIL rozhodne o flagu. Paralelne: merge #750 (P0 privacy).


## Session 2026-09-29
### Dokončené
- CREDITS-RELAND krok 1: `20260804230000_atomic_credit_mutations.sql` aplikovaná na PROD pred kódom, s históriou pod verziou súboru (63 → 64 riadkov). RPC 0 z 3 → 3 z 3.
- Do migrácie doplnený grants blok, ktorý #370 nemal: `ALTER DEFAULT PRIVILEGES` dáva EXECUTE každej novej funkcii aj `anon` a `authenticated`, takže tri SECURITY DEFINER funkcie na pripisovanie kreditov by boli volateľné anon kľúčom z prehliadača. Teraz service_role only (overené `has_function_privilege`).
- Overené, že telá funkcií na PROD sú bajt na bajt zhodné s repo súborom (md5(prosrc) = md5 tiel v migrácii).
- Funkčná sonda na jednorazovej agentúre: purchase / replay / grant / expire / spend / invalid_amount / agency_not_found, invariant platí, upratané v tom istom volaní.
- CREDITS-RELAND krok 2: kód napísaný na aktuálne súbory (nie prehratý z 1cfb6a3, ktorý je sám poškodený). Zachovaná poistka v expiry, ktorú by #370 bol zahodil.
- PR #741 (draft) otvorený, vetva reštartovaná z main po merge #733.
- #733 (revert #370) medzitým mergnutý — produkcia odmrazená, main = a1eba9d.
### Rozpracované / Pending
- #741 čaká na review foundera (peniaze — nemergujem sám).
- `spend_credits` má stále `anon=X | authenticated=X` — prihlásený používateľ vie minúť kredity cudzej agentúry. Nahlásené, neopravené.
- Founder: Stripe KYB + 14 chýbajúcich price ID + rozhodnutie mesačne-plus-kredity; Calendly webhook podľa runbooku.
### Kľúčové súbory zmenené
- apps/crm/supabase/migrations/20260804230000_atomic_credit_mutations.sql: obnovená z 1cfb6a3 + grants blok (service_role only)
- apps/crm/src/lib/credits/mutate-credits.ts: nová, tri RPC wrappery
- apps/crm/src/lib/credits-billing.ts: applyTopupPurchase cez RPC, kompenzačné mazanie ledgeru už netreba
- apps/crm/src/lib/credits/grant-engine.ts: grant aj expiry cez RPC, poistky expiry zachované
- apps/crm/src/lib/starter-pack/redemption.ts: zápis kreditov cez RPC, claim-first poradie nedotknuté
- 4 test súbory: 43/43 zelených
### Ďalší krok
Počkať na merge #741; potom `GO SCHEMA-GAP-RATCHET` — CI test, ktorý padne, keď aplikačný kód volá tabuľku, ktorú nevytvára žiadna migrácia (19 takých dnes ako allowlist).

## Session 2026-09-28/29 (PR-BACKLOG-TRIAGE, TENANT-FAILOPEN-SWEEP, škoda po #370)

### Dokončené
- **PR-BACKLOG-TRIAGE** (#730) — `docs/reports/2026-09-28-pr-backlog-triage.md`.
  Každý otvorený PR meraný dvakrát: či je opravovaný vzor **dnes** na `main`,
  a či sa vetva dá zmergovať (`git merge-tree --write-tree`). Z dvanástich
  platí päť, sedem je prekonaných.
- **TENANT-FAILOPEN-SWEEP** (#730) — vzor
  `if (caller?.agency_id && row.agency_id !== caller.agency_id)` sa pri
  `agency_id = null` skratuje a bránu preskočí. Nie je teoretický:
  `api/invite/route.ts` profily bez agentúry reálne vyrába. Prepísaných
  **12 z 13 miest v 9 súboroch** na `sameAgency()` v **existujúcom**
  `src/lib/tenant-scope.ts`. 21 nových testov, všetky mutačne overené.
- **Brána odbehnutá na vetvách #447, #462, #490** proti aktuálnemu `main`
  (nie proti ich starej báze). Všetky tri: gate PASS, konflikt iba
  v `memory/session-summary.md`. #490 navyše zhasol práve ten test, ktorý
  bol naň napísaný — výnimka v allowliste po ňom prestáva platiť.

### Tri opravy vlastných chýb
1. **Triáž overila zlučiteľnosť stromov, nie či vetva kompiluje.** #370 som
   odporučil na merge; jeho vlastný kód mal tri parsing errors. Keby som na
   `refs/pr/370` pustil lint, vyšli by pred mergom, nie po ňom. Dopísané do
   dokumentu aj s príkazom pre zvyšné PR.
2. **Napísal som, že „safety je v RPC", bez toho, aby som sa do RPC pozrel.**
   Nebola tam. Zmerané na Postgres 16: stará `expire_grant_credits` vrátila
   `{"ok":true,"expired":100}` a vynulovala zostatok, ktorý bol grantom za
   aktuálny mesiac.
3. **Prvé meranie mergovateľnosti bolo nesprávne.** `git diff origin/main <head>`
   tvrdil, že osem PR zmaže 136–841 súborov. `git diff` porovnáva stromy, merge
   berie zmeny od spoločného predka. Skutočný merge: štyri čisté s nulou
   zmazaných, jediný kódový konflikt v #444.

### Čo sa stalo s #370
Founder ho zmergoval; merge bol rozpolený — stará a nová verzia štyroch súborov
zostali v strome vedľa seba bez konfliktných markerov. Tri neparsovali;
`credits-billing.ts` parsoval a padal až za behu (`ReferenceError: supabase is
not defined`) uprostred Stripe top-up webhooku, teda **po** pripísaní kreditov.
Opravil som to, ale iná session #370 medzitým celá revertla (#731). Revert bol
správnejší: moja oprava bola rekonštrukcia zámeru z dvoch prekrytých verzií,
revert vracia stav, ktorý raz preukázateľne fungoval. Vyňal som svoju opravu
a konflikt vyriešil v prospech `main`.

### Nález, ktorý prežíva revert #370
Ak sa #370 bude robiť znova, RPC `expire_grant_credits` **musí** odmietnuť
expiráciu, keď je v ledgeri grant za aktuálny period — inak retry po zlyhanej
expirácii zmaže práve udelený mesačný grant. Text migrácie s guardom aj štyri
odbehnuté scenáre sú v histórii vetvy `claude/epic-mendel-oal1wt`, commit
`6b049cf5`.

### Rozpracované / Pending
- **#490 → #447 → #462** čakajú na merge; brána na všetkých troch overená.
  #490 potrebuje úpravu allowlistu v sweep teste (v tomto PR).
- **#486 sa dá zavrieť** — pokryté sweepom, jeho vlastné testy prevzaté doslova.
- **Zavrieť ako prekonané:** #371, #444, #459, #439, #475.
- **`CHECKOUT-ENV-01`** — bez `STRIPE_PRICE_*_SEAT` v produkcii sa nedá zaplatiť.
  Founderov krok, skript pripravený od #622.
- **90 stashov na jednom disku bez zálohy** — dry-run výpis zo
  `stash-to-branches.ps1` stále neprišiel. Jediná položka, kde hrozí
  nenávratná strata.

### Kľúčové súbory zmenené
- `apps/crm/src/lib/tenant-scope.ts`: `sameAgency()` — fail-closed zhoda tenantov
- 9 route súborov v `apps/crm/src/app/api/`: brány prepísané na `sameAgency()`
- `apps/crm/tests/verification/tenant-failopen-sweep.verification.test.ts`:
  vzor mimo celého `src/app/api`, výnimka viazaná na existenciu migrácie
- `docs/reports/2026-09-28-pr-backlog-triage.md`: triáž + dva dodatky

### Ďalší krok
Founder merguje #490 → #447 → #462 v tomto poradí; potom zavrieť #486, #371,
#444, #459, #439, #475. Paralelne `CHECKOUT-ENV-01` — bez neho je tržba nula
bez ohľadu na zvyšok.

## Session 2026-09-28 (RLS-NULL-ESCAPES aplikované na PROD)

### Dokončené
- **`20260928070000_rls_null_escapes.sql` APLIKOVANÁ NA PROD** pod founder GO.
  Politík s `agency_id IS NULL` na 10 tabuľkách **14 → 0**, politík celkovo 19 → 15
  (štyri `properties_*_agency` zrušené, `properties_tenant` zostala sama).
  Dáta nedotknuté: `ai_action_audit` 226, `properties` 133, nepriradených riadkov 0.
- **Sonda z pohľadu prihláseného používateľa** (`set local role authenticated` +
  reálny `auth.uid()`, celé v `rollback`): nepriradený riadok nasadený service rolou
  je **neviditeľný (0/0/0)**, vlastný insert `agency_id = NULL` → **42501 ×3**,
  insert vlastnej agentúry → **OK**. Čítanie zúžené na tenanta: **64 z 226** audit
  riadkov, **132 z 133** nehnuteľností. Po `rollback` na PROD nezostalo nič
  (overené: 0 testovacích riadkov, 0 temp funkcií, počty 226/133).
- **História pod verziou súboru**: `20260928070000 :: rls_null_escapes`, 62 → 63 riadkov.
  Nezaznamenaných migrácií z AP-024 už len **64** — pôvodne som napísal 63, čo bolo odvodené, nie zmerané: `20260928070000` je nový súbor, ktorý v tých 65 nikdy nebol, takže odpočítať sa dá len `20260827214500`. Premerané nástrojom `reconcile-migration-history.mjs --mode diff`: 121 súborov, 63 riadkov histórie, **64 nezaznamenaných**, 6 duchov.
- **CI na `0cc7cc2` celé zelené** (7/7), vrátane prvého behu `null-escape-rls.test.ts`
  proti reálnemu Supabase stacku a prehratia migrácie na čistej PG 15.
- **Zachytené ticho namiesto červenej**: na heade `03945da` nebežal ani jeden
  `pull_request` workflow, pretože PR bol v konflikte (main sa posunul o #721, #723)
  a GitHub nevie postaviť merge ref. Bez toho merge by migrácia aj test ostali
  neotestované a tvrdil by som opak. Konflikt vyriešený zachovaním oboch strán
  (`170 0` a `155 0` v `--numstat`).

### Rozpracované / Pending
- **`bri_history` NIE JE uzavretá**: `"Enterprise BRI access"` a `"Locked BRI read-only"`
  sú pre rolu `public` bez tenant filtra — ktokoľvek s `account_tier='enterprise'`,
  resp. `tier_locked_at IS NOT NULL`, číta celú tabuľku. Samostatný nález.
- **`GO RLS-ANON-GUARD-TEST`** — statický ratchet proti novým `true`/`IS NULL` politikám.
- **27 tabuliek s RLS a nula politikami** — dnes bez následku (service role).
- **`authenticated` drží na `leads` aj TRUNCATE/REFERENCES/TRIGGER**.
- **`lead_scores_agency`** — nedobehnuté zrušenie, žiadna neskoršia migrácia ju netvorí.
- **404-PATH-01 po hydratácii NEOVERENÉ**; **Calendly webhook** (founder, 5 min);
  **pôvod 6 riadkov v `revolis_zaujemcovia`** (GDPR); cenník + Stripe KYB (founder).
- **PR #720 nie je zmergovaný** — merge je rozhodnutie foundera.

### Kľúčové súbory zmenené
- `docs/reports/2026-09-27-migration-history-reconcile.md`: vsuvka „VYRIEŠENÉ 2026-09-28"
  pri náleze 2 + odškrtnutý druhý ďalší krok.
- `memory/decisions.md`, `memory/session-summary.md`: prepend.

### Ďalší krok
`GO RLS-BRI-HISTORY` — zavrieť dve `public` politiky na `bri_history` bez tenant filtra.
## Session 2026-09-28 (TEST-SPLIT-01, SETUP-NODE-REORDER — a tri opravy vlastných tvrdení)

### Dokončené
- **CI-FASTPATH-01 zmergovaný** (#713, `ddf2ac46`) a **zmeraný trikrát v praxi**:
  411 / 415 / 306 s proti 536 s plnému behu. Päť krokov `skipped`,
  `Note the fastpath` success — teda dôkaz, že klasifikátor vrátil `false`
  na reálnom `pull_request` evente, nie len že beh bol kratší.
- **Wrap-up 2026-09-27 zmergovaný** (#718, `055a9cc3`), vrátane vyriešeného
  konfliktu s #717 tak, že **oba záznamy zostali** (`79 0`, nula zmazaných).
- **TEST-SPLIT-01 nasadený** (#723): `supabase start` ide na pozadie a prekrýva
  sa s prácou, ktorá databázu nepotrebuje. Logika v
  `scripts/ci/wait-for-supabase.sh` so **7 testami**, nie inline v YAML.
- **SETUP-NODE-REORDER** (#723, zmergované ako `dfa805db`): `setup-node` a
  `npm ci` presunuté PRED štart Supabase. Dve merania ukázali, že si s docker
  pullom idú po tom istom hrdle; tretie to potvrdilo tým, že presun kontenciu
  odstránil — `setup-node` **49 → 6 s**, štart Supabase **184 → 110 s**,
  čakanie **38 → 6 s**. **Čisté −63 s.**
  **Behy 4 a 5 to vyvrátili.** −37 s a potom −5 až +17 s (podľa voľby
  baseline). Štart Supabase kolísal **110 → 136 → 178 s** a prekryvné okno
  82–116 s ho nezakryje. Beh 5 mal navyše najpomalší štart a **najčistejší**
  `Lint` (36 s), čo je priamy protipríklad k môjmu vlastnému vysvetleniu
  „kontencia sa presunula na CPU kroky".
  **Preukázané:** `setup-node` 6/6/8 s a `Install` 17/14 s, tri behy
  v baseline — pôvodná kontencia bola reálna a presun ju odstránil.
  **Nepreukázané:** že štart na pozadí niečo ušetrí. Rozsah −63 až +17 s,
  rozptyl väčší než efekt. Otvorené pre foundera: vrátiť štart do popredia?

### Tri opravy vlastných tvrdení — všetky zmerané, žiadna zamlčaná
1. **`npm ci ~3,5 min` bolo nesprávne.** Po krokoch **18 s**; `cache: npm` už
   dlho v workflowe bolo. Odporúčanie na tom postavené **zrušené**.
2. **„Rozptyl jobu je pod 1 %" bolo nesprávne.** Platilo pre dva behy hodinu od
   seba (411/415 s); tretí o deväť hodín neskôr dal **306 s**, teda **26 %**.
   Príčina (PREDPOKLAD): výkon runnera — zrýchlili sa všetky CPU-viazané kroky
   v podobnom pomere, kým sieťovo viazaný štart Supabase sa nepohol. Dôsledok:
   merací plán „jeden beh pred, jeden po" som musel zahodiť.
3. **„Vercel stavia plný preview pre docs diff" bolo nesprávne.** `ignoreCommand`
   je korektný a testovaný; prvý build je jeho **fail-safe** pri neznámom
   `VERCEL_GIT_PREVIOUS_SHA`. Overené skôr, než by podľa toho niekto siahol na
   `vercel.json`.

### Kontencia — zmeraná, nie tušená
| krok | beh 1 | beh 2 | **beh 3** | baseline |
|---|---|---|---|---|
| **setup-node** | 37 | 49 | **6** | 6 / 8 / 7 |
| Install | 15 | 22 | **16** | 18 / 17 / 10 |
| **štart Supabase** | 137 | 184 | **110** | 108 / 113 / 108 |
| Lint | 30 | 37 | 58 | 35 / 33 / 23 |
| Typecheck | 24 | 25 | 34 | 28 / 28 / 16 |

```
beh 1: štart 137s | čakalo sa 19s | čisté -72s
beh 2: štart 184s | čakalo sa 38s | čisté -19s
beh 3: štart 110s | čakalo sa  6s | čisté -63s   <- po presune
```

Po behoch 1 a 2 bol rozptyl **väčší než polovica zisku**, takže „−84 s" by bolo
tvrdenie bez opory. Preto SETUP-NODE-REORDER — a tretí beh diagnózu potvrdil
tým, že príčinu odstránil.

**Kontencia však nezmizla, len sa presunula.** `Lint` a `Typecheck` sú teraz
+29 s nad baseline, lebo ony bežia súbežne s pullom. Sú CPU-viazané, takže
platia menej než sieťovo viazaný npm cache restore. Čisté −63 s je **po**
odpočítaní tých +29 s aj +12 s môjho nového testu; hrubé číslo −104 s
neuvádzam ako výsledok. Zvyšok do stropu 84 s poradie krokov neodstráni —
pull musí s niečím koexistovať.

### Merací princíp, ktorý z toho ostáva
`wait-for-supabase.sh` vypisuje `prekrytych` z **jedného** behu. Podiel v rámci
toho istého behu runner-variance nekriví — na rozdiel od porovnávania celkových
časov medzi behmi, čo je pri ±26 % nepoužiteľné.

### Rozpracované / Pending
- *(#723 zmergované ako `dfa805db` — pozri vyššie, nie je pending.)*
- Dva dokumenty Sol 5.6 (Prompt Stack Compiler / Build Protocol) — nie sú v repe
  a ich presný text už nemám. Buď ich prilepiť znova, alebo napísať
  Revolis-native v0.1 z nameraných čísel (odporúčam druhé).
- Calendly webhook; provenance 6 riadkov v `revolis_zaujemcovia` (GDPR);
  Direction B z AP-023; inventúra funkcií a stĺpcov — všetko nezmerané.

### Kľúčové súbory zmenené
- `.github/workflows/saas-grade-pipeline.yml`: fastpath, štart na pozadí, poradie
- `scripts/ci/wait-for-supabase.sh` + `__tests__/`: čakanie a meranie, 7 testov
- `scripts/ci/classify-diff.sh` + `__tests__/`: fastpath, 19 testov
- `scripts/ci/prepush-gate.sh`: lokálna brána, teraz 7 kontrol
- `apps/crm/scripts/typecheck-baseline.mjs`: počíta zdroj, nie `.next/`
- `memory/decisions.md`: AP-028, AP-029

### Nahlásené, neopravené
- `Test` (vitest) zostáva najväčšou položkou behu.
- `Upload artifact` (18 s, `.next`, 7 dní) — žiadny workflow ho nesťahuje.
- #710 pridalo záznamy na koniec `decisions.md`, hoci log je newest-first.
- Vetva `claude/loving-thompson-0s22ut` je **zdieľaná** — dnes do nej trikrát
  pushol niekto mimo tejto session. Nikdy force-push.

### Ďalší krok
CI je hotová v rozsahu, ktorý dávali dáta: fastpath −123 s na docs PR,
štart na pozadí bez preukázaného zisku (−63 až +17 s naprieč 3 behmi), lokálna brána proti 27 % červených.
Ďalší najväčší cieľ je `Test` (vitest), ale ten sa nedá skrátiť bez zásahu do
pokrytia — to potrebuje vlastnú bránu a vlastné GO, nie prívesok.

## Session 2026-09-27 (AGENTIC-SYSTEM repo + INBOUND-DRAFT-01)

### Dokončené
- **AGENTIC-SYSTEM** (samostatný private repo `onlinovosk-bit/AGENTIC-SYSTEM`): Blueprint v1.0,
  Model Routing Policy v1.0.1, decision matrix, `config/model-routing.yaml` + CI test súladu
  (PR #1 zmergovaná). Nič z toho nežije v Revolis.
- **INBOUND-DRAFT-01** (GO A): AI návrh odpovede pre reálne leady —
  `apps/crm/src/lib/inbound/reply-draft.ts`, napojené v `api/acquire/email` a `api/leads/inbound`.
- **AP-023 smer B triáž** (GO 2): 15 chýbajúcich tabuliek overených v PROD, volajúci
  dotrasovaní (živé / za flagom / mŕtve). Rozhodovacia tabuľka v `memory/decisions.md` (COACH-HONEST).
- **COACH-HONEST**: `api/coaching/insight` + `components/coaching/BrokerCoach.tsx` — žiadne
  vymyslené čísla na dashboarde.

### Rozpracované / Pending
- Founder odpovede k smeru B: starter pack, Calendly webhook, hodnoty `*_ENABLED` flagov.
- `INBOUND_WEBHOOK_SECRET` nie je v project env na Vercel → `/api/webhooks/inbound-lead` vracia 503.
  Nevolá ho nikto; rozhodnúť, či webhook zrušiť.
- Po merge overiť na PROD: nový lead z portálu → v časovej osi „AI návrh odpovede" →
  „Schváliť a odoslať" (log `INBOUND_REPLY_DRAFT`). PostgREST filter approve-draft proti živej DB
  stále neoverený.

### Kľúčové súbory zmenené
- `apps/crm/src/app/api/coaching/insight/route.ts`: bez štatistík žiadny panel, bez zdroja žiadne číslo
- `apps/crm/src/components/coaching/BrokerCoach.tsx`: skryje hodnoty bez zdroja, bez „V regióne Prešov"
- `apps/crm/src/lib/inbound/reply-draft.ts`: nový zdieľaný draft helper + `after()` scheduler + kill switch
- `apps/crm/src/lib/inbound/auto-reply.ts`: `timeoutMs` voľba, `fallback` príznak
- `apps/crm/src/lib/inbound/process-lead.ts`: krok 5 cez helper (správanie bez zmeny)
- `apps/crm/src/app/api/acquire/email/route.ts`, `apps/crm/src/app/api/leads/inbound/route.ts`: napojenie
- `apps/crm/src/lib/agents/agent-specs.ts`: REVOLIS-INBOUND-AUTOREPLY 1.1.0

### Ďalší krok
Po merge: overiť prvý reálny návrh na PROD a že maklér ho vie odoslať.
## Session 2026-09-28 (RLS-NULL-ESCAPES — pripravené, NA PROD NEAPLIKOVANÉ)

### Dokončené
- **`20260928070000_rls_null_escapes.sql`** — `agency_id IS NULL OR …` odstránené
  z tenant politík 10 tabuliek. **Na produkcii zatiaľ NEBEŽALO** (sľúbil som
  predložiť migráciu pred aplikovaním; čaká na samostatné GO).
- **Dôkaz pred/po na lokálnej PG 16** s vernou schémou (`profile_agencies_for_auth()`
  doslovne z PROD, dvaja tenanti, `auth.uid()`): PRED **10/10** A vloží nepriradený
  riadok a B z iného tenanta ho vidí; PO **10/10** insert → 42501 a viditeľnosť → 0.
  Nedotknuté: A vloží riadok svojej agentúry 10/10 OK, A ho číta 10/10, B ho nečíta 10/10.
  Idempotentné + guard overený na DB, kde dve tabuľky chýbajú.
- **Priznaná chyba v prvom harnesse**: chýbal `grant select on profiles to
  authenticated`, takže dve tabuľky vyzerali bezpečne už PRED zmenou. Po doplnení
  (ako na PROD) je PRED 10/10 zneužiteľných.
- **Dvaja zapisovatelia opravení** (`alert-dispatch.ts`, `bri-engine.ts`) — `agency_id`
  nedodávali vôbec a prechádzali len vďaka disjunkcii; bez tejto opravy by zmena
  tichý cross-tenant zápis premenila na tiché zlyhanie.
- **Nález navyše**: `bri_history.profile_id` je `NOT NULL` bez defaultu a kód ho
  nedodával → ten insert **vždy padal na 23502**, ticho (chyba sa zahadzovala).
  Preto má tabuľka 0 riadkov. Doplnené, chyba sa teraz loguje.
- **Test** `apps/crm/tests/rls/null-escape-rls.test.ts` — pripína obe vlastnosti
  (nevyrobíš nepriradený riadok; nevidíš ten, čo už existuje). Lokálne nespustený,
  Docker tu nie je — prvý beh bude v CI.

### Rozpracované / Pending
- **GO na aplikovanie `20260928070000` na PROD** — migrácia je pripravená a dokázaná
  lokálne, na produkcii nebežala.
- **`bri_history` NIE JE uzavretá**: `"Enterprise BRI access"` a `"Locked BRI read-only"`
  sú pre rolu `public` bez akéhokoľvek tenant filtra. Nie je to `IS NULL` únik, takže
  mimo tejto brány — ale netvrdím, že tabuľka je čistá.
- **`GO RLS-ANON-GUARD-TEST`** — statický ratchet proti novým `true`/`IS NULL` politikám.
- **27 tabuliek s RLS a nula politikami** — dnes bez následku (service role), chybou
  sa to stane pri prvom dotaze s tokenom používateľa.
- **`authenticated` drží na `leads` aj TRUNCATE/REFERENCES/TRIGGER** — viac, než migrácia dáva.
- **404-PATH-01 po hydratácii NEOVERENÉ**; **Calendly webhook** (founder, 5 min);
  **pôvod 6 riadkov v `revolis_zaujemcovia`** (GDPR); cenník + Stripe KYB (founder).

### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20260928070000_rls_null_escapes.sql`: nová migrácia.
- `apps/crm/src/lib/l99/alert-dispatch.ts`: tenant na `priority_alerts` + log chyby.
- `apps/crm/src/lib/l99/bri-engine.ts`: `agency_id` + `profile_id` na `bri_history` + log chyby.
- `apps/crm/tests/rls/null-escape-rls.test.ts`: nový regresný test.
- `memory/decisions.md`, `memory/session-summary.md`: prepend.

### Ďalší krok
GO na aplikovanie `20260928070000` na PROD (merania pred/po zopakujem na produkcii).

## Session 2026-09-28 (RLS-LEADS-REVOKE)

### Dokončené
- **RLS-LEADS-REVOKE aplikované na PROD** pod founder GO. Príkazy z existujúceho
  `20260827214500_leads_revoke_anon_table_privileges.sql` (ležal v repe od 27. augusta,
  na produkciu nikdy nedobehol). `anon` na `public.leads`: **7 oprávnení → 0**.
  `authenticated` a `service_role` bez zmeny, 511 riadkov a 0 s `agency_id IS NULL`
  nedotknutých, `leads_tenant` nedotknutá. Kontrola 22 tvrdení tej migrácie: 0 nezhôd.
- **Overené z pohľadu `anon`, nie len z katalógu**: `set local role anon` → `SELECT`
  aj `INSERT` vracajú `42501 permission denied`. Pred zmenou `SELECT` vracal prázdny
  úspech — odstránenie práve tohto bolo v komentári migrácie uvedené ako jej dôvod.
- **Bezpečnosť preukázaná, nie odhadnutá**: `leads` má jedinú politiku `leads_tenant`
  pre `authenticated`, takže na `anon` sa nevzťahovala žiadna → bol už odmietnutý RLS.
  Dotrasované aj na volajúcich: všetky verejné cesty zapisujúce leady idú cez service role.
- **História opravená pod verziou SÚBORU**, nie novo razenou (ekvivalent
  `supabase migration repair`). `apply_migration` cez MCP si razí vlastnú pečiatku —
  a to je mechanizmus driftu z AP-024; opravovať drift spôsobom, ktorý vyrobí ďalšieho
  ducha, by bolo absurdné. História 61 → 62, nezaznamenaných migrácií 65 → 64.
- **PR #720 (AP-024)** zelené na `0f8458e`, mergeable; do PR stiahnutý main (#713, #715,
  #717, #719). Prvý base merge mal konflikt v memory súboroch (obe strany prependovali) —
  vyriešený zachovaním oboch strán, overené `--numstat` aj počtami riadkov.

### Rozpracované / Pending
- **`GO RLS-NULL-ESCAPES`** — 10 tabuliek s `IS NULL` únikom na `INSERT`/`ALL` pre
  `authenticated`. Každú premerať zvlášť pred zmenou; dnes 0 riadkov s `NULL`.
- **`GO RLS-ANON-GUARD-TEST`** — statický ratchet proti novým `true`/`IS NULL` politikám
  pre `public`/`anon`. Nie je to duplikát `schema-governance-guard.mjs` (ten kontroluje
  mená tabuliek).
- **Otvorené, nie potichu opravené**: `authenticated` drží na `leads` aj `TRUNCATE`,
  `REFERENCES`, `TRIGGER` — viac, než migrácia dáva. Migrácia to nerevokuje, tak som
  to nerevokoval ani ja.
- **106 zo 111 tabuliek** stále dáva `anon` plné DML; RLS je na nich jediná brána.
- **27 tabuliek s RLS a nula politikami** — dnes bez následku (všetci volajúci idú cez
  service role), chybou sa to stane pri prvom dotaze s tokenom používateľa.
- **404-PATH-01 po hydratácii NEOVERENÉ** — sieťová politika odmieta `app.revolis.ai:443`.
- **Calendly webhook** — founder check, 5 min.
- **Pôvod 6 riadkov v `revolis_zaujemcovia`** — GDPR.
- Cenník + Stripe KYB — founder.

### Kľúčové súbory zmenené
- `docs/reports/2026-09-27-migration-history-reconcile.md`: datovaná vsuvka „VYRIEŠENÉ
  2026-09-28" pri náleze 1 + odškrtnutý prvý ďalší krok. Meranie ponechané ako bolo.
- `memory/decisions.md`, `memory/session-summary.md`: prepend.

### Ďalší krok
`GO RLS-NULL-ESCAPES` — 10 tabuliek, kde ktokoľvek s účtom môže vyrobiť nepriradený
riadok viditeľný všetkým nájomníkom.

## Session 2026-09-27 (MATCHING-ZERO)
### Dokončené
- Matching číta cez klienta volajúceho, prázdne čítanie nemaže zhody:
  `apps/crm/src/lib/matching-store.ts`, `matching-hooks.ts`, routy leads/properties; 6 nových testov.
### Rozpracované / Pending
- Founder rozhodnutie: ako dostať dopyt do 439 importovaných kontaktov (matching bez neho nič nenájde).
- Denný matching cron (`ai/matching-engine`) — vlastný návrh.
- Stripe VERIFY; B.1 znova proti `app.revolis.ai`.
### Kľúčové súbory zmenené
- `apps/crm/src/lib/matching-store.ts`: čítania so `scoped`, guard proti zmazaniu pri prázdnom čítaní
- `apps/crm/src/lib/matching-hooks.ts`: `scoped` parameter až po recalculate aj aktivitu
### Ďalší krok
Founder: po merge spustiť raz „Prepočítať matching" a rozhodnúť o dopyte importovaných kontaktov.

## Session 2026-09-27 (CONCIERGE-SECRET-FAIL-CLOSED nasadené)

### Dokončené
- **#716 `9c72fa1a`** — `conciergeSecretOk` je fail-closed. Bez
  `CONCIERGE_SHARED_SECRET` vracia `false`, nie `true`. Päť testov podľa vzoru
  `cron-auth.test.ts`, opravený zastaraný komentár v `proxy.ts`.
- **Zápis vyššie v tejto session („Ďalší krok: až keď je secret vo Vercele")
  bol prekonaný a je to KOREKCIA môjho tvrdenia.** Dôkaz, na ktorom stálo,
  pokrýval len `callback` (0 leadov) — `properties` ani `freebusy` lead
  nevytvárajú. Po domeraní `usage_metrics_daily` (0 riadkov pre `concierge%`
  proti kontrolnej celej tabuľke: 54 riadkov, 6 metrík, zápis dnes) je jasné,
  že tie routy neboli v produkcii nikdy zavolané, takže nasadenie pred
  premennou nemá čo rozbiť.
- **Typecheck ratchet: 64 proti 69 na maine.** Prvá verzia testov ich pridala
  tri; typovaný helper `env()` ich odstránil a ešte dve staršie zmazal.

### Rozpracované / Pending
- **HUMAN: `CONCIERGE_SHARED_SECRET`** — founder generuje a vkladá; hodnota
  nesmie prejsť konverzáciou. Vercel → Voiceflow (`x-concierge-secret`) →
  redeploy. Do tej chvíle tri concierge routy vracajú 401 **zámerne**.
- **HUMAN: Google OAuth consent (B08)** — publikovať app (Testing režim zabíja
  refresh token po 7 dňoch), potom `CONCIERGE_GOOGLE_PROFILE_ID` + redeploy.
- **HUMAN: `scripts/ops/stripe-verify-prices.sh`** — späť len `n/9 resolved`.
- Diera W1: lead bez telefónu, ktorého jediná adresa je adresa kancelárie.

### Kľúčové súbory zmenené
- `apps/crm/src/lib/concierge/agency.ts`: fail-open → fail-closed.
- `apps/crm/src/lib/concierge/__tests__/concierge.test.ts`: 5 testov + `env()`.
- `apps/crm/src/proxy.ts`: komentár — secret je required, nie optional.

### Ďalší krok
Po founderovom nastavení secretu overiť cez `filter_project_envs`, že premenná
je v produkcii, a až potom hlásiť Concierge ako zapojiteľný.

---

## Session 2026-09-27 (BASELINE-BENCHMARK-01, CI-FASTPATH-01, TEST-SPLIT-01 zmerané)

### Dokončené
- **BASELINE-BENCHMARK-01** (#709) — zmeraný menovateľ, ktorý chýbal na to, aby
  bolo tvrdenie Compilera o zrýchlení vôbec overiteľné:
  `docs/reports/2026-09-26-baseline-benchmark.md` + 5 zmrazených dátových sád
  v `docs/reports/assets/2026-09-26-baseline-benchmark/` + merací skript
  `scripts/ops/measure-prompt-stack.mjs`. Beh agentného tasku median **88 s
  (3,5 % PR cyklu)**, CI **549 s (22 %)**, PR created→merged **42 min (n=40)**.
  Zvyšných ~74 % je čakanie. Compiler optimalizuje tie 3,5 %.
- **CI-FASTPATH-01** (#713) — diff výhradne v `docs/`/`memory/`/`.ai/` preskočí
  Build, artifact a Playwright: **155 s z 586 s (−26 %)** na 9 z 40 PR (22,5 %).
  `scripts/ci/classify-diff.sh` + 19 testov, fail-safe na plný beh.
  `Test` sa nepreskakuje nikdy — vitest číta 30+ ciest v `docs/`.
- **Lokálna brána** `scripts/ci/prepush-gate.sh` — 43 s proti zmeraným **27 %
  červených behov** (8 z 30). Vypisuje povinné NEOVERENÉ.
- **ONBOARDING-ANON-01** (#709) — anon `FOR ALL` policy na `onboarding_sessions`
  dropnutá, aplikované na PROD, merané `anon` 5 → 0.
- Overený fastpath **proti reálnemu merge refu** (`git fetch --depth=2 origin
  refs/pull/713/merge`): `HEAD^1`/`HEAD^2` dá presný diff PR →
  `app_touched=true`, `reason=mimo docs/memory: .github/...`. Teda správna
  vetva, nie fail-safe.

### Opravené vlastné chyby (obe zmerané, nie zamlčané)
- **AP-027 tvrdil `npm ci ~3,5 min ← najväčšia položka`. Nesprávne.** Po krokoch
  je to **18 s** (so setup-node 26 s = 4 %); `cache: npm` v workflowe už dlho je.
  Odporúčanie „cache npm ci → −38 % CI" **zrušené**. Report opravený v §2.1.1,
  pôvodné tvrdenie v ňom citované ako nesprávne, nie vymazané. Tá istá chyba,
  akú AP-027 vyčítal Compileru, o úroveň vyššie.
- **`typecheck-baseline.mjs` počítal `.next/types/**`** → lokálne 66 vs baseline
  54, padalo na artefaktoch po #708. A v mojej oprave **druhá chyba**: regex
  `/^([^\s(][^(]*)\(/` sa zastaví na prvej zátvorke, takže route groups
  (`src/app/(dashboard)/...`) nezmatchoval vôbec a chyby v celom segmente by
  z počtu zmizli. Zachytené tým, že súčet nesedel (54 + 8 ≠ 66). Opravené na
  `/^(\S.*?)\(/` a zafixované fixture testom, ktorý proti starému regexu padá.

### Rozpracované / Pending
- **#713** čaká na dobehnutie `Lint, test, build` a merge (GO daný).
- **TEST-SPLIT-01** (GO daný) — zmerané, ale **mechanizmus sa musel zmeniť**:
  rozdelenie testov podľa grepu je **nespoľahlivé** —
  `tests/rls/rls-tenant-isolation.test.ts` používa `createServiceClient()`
  a nezmatchuje ho žiadny vzor (`createClient(`, `TEST_SUPABASE`, `SERVICE_ROLE`…).
  Namiesto toho: `supabase start` na **pozadí**, prekrytý s npm ci + lint +
  typecheck. Strop **min(84,115) = 84 s ≈ 14 %** na každom behu, bez oslabenia
  brán. Mechanika overená (prekryv 7 s vs 11 s, zlyhanie → exit 1, zaseknutie →
  exit 124 + log). Implementácia po merge #713, na čistej vetve.
- Calendly webhook — 5-minútová kontrola foundera; `demo_bookings` v PROD neexistuje.
- Provenance 6 riadkov v `revolis_zaujemcovia` — GDPR, rozhodnutie foundera.
- Direction B z AP-023 (14 tabuliek, ktoré app volá a v PROD nie sú) + inventúra
  funkcií a stĺpcov — nezmerané.
- Dve dokumenty Sol 5.6 (Prompt Stack Compiler / Build Protocol) — nie sú v repe
  a ich presný text už nemám; buď ich prilepiť znova, alebo napísať
  Revolis-native v0.1 z nameraných čísel (odporúčam druhé).

### Kľúčové súbory zmenené
- `docs/reports/2026-09-26-baseline-benchmark.md`: baseline + §2.1.1 oprava
- `docs/reports/assets/2026-09-26-baseline-benchmark/`: 5 zmrazených sád
- `scripts/ops/measure-prompt-stack.mjs`: mechanické meranie stacku (nie agentom)
- `scripts/ci/classify-diff.sh` + `__tests__/classify-diff.test.sh`: fastpath, 19 testov
- `scripts/ci/prepush-gate.sh`: lokálna brána, 43 s
- `apps/crm/scripts/typecheck-baseline.mjs`: počíta zdroj, nie `.next/`
- `.github/workflows/saas-grade-pipeline.yml`: fetch-depth 2, classify step, 5 gated krokov
- `apps/crm/supabase/migrations/20260926090000_onboarding_sessions_anon_lockdown.sql`

### Nálezy nahlásené, nie opravené
- `Test` 183 s + `Supabase start` 115 s = **51 % behu** — najväčší zostávajúci cieľ.
- `Upload artifact` (`.next`, 18 s, 7 dní retencie) — **žiadny workflow ho nesťahuje**.
- `find-dead-exports.mjs` v `code-contract-guard.yml` je dormantný krok čakajúci
  na PR #358, ktoré nikdy neprišlo.
- #710 pridalo svoje dva záznamy na **koniec** `decisions.md` (r. 3265), hoci log
  je inak newest-first. Nechané tak — cudzie záznamy nepresúvam.
- Vetva `claude/loving-thompson-0s22ut` je **zdieľaná** (dnes do nej dvakrát
  pushol niekto mimo tejto session). Nikdy do nej force-push.

### Ďalší krok
Domerať #713 a zmergovať, potom TEST-SPLIT-01 na čistej vetve — a keďže wrap-up
je `memory/`-only diff, bude to **prvý reálny beh rýchlej vetvy fastpathu**:
zmerať skutočnú úsporu z krokov jobu a zapísať ju, nie strop.

## Session 2026-09-27 (ACTIVITY-CLIENT-01)
### Dokončené
- Serverové `createActivity` volania dostali klienta: `api/scheduled-events/*`, `api/properties/[id]`,
  `lib/billing-store.ts` (Stripe webhook), `lib/outreach-store.ts`; guard test v `tests/verification/`.
### Rozpracované / Pending
- PROD runbook B/C: foundrov test (B.1 200/draftCreated, B.2 OK) sa **nedostal do PROD DB ani do
  PROD logov**, takže neoverené. Čaká na URL a leadId z odpovede.
- Stripe VERIFY (CHECKOUT-ENV-01 krok A) — founder.
- Dlh: 5 lib súborov s unscoped `createActivity` (zoznam v teste).
### Kľúčové súbory zmenené
- `apps/crm/src/app/api/scheduled-events/{route.ts,[id]/route.ts}`: scoped klient, aktivita nefatálna
- `apps/crm/src/lib/billing-store.ts`: service-role klient pre billing aktivity
- `apps/crm/tests/verification/server-activity-client.verification.test.ts`: nový guard
### Ďalší krok
Founder: Stripe VERIFY výstup; B.1 znova proti `app.revolis.ai` s celou odpoveďou.

## Session 2026-09-27 (Concierge fail-open, B08 stav overený)

### Dokončené
- **Overený skutočný stav B08 namiesto opakovania návodu.** Consent neprebehol
  (`profile_google_calendar` = 0 riadkov), takže `CONCIERGE_GOOGLE_PROFILE_ID`
  nie je z čoho odvodiť. Produkcia pritom **na B08 kóde beží** — `main` `f90e6032`
  (#708), posledný production deploy `READY`, `calendar-auth.ts` aj scope
  `calendar.events.freebusy` sú na maine. Blokátor je ľudský: OAuth app v režime
  Testing vráti `403 access_denied` a v tom režime Google zabíja refresh token
  po 7 dňoch.
- **Nájdené: Concierge endpointy sú v produkcii bez autentifikácie.**
  `conciergeSecretOk` je fail-open (`if (!expected) return true`) a vo Vercel
  produkcii nie je žiadna `CONCIERGE_*` premenná. Tri routy sú v `proxy.ts`
  mimo session brány. Repo pritom rovnakú triedu chyby **už raz opravilo** —
  `isAuthorizedCronBearer` je fail-closed a má na to test. Detail v `decisions.md`.
- **Odmeraný dopad:** 0 leadov so `source = 'website-concierge'` za celú dobu,
  widget podľa reportu z 2026-09-17 nikdy nebol zapojený. Expozícia reálna,
  nevyužitá — a preto je teraz najlacnejší moment ju zavrieť.

### Rozpracované / Pending
- **HUMAN: `CONCIERGE_SHARED_SECRET`.** Founder ho generuje a vkladá sám —
  hodnota by inak prešla konverzáciou. Poradie: Vercel → Voiceflow → redeploy.
- **HUMAN: Google OAuth consent** — publikovať app, potom pripojiť účet
  a nastaviť `CONCIERGE_GOOGLE_PROFILE_ID`.
- **KOREKCIA v poradí krokov:** nastavenie env premennej JE tá zmena správania,
  nie následná zmena kódu. Pôvodné tvrdenie Clauda bolo opačné a nesprávne.

### Kľúčové súbory zmenené
- `memory/decisions.md`, `memory/session-summary.md`: tieto zistenia. Kód nezmenený.

### Ďalší krok
`GO CONCIERGE-SECRET-FAIL-CLOSED` — až keď je secret vo Vercele aj vo Voiceflow.

---
## Session 2026-09-27 (MIGRATION-HISTORY-RECONCILE)

### Dokončené
- **AP-024 / MIGRATION-HISTORY-RECONCILE** — história migrácií PROD zmierená
  s repozitárom **per objekt**, nie per tabuľka. 120 migrácií v repe, 61 riadkov
  v histórii, 65 nezaznamenaných. **784 tvrdení** o objektoch zmeraných na PROD
  (politika, stĺpec, index, trigger, funkcia, constraint, oprávnenie).
  Výsledok: **46 zo 65 nezaznamenaných migrácií nechýba po nich nič**; 19 áno,
  s 120 nálezmi — 33 chýba správne, **10 je odstránenie, ktoré PROD nedostal**,
  77 je objekt, ktorý PROD nemá. Report:
  `docs/reports/2026-09-27-migration-history-reconcile.md`.
- **Šesť „duchov" vysvetlených.** Spárované podľa názvu, nie verzie: 4 sú ten istý
  súbor pod inou verziou (migrácia cez Supabase MCP si razí vlastnú pečiatku — to je
  mechanizmus driftu), 2 sú necommitnutá oprava `scheduled_events`, ktorej koncový
  stav sa však presne zhoduje s `20260527143000_event_scheduler_phase1.sql`.
- **Nástroj, nie jednorazové tvrdenie** — `scripts/ops/reconcile-migration-history.mjs`
  (`--mode diff` a `--mode sql`). Meranie sa dá zopakovať kýmkoľvek.
- **Kontrola baseline súboru**: 63 tvrdení z `20260925210000_baseline_prod_only_tables.sql`,
  **0 nezhôd** — baseline je verný. Overené aj to, že `"Allow anon access"` sa
  vo baseline a v lockdowne zhoduje vrátane veľkosti písmen, takže na čistej DB je
  koncový stav správny.
- **Opravená moja vlastná chyba v metóde** — extraktor prevádzal názvy politík na
  malé písmená (správne pre necitovaný, nesprávne pre citovaný identifikátor).
  Vyrobilo 7 falošných nálezov; po oprave 0. Popísané v reporte, nie zamlčané.

### Bezpečnostné nálezy — zmerané, NIČ nemenené (každý má vlastnú bránu)
- **`anon` má na `public.leads` všetkých 7 oprávnení** (511 riadkov). Neuniká nič
  (jedna politika `leads_tenant` pre `authenticated`), ale `20260827214500` nedobehol.
  107 zo 111 tabuliek dáva `anon` plné DML → RLS je všade jediná brána.
- **26 politík s `IS NULL` únikom v 16 tabuľkách.** 11 mŕtvych (vedú cez
  `leads.agency_id`, ktorý je `NOT NULL`). **10 tabuliek dosiahnuteľných**:
  vlastný nullable `agency_id` + únik na `INSERT`/`ALL` pre `authenticated`
  (`ai_action_audit`, `ai_actions`, `bri_history`, `client_dna`, `deal_moments`,
  `deal_risk`, `lead_events`, `lead_scores`, `priority_alerts`, `properties`).
  Riadkov s `NULL` dnes: 0. Zápisová sonda **nespúšťaná** — brána bola read-only.
- **27 tabuliek: RLS zapnutá, nula politík** (`credit_ledger`, `decisions`,
  `exclusivity_outcomes`, `ai_sourced_deals`). **Dnes to nie je chyba** — dotrasované,
  všetci volajúci idú cez `createServiceRoleClient()`.
- **`lead_scores_agency`** — nedobehnuté zrušenie, žiadna neskoršia migrácia ju netvorí.

### Rozpracované / Pending
- **`GO RLS-LEADS-REVOKE`** — dobehnúť `20260827214500` na PROD. Najvyššia hodnota
  na najmenšej ploche: jeden `REVOKE`, bez zmeny chovania aplikácie.
- **`GO RLS-NULL-ESCAPES`** — 10 tabuliek, každú premerať zvlášť pred zmenou.
- **`GO RLS-ANON-GUARD-TEST`** — statický ratchet v CI proti novým `true`/`IS NULL`
  politikám pre `public`/`anon`, s povolenkou pre historické súbory.
- **404-PATH-01 po hydratácii NEOVERENÉ** — sieťová politika odmieta `app.revolis.ai:443`.
- **Calendly webhook** — founder check, 5 min.
- **Pôvod 6 riadkov v `revolis_zaujemcovia`** — GDPR.
- **Smer B z AP-023** — 14 tabuliek, ktoré kód volá a v PROD nie sú (tento report
  ich potvrdil vrátane ich indexov, politík a oprávnení).
- Cenník + Stripe KYB — founder.

### Kľúčové súbory zmenené
- `docs/reports/2026-09-27-migration-history-reconcile.md`: nový — AP-024, meranie per objekt.
- `scripts/ops/reconcile-migration-history.mjs`: nový — zopakovateľné zmierenie histórie.
- `docs/reports/2026-09-25-schema-drift-inventory.md`: odkaz na nadväzujúci AP-024.
- `memory/decisions.md`, `memory/session-summary.md`: prepend.

### Ďalší krok
`GO RLS-LEADS-REVOKE` — odobrať `anon` oprávnenia na `public.leads`.

## Session 2026-09-26 (ONBOARDING-ANON-01)

### Dokončené
- **ONBOARDING-ANON-01**: `20260926090000_onboarding_sessions_anon_lockdown.sql`.
  Dropnutá policy `"Allow anon access"` (`FOR ALL TO anon USING(true) WITH CHECK(true)`).
  **Aplikované na PROD** pod founder GO: `anon` 5 → 0 riadkov, service role stále 5,
  policies 0, RLS zapnutá. Overené lokálne na oboch tvaroch DB + idempotencia.

### Rozpracované / Pending
- **404-PATH-01 po hydratácii NEOVERENÉ** — sieťová politika prostredia odmieta
  `app.revolis.ai:443` pre headless browser (403 na CONNECT). Server HTML a deploy
  overené; post-hydratačný stav nie. Buď povoliť tú doménu, alebo klik foundera.
- **Calendly webhook** — founder check, 5 min.
- **Pôvod 6 riadkov v `revolis_zaujemcovia`** — GDPR.
- **Smer B z AP-023** — 14 tabuliek, ktoré kód volá a v PROD nie sú.
- **Inventúra funkcií a stĺpcov** — 3. a 4. rozmer driftu, oba nezmerané.
- **UGKK-QUERY** — nedokončené.

### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20260926090000_onboarding_sessions_anon_lockdown.sql`: nový

### Ďalší krok
Calendly webhook (founder) alebo inventúra stĺpcov naprieč schémou.

---

## Session 2026-09-25 (RLS vlna dokončená, CI attribution, PR-6, BSM retired)
### Dokončené
- **RLS-OUTREACH-LOGS** — `apps/crm/supabase/migrations/20260925230000_outreach_logs_tenant_parity.sql`.
  Nález nie je nová diera, ale drift: `20260616124500_rls_wave_a_leak_closure.sql` túto
  policy definuje od júna, v histórii PROD nie je a jej efekt tiež nie. Merané ako `anon`
  na zasadenom nepriraditeľnom riadku: PRED SELECT 1/1, INSERT ALLOWED, **DELETE ALLOWED**
  (dal sa mazať outreach audit log); PO 0/1, 42501, 0 riadkov. Aplikované na PROD.
- **RLS-LATENT-3** (#702, merged) — `20260925140000_rls_latent_anon_writes.sql`:
  `lead_property_events`, `leads_demo`, `bsm_reforma_leads`.
- **CI attribution** — `scripts/ci/supabase-start.sh` už neobviňuje registry zo zlyhaní,
  ktoré registry nespôsobil. 9/9 testov v `scripts/ci/__tests__/supabase-start.test.sh`.
- **PR-6** — `apps/crm/src/app/api/leads/[id]/contact-attempt/route.ts` (nový, 12 testov)
  + napojenie tlačidiel Zavolať/Email v lead detaile. Enterprise bránu som **nepoužil**,
  nie obišiel: nová negated routa, lebo C1 nesmie byť vlastnosť cenníka.
- **BSM funnel retired** — zmazaná `(public)/bsm-reforma/page.tsx` a `api/bsm-reforma/lead`.
- **HOURLY-TRIGGER-UNTRACK** — `memory/hourly-summary.ps1` píše do gitignorovaného
  `memory/hourly-trigger.local.md`, cesta z `$PSScriptRoot`.
### Rozpracované / Pending
- **`properties` má rovnaké `agency_id IS NULL` escapy** pre `authenticated`
  (`properties_select_agency`, `_update_agency`, `_delete_agency`) vedľa správnej
  `properties_tenant`. Dnes 0 riadkov s NULL → latentné, nie živé. Mimo brány, neopravené.
- **Migračná história PROD je nespoľahlivá:** 118 migrácií v repe, 59 v histórii, 65 chýba,
  6 „ghost" (v histórii, nie v repe). Absencia v histórii ≠ absencia efektu — overené oba
  prípady v jeden deň (`profiles_platform_admin` chýba a funguje; `rls_wave_a_leak_closure`
  chýba a nefunguje). Jediná cesta je merať per objekt.
- Nič ešte **nečíta** contact attempts do funnel čísla. Zámerne — počet príde, keď bude čo počítať.
- Founder: pricing (mesačne + kredity vs bez kreditov, onboarding 99 → 49 €), Stripe KYB.
### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20260925230000_outreach_logs_tenant_parity.sql`: telo policy verbatim z Wave A
- `scripts/ci/supabase-start.sh`: klasifikácia zlyhania pred retry, PIPESTATUS namiesto $?
- `scripts/ci/__tests__/supabase-start.test.sh`: stub berie FAIL_MESSAGE, +5 prípadov
- `apps/crm/src/app/api/leads/[id]/contact-attempt/route.ts`: negated zápis pokusu o kontakt
- `apps/crm/src/app/(dashboard)/leads/[id]/page.tsx`: `logContactAttempt`, keepalive fetch
- `memory/hourly-summary.ps1` + `.gitignore`: nudge už nešpiní trackovaný súbor
- `docs/runbooks/workspace-audit-handover.md`: riadok o hardcoded ceste preškrtnutý
### Ďalší krok
Rozhodnúť o `properties` escapoch (GO RLS-PROPERTIES-ESCAPES) — posledný známy `IS NULL`
escape na tenant tabuľke, dnes latentný. Potom zvážiť RLS-ANON-GUARD-TEST ako ratchet,
aby sa celá trieda nevracala po jednom.

## Session 2026-09-25 (Outreach náhľad textu)
### Dokončené
- Outreach dvojkrok: `apps/crm/src/app/api/outreach/preview/route.ts` (nový), `send`/`approve`
  cez `lib/inbound/approve-draft.ts`, `lib/outreach-store.ts` (`prepareOutreachDraft`,
  `sendApprovedOutreach`, `sendAiOutreachEmail` vždy odmietne), UI panel s náhľadom.
### Rozpracované / Pending
- PROD runbook B/C (founder): schválenie + kill switch test; teraz aj outreach náhľad → odoslanie.
- Agent Factory cez Ústavu — čaká na GO (odporúčanie BACKLOG).
### Kľúčové súbory zmenené
- `apps/crm/src/lib/outreach-store.ts`: draft + approved sender, žiadny generate-and-send
- `apps/crm/src/lib/inbound/approve-draft.ts`: outreach v SEND_ACTIONS, `expectAgentId`, lazy outreach sender
- `apps/crm/src/lib/inbound/insert-agent-draft.ts`: vracia `activityId`, `auditExtras`
- `apps/crm/src/components/outreach/outreach-send-panel.tsx`: náhľad → schválenie
- PROD runbook B/C, read-only časť: 0 návrhov v PROD; `messages` v PROD neexistuje, takže
  outreach limit prešiel na `ai_action_audit` s fail-closed (#704).
### Ďalší krok
Founder overí Shared env (RESEND_API_KEY, OUTREACH_FROM_EMAIL, INBOUND_WEBHOOK_SECRET),
potom spustí runbook B/C a pošle výsledok.
## Session 2026-09-25 (pokračovanie — baseline, GDPR, drobnosti)

### Dokončené
- **SCHEMA-BASELINE-01**: `20260925210000_baseline_prod_only_tables.sql` (996 r.)
  — 30 PROD-only tabuliek + 27 FK + 42 indexov + 30× RLS + 29 policies + 2 triggery
  + 2 chýbajúce funkcie. Vernosť dokázaná zhodou 7/7 md5 hashov s PROD.
- **GDPR posúdenie** časti C: `docs/reports/2026-09-25-gdpr-orphan-tables.md`.
  AP-024 — `gdpr-advisor` skill neexistuje, Direktíva 5 je nevykonateľná.
- **404-PATH-01**: `NotFoundPath.tsx` (client) číta reálnu cestu cez `usePathname`.
  Predtým každý návštevník videl natvrdo `app.revolis.ai/team/permissions`.
- **CLAUDE.md**: `session-summary.md` je PREPEND, nie replace — rozpor, ktorý
  ma dnes zviedol k zmazaniu 1339 riadkov histórie.

### Rozpracované / Pending
- **Pôvod 6 riadkov v `revolis_zaujemcovia`** — founder check, minúty.
- **Calendly webhook** — stále neoverený. 14 tabuliek, ktoré kód volá a v PROD
  nie sú (smer B z AP-023), baseline NERIEŠI.
- **Inventúra funkcií** — tretí rozmer driftu, nezmeraný.
- **Inventúra stĺpcov** — štvrtý rozmer (AP-025), nezmeraný. Vieme o
  `profiles.tier_locked_at`, lebo naň spadla CI.
- **UGKK-QUERY** — nedokončené.

### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20260925210000_baseline_prod_only_tables.sql`: nový
- `docs/reports/2026-09-25-gdpr-orphan-tables.md`: nový
- `apps/crm/src/components/NotFoundPath.tsx`: nový
- `apps/crm/src/app/not-found.tsx`: reálna cesta namiesto zadrôtovanej
- `CLAUDE.md`: prepend pravidlo pre session-summary

### Ďalší krok
Zatvoriť `onboarding_sessions` anon dieru a overiť pôvod `revolis_zaujemcovia`.

## Session 2026-09-25

### Dokončené
- **METRICS-ACCESS-01** (#699, `531b1cac`): brána `/internal/metrics` uznáva
  `is_platform_admin`; položka „Metriky zakladateľa" v menu (`platformAdminOnly`);
  `not-found.tsx` zbavený vnoreného `<html>/<body>` — **overené na živej produkcii**,
  404 už renderuje kartu, nie bielu plochu.
- **CI-UNBLOCK-01** (#700, `364b08cd`): `20260925110000_rls_anon_lockdown.sql` obalený
  do `to_regclass(...) IS NULL → RETURN`. `main` bol červený a blokoval každý PR.
  Overené na lokálnom PG16 (čistá DB + PROD-tvar) aj reálnym zeleným CI behom.
- **SCHEMA-DRIFT-INVENTORY**: `docs/reports/2026-09-25-schema-drift-inventory.md`,
  AP-023. Read-only, žiadne DDL na PROD.

### Rozpracované / Pending
- **Calendly webhook** — founder má overiť, či je `/api/webhooks/calendly` nastavený.
  Ak áno, `demo_bookings` neexistuje → 500 → strata atribúcie dema. Najvyššia priorita
  z celej inventúry.
- **5 tabuliek s osobnými údajmi** (časť C reportu) — pôvod a právny základ neustálené.
  Kandidát na `gdpr-advisor`. Nemazať, kým sa nevie, čo to je.
- **Baseline dump PROD schémy** do migrácie — rieši 30 chýbajúcich naraz. Vlastná brána.
- **CI gate proti regresii driftu** — test padne, keď kód volá tabuľku bez migrácie.
- **404-PATH-01** — `not-found.tsx:51` má natvrdo `app.revolis.ai/team/permissions`.
- **UGKK-QUERY** — nedokončené. CRZ ukazuje zmluvy ÚGKK s komerčnými subjektmi, čo
  je v rozpore s `master-data-sourcing-map.md` ZHLUK 3.
- Founder-only lokálne: `git push --force-with-lease origin 272810f8:fix-usage-telemetry`,
  `branch-cleanup.sh` (111 vetiev).

### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20260925110000_rls_anon_lockdown.sql`: existenčné guardy
- `apps/crm/src/lib/metrics/access.ts`: `canViewFounderMetrics` rešpektuje platform admina
- `apps/crm/src/types/navigation.ts`: `NavItem.platformAdminOnly` + položka `internal-metrics`
- `apps/crm/src/app/not-found.tsx`: bez vnoreného `<html>/<body>`
- `apps/crm/src/app/(dashboard)/internal/metrics/page.tsx`: presunuté pod `(dashboard)`
- `docs/reports/2026-09-25-schema-drift-inventory.md`: nový

### Ďalší krok
Founder overí Calendly webhook. Ak je nastavený, `demo_bookings` je strata akvizičných
dát a má prednosť pred baseline dumpom aj pred CI gate.

## Session 2026-09-24 (COST-BASELINE → AI nákladová telemetria end-to-end)

> **PRVÁ VEC PRE NOVÚ SESSION:** cenový pivot na 199 €/kancelária je zapísaný
> (`DEC-20260924-001`), ale **kód ho ešte nepozná** — `computeMrrBreakdown()` stále
> počíta seat/program model. Otvorená úloha `PRICING-MODEL-01`.

### Dokončené

- **#682** — `callOpenAI()` zapisuje skutočné `prompt_tokens + completion_tokens` do
  `usage_metrics_daily`. Jeden chokepoint pokryl všetkých 11 volajúcich namiesto
  deviatich falošných `delta: 0`.
- **#686** — `agencyId` dotiahnutý na zvyšných 9 volajúcich. 6 bez dotazu navyše,
  2 presunom poradia, 2 jedným lookupom na AI ceste s nemým zlyhaním.
- **#688 / AP-010** — `ai_action_audit` dostalo `cost_eur`, `credits_spent`, `model`,
  `latency_ms`. Migrácie na ne existovali od júna, neboli aplikované; insert padal do
  `console.warn`. Registrované ako `20260924183806`. Dôkaz: insert so všetkými štyrmi
  prešiel v transakcii s rollback, 0 testovacích riadkov zostalo.
- **MARGIN-VIEW-01** — `ai_cost_daily` prepísaný na skutočný náklad; marža sa počíta
  z `computeMrrBreakdown()`; `costGap` drží dlaždicu na „—", keď akcie prebehli bez
  zapísaného nákladu. `security_invoker = true`.
- **Owner Dashboard neexistoval ako otvorená otázka** — plocha už bola nadrôtovaná
  (`FounderMetricsDashboard` + `lib/metrics/fetch.ts`), chýbal jej len pravdivý vzorec.

### Opravené vlastné omyly

- Navrhol som „A) migrácia — dolepiť 4 stĺpce" bez toho, aby som najprv pozrel, či
  migrácie existujú. **Existovali.** Skutočná príčina bola neaplikovanie, nie chýbajúci
  súbor. A ani nález nebol môj — `persist-cost-telemetry.ts` to má v docstringu.
- Pri BRANCH-CLEANUP som tvrdil, že mŕtve vetvy stoja Vercel deploye. Nestoja — Vercel
  deployuje na push, nie na existenciu vetvy.
- „main je červený na typecheck-baseline" — moje zlé meranie: gate počíta aj
  `.next/types/**` a ja som ho púšťal po `next build`. Bez nich presne 54.

### Rozpracované / Pending
- **Dead-lead + outreach za kontraktom, correlation_id, agent spec pre 4 agentov (GO ×3):**
  PR na vetve `claude/keen-lovelace-ih8ej3`, čaká na merge. Po merge sú všetky 4 cesty
  AI → klient za schválením aj kontraktom.
- **PROD overenie (runbook B/C) stále chýba.** Implementované sú 4 cesty, overených
  naživo 0.
- **Follow-up sweep → iba návrhy (GO 2026-09-25):** PR na vetve `claude/keen-lovelace-ih8ej3`.
  Cron neodosiela; maklér schvaľuje e-mail/SMS cez spoločný approve path a kontrakt.
  Pred merge treba vedieť: ak mal PROD `FOLLOWUP_MODE=send`, automatické follow-upy
  po merge prestanú a zostanú len návrhy (zámer).

- **`PRICING-MODEL-01`** — migrovať `computeMrrBreakdown()` na plochých 199 €/kancelária.
  Dopad na vykazovaný MRR: 278 € → 597 € pri 3 aktívnych kanceláriách. Founder GO.
- **`UGKK-QUERY`** — CRZ ukazuje zmluvy ÚGKK s komerčnými subjektmi (napr. U.S. Steel)
  a VÚGK publikuje licenčné podmienky. **Protirečí to
  `master-data-sourcing-map.md` ZHLUK 3**, ktorý tvrdí „pre komerčné subjekty neexistuje
  oprávnený záujem ani API". Treba doriešiť aj to, či sa vlastnícke dáta smú použiť na
  marketingový outreach (GDPR nad rámec zmluvy). Nedokončené.
- **`AP-021`** — migračný drift **vedie F2B (#687)**, nie táto session. Môj údaj
  113/53 bol neskorší a hrubší než jeho 111/48; neuvádzam ho ako konkurenčný.
  AP-010 doň prispieva len ako prvý prípad, kde drift stál funkčnosť.
- **Osirelý commit `9eff0b29`** na vetve `fix-usage-telemetry` (obsah je v #686).
  Upratať lokálne: `git push --force-with-lease origin 272810f8:fix-usage-telemetry`
  — harness mi force-push zamietol.
- Nezmenené: CHECKOUT-ENV-01 krok A (Stripe VERIFY, founder-side),
  `BUS-YAML-BOM-TOLERANCE`, `branch-cleanup.sh` (111 vetiev, founder spúšťa lokálne).

### Kľúčové súbory zmenené

- `apps/crm/src/lib/ai/openai.ts` — `agencyId` param, zápis skutočných tokenov
- 11 volajúcich `callOpenAI()` — `agencyId` dotiahnutý (#686)
- `apps/crm/supabase/migrations/20260924183806_ai_action_audit_cost_columns.sql` — AP-010
- `apps/crm/supabase/migrations/20260924200000_ai_cost_daily_view.sql` — pohľad bez fikcie
- `apps/crm/src/lib/metrics/{types,compute,fetch}.ts` — marža z MRR, `costGap`
- `apps/crm/src/components/metrics/FounderMetricsDashboard.tsx` — dlaždice bez kreditov
- `.claude/settings.json` — `mcp__Supabase__execute_sql` v allow-liste

### Ďalší krok

`PRICING-MODEL-01` — bez neho dashboard ukazuje maržu proti seat MRR, hoci cenník je
199 €/kancelária. Je to jediná vec, ktorá dnes drží Owner Dashboard v nesúlade
s rozhodnutím foundera.

## Session 2026-09-24 (Agentic System Blueprint v1.0 → Revolis System Spec v1.0)

### Dokončené
- Blueprint v1.0 uložený doslovne: `docs/architecture/agentic/agentic-system-blueprint-v1.0.md`
- Revolis System Spec v1.0, vyplnený z kódu so stavmi LIVE/DEFINED/MISSING:
  `docs/architecture/agentic/revolis-system-spec-v1.0.md`
- Rozhodnutie zapísané v `memory/decisions.md`; odkazy v `docs/architecture/MAPA.md`
- PR #689 zmergovaná (squash, 0d01c8a): iba dokumentácia

### Rozpracované / Pending
- **Tier-3 brána + „Schváliť a odoslať“ sú na `main`** (squash `ebb55b1`, PR #690, 20:07Z; obsah overený diffom). Na PROD ešte treba overiť `INBOUND_WEBHOOK_SECRET` a `OUTREACH_FROM_EMAIL`. Či prebehol test na preview, nie je známe.
  Pred merge treba overiť, že `INBOUND_WEBHOOK_SECRET` je nastavený na PROD.
  Bez neho endpoint po merge vracia 503.
- **„Schváliť a odoslať" (GO)** je v tej istej PR #690: route, `approve-draft.ts`,
  `draft-view.ts`, tlačidlo v časovej osi leadu a 24 nových testov (commit f302a63 chybne uvádza 31). Na preview
  treba overiť, či PostgREST filter `.or('meta->>approval_state.is.null,…')`
  funguje na živej DB.
- `TASK-SEC-002` je `done`: obsah je na `main` a overený.
- **Control Contract je v živej ceste (PR #692):** registrovaná akcia
  `inbound.reply.email.send`, autorita v `approve-draft.ts`, kill switch
  `AGENT_KILL_SWITCH`. Čaká na merge.
- PROD, read-only kontrola (20:15Z): `ebb55b1` beží na produkcii (READY). Runtime
  logy za 7 dní obsahujú len 12 riadkov, takže prevádzku webhooku z nich nevyčítam.
- PR #495 (pôvodný nález) nechaj otvorený, kým founder neprijme kartu.

### Kľúčové súbory zmenené
- `docs/architecture/agentic/*`: nové, Blueprint a System Spec
- `memory/decisions.md`: záznam o prijatí Blueprintu a verdikt Ústavy
- `docs/architecture/MAPA.md`: pridané dva odkazy
- `apps/crm/src/app/api/webhooks/inbound-lead/route.ts`: povinný secret (503/401),
  porovnanie v konštantnom čase
- `apps/crm/src/lib/inbound/process-lead.ts`: service-role klient, `agency_id`,
  AP-010, iba draft a audit, žiadny send
- `apps/crm/src/lib/inbound/auto-reply.ts`: `AUTO_REPLY_PROMPT_VERSION`
- nové testy v `apps/crm/src/lib/inbound/__tests__/` a
  `apps/crm/src/app/api/webhooks/inbound-lead/__tests__/` (16 testov)
- `.ai/bus/tasks/TASK-SEC-002.md`: pridaná sekcia Resolution

### Ďalší krok
1. Overiť `INBOUND_WEBHOOK_SECRET` a `OUTREACH_FROM_EMAIL` na PROD.
2. Na preview poslať testovací lead, potom kliknúť „Schváliť a odoslať".
3. Merge PR #690.

---

## Session 2026-09-24 (UPTM governance — uptm-runner)

> **PRVÁ VEC PRE NOVÚ SESSION:** `uptm-runner` PR #22 je otvorená a čaká na
> founderov merge. Bez nej **Evidence Rule A nie je na `main`**, hoci PR #21 je
> na GitHube označená ako merged. Detail nižšie v „Riziká".

### Dokončené

- **UPTM-006 / PS-R1, PS-R2** — enforcement cesty pre strážcu APS-001
  (`runner/enforcement.py`). Zmergované (PR #19 → #18 → `main`).
- **`NON_PRINCIPLE_GUARDS`** — nové stojace pravidlo: každá skupina ciest mimo
  `ENFORCED` princípov musí byť deklarovaná s napísaným dôvodom, inak padne
  coverage test. Zmergované.
- **`REDUNDANT_GUARDS`** — zápis vyvrátenej predpovede o PS-R1 (drží ho
  required-field list *aj* binding validátor, každý samostatne). Zmergované.
- **DEC-UPTM-APS** — `docs/decisions.md`: APS-001 je *guard*, nie princíp.
  Zmergované (PR #20 → `main` = `7aa25b9`).
- **Evidence Rule A** (`runner/provenance.py`, `docs/evidence-rule-a.md`,
  `tests/test_evidence_rule_a.py`, `.github/workflows/pytest.yml`,
  DEC-UPTM-RULEA, oprava `governance-map.md`) — hotové, otestované, CI zelená.
  **ALE NIE JE NA `main`** — viď Riziká.

### Rozpracované / Pending

- **PR #22** `dec-uptm-aps → main` — draft, zelená, clean. Merge je founderov
  akt. Toto je jediná otvorená PR.
- **Otvorené founderove rozhodnutia:**
  - `evidence_expiry_days` — nenastavené, drží **P12 na `PARTIAL`**.
    `expires_at` je `null` a manifest čestne píše prečo.
  - Štyri zvyšné governance otázky z `docs/architecture/governance-map.md`
    (otázka 4 = Rule A je odteraz zodpovedaná): či wave gate musí spĺňať
    kapitálovú ústavu; ktorého repa verdikt vyhráva pri nezhode; ako súvisí
    €700 a €750; ktorý wave slovník je kanonický.
- **W8** — špecifikácia prijatá s dodatkami P2/P13 (`onlinovosk-bit-uptm#28`,
  zmergované). **Implementácia naďalej odmietnutá**: P2 nie je nikde vynútené,
  takže harness postavený teraz opisuje cestu, ktorú reálny beh neprejde.

### Riziká — prečítaj pred akoukoľvek prácou

**„Merged" sa nerovná „na `main`".** PR #21 (Rule A) bola vetvená z
`dec-uptm-aps`. O 07:37:35Z sa `dec-uptm-aps` zmergovala do `main` (#20),
a o 07:37:55Z sa #21 zmergovala do `dec-uptm-aps` — teda do vetvy, ktorú už
nikto nemergoval. GitHub ukazuje #21 ako merged; `main` z nej nemá nič:

```
git merge-base --is-ancestor 193f17d origin/main   -> NIE
git ls-tree -r main | grep provenance.py           -> nič
```

Stranded commity: `ff9d261`, `193f17d`, `5967fec`. PR #22 ich dostane na `main`.
Stackovanie vetiev bola moja voľba, takže aj táto medzera.

**Oprava tohto pravidla, 12:10Z — pôvodne tu stálo „vždy over
`merge-base --is-ancestor`, nie farbu na GitHube". To je nesprávne.** Overil som
ním merge tejto PR (#679) a vyhlásil „NIE — nie je na main", hoci obsah na `main`
bol. Dôvod: #679 sa zlúčila **squashom**, takže head commit vetvy nie je predkom
`main`, ale jej zmeny áno. `--is-ancestor` dá falošný poplach pri každom squash
a rebase merge — a to je v tomto repozitári bežný režim.

Správne pravidlo: **over OBSAH, nie rodokmeň.** Diffni dotknuté súbory proti
`origin/main`, alebo nájdi squash commit (`git log origin/main --oneline | grep '(#679)'`).
`--is-ancestor` použi len ako doplnok — jeho „NIE" znamená „preveruj ďalej",
nie „nepristálo".

Zmerané na #679: `merge-base --is-ancestor 1a13ac4 origin/main` → NIE,
`ff59d14 memory: session summary … (#679)` na `main`, 46 sekcií, súbor
byte-identický s vetvou. Obsah pristál; rodokmeň nie.

**Paralelné session bez zdieľaného nároku na prácu** (`DEC-UPTM-DUP`) sa dnes
prejavili už tretíkrát — raz ako duplicita (UPTM-003 postavené dvakrát), raz ako
opomenutie (APS-001 strážca hodinu bez cesty). Problém je stále otvorený.

**Tri moje tvrdenia za dva dni vyvrátilo meranie:** P10-R2 conditional guard,
PS-R1 predpoveď, a „manifest si vie dosvedčiť vlastnú čerstvosť" v governance
mape. Vzorec je zakaždým rovnaký — vierohodná úvaha, vyslovená s istotou, nikdy
nespustená proti tomu, čo opisovala. Všetky tri zostávajú zapísané v kóde a
v mape, nie potichu opravené.

### Kľúčové súbory zmenené

- `runner/provenance.py`: nový — `read_head()` číta evaluated head z repa,
  `--expect-head` je krížová kontrola, nie zdroj; špinavý strom / žiadne repo =
  `null` s uvedeným dôvodom, nikdy vierohodný default.
- `runner/enforcement.py`: `manifest()` berie `HeadProvenance` namiesto
  `commit`; pribudli `NON_PRINCIPLE_GUARDS`, `REDUNDANT_GUARDS`, PS-R1, PS-R2.
- `runner/cli.py`: `--commit` odstránený, `--expect-head` pridaný; `ok` je
  `false` pri akomkoľvek probléme s provenienciou.
- `.github/workflows/pytest.yml`: krok enforcement-evidence už neodovzdáva
  commit — CI nemôže artefaktu povedať, čo dokazuje.
- `docs/evidence-rule-a.md`: nový — ktorá polovica Rule A platí a prečo tá druhá
  nie (podmienečne, s testom ako poistkou). Vrátane nameraného faktu, že na PR
  builde je `evaluated_head` pominuteľný merge commit.
- `docs/architecture/governance-map.md`: otázka 4 zodpovedaná; presilené tvrdenie
  opravené **na mieste, s pôvodným znením ponechaným viditeľne**.
- `docs/decisions.md`: DEC-UPTM-APS, DEC-UPTM-RULEA.
- `tests/test_evidence_rule_a.py`: nový, 9 testov.

### Stav systému (zmerané, nie predpokladané)

```
uptm-runner main = 7aa25b9      343 passed (po merge #22)
enforcement-evidence  ok: true, tree_clean: true
                      routes_reaching_pass: [], unproven_claims: []
P8  ENFORCED    P10 ENFORCED    P12 PARTIAL (chýba evidence_expiry_days)
LIVE_TRADING = false            CONSTITUTION-CAPITAL.md v1.0 LOCKED
19 enforcement routes, APS-001 deklarovaný v NON_PRINCIPLE_GUARDS
```

### Ďalší krok

Zmergovať **PR #22** (`dec-uptm-aps → main`), aby Evidence Rule A reálne
pristála. Potom: founder nastaví `evidence_expiry_days` → P12 sa dá posunúť na
`ENFORCED` rovnakou cestou ako P8 a P10 (preregistrované kritériá, potom
meranie). Žiadna implementácia bez explicitného GO.

---

## Session 2026-09-23 (WALL W1 kontaktná garda + WALL B / B08 Concierge kalendár + odblokovanie CI)

### Dokončené
- **W1 — kontaktná garda v ingeste (#659).** Lead z e-mailu už nedostane ako
  kontakt adresu samotnej agentúry. `apps/crm/src/lib/acquire/email-adapter.ts`
  filtruje adresy makléra, doménu agentúry a `revolis.ai`; verejní poskytovatelia
  (gmail, zoznam, seznam…) sa z odvodených domén agentúry vylučujú, inak by
  osobný gmail makléra zablokoval každého gmail kupca. Overené proti produkčnému
  leadu z 05:47, kde kontaktný e-mail bol presná zhoda s `profiles.email`.
  Lookup agentúry je fail-soft: stratiť lead kvôli chybe lookupu je horšie
  než pustiť slabší kontakt.
- **Zrušený `/blueprint` (#665).** Stránka nehovorila, čo Revolis robí ani pre koho.
- **B08 — Concierge freebusy cez refresh-token flow (#668, na `main` ako `3b03bfc6`).**
  Nový `apps/crm/src/lib/concierge/calendar-auth.ts`: väzba na PROFIL
  (`CONCIERGE_GOOGLE_PROFILE_ID`), nie na krátkodobý token v env. Refresh token
  nikdy nejde do env. Dôvody zlyhania sú konštanty typu, nie prepošlané OAuth
  hlášky — `invalid_grant` sa nedostane do odpovede ani do logu. Upstream
  zlyhanie nevracia pole `busy`, aby sa prázdne `busy: []` nedalo čítať ako
  „celý deň voľný". Pridaný scope `calendar.events.freebusy` (najužší, ktorý
  `freebusy.query` pokrýva — `calendar.events` ho NEpokrýva; zdroj je discovery
  dokument Calendar API v3, dokumentácia Google je z tohto prostredia blokovaná).
  22/22 testov, `next build --webpack` OK.
- **Odblokované CI (#673, `015e7e85`).** `supabase/setup-cli` exportuje
  `SUPABASE_INTERNAL_IMAGE_REGISTRY=ghcr.io` a ghcr.io teraz škrtí pull
  (`toomanyrequests, allowed: 44000/minute`) aj PRIHLÁSENÝ. Prihlásenie ten
  limit neobchádza — overené na behu `a41f6d57`, kde `docker login` prešiel
  a `supabase start` aj tak padol. Riešenie: step-level `env` s `docker.io`
  (job-level by nestačil, keby akcia premennú exportovala cez `$GITHUB_ENV`).
  Dôkaz: všetkých šesť images sa stiahlo z docker.io, nula `toomanyrequests`.
  **Platný stav je ale #671 (`959b251a`), nie toto:** krok už volá
  `scripts/ci/supabase-start.sh`, ktorý strieda registry a vedie `public.ecr.aws`.
  Step-level `env` je preč. Detail a odôvodnenie sú v `decisions.md`.

### Rozpracované / Pending
- **HUMAN_ACTION_REQUIRED (B08):** Google OAuth consent pre nový scope
  `calendar.events.freebusy` + nastaviť `CONCIERGE_GOOGLE_PROFILE_ID`.
  Bez toho freebusy vracia `oauth_missing` / 503 — čestne, nie vymyslený slot.
- **Zvyšková diera W1:** lead bez telefónu, ktorého jediná adresa je adresa
  klienta, ju stále dostane. Vedomé rozhodnutie — alternatíva je zahodiť lead.
- Mojibake v `TASK-BUS-RUNNER-2D` (čistá verzia na `bafd47eb`).
- `main` používa `NextResponse.json` tam, kde zadanie hovorilo `errorResponse` —
  ponechané zámerne (#660 → #665), lebo tvar odpovede je verejný kontrakt widgetu.

### Kľúčové súbory zmenené
- `apps/crm/src/lib/acquire/email-adapter.ts`: kontaktná garda + `agencyDomainsFrom`.
- `apps/crm/src/lib/concierge/calendar-auth.ts`: NOVÝ — `resolveConciergeAccessToken`.
- `apps/crm/src/app/api/concierge/freebusy/route.ts`: token z profilu, nie z env.
- `apps/crm/src/app/api/integrations/google/auth/route.ts`: +1 scope.
- `.github/workflows/saas-grade-pipeline.yml`, `nightly-playwright.yml`:
  `SUPABASE_INTERNAL_IMAGE_REGISTRY: docker.io` na úrovni kroku — **už neplatí**,
  #671 to nahradilo skriptom `scripts/ci/supabase-start.sh` (vedie `public.ecr.aws`).

### Ďalší krok
Google OAuth consent + `CONCIERGE_GOOGLE_PROFILE_ID`. Až potom má B08 čo overovať.

---

## Session 2026-09-06 (Reality Smolko Voiceflow correction)
### Dokončené
- Verejný audit potvrdil, že `realitysmolko.sk` už hostuje Voiceflow widget „Poraďte sa!“; nejde o Revolis dashboard surface.
- Odstránený chybný interný CRM chatbot z `/revolis-ai` vrátane endpointu, engine, metriky, registry a jeho testov.
- Pripravený presný trojkrokový Voiceflow canvas bez zberu kontaktu: typ nehnuteľnosti → kúpa/prenájom/predaj → lokalita.
- Targeted registry test 12/12 a lint prešli. Full suite: 280 pass, 5 RLS/integration testov blokujú chýbajúce `TEST_SUPABASE_*`; build blokuje existujúci import chýbajúceho balíka `uuid` v onboarding.
### Rozpracované / Pending
- Zmena Voiceflow canvasu čaká na prihlásenie/invite vlastníka existujúceho projektu. Nevytvárať nový účet ani druhý chatbot.
### Kľúčové súbory zmenené
- `docs/voiceflow/reality-smolko-property-guide-v1.md`: kopírovateľný konverzačný tok.
- `docs/reports/2026-09-06-smolko-voiceflow-audit.md`: dôkaz umiestnenia a overenie.
- `apps/crm/src/app/(dashboard)/revolis-ai/RevolisAIClient.tsx`: odstránený nesprávny panel.
### Ďalší krok
Po sprístupnení Voiceflow projektu vložiť canvas z `docs/voiceflow/reality-smolko-property-guide-v1.md`, otestovať tri vetvy na `realitysmolko.sk` a až potom publikovať.

---

## Session 2026-09-06 (Inter-Agent Bus v1.0)
## Session 2026-08-18

### Dokončené
- ZISTI: GPT Sol ↔ Opus 5 autonomous communication searched in repo + Cursor Cloud scope.
- Report: `docs/reports/2026-08-18-gpt-sol-opus5-comms-zisti.md`
- Verdict: not found in repo SSOT; likely external Notebook/chat unless founder supplies artifact.

### Rozpracované / Pending
- If founder wants to continue: draft canonical contract `docs/architecture/gpt-sol-opus5-autonomous-communication.md`.
- Do not implement autonomous model-to-model automation before contract + GO.

### Kľúčové súbory zmenené
- `docs/reports/2026-08-18-gpt-sol-opus5-comms-zisti.md`: evidence + next safe gate.
- `memory/session-summary.md`: current handoff.

### Ďalší krok
Founder GO: create contract draft for GPT Sol ↔ Opus 5 roles, transport, state machine, safety, and audit trail.
## Session 2026-09-06

### Dokončené
- First manual GPT Sol ↔ Opus 5 protocol trial completed.
- Trial: `docs/ai-comms/2026-09-06-trial/`
- Report: `docs/reports/2026-09-06-gpt-sol-opus5-manual-trial.md`
- Decision: D-2026-09-06-01 — manual format PASS, runtime automation STOP.

### Rozpracované / Pending
- Contract branch `cursor/gpt-sol-opus5-contract-dabc` is still stacked/open relative to main.
- Runtime/provider automation remains blocked.
- Optional next: add reusable templates or apply Sol↔Opus to one real high-risk PR review.

### Kľúčové súbory zmenené
- `docs/ai-comms/2026-09-06-trial/00-brief.md`: trial brief.
- `docs/ai-comms/2026-09-06-trial/01-sol-draft.md`: Sol draft.
- `docs/ai-comms/2026-09-06-trial/02-opus-review.md`: Opus review.
- `docs/ai-comms/2026-09-06-trial/03-sol-revision.md`: Sol revision.
- `docs/ai-comms/2026-09-06-trial/04-verdict.md`: PASS/STOP verdict.

### Ďalší krok
Founder GO: add reusable `docs/ai-comms/_template/` files, or use the protocol on one real high-risk PR review.
## Session 2026-09-22 (broker ingest atribúcia + čitateľnosť landing page + WBEP v0.1)

### Dokončené
- **WBEP v0.1** (#613 → `fe24b871`): `docs/prompts/multi-agent-protocol-v0/07-work-block-execution-protocol.md`,
  19 sekcií. Hlavička hovorí **NÁVRH v0.1 — NIE JE V PLATNOSTI**: je na `main`, ale záväzný
  nie je, kým to founder nepovie. Kľúčový nález v ňom zapísaný: **per-step GO režim nikdy
  nebol v protokole.** `03-human-decision-gate.md` má šesť stop-triggerov; commit na vlastnú
  vetvu, push na vlastnú vetvu, draft PR, test, lint ani read-only dopyt medzi nimi nie sú.
- **Broker ingest — atribúcia leadov maklérovi** (#633 → `1723969a`).
  `apps/crm/src/app/api/acquire/email/route.ts`: `normalizeMailbox` → `resolveMailboxOwner`
  (`inbound_mailboxes` → `profiles`, obe filtrované na `agency_id`) → insert s reálnym
  `assigned_profile_id` / `assigned_agent` namiesto natvrdo `null` / „Nepriradený".
  `backfillLeadOwner` dopĺňa vlastníka aj keď dedup zahodí kópiu, ktorá niesla signál —
  bez toho by preteky dvoch doručení ticho zožrali priradenie. `markMailboxReceived`
  beží pri každom doručení, nie len pri vzniku leadu, takže `last_received_at` je heartbeat
  prijímacej adresy, nie dátum prvého leadu.
- **9 prijímacích adries zapísaných do produkcie** (GO TEST-ROW → GO INGEST-ROWS),
  z toho **8 namapovaných na profil makléra**, 1 bez profilu (ostáva nepriradená, nie falošne
  priradená). Bez mien a bez adries — v repozitári sú len počty.
- **Legalizačná migrácia `inbound_mailboxes`**
  (`apps/crm/supabase/migrations/20260921195500_legalize_inbound_mailboxes.sql`) —
  tabuľka existovala len v produkcii, CI na čistej DB padalo na
  `relation "public.inbound_mailboxes" does not exist`. Migrácia reprodukuje **nameranú**
  produkčnú podobu; RLS zapnuté bez politík (deny-all, prísnejšie než prod).
  Druhá migrácia premenovaná na `20260921200851_inbound_mailboxes_profile_id.sql`, aby
  sedela s verziou zapísanou v produkcii a nekolidovala timestampom.
- **Overené v produkcii, nie odvodené:** `owner_backfilled` v logoch = nový kód je živý;
  heartbeat sa aktualizuje aj pri `NOT_A_LEAD`; `Reset DB` v behu 1970 prešiel.
- **#636** (zmergovaný, `d575990c`): `noticeGradient` do `slate-horizon-theme.ts` — žltý warning panel
  na `/upgrade` nahradený modrým gradientom z pracovného menu. Test na kontrast pridaný:
  každý stop gradientu drží 4.5:1 proti `brandDeep`.
- **#635** (zmergovaný 2026-09-22): čitateľnosť landing page — 44 cielených zväčšení fontu,
  base 17px → 18px, hero na jeden riadok, cockpit sekcia prepísaná na dvojstĺpcové
  porovnanie **bez jediného literálneho čísla** (všetko z `COCKPIT_PRODUCTS`,
  `COCKPIT_LITE_MIN_SEATS`, `ownerCockpitPriceEur()`), vykanie.
- **E-mail pre Smolka — dva varianty, pripravené, NEODOSLANÉ.** Founder ho skontroluje
  a odošle sám. Obsahuje self-service postup pre maklérov aj plný rozpis toho, čo obnáša
  cesta cez dodávateľa webu (vrátane toho, že si zaň môže vypýtať odmenu).

### Opravy vlastných chýb v tejto session (zapísané, lebo sa opakujú)
- **„všetko chodí na office@" bola nesprávna premisa.** Na túto adresu chodia len dopyty
  jedného makléra. Porovnanie 3 : 1, ktoré som z toho postavil, bolo neplatné; skutočná
  miera záchytu je niekde medzi 50 % a 16 % a **nie je nameraná**.
- **Zovšeobecnenie z 3 maklérov na 9.** Pýtal som si čísla od troch a robil závery za
  celú kanceláriu. Oprava nie je „lepší odhad", ale opýtať sa všetkých deviatich —
  preformulované na overenie po zapojení.
- **Nekryté číslo vo WBEP §15** („~200 vzdialeným vetvám", v skutočnosti 517) —
  odstránené úplne, nie opravené na iné nekryté číslo.
- **Takmer som sľúbil atribúciu, ktorá neexistovala.** `assigned_profile_id` bol v tom
  čase natvrdo `null`. Poradie otočené: najprv kód, potom e-mail.
- **Nadhodnotená GDPR námietka** proti preposielaniu — filter na zdroji rieši minimalizáciu.
  Námietku som výslovne stiahol.

### Rozpracované / Pending
- **#635, #636 aj #638 zmergované** 2026-09-22. Otvorené ostávajú #639 a #640.
- **E-mail pre Smolka founder odoslal 2026-09-22.** 8 krokov self-service postupu v ňom
  je napísaných z dokumentácie poskytovateľa, nie z vlastnej obrazovky — neboli preklikané.
  Tým sa rozhodujúci test atribúcie (`TASK-INGEST-VERIFY-ENVELOPE`) stáva časovo tlačeným:
  prvá preposlaná správa je zároveň odpoveďou. Detaily a dva nové nálezy: #639.
- **`email.to` = envelope recipient je predpoklad, nie dôkaz.** Pre skutočne preposlanú
  poštu neoverené. Ak by to bola hlavička a nie obálka, atribúcia sa tichým spôsobom
  posunie na pôvodného príjemcu.
- **RLS politiky na `inbound_mailboxes` v produkcii nikdy nenamerané.** Migrácia je
  prísnejšia než prod, čiže CI nepovie, keď je prod voľnejší.
- **Parser #599 stále neoverený v produkcii.**
- Otvorené founder rozhodnutia: či sa WBEP v0.1 stane záväzným; čo Owner Cockpit ponúka
  nad rámec grantu 100 kreditov; či pripnúť verziu `supabase/setup-cli` a vypnúť
  `cancel-in-progress` na `main` (oboje `.github/workflows` = tvrdá hranica, bez GO nie).
- Vercel narazil na denný strop deploymentov.

### Kľúčové súbory zmenené
- `apps/crm/src/app/api/acquire/email/route.ts`: `resolveMailboxOwner`, `backfillLeadOwner`,
  `markMailboxReceived` pri každom doručení; insert s reálnym vlastníkom
- `apps/crm/supabase/migrations/20260921195500_legalize_inbound_mailboxes.sql`: nová legalizácia
- `apps/crm/supabase/migrations/20260921200851_inbound_mailboxes_profile_id.sql`: premenovaná
- `apps/crm/src/lib/slate-horizon-theme.ts`: `noticeGradient` (+ test na kontrast každého stopu)
- `apps/marketing/app/landing-v2.css`: typografia, scope media query na `.landing-v2`,
  `.landing-v2 h1..h4 { color: var(--text) }`, hero `em` na jeden riadok
- `apps/marketing/components/landing/PricingSection.tsx`: cockpit porovnanie z kanonického zdroja
- `docs/prompts/multi-agent-protocol-v0/07-work-block-execution-protocol.md`: WBEP v0.1

### Ďalší krok
Founder: rozhodnúť o merge #635 a o GO na `TASK-CONTACT-GUARD-FIX` (#639, nálezy A a B).
Až po zapojení ďalších maklérov sa dá zmerať skutočná miera záchytu dopytov — dovtedy
je akékoľvek číslo o „koľko leadov nám uniká" odhad, nie meranie.

## Session 2026-09-21/22 (BUS runner 2D + bus do CI + cockpit price integrity)

### Dokončené
- **KROK 2D** (#617, merged `e6a2ddc`): always-on runner, 60 s poll loop s backoffom do 10 min,
  graceful shutdown, denný strop 100 vykonaní / 24 h rolling window
  (`packages/bus-core/src/execution-cap.ts`), blocker dedup bez zatvárania tasku.
  `handledTaskIds()` už nezapočítava blockery — raz odmietnutý task dostane druhú šancu.
- **Bus do CI**: `bus:typecheck` ako kroky v BUS jobe (#620, cudzia session),
  `bus:validate` ako krok (#622, `0cd66f3`). BUS job má teraz tri nezávislé stráže:
  runtime (testy), dáta (envelopes), typy. Každá overená zavedenou chybou, nie argumentom.
- `packages/bus-core/tsconfig.json` + `npm run bus:typecheck` (#617/#622).
- **Oprava rozsahu Stripe VERIFY** (#622): tri → **deväť** price objektov.
- `scripts/ops/stripe-verify-prices.sh` — kľúč z `STRIPE_SECRET_KEY`, nie z argumentu.
- Cockpit price integrity (#627, cudzia session) + zjednotenie stráže a gate na
  `isOwnerCockpitPurchasable` (#630, otvorené).

### Opravy predchádzajúcich záznamov v tomto súbore
- **„overit pät price objektov (seat x3 + cockpit x2)"** (blok 2026-09-21 revenue blocker)
  je **nesprávne v oboch smeroch**. Správne je **deväť**: seat ×3 + cockpit ×2
  (`OWNER_COCKPIT` + `OWNER_COCKPIT_FOUNDER`, **nie** `_PRO` — ten má `enabled: false`)
  + top-up ×4 (`areTopupCheckoutPricesConfigured` je samostatná brána).
  Dôvod, prečo na tom záleží: `checkoutAvailable` je **OR**, nie AND — po nastavení len
  troch seat cien banner zmizne, ale sekcia top-upov sa ticho nevykreslí.
- **„D2 (`bus:validate` ako CI krok) … stále otvorené"** už neplatí — zmergované v #622.

### Rozpracované / Pending
- **Stripe VERIFY ostáva na founderovi** — `bash scripts/ops/stripe-verify-prices.sh`
  s `STRIPE_SECRET_KEY`. 9/9 → krok B (env patch), akýkoľvek MISSING → krok C (STOP + GO).
- Produkčný env prečítaný znova 2026-09-21 večer: 85 premenných, päť `STRIPE_PRICE_*`,
  všetky zo starého program modelu. Seat/cockpit/top-up kľúče: **nula**. Bez zmeny.
- **Dve rozhodnutia z 2D** (`DEC-20260921-002`) čakajú: (a) blocker už task neumlčí natrvalo —
  zmena správania, nie prídavok; (b) task zaparkovaný stropom ostáva `NEEDS_FOUNDER`
  aj po uvoľnení 24 h okna, odparkuje ho founder.
- PR #630 otvorený, CI celá zelená vrátane Vercel preview.
- `bus:typecheck` v CI **nekontroluje** `.ai/bus` envelopes a `bus:validate` **nekontroluje** typy —
  sú to tri oddelené stráže, nie jedna.
- `typecheck-baseline` hlási 48 chýb oproti stropu 69; CI samo pýta zníženie stropu.
- 2E (read-only capabilities pod Policy B) nezačaté — vlastná GO brána.
- `TASK-BUS-RUNNER-2D` (#621) je adversariálny audit runnera, owner **cursor**, nie ja.

### Kľúčové súbory zmenené
- `packages/bus-core/src/execution-cap.ts`: nová policy vrstva denného stropu (bez fs/siete)
- `packages/bus-core/src/consumer.ts`: `handledTaskIds` ignoruje blockery, `reportedRefusals`
- `scripts/bus/consume.ts`: `runWatch`, `FileExecutionCounter`, SIGINT/SIGTERM
- `.github/workflows/saas-grade-pipeline.yml`: BUS job = Test + Validate envelopes + Typecheck
- `docs/reports/2026-09-21-upgrade-checkout-config-root-cause.md`: §VERIFY opravená na deväť
- `apps/crm/src/lib/credits-billing.ts`: cockpit stráž = rovnaký predikát ako UI gate

### Ďalší krok
Founder: Stripe VERIFY (deväť cien, nie päť). Bez toho sa `/upgrade` nepohne.

## Session 2026-09-21 (revenue blocker /upgrade — root cause + DEC seat model)
### Dokoncene
- Prod smoke `/upgrade` na prihlasenej session: **FAIL** — "Checkout momentalne nedostupny"
- Root cause overeny read-only: `STRIPE_PRICE_{SOLO,TEAM,OFFICE}_SEAT` a
  `STRIPE_PRICE_CREDITS_*` **neexistuju** vo Vercel `realitka-ai` (85 env, citane bez decrypt).
  Pritomne su STARTER/PRO/MARKET_VISION/PROTOCOL_AUTH = stary program model.
- Zistene, ze prod Stripe stoji na program modeli a kod na seat modeli — `CHECKOUT-ENV-01`
  a `FUNNEL-PRICING-01` su dva symptomy tej istej nedokoncenej migracie
- Novy nalez `CHECKOUT-ENV-02`: Owner Cockpit checkbox pripocitava cenu v UI
  (`upgrade/page.tsx:225-234`), ale line item sa ticho vynecha ak price ID chyba
  (`credits-billing.ts:77-82`) — vybuchlo by hned po nastaveni len troch seat premennych
- Founder GO: `DEC-20260921-001` — kanonicky je **seat model** 79/71/63 EUR na maklera
- PR #606 **MERGED** (`46a5769`), CI zelene
### Rozpracovane / Pending
- **Krok A (founder): Stripe VERIFY** — read-only curl pripraveny v reporte §VERIFY;
  overit **pat** price objektov (seat x3 + cockpit x2) proti akceptacnym kriteriam
  (7900/7100/6300 eur, recurring month, per-seat, active, live mode)
- Krok B env patch / krok C STOP+GO na vytvorenie cien — podla vysledku A
- Krok D deploy + prihlaseny smoke; krok E `/porovnanie-programov` cleanup (samostatne)
- `#369` nie je prod-verified ani v jednom smere (symptom identicky pred aj po)
- Cursor zamerne bez ulohy; `#537` (notification digest cross-tenant) drzany do zavretia revenue blockera
### Kluc subory zmenene
- `docs/reports/2026-09-21-upgrade-checkout-config-root-cause.md`: root cause + VERIFY kriteria + CHECKOUT-ENV-02
- `docs/reports/2026-09-18-upgrade-prod-smoke.md`: doplneny skutocny vysledok founder checku (FAIL)
- `memory/open-tasks.md`: CHECKOUT-ENV-01, CHECKOUT-ENV-02, FUNNEL-PRICING-01 + kroky A-E
- `memory/decisions.md`: DEC-20260921-001 (seat model kanonicky, VERIFY pred CREATE)
### Dalsi krok
Founder: spustit VERIFY curl s live Stripe klucom, poslat vystup. Podla neho krok B alebo C.
Ziadny agent nevytvara Stripe Products/Prices.

## Session 2026-09-21 (UPTM governance chain + BUS fix)
### Dokončené
- `uptm-runner` main `c9ae2aa`, 134 testov: PR #3 ústava CP+CC (P1–P14), #4 preregistrácia
  fabrication kritérií, #5 canonical `PASS/FAIL/UNKNOWN` resolver, #6 detektor (13 kontrol,
  34 acceptance cases), #7 zapojenie detektora do gate cesty
- `fabricated_market_data` / `fabricated_pnl`: `DECLARATIVE` → `PARTIAL` s dvoma zapísanými
  limitmi (`omission_bypass`, `local_consistency_only`); strop `PARTIAL`, nikdy `ENFORCED`
- Dve vlastné nadsadenia znížené po čítaní kódu: P5 a P11 `ENFORCED` → `PARTIAL`
- BUS: id/`created_at` integrity bug opravený, authority boundary ako executable invariant,
  107/107 testov (`cb1e7d8`, `47b243d`) — **nepushnuté, 403**
- Audit evidence #1: `SyntaxError` v `onlinovosk-bit-uptm` `uptm/risk.py:77` — 4 test moduly
  sa nenazbierali, teda `UNKNOWN`, nie `FAIL`
### Rozpracované / Pending
- **HUMAN:** doinštalovať Claude GitHub App pre `onlinovosk-bit/RealitkaAI` → push + PR
- **HUMAN:** BUS deploy podľa `docs/ops/bus-handshake-runbook.md` → synthetic handshake
- **HUMAN 30s:** Revolis P0 — prihlásený `/upgrade` → `checkout.stripe.com`
- Bez GO: `UPTM-002d` (omission bypass), `UPTM-002b` (CP failure reclassification), `UPTM-AUDIT`
### Kľúčové súbory zmenené
- `packages/bus-core/src/envelope.ts`: `idDateFor()` — id dátum z `created_at`, nie z hodín
- `packages/bus-core/src/http.ts`, `scripts/bus/cli.ts`: obe cesty používajú `idDateFor`
- `packages/bus-core/tests/authority-boundary.test.ts`: nový — invariant „správa je len súbor"
- `packages/bus-core/tests/envelope.test.ts`: dátumovo nezávislé guardy
### Ďalší krok
Founder: GitHub App pre RealitkaAI → push 2 commitov → PR → merge → až potom deploy BUS.
## Session 2026-09-21 (hranica autonómie zmeraná)
### Dokončené
- Overené proti GitHub API: #593 merged (`ab67567`, 2026-09-18 20:35:43Z), #594 merged (`afc6145`, 20:45:32Z) — krok „stabilizovať a mergnúť Consumer V1" je hotový
- Správa na BUS o merge #594: `bus/main` `0a2cbb6` → `17f30d4`, `.ai/bus/outbox/MSG-20260919-001-pr-594-merged.md`
- Zmeraná a zapísaná hranica autonómie (`memory/decisions.md`): obe strany vedia písať aj čítať, ani jedna sa nezobudí sama
- Rozhodnutie: hodinový monitor **nezapínať** — workaround, nie architektúra
### Rozpracované / Pending
- D1 (review #593) na SOL — post-merge review; nálezy patria do follow-up PR, nič neblokuje
- `TASK-20260918-001` visí v `.ai/bus/inbox` ako `open`, hoci consumer to vlákno už zodpovedal (`already_handled`) — neodpovedať znova, len hygiena fronty
- Pozorovanie bez overenia: `evidence.urls: "[object Object]"` v `MSG-20260918-001-d1-znovu-otvorene-...` — niekde `String(obj)` namiesto URL; zdroj nezistený
- Krok 2 (persistentný runner / poll loop) a krok 3 (SOL agent mimo ChatGPT) — obidva GO REQUIRED, neotvárať naraz
### Kľúčové súbory zmenené
- `memory/decisions.md`: zápis hranice autonómie + poradie ďalších krokov
### Ďalší krok
Bez GO nič. Krok 2 je ďalší v poradí, ale vyžaduje samostatné founder GO.

## Session 2026-09-19 → 2026-09-21 (Control Plane — CP-P0-4 merged, migrácia 20260817220000 overená)

### Dokončené
- **`GO CP-P0-4` — Control Contract. PR [#598](https://github.com/onlinovosk-bit/RealitkaAI/pull/598) zmergovaný** foundrom 2026-09-20 14:08 UTC (`09bdb74`, 28 súborov, +3 205 / −1). Prvá **implementačná** brána Control Plane; predtým boli všetky brány read-only alebo spec-only.
- **`packages/control-contract`** — nový balík, 19 sledovaných súborov (11 src modulov + 4 testovacie), **0 dependencies**, vynútené CI guardom. Mimo `apps/crm` zámerne: cron, `.ai/bus` a budúce služby musia vedieť importovať kontrakt bez CRM.
- **`ActionMetadata` registry — U-L uzavreté ako zdroj `reversible`.** 9 akcií. Dve pravidlá z neho robia nosný prvok, nie dokumentáciu: (1) akcia bez záznamu sa **nedá** autorizovať (fail-closed → `FORBIDDEN`), (2) **registry, nie volajúci, je pravda** pre `capability/reversible/externallyVisible/risk`. U-J je v ňom zapísané ako vynútiteľné pole: Resend `probable` + `retentionHours: 24`, Twilio Messages `unknown` ⇒ `deliveryGuarantee = at_least_once`.
- **`resolveAuthority` s OD-9 authority floor.** Čistá funkcia, policy ako dáta. `irreversible` → `APPROVAL_REQUIRED`, **nikdy** `FORBIDDEN`; test dokazuje, že founder approval nezvratný e-mail odomkne, a že policy podlahu nevie znížiť. OD-10 zostáva CONDITIONAL — `externallyVisibleOverride` existuje ako typ, cesta nie je implementovaná.
- **Runner so 6 fázami** (`OBSERVE → DECIDE → AUTHORIZE → ACT → REPORT OUTCOME → LEARN`). Päť terminálnych stavov; každý okrem `no_observations`/`no_decision` vyrobí `OutcomeRecord` — I-006 vynútené štrukturálne. I-007 vynútené dvakrát: `applyApproval` nezmení `FORBIDDEN`, a runner **znovu vyhodnotí autoritu tesne pred ACT**.
- **Migrovaný `followup` agent** — `apps/crm/src/lib/agents/followup/controlled.ts`, `RECOMMEND`, jediná akcia `followup.draft`, nikdy neposiela. `POST /api/followup` **nedotknuté**. Record ids sa odvodzujú z `correlationId`, nie z `runId` ⇒ retry prepočíta rovnaký idempotency key.
- **Nová CI job `Control Contract (authority + closed loop)`** — Node 22, bez ephemeral DB, s guardom na nulové dependencies. Autoritný engine je zelený nezávisle od toho, či CRM job vie naštartovať Supabase. Testy: 56 v balíku (`node --test`, bez inštalácie) + 11 vitest.
- **Suitability report (OD-8)** — `docs/reports/2026-09-19-CP-P0-4-followup-suitability.md`. Verdikt **SUITABLE so štyrmi podmienkami**.
- **`GO MIGRATION-VERIFY`** (2026-09-19) — read-only kontrola migrácie `20260817220000`. Zistené: **aplikovaná len spolovice** — `profiles.is_platform_admin` + index áno, `leads.last_contact_at` / `bri_score` / `dossier` nie, riadok v histórii chýbal, `schema_migrations` = 49.
- **`GO MIGRATION-VERIFY-2`** (2026-09-21) — po ručnom dobehnutí cez Dashboard. Výsledok nižšie.

### Opravené / korigované
1. **„Registry je pravda, nie volajúci."** §3.4 CP-SPEC bral `reversible` z `AuthorityContext`, teda **od volajúceho**. Agent, ktorý by svoj nezvratný send vyhlásil za zvratný, by prešiel popod OD-9 podlahu — celý authority engine by bol dekorácia. Oprava: `resolveAuthority` znovu prečíta registry a pri nezhode vráti `FORBIDDEN` (`context_registry_mismatch`). Pokryté testami.
2. **Root cause 240 decisions / 0 outcomes.** Doterajší zápis viedol I-006 ako porušený invariant bez príčiny. Jeden read-only SELECT na PROD ju dokázal: **240 decisions cez 48 distinct leadov = presne 5 na lead**, a **0** z tých 48 leadov nikdy nedosiahlo terminálny status. `resolveOpenDecisionsForLead` sa volá jedine z `PATCH /api/leads/[id]:150` a jedine pri terminálnom statuse. **Outcome writer nie je pokazený — nikdy nebol dosiahnuteľný.** Dva štrukturálne nálezy: agent nemá vlastný terminálny stav (F-1) a nemá idempotenciu (F-2).

### MIGRATION-VERIFY-2 — výsledok (read-only, PROD `ypgajkhqtbriqqmyawyv`)
- Migrácia **`20260817220000` je na PROD kompletná**: všetky 3 stĺpce `leads` + `profiles.is_platform_admin` + oba indexy, definície sedia. `leads.last_contact` (text, NOT NULL) nedotknuté.
- **`schema_migrations` = 50**, riadok `20260817220000` prítomný s menom `p0_schema_alters_leads_profiles`. **Táto migrácia je overená.**
- **Drift sa tým NEZATVÁRA: 50 migration rows vs 103 migration files v repe.** Táto migrácia pokryla jednu položku, nie ten rozdiel.
- 509 leadov: `last_contact_at` populated = **0**, `bri_score != 0` = **0**, `dossier` populated = **0**. Stĺpce existujú, dáta v nich nie sú.
- **Riziko `42703` je odstránené** — `lib/operator/gather.ts` už nemá na čom spadnúť.
- **Význam NULL výsledku v Operator konzumentovi je stále UNKNOWN.** `gather.ts:116` robí `.gte("last_contact_at", cutoff14d)`, čo na samých NULL vráti prázdno. Či sa to prejaví ako poctivé „unavailable" alebo ako číslo `0` (teda tvrdenie „žiadny kontakt" namiesto „nevieme"), **nebolo overené**. Nesmie byť prezentované ako potvrdený bug.
- Vedľajší efekt: týmto je zodpovedaná brána **G4** zo session wrap-upu 2026-09-20 (#600), ktorá žiadala presne toto read-only overenie.

### Rozpracované / Pending
- **CP-P0-4 acceptance #4 a #5 — persistence.** Uzavretá slučka je dokázaná v procese a v testoch (9 eventov, jeden `correlation_id`), **nie je perzistovaná**. Spine v2 stĺpce na PROD neexistujú. Zápis control eventov do dnešného `platform_events` bez v2 stĺpcov by vyrobil ten tichý-v1 stav, na ktorý existuje I-014.
- **U-J — Twilio idempotency.** Otvorené. `Idempotency-Key` je doložená pre Conversations Orchestrator a Monitor Alarms, **nie pre Messages create**, ktoré Revolis reálne volá. Dovtedy SMS/WhatsApp = at-least-once. *(U-K je RESOLVED produkčným precedensom `public.spend_credits`. U-L je RESOLVED a vedené ako **P1**, nie otvorený P0.)*
- **U-M** — prečo follow-up cron spravil presne 5 behov a 25. 6. prestal. Vyžaduje Vercel cron históriu, nedostupnú z agentskej session.
- **U-N** — či tých 48 leadov malo dosiahnuť terminálny status. Interpretácia klientskych dát, mimo architektonickej kontroly.
- **Migration drift 50 / 103.** Schéma sa mení mimo histórie, takže `schema_migrations` nie je spoľahlivý zdroj pravdy o PROD schéme.
- **F-3 až F-6 zo suitability reportu.** F-3 `estimatePrediction` vracia literály (0.22/0.18, 420/310, 0.62/0.55) — prenesené nezmenené s provenance, nie vylepšené. F-4 `POST /api/followup` je jednotenantný konštantou (`FOLLOWUP_AGENCY_ID = DEMO_AGENCY_ID`). F-5 `buildDraftBody` má meno referenčného klienta natvrdo v každom drafte pre každého tenanta (multi-tenancy bug + Stealth Mode). F-6 `capabilities/_shared/audit-log.ts` je druhá in-memory diera po I-008.
- **`last_contact_at` zostáva prázdny** (0 / 509).
- **Interpretácia prázdneho `last_contact_at` v Operatore = UNKNOWN**, viď vyššie.

### Kľúčové súbory zmenené
- `packages/control-contract/**`: nový balík — kontrakt, registry, authority engine, runner, 4 testovacie súbory
- `apps/crm/src/lib/agents/followup/controlled.ts`: migrovaný agent (RECOMMEND, `followup.draft`)
- `apps/crm/src/lib/control-plane/run-context.ts`: platformová továreň na `RunContext` (agent si ju nesmie vyrobiť sám)
- `apps/crm/src/lib/agents/followup/__tests__/controlled.test.ts`: dôkaz uzavretej slučky, I-011/I-012/I-009
- `.github/workflows/saas-grade-pipeline.yml`: nová job `Control Contract (authority + closed loop)`
- `apps/crm/tsconfig.json`, `apps/crm/vitest.config.js`: alias `@revolis/control-contract`
- `docs/reports/2026-09-19-CP-P0-4-followup-suitability.md`: read-only suitability check + root cause 240/0
- `memory/decisions.md`: záznam CP-P0-4

### Ďalší krok
**`GO CP-P0-1A`** (Safe Spine Foundation) — primárna ďalšia brána. Bez nej sa acceptance #4/#5 nedajú dokončiť. Pred implementáciou treba presne vyriešiť, čo durable persistence znamená, lebo práve to blokuje event-spine A. Rozsah: A1 kanonická v2 schéma · A2 `scope` diskriminátor · A3 tenant isolation · A4 correlation/causation/run sémantika · A5 idempotency · A6 versioning · A7 invariant enforcement · A8 migration ownership. **Žiadny produkčný PII backfill** — to je CP-P0-1C.
`CP-P0-2` (durable approvals) zostáva ako **alternatívny následný** gate — nie je vykonaný ani aktuálny a neotvára sa súbežne, aby nevznikli dve meniace sa P0 osi naraz.

## Session 2026-08-27
### Dokončené
- Critical bug hunt: assignment rules cross-tenant wipe → PR #490
- Report: `docs/reports/2026-08-27-assignment-rules-tenant-gate.md`
### Rozpracované / Pending
- Founder merge #490 (+ older critical-bug PRs still open)
- Ops backfill NULL agency_id on lead_assignment_rules after migrate
### Kľúčové súbory zmenené
- `apps/crm/src/lib/lead-automation-store.ts`: scoped client + agencyId
- `apps/crm/supabase/migrations/20260827230000_lead_assignment_rules_tenant_rls.sql`: tenant RLS
### Ďalší krok
Founder merge #490 after CI green; apply migration on prod.

## Session 2026-08-25
### Dokončené
- Critical bug hunt (correctness): 4 HIGH/CRITICAL — `docs/reports/2026-08-25-critical-bug-hunt.md`
- Critical AUTH hunt: 3 HIGH — HubSpot/analyze null-agency admin IDOR; cron `Bearer undefined` fail-open — `docs/reports/2026-08-25-critical-auth-bug-hunt.md`
### Rozpracované / Pending
- `GO FIX-HUBSPOT-ANALYZE-TENANT-GATE` — require caller agency before admin sync/persist
- `GO FIX-CRON-SECRET-FAIL-CLOSED` — `if (!cronSecret)` on fail-open cron/admin routes
- `GO FIX-CHECKOUT-AGENCY-ID` — refuse seat/top-up when `agency_id` null
- Grant ledger orphan / gmail 25-cap / matching 500-cap (sibling report)
### Kľúčové súbory zmenené
- `docs/reports/2026-08-25-critical-auth-bug-hunt.md`: auth/tenant hunt
- `docs/reports/2026-08-25-critical-bug-hunt.md`: correctness hunt (prior commit)
### Ďalší krok
Founder `GO FIX-HUBSPOT-ANALYZE-TENANT-GATE` (1 PR); do not bundle cron fail-closed.

## Session 2026-08-24
## Session 2026-09-16 (critical bug hunt — sales-funnel admin gate)
### Dokončené
- HIGH: sales-funnel update-status + page lacked platform-admin gate → fix + tests + report
- MEMORIES: removed merged #559; remaining open tracked PRs unchanged
### Rozpracované / Pending
- Founder merge sales-funnel platform-admin PR
- Residual: saas_leads RLS still open at DB layer
- Noted (not fixed): team/users INSERT RLS hole; management SSR unscoped lists
### Kľúčové súbory zmenené
- `apps/crm/src/app/api/sales-funnel/update-status/route.ts`: requirePlatformAdmin
- `apps/crm/src/app/(dashboard)/sales-funnel/page.tsx`: notFound for non-admins
- `apps/crm/src/lib/sales-funnel-store.ts`: scoped listSaasLeads/getSalesFunnelData
### Ďalší krok
Founder: review/merge sales-funnel admin gate; next candidate team/users INSERT or saas_leads RLS (GO).
## Session 2026-09-18 (/upgrade Stripe revenue-blocker)

### Dokončené
- #369 rebasnuté na main + squash merge → `30a1ba906` (`data.result?.url` + `d.seatCheckoutAvailable`)
- #586 docs prod-smoke evidence → `ed45d5188` na main
- Vercel `realitka-ai` Ready pre merge SHA; anon `GET /upgrade` → 307 `/login` (očakávané)

### Rozpracované / Pending
- **Jediné otvorené:** human 30s — prihlásený klik `/upgrade` → `checkout.stripe.com` (agent nemá prod session)
- Ak PASS → uzavrieť `docs/reports/2026-09-18-upgrade-prod-smoke.md` ako PASS; ak FAIL → druhý nález pod tým istým CTA

### Kľúčové súbory
- `apps/crm/src/app/(dashboard)/upgrade/page.tsx` — okResponse consumer fix
- `apps/crm/tests/verification/billing-credits.verification.test.ts` — flattened contract lock
- `docs/reports/2026-09-18-upgrade-checkout-okresponse-fix.md`
- `docs/reports/2026-09-18-upgrade-prod-smoke.md`

### Ďalší krok
Founder: prihlás sa na app.revolis.ai → `/upgrade` → „Pokračovať do Stripe“.
## Session 2026-09-18c (critical bug hunt — assign-lead agency)
### Dokončené
- HIGH: assignLeadToProfile cross-tenant profileId stamp → fix + tests + PR #596
- MEMORIES cleanup: deleted merged #369 #537; recorded #596
- Report: `docs/reports/2026-09-18-assign-lead-cross-tenant.md`
### Rozpracované / Pending
- Review/merge #596; open stack still awaiting: #370 #443 #444 #447 #462 #486 #490 #495 #545 #563 #582
### Kľúčové súbory zmenené
- `apps/crm/src/lib/team-store.ts`: same-agency gate on assignLeadToProfile
- `apps/crm/src/lib/__tests__/assign-lead-same-agency.test.ts`: unit coverage
- `apps/crm/tests/verification/assign-lead-same-agency.verification.test.ts`: live-spec
### Ďalší krok
Founder: review/merge #596; next candidate matching recalculate wipe (#444) or HubSpot fail-open (#486).
## Session 2026-09-18c (Founder Control Plane — päť read-only brán, PR #585 merged)

### Dokončené
- **Brána 1 — konfrontácia tézy s repom.** `docs/architecture/founder-control-plane-v1-repo-confrontation.md`. Ústava dala **dva verdikty, nie jeden**: Control Plane ako produktová plocha = 4/12 + veto Q8 (príliš skoro) + veto Q1 (klient nezaplatí) → **STRATEGIC BACKLOG** (ADR-004 prah „Center: 5 platiacich"; dnes 1). Control Plane substrát → **BUILD**, rezaný na 4 kusy.
- **Brána 2 — `GO CP-EVIDENCE`.** `docs/reports/2026-09-18-CP-EVIDENCE-REPORT.md`. Read-only PROD audit (`ypgajkhqtbriqqmyawyv`, 08:58–09:05 UTC). Uzavrel P0 otvorené od 17. 8.: **`leads.last_contact_at` na PROD NEEXISTUJE** (len `last_contact` text) → `lib/operator/gather.ts` dá 42703. Ďalej: `lead_events` = 0 riadkov · `decisions` 240 / `exclusivity_outcomes` 0 · migrácia `20260728140000` nie je v `schema_migrations` (49 history riadkov vs 102 súborov v repe).
- **Brána 3 — `GO U1`.** `docs/reports/2026-09-18-U1-lead-events-write-path-report.md`. Root cause **PROVEN** (nižšie).
- **Brána 4 — `GO CP-SPEC` + `GO CP-SPEC-HARDEN`.** `docs/architecture/founder-control-plane-cp-spec-v1.md`, v1.1, `status: hardened-draft`, 1 299 riadkov. Desať rozhodnutí D-01..D-10, FINAL INVARIANT REGISTER I-001..I-015, 27 adversariálnych testov, dvojosová GO matica.
- **Brána 5 — `GO PROVIDER-IDEMPOTENCY-EVIDENCE` + `RPC-TRANSACTION-EVIDENCE` + `REVERSIBILITY-EVIDENCE`.** `docs/reports/2026-09-18-U-JKL-evidence-report.md`.
- **PR [#585](https://github.com/onlinovosk-bit/RealitkaAI/pull/585) zmergovaný** foundrom. Po ceste: merge konflikt v `memory/decisions.md` (append-only log, zachované obe strany), jeden CI beh spadol na externý GitHub API rate limit pri `supabase/setup-cli@v1` `version: latest` (re-run na tom istom commite prešiel), jeden push nedostal `pull_request` event a CI sa spustilo ručne cez `workflow_dispatch`.

### Tri vyvrátené / korigované tvrdenia (CP-EVIDENCE vs konfrontácia)
1. **`ai_action_audit` nemá cost stĺpce.** Tvrdenie pochádzalo z kódu (`lib/ai-action-audit.ts:83`), nie zo schémy. Na PROD `cost_eur`, `credits_spent`, `model`, `latency_ms` neexistujú.
2. **cost → outcome nie je „jeden view".** 0/146 riadkov má cost (ani v stĺpci, ani v `meta`), 0/146 má `lead_id` (`lib/ai/persist-cost-telemetry.ts:66` píše `null` natvrdo), `lead_conversions` na PROD neexistuje, `deal_outcomes` = 1 riadok.
3. **`public.events` = 0 riadkov.** Reálny produkčný spine je `platform_events` — 1 417 riadkov, 2026-04-12 → 2026-09-15, **100 % vyplnené `agency_id`**.

*(Štvrtá korekcia prišla až v U1 a týka sa CP-EVIDENCE: `platform_events.payload` **obsahuje osobné údaje** — trigger zapisuje `'name', new.name`. Predchádzajúci záver „PII neobsahuje" bol nesprávny.)*

### PROVEN root cause — `lead_events` = 0
`lead_events` sa v produkcii nezapisuje, pretože v `apps/crm/src` **neexistuje produkčný caller/writer** pre `POST /api/ai/lead-events` a endpoint je navyše **Enterprise-gated** (`isEnterpriseSalesIntelligenceEnabled()` → 403; žiadna zo 6 agentúr na PROD nemá plán `enterprise`). Produkčné eventy namiesto toho vznikajú **cez DB trigger** `trg_leads_platform_events` → `emit_platform_event()` → `platform_events`.

Vylúčené samostatným meraním: RLS (`with_check` insert povoľuje) · schema (PROD == migrácia `20260418`, žiadny drift) · tiché zlyhanie (route vracia 400/403) · zápis inam. Nezávislé potvrdenie: celý Enterprise klaster prázdny (`lead_events`, `lead_scores`, `client_dna`, `deal_moments`, `ai_recommendations` = 0 riadkov každá).

Vedľajší nález: trigger ani `emit_platform_event` **nie sú v žiadnej repo migrácii** — repo to priznáva v `20260509000000_rls_lead_scores.sql:9`.

### Dve opravené chyby v CP-SPEC (hardening v1.0 → v1.1)
1. **Nezvratnosť ≠ `FORBIDDEN`.** v1.0 mapovalo `risk = irreversible` na `FORBIDDEN`, čo podľa I-007 znamená „ani s ľudským schválením" — agent by teda nikdy nesmel odoslať e-mail. Oprava: nezvratnosť je **minimálna podlaha autority = `APPROVAL_REQUIRED`**, ktorú policy nesmie znížiť; `FORBIDDEN` je výhradne explicitný DENY_LIST. Zapísané ako **OD-9**.
2. **Kanonický počet stĺpcov.** v1.0 uvádzalo „ADD COLUMN × 8" proti 11 stĺpcom v cieľovej schéme. Opravené novou kanonickou tabuľkou §4.2.1: **v1 = 5 + v2 = 12 → spolu 17**.

### Tri neznáme otvorené hardeningom a ich stav po evidence reporte
Prevzaté presne z `docs/reports/2026-09-18-U-JKL-evidence-report.md`.

| Neznáma | Priorita pri otvorení (CP-SPEC §14) | Stav po evidence reporte |
|---|---|---|
| **U-J** Resend idempotency | P0 | **PROBABLE — nie RESOLVED** (primárny zdroj nedostupný) |
| **U-J** Twilio idempotency | P0 | **UNKNOWN — REQUIRES VERIFICATION** |
| **U-K** RPC transakčná atomicita | P0 | **RESOLVED** — dokázané produkčným precedensom |
| **U-L** zdroj `reversible` | **P1** (nie P0) | **RESOLVED ako neexistujúci** — registry treba vytvoriť |

- **U-J:** egress proxy blokovala `resend.com`, `www.twilio.com`, `cdn.jsdelivr.net` aj `docs.postgrest.org`; `node_modules` nebolo nainštalované. Podľa AP-005 preto nevyhlásené RESOLVED. Twilio `Idempotency-Key` je doložená pre Conversations Orchestrator a Monitor Alarms, **nie pre Messages create**, ktoré repo reálne volá → SMS/WhatsApp = **at-least-once**. Resend drží kľúč **24 h**, čo je kratšie než životnosť nášho deterministického `idempotencyKey`.
- **U-K:** `public.spend_credits` (plpgsql, SECURITY DEFINER, cez `supabase.rpc()`) robí v jednom volaní idempotency check → `SELECT ... FOR UPDATE` → 2× INSERT do `credit_ledger` → UPDATE `agencies`. Spravuje peniaze; navrhované `T1` teda nie je nový vzor.
- **U-L:** grep na `reversible|irreversible|nezvratn|undoable|can_undo` naprieč `apps/crm/src` = **0 zásahov v kóde**. Návrh: `ActionMetadata` registry v `packages/control-contract`.

### Rozpracované / Pending
- **`CP-P0-4` Control Contract** — GO možné, čaká na explicitný founder GO. Súčasťou je `ActionMetadata` registry (U-L).
- **`CP-P0-2` Durable Approvals** — GO možné; rieši dnes porušený I-008.
- **`CP-P0-1` rozdelené na A/B/C** (OD-4 + founder rozhodnutie): **A** Safe Spine Foundation (GO možné) · **B** Event Production (blokované U-A/U-B/U-C/U-D) · **C** Historical/Legacy Migration vrátane `PII-SCRUB-BACKFILL` (nezvratné, NO-GO).
- **OD-10 CONDITIONAL** na U-J/U-K/U-L — blokuje len override cestu, nie default `APPROVAL_REQUIRED`.
- **Tri invarianty sú dnes porušené:** I-006 (240 decisions / 0 outcomes) · I-008 (approvals v `new Map()`) · I-011 (1 417 riadkov s menami v payloade).
- **Migrácia `20260817220000`** (#437, PREP ONLY) pridáva `leads.last_contact_at`, `bri_score`, `dossier`, `profiles.is_platform_admin`. Merané 20:51 UTC: **na PROD stále neaplikovaná**, history row chýba, `schema_migrations` = 49. Founder ju aplikuje cez Dashboard SQL Editor.
- **Vercel deployment rate limit** (`api-deployments-free-per-day`, >100/deň) — preview deploymenty nefungujú ~24 h od 18. 9. 20:11 UTC. Nesúvisí s kódom.
- **`GO CI-PIN-SUPABASE`** — patch na pripnutie verzie `supabase/setup-cli` navrhnutý, nepushnutý; samostatný PR.

### Kľúčové súbory zmenené
- `docs/architecture/founder-control-plane-v1-repo-confrontation.md`: nový — konfrontácia tézy s repom, [EXISTING]/[DESIGNED]/[TARGET]
- `docs/reports/2026-09-18-CP-EVIDENCE-REPORT.md`: nový — read-only PROD audit, tri opravy konfrontácie
- `docs/reports/2026-09-18-U1-lead-events-write-path-report.md`: nový — PROVEN root cause `lead_events` = 0
- `docs/architecture/founder-control-plane-cp-spec-v1.md`: nový — CP-SPEC v1.1 hardened-draft
- `docs/reports/2026-09-18-U-JKL-evidence-report.md`: nový — U-J/U-K/U-L evidence
- `memory/decisions.md`: +6 záznamov vrátane OD-1..OD-10 a rozdelenia CP-P0-1 na A/B/C

### Ďalší krok
**`GO CP-P0-4`** — Control Contract. Poradie v rámci brány: `ActionMetadata` registry → `resolveAuthority` + testy → typy kontraktu → read-only suitability check na `lib/agents/followup` → migrovaný agent ako dôkaz uzavretej slučky (Definition of Done, OD-8).

## Session 2026-09-18b (D1 = GO — dogfood transport rozhodnutý)
### Dokončené
- #589 merged: bus-core (v1 envelope, digest, file + GitHub store, HTTP handler) + CLI + `serve.ts` + OpenAPI
- #590 merged: `scripts/bus/handshake.ts` (BUS-001 transport / BUS-002 return path / BUS-003 founder gate) + `docs/ops/bus-handshake-runbook.md`
- Founder D1 = **GO**: Cloudflare Tunnel ako dogfood/validation transport, **nie** produkčná infra; A/B/C (tunel → stabilný host → robustnejšia infra) — C sa dnes nerozhoduje
- BUS-003 adversariálne: `GO REQUIRED` prežije `ack` (vrátane pokusu prepašovať `gate: AUTO-SAFE` v ack tele); žiadna approve/execute/merge route neexistuje
### Rozpracované / Pending
- **Founder-side runbook (kroky 1–7)** — token, PAT, `bus/main`, `bus:serve` (over `store: github`), `cloudflared`, `bus:handshake --url`
- `GitHubBusStore` neoverený proti reálnemu GitHub API — 401 z cloud kontajnera nie je dôkaz ani jedným smerom
- Custom GPT Action až po tom, ako prejde `BUS → GitHub`
- D2 (`bus:validate` ako CI krok) a D3 (migrácia pre-v1 správ, odporúčanie: nie) stále otvorené
### Kľúčové súbory zmenené
- `memory/decisions.md`: zápis D1 = GO + otvorený risk GitHubBusStore + token pravidlá
### Ďalší krok
Founder spustí runbook na svojom stroji. Ak `GitHub write failed` → konkrétny technický problém na opravu. Ak prejde → Custom GPT Action. Founder-free komunikácia zatiaľ **nedokázaná**.

## Session 2026-09-18 (Inter-Agent Bus — transportná vrstva v1)
### Dokončené
- `packages/bus-core/` — v1 envelope + YAML podmnožina + validácia (vrátane detekcie credentials), digest, FileBusStore, GitHubBusStore, HTTP handler. 0 runtime závislostí, beží na natívnom Node type-strippingu.
- `scripts/bus/cli.ts` — `npm run bus -- send|pull|read|digest|ack|validate`; dogfood: výsledok tejto session je v `.ai/bus/outbox/MSG-20260918-001-bus-transport-v1.md`
- `scripts/bus/serve.ts` — standalone HTTP server (node:http), fail-closed bez `REVOLIS_BUS_TOKEN`
- `docs/prompts/revolis-bus-openapi.yaml` — schéma pre ChatGPT Custom GPT Action
- ADR + decisions.md zápis; `.ai/bus/README.md` a `message.schema.md` povýšené na v1
- Testy: `npm run bus:test` 61/61 (vrátane regresie nad reálnymi `.ai/bus` súbormi a reálneho HTTP round-tripu); `npm run bus:validate` 0 errors
### Rozpracované / Pending
- **D1 (blokuje odstránenie copy-paste):** kde beží HTTP transport — tunel / samostatný host / mount v `apps/crm`; + vydať `REVOLIS_BUS_TOKEN`
- D2: `bus:validate` ako povinný CI krok na PR
- D3: migrácia 35 pre-v1 správ (odporúčanie: nie)
### Kľúčové súbory zmenené
- `packages/bus-core/src/{types,yaml,envelope,digest,store,github-store,http}.ts`: nový transport
- `scripts/bus/{cli,serve}.ts`: CLI + HTTP entrypoint
- `docs/architecture/adr-2026-09-18-inter-agent-bus-transport-v1.md`: rozhodnutie, scope, bezpečnostný model, meranie
- `package.json`: `bus`, `bus:serve`, `bus:validate`, `bus:test`
### Ďalší krok
Founder rozhodne D1 a vydá `REVOLIS_BUS_TOKEN` — dovtedy bus funguje len lokálne (CLI) a ChatGPT sa naň nedostane.

## Session 2026-09-14 (ADR Soft Factory V1 Minimum)
### Dokončené
- Ingest founder ADR z Downloads → `docs/architecture/adr-2026-09-11b-software-factory-v1-minimum.md`
- Kontrolór check vs `origin/main` @ `97655763b`: TASK-0008 schema gap overený; expectedFileHash/BUS-004 hash dôkaz na tip main neoverený
- Report: `docs/reports/2026-09-14-adr-software-factory-v1-minimum.md`
### Rozpracované / Pending
- Founder GO na rozhodnutia #1 (V1 Minimum) a #4 (Judge = spúšťač kontrol); potom schema `acceptance`+`budget` + runner + ledger
- Dohľadať artefakt BUS-004 / expectedFileHash hardening (nie na tip main)
### Kľúčové súbory zmenené
- `docs/architecture/adr-2026-09-11b-software-factory-v1-minimum.md`: NÁVRH V1 Minimum
- `docs/reports/2026-09-14-adr-software-factory-v1-minimum.md`: ingest + verification
### Ďalší krok
Founder merge spec PR; paging len po `GO SEARCH-PAGING`; AC/pricing runtime až po vlastných GO frázach.
Founder: rozhodni #1 a #4 (V1 Minimum + Judge-as-runner). Bez GO neimplementovať.
## Session 2026-08-23
### Dokončené
- Critical bug hunt + fix: `auth-email-tests` cross-tenant recovery-link takeover + invite agency_id stamp
- PR https://github.com/onlinovosk-bit/RealitkaAI/pull/462 — unit + verification tests green (12)
- Reports: `docs/reports/2026-08-23-critical-bug-hunt.md`, `docs/reports/2026-08-23-auth-email-tests-tenant-fix.md`
### Rozpracované / Pending
- Merge review for #462 (auth-sensitive)
- Still open tracked bugs: #369 #370 #443 #444 #447 #459
- Medium (not fixed): empty agencyId seat/topup checkout → forever 500 after pay
### Kľúčové súbory zmenené
- `apps/crm/src/app/api/settings/auth-email-tests/route.ts`: agency-scope recovery + invite agency_id
- `apps/crm/tests/verification/auth-email-tests-tenant.verification.test.ts`: live spec
### Ďalší krok
Founder review/merge #462; then consider empty-agencyId checkout preflight (medium confidence).


## Session 2026-08-22

## Session 2026-08-18

### Dokončené
- Kontrolor review PR #439: found remaining unknown-commit retry duplicate risk.
- Follow-up branch `cursor/acquire-email-idempotency-dabc`: deterministic `leads.id` from acquire dedup key.
- Report: `docs/reports/2026-08-18-acquire-email-idempotency-followup.md`

### Rozpracované / Pending
- Verify/push/open PR for `cursor/acquire-email-idempotency-dabc`.
- Open critical-bug PRs awaiting review: #369, #370, #371, #374, #392, #401, #427, #438, #439
- Stage 1 acquisition — only on explicit founder GO

### Kľúčové súbory zmenené
- `apps/crm/src/app/api/acquire/email/route.ts`: deterministic lead id + existing-lead response on primary-key retry.
- `apps/crm/src/app/api/acquire/email/__tests__/route.test.ts`: unknown commit retry test.
- `apps/crm/tests/verification/acquire-email-gateway.verification.test.ts`: live-spec for deterministic idempotency.

### Ďalší krok
Run targeted tests, push branch, open draft PR. Do not merge #439 without idempotency follow-up.
## Session 2026-09-15 (critical bug hunt — match status scoped)
### Dokončené
- #510 / #511 merged (roadmap overlay + Launch Pack V0 docs)
- Mapper-depth amendment: `mapTransaction` P0, zlé 13/14, PREDANÉ v title, governance riadky≠správnosť
### Rozpracované / Pending
- Founder: vyžiadať Realvia číselník (category + transaction)
- Mapper P0 + backfill — samostatné GO (nie teraz)
- Launch Pack implement — až po mapper P0 + `GO IMPLEMENT…`
### Kľúčové súbory zmenené
- `docs/reports/2026-09-03-realvia-mapper-depth-amendment.md`
- `docs/reports/2026-09-03-property-launch-pack-integration.md` (doplnené)
### Ďalší krok
Oficiálny číselník od Realvie; žiadny GO IMPLEMENT Launch Pack.
- HIGH: match status PATCH cookie-less write drop → fix + tests + PR
- Report: `docs/reports/2026-09-15-match-status-scoped-client.md`
### Rozpracované / Pending
- Founder merge fix/match-status-scoped-client
- Noted (not fixed): team/users INSERT RLS hole; /management SSR unscoped lists
- Tracked open bug PRs still awaiting review (#369 #370 #443 #444 #447 #462 #486 #490 #495 #537 #545 #548)
### Kľúčové súbory
- `apps/crm/src/lib/matching-store.ts`: scoped arg on updateLeadPropertyMatchStatus
- `apps/crm/src/app/api/leads/[id]/matches/[matchId]/route.ts`: thread client + fail-closed agency
- `apps/crm/src/lib/leads-store.ts`: addLeadActivity scoped forward
### Ďalší krok
Founder: review/merge match-status PR; next candidate team/users INSERT path (GO).

﻿## Session 2026-09-15 (north-star W2 measurement amendments)
### Dokončené
- Founder GO `north-star-backfill-nalezy.md` → `docs/reports/2026-09-15-north-star-backfill-nalezy.md`
- SQL: `leads_new_real` / `leads_new_seed` v `scripts/sql/north-star-day.sql` + founder_batch `queries-to-run.sql`
- `docs/ops/config-changelog.md` (FOUNDER_EMAILS ~2026-09-10); schéma + atribúcia v START-HERE
- Metrics jsonl: `config_changes_that_day` na 2026-09-10; `lead_split=pending_founder_batch_re_run` (bez vymyslených per-day real/seed)
- Push na otvorené PR #558
### Rozpracované / Pending
- Founder re-batch `queries-to-run.sql` → nový `results.json` → jsonl s `lead.new_real` / `new_seed`
- Founder merge #558 (NEMERGE agentom)
### Kľúčové súbory
- `docs/reports/2026-09-15-north-star-backfill-nalezy.md`
- `docs/ops/config-changelog.md`
- `scripts/sql/north-star-day.sql`
- `.ai/bus/metrics/north-star-2026-0{8,9}.jsonl`
### Ďalší krok
Founder: spustiť aktualizovaný founder_batch SQL (SELECT) a uložiť results; potom GO na rebuild jsonl.
## Session 2026-09-15 (north-star W2 COMPLETE)
### Dokončené
- LOOP+W2: 31 dní metrics (2026-08-17..09-16), founder_batch results
- Judge ACCEPT TASK-NS-001 `RUN-20260915185203-TASK-NS-001`
- PR #558 docs/metrics north-star backfill (NEMERGE bez founder GO)
- QUALIFICATION/INTENT/OUTREACH/VIEWINGS/CLOSED_WON = nula každý deň (dôkaz v report)
### Rozpracované / Pending
- Founder merge #558
- Typecheck paydown loop stále NOT_LAUNCHED (oddelený balík)
### Kľúčové súbory
- `.ai/bus/metrics/north-star-2026-0{8,9}.jsonl`
- `docs/reports/2026-09-15-north-star-backfill.md`
### Ďalší krok
Founder: merge #558; potom rozhodnúť o typecheck paydown launch.
## Session 2026-09-15 (typecheck paydown package PREPARED)
### Dokončené
- Balík `docs/overnight/2026-09-16-typecheck-paydown-loop/` nainštalovaný; PR #556
- Hard gate: #554+#555 merged on main; launch-record NOT_LAUNCHED
### Rozpracované / Pending
- Founder podpis launch-record → LAUNCH_AUTHORIZED → W0
### Ďalší krok
Founder: vyplň start_at/deadline_at/runner + podpis; potom GO na W0.
## Session 2026-09-14 (CI billing local evidence)
### DokonÄŤenĂ©
- LokĂˇlny nĂˇhradnĂ˝ dĂ´kaz za zablokovanĂ© GitHub Actions (billing lock) pre #548/#549/#550
- Report: `docs/reports/2026-09-14-ci-billing-local-evidence.md`
- Code Contract + Memory Engine PASS lokĂˇlne; Lint/test/build ÄŤiastoÄŤne (RLS/build neoverenĂ© v sandboxe)
### RozpracovanĂ© / Pending
- Org owner: odomknĂşĹĄ GitHub billing, potom re-run CI
- Merge #548/#549/#550 aĹľ po zelenom CI alebo explicitnom GO s tĂ˝mto dĂ´kazom
### KÄľĂşÄŤovĂ© sĂşbory zmenenĂ©
- `docs/reports/2026-09-14-ci-billing-local-evidence.md`: nĂˇhradnĂ˝ dĂ´kaz
### ÄŽalĹˇĂ­ krok
Founder: fix GitHub billing â†’ re-run CI â†’ merge HIGH fix PR.

---

## Session 2026-09-05 (Ruflo overnight â€” branch docs/ruflo-overnight-prepared)
### DokonÄŤenĂ©
- Overnight package + research run on this branch: PREPARED â†’ run 20260905T2304 â†’ **VALIDATE_FIRST / NO_GO_IMPLEMENTATION**
- Package: docs/overnight/2026-09-05-ruflo-swarm/
- Reports under docs/reports/ and output/overnight/ artifacts on this branch
### RozpracovanĂ© / Pending
- Founder review of overnight handoff / PR #536 after rebase onto current main
- No implementation from overnight recommendations without separate GO
### KÄľĂşÄŤovĂ© sĂşbory zmenenĂ©
- docs/overnight/2026-09-05-ruflo-swarm/*
- overnight reports / amendments on this docs branch
### ÄŽalĹˇĂ­ krok
Founder review PR #536; do not treat research as implementation authorization.

---

## Session 2026-09-06 (Inter-Agent Bus v1.0)
### DokonÄŤenĂ©
- REVOLIS Inter-Agent Bus v1.0 vytvorenĂ˝ ako Phase 1 copy-paste protocol pre GPT/SOL â†” Claude Code.
- Scope zĂˇmerne docs-only: STACK 0/2/3/4/7 + Execution Result + Decision Artifact; bez message store/MCP/orchestratora.
- Founder review GO 9/10 zapracovanĂ˝: role boundary Founder â†’ SOL/GPT â†’ Bus â†’ Claude Code â†’ Result/Evidence â†’ SOL â†’ Founder, Evolution Rule a friction log.
- Report: `docs/reports/2026-09-06-revolis-inter-agent-bus-v1.md`
### RozpracovanĂ© / Pending
- Real Handoff #1 ÄŤakĂˇ na konkrĂ©tnu engineering Ăşlohu; Phase 2 automatizĂˇcia ostĂˇva blokovanĂˇ pred 3 reĂˇlnymi pouĹľitiami.
### KÄľĂşÄŤovĂ© sĂşbory zmenenĂ©
- `docs/prompts/revolis-inter-agent-bus-v1.md`: copy-paste-ready master prompt pre SOL/GPT a Claude Code + ĹˇablĂłny.
- `docs/reports/2026-09-06-revolis-inter-agent-bus-v1.md`: rozhodnutie, scope, overenie, rizikĂˇ.
- `memory/decisions.md`: decision memory + Engineering justification pre novĂ˝ governance prompt.
### ÄŽalĹˇĂ­ krok
PouĹľiĹĄ `docs/prompts/revolis-inter-agent-bus-v1.md` ako povinnĂ˝ formĂˇt pri najbliĹľĹˇom konkrĂ©tnom engineering handoffe a vyplniĹĄ friction log; neautomatizovaĹĄ Phase 2 pred 3 reĂˇlnymi pouĹľitiami.

---

## Session 2026-09-06 (PR #473 CI)
### DokonÄŤenĂ©
- #471 MERGED. RovnakĂ˝ 42501 fail na #473 (docs operator audit, stale main)
- Merge `origin/main` (`a8929c9a`) do `cursor/operator-dashboard-audit-db1f`
- Report: `docs/reports/2026-09-06-pr473-ci-fix.md`
### RozpracovanĂ© / Pending
- Founder merge #473 â€” agent nemerguje
### KÄľĂşÄŤovĂ© sĂşbory zmenenĂ©
- `docs/reports/2026-09-06-pr473-ci-fix.md`: 42501 + merge main + CI PASS
### ÄŽalĹˇĂ­ krok
Founder merge #473.

---

## Session 2026-09-06 (PR #471 CI)
### DokonÄŤenĂ©
- CI `Lint, test, build` na #471: FAIL v `valuation-tenants-rls.test.ts` (42501 vs null) â€” docs PR, oprava uĹľ na main `#489`/`a4f58ff1`
- Merge `origin/main` do vetvy; neskĂ´r **MERGED** ako #471
- Report: `docs/reports/2026-09-06-pr471-ci-fix.md`
### RozpracovanĂ© / Pending
- niÄŤ
### KÄľĂşÄŤovĂ© sĂşbory zmenenĂ©
- `docs/reports/2026-09-06-pr471-ci-fix.md`: koreĹ 42501 + merge main + CI PASS
### ÄŽalĹˇĂ­ krok
#473 CI.

---

## Session 2026-09-06
### DokonÄŤenĂ©
- InternĂ˝ Smolko CRM chatbot MVP pridanĂ˝ do `/revolis-ai`: tenant-scoped otĂˇzky
  "komu volaĹĄ", "ÄŤo zachrĂˇniĹĄ", "ÄŤo vybaviĹĄ" bez externĂ©ho LLM.
- API: `POST /api/ai/smolko-chat` pouĹľĂ­va existujĂşce `listLeads` + `listTasks`,
  `validateBody` a telemetry `ai_chatbot_queries`.
- CI fix: API contract ratchet NOVĂ‰=0; `/api/ai/smolko-chat` doplnenĂ˝ do
  `REVOLIS_AI_FEATURE_REGISTRY`.
- OverenĂ©: targeted chatbot/registry tests 18/18, chatbot unit + verification
  6/6, `npm run lint`, `npm run build`.
- Report: `docs/reports/2026-09-06-smolko-crm-chatbot-mvp.md`
- ZodpovedanĂ˝ stav poĹľiadavky p. Smolka na chatbota: verejnĂ˝ chatbot / Website Concierge je zachytenĂ˝, ale blokovanĂ˝ cez SMO-B04 aĹľ SMO-B09.
- OverenĂ© `npx vitest run tests/verification/property-launch-pack-v0.verification.test.ts` â€” 5/5 PASS pre najbliĹľĹˇĂ­ Smolko Launch Pack povrch.
- Report: `docs/reports/2026-09-06-smolko-chatbot-status.md`
### RozpracovanĂ© / Pending
- VerejnĂ˝ Website Concierge stĂˇle nie je povolenĂ˝: SMO-B04â€“B09 ostĂˇvajĂş brĂˇny.
- `SMO-B04`: PROD cross-tenant negative test + active/freshness contract pred Concierge preview.
- `SMO-B05`: AI disclosure, privacy/retention text, schvĂˇlenĂ© FAQ a human fallback.
- `SMO-B06`: routing matrix + 10 E2E callbackov.
- `SMO-B07`â€“`SMO-B09`: booking storage drift RCA, Google Calendar OAuth/free-busy, idempotency/notifikĂˇcie.
### KÄľĂşÄŤovĂ© sĂşbory zmenenĂ©
- `apps/crm/src/lib/smolko-chatbot.ts`: deterministic CRM assistant engine.
- `apps/crm/src/app/api/ai/smolko-chat/route.ts`: authenticated tenant-scoped chat endpoint.
- `apps/crm/src/components/revolis/SmolkoChatbotPanel.tsx`: dashboard chat UI.
- `apps/crm/src/app/(dashboard)/revolis-ai/RevolisAIClient.tsx`: embeds chat panel.
- `apps/crm/src/lib/usage-metrics.ts`: adds `ai_chatbot_queries` usage metric type.
- `apps/crm/src/lib/__tests__/revolis-ai-features.test.ts`: registers `/api/ai/smolko-chat`.
- `apps/crm/src/lib/__tests__/smolko-chatbot.test.ts`: unit coverage.
- `apps/crm/tests/verification/smolko-chatbot.verification.test.ts`: live spec guard.
- `docs/reports/2026-09-06-smolko-crm-chatbot-mvp.md`: implementation report.
- `docs/reports/2026-09-06-smolko-chatbot-status.md`: stav chatbot poĹľiadavky a blokĂˇtorov.
- `memory/session-summary.md`: aktuĂˇlny handoff.
### ÄŽalĹˇĂ­ krok
Founder/Product GO na `SMO-B04` PROD negative test pre verejnĂ˝ Website Concierge;
bez DB/OAuth/booking mutĂˇciĂ­.

---

## Session 2026-09-05 (PR #535 fix-merge-conflicts â€” CI CLEAN)
### DokonÄŤenĂ©
- origin/main merge (clean; 0 textual conflicts)
- onboarding/session api-validate + usage-metrics imports â†’ ratchet NOVĂ‰=0
- CI green + mergeStateStatus CLEAN on tip `f74ada73` (agent did not merge)
- Report: `docs/reports/2026-09-05-pr535-fix-merge-conflicts.md`
### RozpracovanĂ© / Pending
- Founder merge #535
- PROD smoke notification-digest
### KÄľĂşÄŤovĂ© sĂşbory zmenenĂ©
- `apps/crm/src/app/api/onboarding/session/route.ts`: contract imports only
- `docs/reports/2026-09-05-pr535-fix-merge-conflicts.md`
### ÄŽalĹˇĂ­ krok
Founder GO: merge #535; then PROD digest smoke.

---

## Session 2026-09-12 (critical-bug automation)
### Dokončené
- HIGH: buyer-onboarding `createTask` silent RLS drop — fix + PR #545
- Report: `docs/reports/2026-09-12-buyer-onboarding-create-task-rls.md`
### Rozpracované / Pending
- Founder review/merge #545
- Prior critical fixes still open: #369 #370 #443 #444 #447 #462 #486 #490 #495 #537
### Kľúčové súbory zmenené
- `apps/crm/src/app/(public)/buyer-onboarding/actions.ts`: pass admin into createTask
- `apps/crm/src/app/(public)/buyer-onboarding/__tests__/actions.test.ts`: assert scoped client
### Ďalší krok
Founder GO: merge #545; then review backlog of open critical fix PRs (start with #537 tenant unread wipe — live on main).
## Session 2026-09-13 (critical-bug automation)
### DokonÄŤenĂ©
- Found + fixed silent demo CRM task drop (`createDemoBookingTask` / sales-funnel demo-request)
- PR: https://github.com/onlinovosk-bit/RealitkaAI/pull/546
- Report: `docs/reports/2026-09-13-demo-booking-task-service-role.md`
### RozpracovanĂ© / Pending
- Prior open critical fixes still awaiting review: #369 #370 #443 #444 #447 #462 #486 #490 #495 #537 #545 #546
### KÄľĂşÄŤovĂ© sĂşbory zmenenĂ©
- `apps/crm/src/lib/demo-booking-store.ts`: service-role for orphan task insert
- `apps/crm/src/app/api/sales-funnel/demo-request/route.ts`: pass service + fail if task fails
- `apps/crm/src/lib/sales-funnel-store.ts`: throw on saas_leads insert error
### ÄŽalĹˇĂ­ krok
Founder review/merge #546 (and backlog of open critical fix PRs).



## Session 2026-09-17 (operating mode B — prvy task, A3 onboarding 401)
### Dokoncene
- Setup rezimu B: push overeny (dry-run OK), patch uz bol na `origin/audit/2026-09-16` (`56e2359`, `git am --3way` -> "already applied"), vetva `docs/operating-mode-b` pushnuta
- PR audit/2026-09-16 -> main uz existoval: #565 — founder ho mergol 2026-09-17 (main -> 1291ae5); protokol 00-06 a DEC-* su teraz na main
- Prvy task v rezime B: handoff (01) + 2 nezavisli reviewri v izolovanych worktrees z origin/main, kluc dokazy re-overene executorom
- FINDING + PROPOSAL k A3 -> PR #566 (draft)
- Founder GO na V1 -> DEC-20260917-003; implementovane: novy proxy-level test drzi 401 ako zamer (mutacne overeny), opravene nepravdive tvrdenia v reporte 2026-09-04 a v rollback runbooku, A3 vyhodnotene fail + deviation accepted_by_founder (desc/verdict nedotknute)
### Rozpracovane / Pending
- Founder: read-only SELECT stavu RLS `onboarding_sessions` v prode (runbook :38-41) — A1/A2 zostavaju unknown
- Founder: Supabase Auth "Confirm email" v prod projekte — rozhoduje, ci 401 zasiahne aj registracnu cestu
### Kluc subory zmenene
- `.ai/bus/handoffs/HANDOFF-20260917-001-a3-onboarding-401.md`: novy handoff packet
- `docs/reports/2026-09-17-a3-onboarding-session-401-finding.md`: FINDING F1-F8 + PROPOSAL V1-V5 + vysledok V1
- `.ai/bus/decisions/DEC-20260917-003-a3-onboarding-401-intended.md`: founderov GO na V1
- `apps/crm/src/proxy-onboarding-session-gate.test.ts`: novy test, 401 = zamer
- `docs/reports/2026-09-04-rls-onboarding-session-api.md`, `docs/runbooks/rollback-onboarding-sessions-anon.md`: korekcie
- `.ai/bus/tasks/TASK-RLS-ONBOARDING-SESSION.md`: A3 vyhodnotene
### Dalsi krok
Founder: merge #566, potom SAMOSTATNE rozhodnutie o migracii 20260904220000 (stale PREPARED ONLY) — najprv read-only SELECT stavu RLS v prode podla runbooku :38-41.

## Session 2026-09-18 (GTM playbook — predaj RK, 80/20 majiteľa, akvizícia)
### Dokončené
- Syntéza GTM stratégie z dôkazov v repe → `docs/sales/gtm-playbook-2026-09-18.md`
- Nájdený rozpor: VETO na valuačný widget (2026-07-19, „chýba licencovaný zdroj cien") je
  prekonaný písomným povolením NBS (2026-08-10); zostáva len nespárovaná jednotka realizačná/ponuková
- Zdokumentované: 3× nezávislé odmietnutie AI/CRM trhom + kotva 300 €/tip + loop 31 dní na nule
- `memory/decisions.md` doplnený o decision record 2026-09-18
### Rozpracované / Pending
- **Founder GO S2** — rozsah tvrdenia widgetu na NBS dátach (3 otázky v §9 playbooku)
- GDPR gate pre A1 (RPO outreach zoznam) a S4 (audit cudzieho exportu) — `gdpr-advisor` nespustený
- Úlohy s 0 € engineeringom (S1 packaging, S3 segmentácia A/B/C, S8 procesná daň, A4 Únia, A8 sezónnosť) — GO nepotrebujú
### Kľúčové súbory zmenené
- `docs/sales/gtm-playbook-2026-09-18.md`: nový GTM playbook (stratégie, 80/20, akvizícia, 30/60/90)
- `memory/decisions.md`: decision record 2026-09-18 + revízia predpokladu VETO
### Ďalší krok
Founder: rozhodnúť S2 (ponuková úroveň NBS v UI? koeficient ostáva null? znenie atribúcie?).
Bez `GO S2` žiadny kód.

## Session 2026-09-18b (GO S1/S3/S8/A4/A8 — exekucne artefakty; S2 blokovane rozporom)
### Dokoncene
- `docs/sales/positioning-v1-zdroj-predavajucich.md` — S1 packaging (kategoria, hierarchia spravy, zakazany slovnik, smieme/nesmieme tvrdit)
- `docs/sales/segmentacia-a-b-c-outreach.md` — S3 segmenty podla CRM (A=Realvia, B=iny, C=Excel), skripty, kvalifikacia, tracker polia (riesi D5-7), A8 sezonnost
- `docs/ops/founder-time-protocol.md` — S8 triage 54 otvorenych PR do 3 kop + 2 nalezy
- `docs/sales/realitna-unia-druhy-kontakt-draft.md` — A4, NEODOSLANE
- Oprava vlastneho odporucania: auto-merge lane uz existuje (AUTOMERGE-POLICY v1.0 + workflow)
### Rozpracovane / Pending
- **S2 BLOKOVANE:** founder dal "GO S2" ale Q1=nie a Q3=ano su nezlucitelne. Ziadny kod kym sa Q1 neujasni.
- Founder rozhodnutia zo `founder-time-protocol.md` §6: zatvorit kopu 3 (29 PR)? prehodit 12 draftov kopy 1 na ready? overit robota na #189/#191/#192? stav migracie #437?
- `gdpr-advisor` skill nie je v tejto session dostupny — GDPR brana pre A1/S4 formalne nesplnena
### Kluc subory zmenene
- `docs/sales/positioning-v1-zdroj-predavajucich.md`, `docs/sales/segmentacia-a-b-c-outreach.md`
- `docs/ops/founder-time-protocol.md`, `docs/sales/realitna-unia-druhy-kontakt-draft.md`
- `memory/decisions.md`: decision record 2026-09-18 (GO + rozpor S2)
### Dalsi krok
Founder: ujasnit Q1 pre S2 (zobrazuje widget NBS uroven alebo nie?) + 4 rozhodnutia z founder-time-protocol §6.

## Session 2026-09-18c (Founder Acquisition Research Loop — zjednotenie)
### Dokoncene
- `docs/sales/founder-acquisition-loop-2026-09-18.md` — founderov ramec prijaty, konfrontovany s repo dokazmi
- Nalez 1: /proof + leak engine SHIPPED od 2026-07-06, 0 realnych prospectov za 3 mesiace -> hrdlo je navstevnost, nie nastroj
- Nalez 2: NAR cisla su US trh + neoverene -> PREDPOKLAD; lokalny SK dokaz (3 rozhovory) ma prednost
- Nalez 3: Founder Dashboard data-blocked (activities=3/31d, #437 nezmergovany)
- Experiment E0 navrhnuty: split otaracej vety H1 vs H2, rozhodovacie pravidlo vopred
- 30-dnovy Founder-led Acquisition OS po tyzdnoch s metrikami a failure signalmi
### Rozpracovane / Pending
- **E0 je prva uloha** — bez neho je prva veta outreachu hadanie
- Brany: G1 GDPR B2B outreach, G2 GDPR cudzi export, G3 S2 rozsah (stale nezodpovedane), G4 #437 do PROD, G5 suhlas s menovanim
- Founder dismissol obe otazky (S2 rozsah + prehodenie 12 draftov) — cakaju na dalsi pokyn
### Kluc subory zmenene
- `docs/sales/founder-acquisition-loop-2026-09-18.md`: zjednoteny loop + 30-dnovy OS
- `memory/decisions.md`: decision record 2026-09-18 (ramec prijaty, 3 nalezy, E0)
### Dalsi krok
Founder: spustit E0 (zoznam 40 RK segment A + split vety) alebo odpovedat na G3/G4.
## Session 2026-09-17 (open PR stack repro)
### Dokončené
- Reprodukcia 11 otvorených PR na origin/main `6f6381ca0`
- Report: `docs/reports/2026-09-17-open-pr-stack-repro.md`
### Rozpracované / Pending
- Founder: close #374 #480; merge stack MERGNÚŤ po rebase kde treba
### Kľúčové súbory zmenené
- `docs/reports/2026-09-17-open-pr-stack-repro.md`: dôkazová tabuľka
### Ďalší krok
Founder GO: rebase+merge #537/#486/#447 (tenant HIGH); close #374/#480.

## Session 2026-09-18d (ekonomika majitela RK -> akvizicny system)
### Dokoncene
- `docs/sales/owner-economics-acquisition-system-2026-09-18.md` (291 riadkov): retaz penazi a kde Revolis realne siaha (A,B) vs nesiaha (C,D,E); tuzby/strachy/uzke hrdla; 7 spustacov nakupu vratane detekovatelneho T5; mapa 10 namietok s odpovedami; cenova psychologia a 4-vrstvova architektura ponuky; struktura pilotu (Shadow 14 dni -> plateny 60-90 dni); rebrik dokazov 1-6; experimenty E1-E6 s kill kriteriom
- Merge origin/main do vetvy (#437 pritiahnuty)
### Korekcia
- **#588 NIE je merged** — GitHub API `state=open, merged=false`, ziadny zo 6 dokumentov nie je na main. Founder pravdepodobne zamenil cislo.
- Merged bol **#437** (migracia `20260817220000` s `last_contact_at`) -> G4 ciastocne zavreta, ale PROD aplikacia NEOVERENA
### Rozpracovane / Pending
- Founder: merge #588 (stale otvoreny, draft, zeleny)
- Brany: G1 GDPR B2B outreach, G2 GDPR pristup k ich datam (blokuje Shadow), G3 S2 rozsah, G4 PROD overenie migracie, G5 suhlas s menovanim
- E0 stale nespusteny — prva uloha 30-dnoveho OS
### Kluc subory zmenene
- `docs/sales/owner-economics-acquisition-system-2026-09-18.md`
- `memory/decisions.md`: decision record 2026-09-18 (ekonomicky model + korekcia o #588/#437)
### Dalsi krok
Founder: (1) merge #588, (2) read-only SELECT ci je migracia 20260817220000 aplikovana v PROD, (3) spustit E0.

## Session 2026-09-20 (PR #588 MERGED — akvizicny system na main)
### Dokoncene
- **#588 merged** do main ako `aa6e07f`. 7 dokumentov, 1679 riadkov, bez kodu a migracii.
  `founder-acquisition-loop`, `owner-economics-acquisition-system`, `gtm-playbook`,
  `positioning-v1-zdroj-predavajucich`, `segmentacia-a-b-c-outreach`,
  `founder-time-protocol`, `realitna-unia-druhy-kontakt-draft`
- Vetva restartovana z origin/main (merged historia sa uz nepouziva)
- Opraveny popis PR: tvrdil #437 nezmergovany, co uz neplatilo
### Overene fakty (proti primarnym zdrojom)
- #437 merged -> migracia `20260817220000` (`last_contact_at`) je na main; **PROD aplikacia NEOVERENA**
- #537 a #563 medzitym tiez merged (boli v kope "blokuje zakaznika")
- Vercel `ignoreCommand` (#578) NEchrani pred dennou kvotou `api-deployments-free-per-day` —
  kvota sa mini pri vytvoreni deploymentu, nie pri builde; setri build minuty, nie pocet deploymentov
### Rozpracovane / Pending
- **E0 nespusteny** — split otvaracej vety H1 vs H2, prva uloha 30-dnoveho OS
- Brany: G1 GDPR B2B outreach (blokuje tyzden 1), G2 GDPR pristup k ich datam (blokuje Shadow CRM),
  G3 S2 rozsah (NBS na maklerskej strane?), G4 PROD overenie migracie, G5 suhlas s menovanim
- `gdpr-advisor` skill nie je v tejto session dostupny -> G1/G2 formalne nesplnene
### Dalsi krok
Founder: read-only SELECT ci je `20260817220000` aplikovana v PROD (G4). Bez toho ranny zoznam nestoji.

## Session 2026-09-19…21 (Smolko ingest audit, P1 v0.2, parser fix)

### Dokončené
- **Reality Smolko — mailová slučka uzavretá.** 18. 9. 10:10 odoslaný e-mail „Rozšírenie Revolisu o dopyty a prístupy Vašich maklérov"; p. Smolko odpovedal ten istý deň 14:42 a vyplnil všetkých 5 bodov (zoznam maklérov + adresy, súhlas s napojením, Websupport IMAP/SMTP parametre cez webex, admin = iba on). **9 maklérov** na zapojenie vrátane konateľa; **4 účty žiadal deaktivovať**.
- **Produkčná zmena:** 4 profily deaktivované v `public.profiles` (`is_active → false`, `role` nedotknutá, vratné). Pred zápisom overené, že nedržia nič: 0 leadov, 0 úloh, 0 aktivít, 0 eventov. Agentúra `1111…1111` = 9 aktívnych / 4 neaktívni. Bod „admin iba ja" bol už splnený — konateľ má `role: owner`.
- **#584 — `.ai/bus/artifacts/TASK-RLS-ONBOARDING-SESSION/RESULT.md` zmergovaný do main** (`9c6fc4dd`, blob `311f3212`). Odvodený záznam Experimentu 01. Výsledok **`PARTIAL PASS / LOOP-LEVEL FAIL`** zachovaný nezmenený — G0-2…G0-5 PASS (83/83 typovaných položiek), G0-1 PASS vo vnútri behu / FAIL na úrovni slučky.
- **#591 — P1 kontrakt v0.2 rozšírený** o tri body, zmergované do `docs/agent-contract-v0.1` (`066ded51`):
  - **(e) actor / model / role / capabilities** — envelope nerozlišuje aktéra od jeho oprávnení (overené: `git grep 'capabilit|permission'` v kontrakte = 0).
  - **(f) `valid_for` + `on_state_change`** — väzba `DECISION` na stav, nad ktorým vzniklo, cez **všetky** state dependencies, nie len mutovaný ref. `on_state_change` ∈ `abort | re-audit | proceed`, default pri chýbajúcom poli = **`abort`**.
  - **(g) expirácia GO** — ak sa zmení ktorýkoľvek ref z `valid_for.depends_on`, pôvodné GO **automaticky expiruje**.
  - **Permission boundary zapísaná epistemicky presne:** `OBSERVATION:` branch push OK, tag push HTTP 403 · `CAUSE: UNKNOWN` · `HYPOTHESIS:` policy môže rozlišovať druhy refov — **NOT VERIFIED** (diagnostický endpoint proxy nebol dostupný).
- **#599 — oprava acquire parsera zmergovaná do main** (`2a510ba3`, `PARSER_VERSION` 1.2 → 1.3). Koreňová príčina: route skladá `raw = subject + text + html`, takže regexy nad poľami bežali aj nad HTML markupom. Opravené: `htmlToText()`, `cleanName()`, `pickContactEmail()` + parameter `recipient` z `email.to`, `cleanEmail()`. **Idempotencia zámerne nedotknutá** — `rawHash`/`eventId` sa naďalej počítajú z pôvodného `raw`. +7 regresných testov, fixtúry syntetické (PII klientov do repa nepatrí).

### Rozpracované / Pending
- **Atribúcia leadu na makléra — BLOCKED.** Nie je to len nedorobok: dnes **všetky** dopyty prichádzajú na `office@realitysmolko.sk`, takže neexistuje objektívny signál, podľa ktorého priradiť konkrétneho makléra. `inbound_mailboxes` je per agentúra (`smolko-a7f2@revolis.ai`), nie per maklér. Odblokuje sa až napojením individuálnych schránok. Stav dnes: **0 zo 7** živých portálových leadov má `assigned_profile_id`.
- **Napojenie schránok maklérov — odložené.** Čaká na zmeranie objemu: 21. 9. odoslaný e-mail p. Smolkovi s otázkou, koľko dopytov dostali traja menovaní makléri minulý týždeň priamo na svoju adresu. Bez toho čísla nevieme, či sa 8 preposielacích pravidiel + GDPR proces oplatí.
- **RAW STORAGE — nevyriešená technická medzera, bez GO.** Viď decisions.md.
- **Tri otvorené founder `DECISION`:** P1 (a–g), P2 (transport), P3a/P3b (RLS).

### Kľúčové súbory zmenené
- `apps/crm/src/lib/acquire/email-adapter.ts` — HTML normalizácia, výber kontaktnej adresy, čistenie mena (#599)
- `apps/crm/src/lib/acquire/__tests__/email-adapter.test.ts` — +7 regresných testov zo skutočných produkčných zlyhaní, syntetické fixtúry (#599)
- `apps/crm/src/app/api/acquire/email/route.ts` — `parseEmail(raw, receivedAt, { recipient: email.to })` (#599)
- `.ai/bus/artifacts/TASK-RLS-ONBOARDING-SESSION/RESULT.md` — odvodený záznam Gate 0 (#584)
- `docs/reports/2026-09-16-gate0-protocol-validation.md` — sekcia „Amendment 2026-09-18", položky `AE1–AE3`, `A1–A3` (#591)
- `.ai/bus/outbox/MSG-20260918-030-orchestrator-lessons-cleanup-permission-boundary.md` — lessons (#591)
- `public.profiles` (PROD) — 4× `is_active → false`

### Ďalší krok
Čakať na odpoveď p. Smolka s počtom dopytov u troch maklérov. To číslo rozhodne, či má napojenie schránok zmysel, alebo je problém v objeme dopytov a nie v ich zbere.

## Session 2026-09-21 (substrate parity — tri legalizačné brány, CP-P0-1A odblokované)

### Dokončené
- **#619 `777149e` — `platform_events` + `ai_jobs` legalizované** do active migration setu. Obe existovali v PROD, ale `CREATE TABLE` nemali v žiadnej aktívnej migrácii (`platform_events` len v `migrations-archive/`, `ai_jobs` nikde). Migrácia reprodukuje presne nameraný PROD tvar: stĺpce a poradie, typy, defaulty, PK/FK/CHECK, indexy (vrátane partiálneho `ai_jobs_runner_poll ... WHERE status='pending'`), RLS, `platform_events_select_tenant` policy a členstvo v `supabase_realtime`. Dôkaz: **104/104 applied**, fingerprint `3c7b4d60e3a49441aaeff389ade3a5f2` (31 riadkov) zhodný s PROD, idempotencia 3×, zachovanie dát overené.
- **#625 `ee8a361` — producent legalizovaný**: `emit_platform_event()`, `trg_leads_platform_events`, `trg_activities_platform_events`. Bez nich mala CI tabuľky bez toho, kto do nich píše. Dôkaz: **105/105 applied**, fingerprint `329e2f587007c97ff05efd760d1fddbb` (5 riadkov) zhodný s PROD, a **funkčný test v CI** — insert lead → `lead.created`, update status → `lead.status_changed`, insert activity → `integration.activity`, všetky s nenulovým `agency_id`.
- **#628 `1f6ba69` — `leads.agency_id NOT NULL` legalizované.** V PROD platilo, po `db reset` nie; vzniklo mimo migrácií (žiadna zo 106 ho nedoťahuje). Dôkaz: **106/106 applied**, `notnull=true` po CI resete, fingerprint `81bcd45e805f84990b1bbed1be216bcd` (10 riadkov, 9 stĺpcov + definícia FK) zhodný s PROD.
- **Metóda dôkazu naprieč všetkými tromi:** lokálny PostgreSQL 16, čistý cluster, Supabase-like scaffolding, prehratý celý aktívny migration set, potom md5 fingerprint nad `pg_catalog` proti živej PROD DB. Nie tvrdenie, ale porovnanie.
- **Oprava vlastného omylu:** `BUS-TYPECHECK` som opakovane viedol ako `UNKNOWN`; prevzaté z tela #612, ktoré vzniklo pred #620. Overené: `bus:typecheck` beží v `saas-grade-pipeline.yml:308` (`b3d20de` na main). **Položka je uzavretá.**

### Rozpracované / Pending
- **`CP-P0-1A` (event spine v2) — odblokovaná po stránke parity, blokujú ju už len `P-2` a `P-3`.** A3 čaká na P-2, A7 na P-3. Substrátový dôvod, kvôli ktorému bola zastavená, zanikol.
- **`LEADS-AGENCY-FK-CONTRADICTION` — nové, nerozhodnuté.** `leads.agency_id` je `NOT NULL`, ale `leads_agency_id_fkey` je `ON DELETE SET NULL`. **Zmazanie agentúry s leadmi dnes v PROD zlyhá.** Reprodukované v CI po #628. Tri možné odpovede (`CASCADE` / `RESTRICT` / zrušiť `NOT NULL`) majú rôzne dôsledky na dáta → rozhodnutie Foundera.
- **`EMIT-EVENT-PUBLIC-EXECUTE` — nové, security.** `emit_platform_event` je `SECURITY DEFINER` s `EXECUTE` pre PUBLIC (`anon` aj `authenticated`). Ktokoľvek vie zapísať podvrhnutý event do streamu ľubovoľného tenanta; RLS to nezastaví.
- **`PLATFORM-EVENT-NULL-WRITER` — backlog.** `matching-engine.ts:36` posiela `agencyId: null`, writer chybu iba `console.warn`-ne. PROD má 0 NULL riadkov → vetva nikdy úspešne nezbehla.
- **Dizajnový dôsledok pre A2:** `CHECK (agency_id IS NOT NULL)` na `platform_events` by kolidoval s vlastným FK `ON DELETE SET NULL`. A2 treba navrhnúť inak, než pôvodne znelo.
- **Tri otvorené founder `DECISION`:** P1 (a–g), **P2 (transport)**, **P3a/P3b (RLS)** — nezmenené.

### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20260921000000_legalize_platform_events_ai_jobs.sql` — tabuľky, indexy, RLS, policy, realtime publikácia (#619)
- `apps/crm/supabase/migrations/20260921190000_legalize_platform_event_triggers.sql` — tri funkcie + oba triggery, triggery guardované na neexistenciu (#625)
- `apps/crm/supabase/migrations/20260921200000_legalize_leads_agency_id_not_null.sql` — guardovaný `SET NOT NULL`, bez backfillu (#628)
- `memory/decisions.md` — záznam brány vrátane princípu „legalizuj substrate as-is" a piatich nálezov
- `memory/session-summary.md` — tento záznam

### Ďalší krok
Uzavrieť **P-2** a **P-3**. Sú to jediné dve veci medzi aktuálnym stavom a `CP-P0-1A`; A3 a A7 sa bez nich nedajú navrhnúť. Tri otvorené nálezy (FK rozpor, PUBLIC EXECUTE, NULL writer) sú reálne, ale spine neblokujú — riešiť ich až po P-2/P-3, každý vlastnou bránou.

## Session 2026-09-23 (FUNNEL-PRICING-01 vykonaný + ratchet dlh zmapovaný)

### Dokončené
- **FUNNEL-PRICING-01** (#647 → `fc381004`): `apps/crm/src/components/billing/ProgramComparison.tsx`.
  Štyri plan-CTA už nie sú odkazy na `/billing` → statický badge „Na roadmape" (`:237`,
  vnútri mapy cez všetky štyri plány). Spodné CTA mieri na `/upgrade` s textom
  „Kúpiť seaty — 79 / 71 / 63 € na makléra →" (`:302-306`). `href="/billing"` má
  v súbore **nula** výskytov. Vykonanie `DEC-20260921-001` v UI.
- **BOM fix** (`.ai/bus/tasks/TASK-BUS-RUNNER-2D.md`): strip `EF BB BF` + zmazanie
  zdvojeného `---`. `bus:validate` 1 error → 0 errors, exit 0. Bola to moja chyba
  z #621; `main` bol kvôli nej červený. Paralelne to opravil aj #648 (`988edf6b`) —
  výsledné súbory sú byte-identické.
- **`RATCHET-API-CONTRACT-01` zmapovaný a zapísaný** do `memory/open-tasks.md`:
  9 nových porušení (540 / 531 baseline), tri tranže s rôznym rizikom, dva komentáre
  na #647 s dôkazmi.
- **Overenie na mergnutom `main`**, nie na vetve: `git diff d57eac1c origin/main`
  na oboch súboroch je prázdny.

### Rozpracované / Pending
- **Krok A — Stripe VERIFY** (founder-only, `sk_live_…` lokálne):
  `STRIPE_SECRET_KEY=sk_live_… bash scripts/ops/stripe-verify-prices.sh`.
  `9/9` → Krok B env patch. `MISSING` / `AMBIG` / `has_more=true` → STOP.
  Bez tohto `/upgrade` nevedie do Stripe; `seatCheckoutAvailable` je `false`.
- **Vercel Ignored Build Step** — founder musí prečítať hodnotu v dashboarde pre
  `realitka-ai` aj `revolis-marketing`. `ignoreCommand` v oboch `vercel.json` je
  empiricky inertný. Žiadna zmena `vercel.json` naslepo.
- **OQ-3** — machine account, PAT, branch protection, `REVOLIS_BUS_BRANCH=bus/main`.
  Founder-only. `scripts/bus/serve.ts:50` má default `"main"`, čo koliduje s ADR §7.
- **GO RATCHET-TRANCHE-1** — udelené a vykonané v **#660**: 3 routy `concierge/*`,
  16 zo 17 `NextResponse.json` → `okResponse`/`errorResponse` + wire test.
  Ratchet **9 → 6** (nie 9 → 4 — trieda `api-response` sú 3 porušenia, nie 5).
  Kontrola je binárna, takže zelená to nie je; zostáva 6: 4× `usage-metrics`,
  2× `api-validate`, oboje čaká na founderovo rozhodnutie.
- **Founder rozhodnutie o `UsageMetricName`** — bez rozšírenia unionu tranža 2 nejde.
  Na `onboarding/session` je to navyše GDPR otázka (`DEC-20260917-005`).
- **Nevysvetlené:** prečo #621 prešlo CI zelené s rozbitým BUS frontmatterom.
- **Nezmenené:** `memory/people.md` — v tejto session sa zloženie tímu ani
  stakeholderov nezmenilo, takže som tam nič nevymýšľal.

### Kľúčové súbory zmenené
- `apps/crm/src/components/billing/ProgramComparison.tsx`: plan-CTA → „Na roadmape",
  spodné CTA → `/upgrade` seat pricing.
- `.ai/bus/tasks/TASK-BUS-RUNNER-2D.md`: strip BOM + zdvojený `---`.
- `memory/open-tasks.md`: FUNNEL-PRICING-01 → VYRIEŠENÉ; nová sekcia
  `RATCHET-API-CONTRACT-01`.
- `memory/decisions.md`: nový záznam `[2026-09-23]` + tri sprievodné nálezy.

### Ďalší krok
Founder spustí **Krok A — Stripe VERIFY** lokálne v live mode a nahlási len `N/9`.
Je to jediná vec, ktorá dnes blokuje príjem; všetko ostatné je naň naviazané.
## Session 2026-09-23 (P-2 + P-3 — RLS model loop tabuliek uzavretý v repe)

### Dokončené
- **#644 `5b2e915` — P-2 konvergencia RLS modelu pre 5 loop tabuliek.** Rozdelenie 2/3 bez zmeny schémy: infra deny-all (`ai_jobs`, `lead_triage_idempotency`) dostalo `COMMENT ON TABLE 'intentional infra deny-all'`, aby `RLS ON, 0 policies` čítal budúci človek ako zámer; tenantné (`credit_ledger`, `decisions`, `exclusivity_outcomes`) dostali SELECT + INSERT pre `authenticated` cez `agency_id`. `DROP POLICY IF EXISTS` + `CREATE`, lebo `credit_ledger` už policies mal z `20260613000000`, ktorá v PROD nikdy nebežala. Dôkaz: replay **110/110**, negatívny INSERT cudzej agentúry zablokovaný na všetkých troch, pozitívny prešiel, SELECT izolácia `vlastné=1 / cudzie=0`.
- **#645 `6ae75ba` — P-3, vetva `agency_id IS NULL` zatvorená natrvalo** v `platform_events_select_tenant`, `ai_action_audit_select_tenant`, `ai_action_audit_insert_tenant`. Podmienka splnená meraním proti živému PROD tesne pred zmenou: `platform_events` **1420 / 0 NULL**, `ai_action_audit` **186 / 0 NULL**. Dôkaz behaviorálny, nie tvarový: so starou policy bol osirený riadok viditeľný (1) a INSERT s `agency_id → NULL` prešiel (`INSERT 0 1`); po P-3 je 0, resp. `ERROR: new row violates row-level security policy`. Replay **111/111**, idempotentná 3×.
- **Odchýlka od zadania, hlásená pred implementáciou:** `current_agency_id()` v repe neexistuje; použitý zavedený `public.profile_agencies_for_auth()`.
- **`BUS` CI blocker diagnostikovaný** — UTF-8 BOM v `.ai/bus/tasks/TASK-BUS-RUNNER-2D.md` z `36ff454` (#624); červené aj na `main`, teda na každom PR. Reprodukované na base vetve, komentár s dôkazom na #644. Opravené iným PR (#647/#648), `bus:validate` zelený.

### Rozpracované / Pending
- **🔴 PROD dieru merge NEZATVORIL.** Obe migrácie sú v aktívnom sete, ale **neaplikované na PROD**. Overené po merge #645: všetky tri policies majú v PROD stále `(agency_id IS NULL) OR …`. **Kým nepríde deploy, hole je v PROD otvorená.** Deploy = samostatná brána, čaká na GO.
- **`BUS-YAML-BOM-TOLERANCE` — ZRUŠENÉ, nebolo čo opraviť.** Túto položku som otvoril na základe nesprávnej diagnózy: tvrdil som, že parser netoleruje vedúci BOM. Netolerancia neexistuje — `parseBusDocument` BOM strihá odjakživa (`envelope.ts:151`). `bus:validate` zhodil **zdvojený `---`**, nie BOM; overené reprodukciou proti parseru (samotný BOM → 0 errors; samotný zdvojený `---` bez BOM → tá istá chyba). Dátovú polovicu opravilo #648, parserovú #653 (hláška pomenuje príčinu + 3 regresné testy).
- **`CP-P0-1A` — P-2 aj P-3 hotové v repe, A3 a A7 sa už dajú navrhnúť.** Substrátové aj policy blokátory zanikli (modulo deploy).
- **CI/PROD divergencia na `ai_action_audit`** — v CI jedna `ai_action_audit_tenant` (`FOR ALL`), v PROD dve menované policies. Dôsledok 60 neaplikovaných migrácií; staršie než P-3, nie je ňou riešené.
- **Nezmenené z minulej session:** `LEADS-AGENCY-FK-CONTRADICTION`, `EMIT-EVENT-PUBLIC-EXECUTE`, `PLATFORM-EVENT-NULL-WRITER`, RLS-suite unseeded-skip, 60 neaplikovaných migrácií.

### Kľúčové súbory zmenené
- `apps/crm/supabase/migrations/20260922190000_p2_loop_tables_rls_model.sql` — infra deny-all komentáre + 3× tenantné SELECT/INSERT policies (#644)
- `apps/crm/supabase/migrations/20260923070000_p3_drop_null_agency_branch.sql` — odstránenie `agency_id IS NULL` vetvy; `ai_action_audit` guardovaný na existenciu policy (#645)
- `memory/decisions.md` — záznam oboch brán vrátane nálezu o CI/PROD divergencii `ai_action_audit`
- `memory/session-summary.md` — tento záznam

### Ďalší krok
Rozhodnúť o **deploy migrácií na PROD**. Kým nepríde, P-2 aj P-3 sú uzavreté len v repe a diera `agency_id IS NULL` je v PROD stále otvorená. Pozor: `supabase db push` aplikuje **všetkých 60+ neaplikovaných migrácií naraz**, nielen tieto dve — preto to nie je rutinný deploy a potrebuje vlastnú bránu s plánom.

## Session 2026-09-23 (CI unblock — Supabase images)

### Dokončené
- **Cesta B zmeraná a zelená.** Beh `35908421737`: `SUPABASE_INTERNAL_IMAGE_REGISTRY:
  public.ecr.aws` + 3-pokusový retry prešiel 5/5. **`Test` a `Build` bežali prvý raz** —
  v každom predošlom behu boli `skipped`, lebo pipeline zomrel na `Start local Supabase`.
- **Dôkaz, že prepnutie registry samo nestačí.** `19:21:32` postgres stiahnutý,
  `19:21:33` `public.ecr.aws/supabase/kong:2.8.1` → `toomanyrequests: Rate exceeded`,
  `pokus 1/3` padol; `19:22:30` **`supabase start OK (pokus 2)`**. Retry bol nosný prvok.
- **Dve triedy zlyhania oddelené:** ghcr.io `allowed: 44000/minute` = zdieľaný objemový
  strop registry, auth ani 3m44s backoff nepomôžu. ECR `Rate exceeded` = pully za sekundu,
  retry proti nemu konverguje, lebo Docker drží stiahnuté vrstvy.
- **Oprava rozbitého merge (`2655f74`).** Niekto zmergoval `main` do
  `claude/upbeat-davinci-t8zjo8` (`8d0fe73`) a krok `Start local Supabase` dostal
  **duplicitné kľúče** `run`/`env`/`working-directory` — moja inline slučka vedľa volania
  wrappera z #670. YAML to ticho zje, posledný kľúč vyhrá, takže reálne bežal `docker.io`
  a retry bola mŕtvy kód. Tretí prípad tichého rozbitia po #660/#662.
- **Konvergencia namiesto súboja:** wrapper `scripts/ci/supabase-start.sh` (#670) je lepšia
  štruktúra než inline slučka — má testy, zoznam registry je dáta. #671 teda berie wrapper
  a prispieva doň: default `ghcr.io docker.io ghcr.io` → `public.ecr.aws docker.io
  public.ecr.aws`; `nightly-playwright.yml` naň napojený (doteraz volal `supabase start`
  priamo, bez jediného retry); mŕtve step-level `SUPABASE_INTERNAL_IMAGE_REGISTRY` preč.
- **Mutation proof:** po zmene skriptu spadli 3/4 testy na presnom zozname registry,
  štvrtý (konfigurovateľnosť) ostal zelený. Až potom upravený test → 4/4.

- **#671 zmergovaný** 2026-09-24 05:31 → `959b251`. Overené na `main`: default registry
  `public.ecr.aws docker.io public.ecr.aws`, oba workflowy volajú
  `../../scripts/ci/supabase-start.sh`, žiadne step-level `SUPABASE_INTERNAL_IMAGE_REGISTRY`,
  žiadne duplicitné YAML kľúče.
- **Posledný beh pred merge je dôležitejší než ten prvý.** Na `2655f74` pokus 1 cez
  `public.ecr.aws` stiahol 9 z 10 images a padol na `edge-runtime:v1.74.3`; pokus 2 cez
  `docker.io` prešiel. Čo CI drží zelené je teda **druhý, nezávisle limitovaný registry**,
  nie poradie. Poradie je zvolené preto, že `ghcr.io` má tri behy a nula úspechov,
  `public.ecr.aws` dva behy a oba nakoniec zelené, `docker.io` jeden dátový bod a ten ako
  druhý pokus s teplými vrstvami.
- **Opravený vlastný omyl:** ECR-first NEšetrí kvótu Docker Hubu. Pokus 2 stiahol z Docker
  Hubu všetkých desať, lebo `public.ecr.aws/supabase/postgres` a `supabase/postgres` sú pre
  Docker rôzne repozitáre — manifest sa ťahá znova. Ušetria sa len vrstvy, teda čas
  (37 s namiesto 84 s), nie limit.

### Rozpracované / Pending
- **Optimálne poradie registry nie je zmerané** a jeden beh na registry nie je vzorka.
  Zoznam je dáta — `SUPABASE_START_REGISTRIES` ho prehodí bez PR.
- **Caveat:** závislosť na cudzom registry sa **presunula, neodstránila**. Ak sa saturujú
  oba, ďalšia páka = cachovanie images v CI, vlastné GO.
- **Delenie vlastníctva s paralelnými sessionmi je reálny problém** — #671/#673 riešili ten
  istý blocker v tých istých dvoch súboroch a do mojej vetvy zasiahol cudzí merge, ktorý ju
  ticho rozbil. Návrh: CI/workflow súbory vlastní naraz jedna session.
- Nezmenené: CHECKOUT-ENV-01 krok A (Stripe VERIFY, founder-side), deploy 60+ migrácií na
  PROD, `BUS-YAML-BOM-TOLERANCE`.

### Kľúčové súbory zmenené
- `scripts/ci/supabase-start.sh` — default registry list vedie `public.ecr.aws`, doplnená diagnóza
- `scripts/ci/__tests__/supabase-start.test.sh` — asercie na nový default + prečo je to meranie
- `.github/workflows/saas-grade-pipeline.yml` — mŕtve step env preč, komentár zaktualizovaný
- `.github/workflows/nightly-playwright.yml` — napojený na wrapper
- `memory/session-summary.md` — tento záznam

### Ďalší krok
CI blocker je uzavretý. Najvyššiu hodnotu má opäť **CHECKOUT-ENV-01 krok A** — read-only
Stripe VERIFY, ktorý spúšťa founder (ja kľúč nemám a mať nebudem). Je to jediná vec, ktorá
dnes blokuje príjem.
