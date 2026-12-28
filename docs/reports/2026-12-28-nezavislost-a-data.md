# Nezávislosť a dáta — zatvorenie 5 medzier a sekcia na titulke (PR na review foundera)

**Dátum:** 2026-12-28 · **Vetva:** `cursor/nezavislost-a-data-e013` · **Stav:** PR na review, **NEMERGOVAŤ pred právnym schválením VOP/DPA**.
**Rozhodnutie (Ústava v2):** BUILD na výslovný pokyn foundera. Dôvod: dôveryhodnosť dátových záväzkov je podmienka predaja kanceláriám a retencie (Q1). Nič z toho nie je nasadené ani aplikované v PROD.

> L99 zlaté pravidlo hovorí „1 PR = 1 logická zmena". Founder výslovne zadal jeden PR pre všetkých päť medzier + sekciu. Preto je každá medzera **samostatný commit**
> (export → RLS → právne texty → titulka), aby sa dali rozdeliť alebo cherry-pickovať. Migrácia sa do PROD dostane ručne (nie cez CI), takže merge ≠ aplikovaná migrácia.

## Čo sa zmenilo

| # | Medzera | Čo je v PR | Stav |
|---|---|---|---|
| 1 | VOP a DPA ako návrh | `apps/crm/docs/legal/VOP-…md` a `DPA-…md` v3.0; `/terms` zobrazuje schválený text bez návrhového pruhu a bez „DOPLNIŤ"; nová verejná stránka `/legal/dpa`; Príloha A zhodná s `/legal/sub-processors`; MSA, Privacy Policy, one-pagery a changelog zosúladené; text sa generuje z `docs/legal/*.md` (`npm run legal:build`, test stráži zhodu) | čaká na právnika |
| 2 | Bezpodmienečný zákaz tréningu AI | VOP 7.4 a DPA 11.2(c)/11.3: bez zúženia „sprístupnené tretím stranám", platí aj pre agregované/anonymizované podoby; AI len cez komerčné API a bez opt-inu na zdieľanie | čaká na právnika |
| 3 | Vymazanie do 30 dní | VOP 7.5/12.4 a DPA 9.1: aktívne dáta najneskôr do 30 dní od skončenia zmluvy, zálohy 90 dní, export na žiadosť do 14 dní; **prevádzkový postup** `docs/ops/agency-data-deletion/` (README + `inventory.sql`, read-only) | postup je ručný |
| 4 | Export kedykoľvek | `GET /api/settings/data-export?dataset=all\|leads\|contacts\|properties` (ZIP/CSV), karta v Nastaveniach, len majiteľ/manažér, agentúra z profilu, RLS + `eq(agency_id)`, ochrana pred CSV injection, strop 100 000 záznamov (413) | hotové, otestované |
| 5 | Izolácia agentúr / RLS | migrácia `20261228090000_agency_isolation_close.sql`, `seed.sql` (PROD-parita grantov len pre lokálne testy), RLS testy, `docs/ops/prod-packages/agency-isolation-close/` (README, `verify.sql`, `rollback.sql`) | **NEAPLIKOVANÉ v PROD** |
| 6 | Titulka | sekcia „Nezávislosť a dáta" v `apps/marketing/public/index.html` (aktívny `/` cez rewrite v `next.config.ts`), FAQ, odkaz v hlavičke, DPA v pätičke | hotové |

## Dôkazy (spustené v tomto behu)

- **Export, e2e v prehliadači** (lokálna Supabase, prihlásený majiteľ): ZIP + 3 CSV stiahnuté, `unzip -t` bez chýb, v exporte iba riadky vlastnej agentúry (0 cudzích), vzorec `=HYPERLINK(…)` v mene leadu zneškodnený (`'=HYPERLINK…`), telefón `+421 …` nezmenený.
  Maklér (`agent`): 403 „Export údajov celej agentúry je dostupný majiteľovi a manažérovi kancelárie." Videá a snímky: `/opt/cursor/artifacts/`.
- **RLS migrácia, červená → zelená:** `tests/rls/agency-isolation-close-rls.test.ts` pred migráciou **5 zlyhaní** (tenant A vidí osirotenú `buyer_events`, riadky bez vlastníka v `competitor_monitoring`/`demand_signals`/`strategic_alerts`; `anon` volá uzavreté funkcie),
  po migrácii všetko zelené; celá sada `tests/rls` **81/81**. `verify.sql`: po `rollback.sql` zlyhá 7 z 10 kontrol, po migrácii 10/10 `true`.
- **Právne texty:** `src/lib/legal/__tests__/legal-texts.test.tsx` (21 testov) pripína 7.4/7.5/12.4, DPA 9.1/11.2/11.3, zhodu Prílohy A so stránkou sub-procesorov, absenciu cien, `pilot`/`overovacie obdobie`, EÚ-only a „Zero data retention", jedinú garanciu „100 % vrátenie peňazí do 30 dní", zhodu vygenerovaného súboru s Markdownom.
- **Titulka:** marketing vitest 102/102 (6 nových testov sekcie); snímky 1366 a 390 px bez horizontálneho preteku.
- Typecheck (ratchet): 51 ≤ baseline 54, žiadna nová chyba z tohto PR; lint zmenených súborov čistý.

## Čo tento PR NEZATVÁRA (poctivo)

1. **RLS balík D nie je celý.** `compute_bri_score_v2`, `record_brief_click/open`, `expire_arbitrage_matches`, `rotate_bri_snapshots` volá anon cesta (webhook, cron, e-mailový pixel); REVOKE bez zmeny volajúceho rozbije prevádzku. `compute_bri_score_v2` zapisuje do `lead_scores`
   bez kontroly vlastníctva → cez verejný anon kľúč sa dá cudziemu leadu pokaziť skóre (integrita, nie únik čítaním). Potrebný samostatný PR (volajúci na service klienta) + deploy a až potom REVOKE. Tela `add_price_point`/`compute_bri_score` neoverujú vlastníctvo `p_profile_id` (PROD definícia neznáma).
2. **Stav PROD je UNVERIFIED** (zákaz PROD). Balíky B a C bežali ručne 2026-10-13; migrácia je guardovaná a idempotentná, ale pred aplikovaním treba `verify.sql` proti PROD (riadky `impact` ukážu, čo sa skryje).
3. **Mazanie dát nie je automatizované.** „Do 30 dní" stojí na ručnom postupe; `leads.agency_id` a `properties.agency_id` majú `ON DELETE SET NULL`, takže zmazanie agentúry dáta samo nevymaže (viď postup).
4. **Agregované B2B dáta:** `data-api-gateway` / `get_supply_demand_gap` agregujú `demand_signals` (priestorové koše) pre držiteľov API kľúča. Netýka sa kontaktov, ale pred tvrdením „dáta nikomu neodovzdávame" bez ďalších slov to founder potvrdí (titulka tvrdí len „kontakty").
5. **Sub-procesori a doba uchovania AI:** OpenAI môže API vstupy uchovať do 30 dní na prevenciu zneužitia (zdroj: openai.com/enterprise-privacy, 2026-01-08); Anthropic retenciu nepotvrdzuje oficiálny zdroj v repe (`docs/legal/2026-10-05-anthropic-subprocesor-tlacivo.md`: „OVERIŤ"). Text DPA to ošetruje formuláciou „podľa zverejnených podmienok", bez čísla pre Anthropic.
6. **Cenník na titulke:** web už obsahuje pôvodnú cenovú sekciu (#cennik) a „14 dní zadarmo". Nová sekcia **neobsahuje ceny**, ani „pilot"/„overovacie obdobie"; existujúci cenník som nemenil.

## Predpoklady v texte, ktoré potvrdí founder/právnik (navrhnuté mnou, nie rozhodnuté)

- Účinnosť **1. februára 2027** (VOP 16.3: zmena VOP sa oznamuje 30 dní vopred; existujúci zákazníci a podpísané DPA rev.2 potrebujú oznámenie/dodatok).
- Export po skončení zmluvy na žiadosť do **14 dní**; vymazanie do **30 dní**; zálohy **90 dní** (zálohy sú v pôvodnom texte; 14 dní je nová lehota).
- VOP 2.5: **uvítacie obdobie 14 dní bez karty** (prevzaté z titulky) a „bez objednávky sa zmluva považuje za skončenú" → platí aj 30-dňové vymazanie (prevádzkovo dnes neexistuje automat).
- VOP 4.5: garancia „100 % vrátenie peňazí do 30 dní" od prvej platby, žiadosť e-mailom na support@revolis.ai.
- VOP 7.6: odstránený pôvodný bod (c) „dáta vo formáte prispôsobenom konkurenčnému systému" (v rozpore s „nezávislosť / žiadne zamknutie"); VOP 8.2.1 (limit exportu 10 000 záznamov denne) zrušený.
- VOP 7.8/7.9: **oddelenie dát agentúr** (platí až po aplikovaní migrácie) a **nezávislosť** („nie je realitnou kanceláriou ani súčasťou siete, nekonkuruje"). Pozn.: verejné stránky `/hladame`, `/nehnutelnosti`, `/buyer-onboarding` bežia pre referenčného klienta; founder potvrdí, že to nie je vlastné sprostredkovanie ONLINOVO.
- Z VOP odstránené pevné ceny (seat ceny 79/71/63 €) a Performance Fee ako štandard; cena podľa cenníka v objednávke; DPH „bez DPH + zákonná sadzba".
- Odstránené tvrdenie „výlučne EÚ (AWS Frankfurt)" z VOP 9.4, DPA 5.1, MSA 8.3, Privacy Policy, one-pagerov; pôvodná Príloha A DPA tvrdila „EU endpoint / Zero data retention", čo nie je podložené.
- Neuvedené (nepotvrdené v repe): IČ DPH a zápis v obchodnom registri ONLINOVO.

## Checklist foundera

**PRED merge**
- [ ] Právnik schválil `VOP-…md` a `DPA-…md` v3.0 (diff: `git diff 38ac3ee9 -- apps/crm/docs/legal/`); rozhodnutia z predchádzajúcej sekcie.
- [ ] Potvrdené, že **ONLINOVO je nezávislé od realitných kancelárií a sietí** (VOP 7.9, titulka) a nesprostredkúva nehnuteľnosti.
- [ ] Potvrdené, že B2B dátové API (`data-api-gateway`) nepredáva nič, čo obsahuje kontakty ani obsah dát agentúr (titulka tvrdí len „kontakty").
- [ ] Zvolený dátum účinnosti; plán oznámenia existujúcim zákazníkom (30 dní, VOP 16.3) a dodatku k podpísanej DPA rev.2 (Reality Smolko) — referenčného klienta nemenovať verejne.
- [ ] Review migrácie `20261228090000_agency_isolation_close.sql` a `docs/ops/prod-packages/agency-isolation-close/README.md` (zmena správania: riadky bez vlastníka sa skryjú tenantom).
- [ ] Rozhodnutie: ísť s jedným PR, alebo rozdeliť podľa commitov (export / RLS / právne / titulka).
- [ ] Merge len po zelenom CI `Lint, test, build`, rebase na aktuálny `main`, Vercel Preview `Ready`, `npm run test:smoke` (L99).

**PO merge (poradie)**
1. [ ] PROD Supabase: `verify.sql` → uložiť „pred"; aplikovať migráciu (jedna transakcia); `verify.sql` → 10/10 `ok`; zápis do `memory/decisions.md`. Rollback: `rollback.sql`.
2. [ ] Manuálne v PROD: Nastavenia → Export (ZIP + CSV na reálnej agentúre, počty sedia s databázou), dashboard feed a `/activities`, `/api/strategic-alerts`.
3. [ ] Nasadenie je pod `www.revolis.ai`/`app.revolis.ai` až po kroku 1 (inak titulka tvrdí oddelenie dát skôr, než je migrácia v PROD) — preto **nezverejňovať titulku pred migráciou** (alebo merge a migráciu urobiť v jednom okne).
4. [ ] Nastaviť prevádzku vymazania: pripomienka „deň 25" po každom ukončení zmluvy, postup `docs/ops/agency-data-deletion/README.md`.
5. [ ] Samostatný PR „RLS balík D" (volajúci na service klienta → deploy → REVOKE).
6. [ ] Oznámenie zmeny VOP zákazníkom najmenej 30 dní pred účinnosťou.

## Súbory (hlavné)
`apps/crm/src/lib/data-export/*`, `apps/crm/src/app/api/settings/data-export/route.ts`, `apps/crm/src/components/settings/DataExportCard.tsx`, `apps/crm/supabase/migrations/20261228090000_agency_isolation_close.sql`,
`apps/crm/supabase/seed.sql`, `apps/crm/tests/rls/agency-*.test.ts`, `apps/crm/docs/legal/*`, `apps/crm/src/lib/legal/*`, `apps/crm/scripts/legal/build-legal-texts.mjs`, `apps/crm/src/app/(public)/terms/page.tsx`,
`apps/crm/src/app/(public)/legal/dpa/page.tsx`, `apps/marketing/public/index.html`, `docs/ops/prod-packages/agency-isolation-close/*`, `docs/ops/agency-data-deletion/*`.
