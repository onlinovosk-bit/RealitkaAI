# Action Queue — komu dnes zavolať

**A5 · 30. 12. 2026 · návrh na posúdenie. Implementácia B: BLOCKED.**
Maklér má vidieť len svoje dopyty, pri ktorých možno doložiť, prečo má zavolať práve dnes.
Neprítomnosť zákazu nie je dôvod na hovor. Oprávnenie na jeden dopyt neplatí pre inú osobu ani účel.

## Rozsah

Navrhovaný prvý rozsah je **prvý ľudský kontakt na základe výslovnej žiadosti o spätný telefonát**.
Opakovaný hovor, dohodnutý termín a marketing majú samostatné pravidlá. Zmeškaný hovor, skóre
ani uplynutie 14 dní samy osebe neoprávňujú na ďalší pokus. Kým chýba schválenie, neponúkať ani prvý hovor.

## Znovupoužitie a medzery z A4

Základ `main` na `143ae2b2`. Návrh preberá dokumentáciu zo [zatvoreného PR #1003](https://github.com/onlinovosk-bit/RealitkaAI/pull/1003),
nie jeho modul ani testy. Zistenia opisujú kód, nie produkciu.

- [Pravidlá výberu na kontrolovanom commite](https://github.com/onlinovosk-bit/RealitkaAI/blob/3598fa28d8da3316f9361423012df2a88220f35c/apps/crm/src/lib/action-queue/eligibility.ts) nie sú na tomto `main`.
  Odmietnu `null` pri zákaze a archivácii, ale vynechané polia za behu môžu prejsť.
  Vstup neobsahuje číslo ani doklad žiadosti. Sedem testov modulu neoveruje celý tento kontrakt.
- [Dashboard](../../apps/crm/src/app/(dashboard)/dashboard/DashboardPageClient.tsx) začína prvou stranou leadov.
  [Panel](../../apps/crm/src/components/dashboard/ActionQueuePanel.tsx) volá pre „Volať“ aj „Napísať“ rovnakú funkciu.
  Zmena stavu a všeobecná aktivita nedokazujú telefonát. [Mapper](../../apps/crm/src/lib/leads-store.ts)
  môže neznámy stav zmeniť na „Nový“ a neprenáša `createdAt`. Samotná oprava dátumu nestačí.
- `last_contact` je text. `last_contact_at` môže zaznamenať aj [automatický e-mail](../../apps/crm/src/lib/acquire/inbound-lead-auto-response.ts)
  alebo [schválenú správu](../../apps/crm/src/lib/inbound/approve-draft.ts). Ani prázdna hodnota nedokazuje úplnosť histórie.
  [Prvý ľudský pokus](../../apps/crm/src/lib/lead-contact-events/store.ts) je naprieč kanálmi a podľa leadu.
  Neodpovedá na otázku, či sa dnes volalo na to isté číslo cez iný lead.

## Rozhodnutie o zaradení

Server uplatní všetky podmienky aj pri priamom prístupe podľa ID. Vstup overí za behu, nie iba typom TypeScript.
`VYLÚČIŤ` znamená známy dôvod; `UNKNOWN` znamená chýbajúci dôkaz. V oboch prípadoch je hovor zakázaný.
Pri chybe zdroja je dotknutý výber `NEDOSTUPNÝ`, nie „0 kontaktov“. Ak rozsah chyby nevieme ohraničiť,
zastaví sa celý výber agentúry. Bez náhradného čítania cez `service_role`, starú frontu alebo cache.

| Kontrola v poradí | Podmienka pokračovania | Ak neplatí |
|---|---|---|
| Kto volá | Overená relácia, neprázdna agentúra a profil; presná zhoda `agency_id` a `assigned_profile_id` | Odmietnuť aj nepriradené; cudzie údaje ani počty nevracať |
| Lead | Aktívny, doložene nearchivovaný, surový stav iba `Nový` alebo `new` | `Neoslovovať`, `Archivovaný`, `Stratený`, `Uzavretý` vylúčiť; neznámy stav skryť |
| Čas | `created_at` aj doložený čas pôvodného dopytu v intervale od času servera mínus 14 × 24 hodín po teraz vrátane | Budúci, neplatný alebo chýbajúci čas skryť. Dátum importu neobnoví dopyt |
| Číslo | Jedno overiteľné číslo, známa väzba na žiadateľa a agentúru | Chýbajúce, zdieľané alebo prerozdelené číslo bez overenia → `UNKNOWN` |
| Námietky | Úplná história pre číslo, overené všetky verzie kľúčov, žiadny účinný zákaz pre daný rozsah | Zákaz má prednosť aj pred novším dokladom; nejasný rozsah → `UNKNOWN` |
| Žiadosť | Platný, neodvolaný a ešte nevybavený doklad pre presný dopyt, číslo, príjemcu, účel a kanál `phone`; teraz je v dohodnutom okne | Samotné `doNotContact=false`, `privacyAck` ani `marketing_opt_in` nestačia |
| História | Úplná história dopytu, `firstContactAttempt.state=none`, explicitné `last_contact_at IS NULL` a žiadny dnešný pokus na čísle v agentúre | Známy ľudský pokus vylúčiť. Samotný čas automatickej správy → `UNKNOWN`, nie dôkaz hovoru |
| Súbeh | Žiadne aktívne vyhradenie čísla na dnešný deň; pri akcii zopakovať kontroly | Druhý súbežný pokus ani zastaraný výber nepovoliť |

Bez dokladu o archivácii nie je ani `is_active=true`, ani historické `archived_at=null` dôkazom nearchivovaného stavu.
`undefined`, neznáma hodnota, chýbajúce pole, nečitateľný záznam alebo neplatný čas nie sú `false` ani `none`.
`occurred_at` nenahrádzať časom vloženia. Neúplný výsledok čítania nemožno vyhodnotiť ako neprítomnosť udalostí.

Vyberať na serveri nad oprávnenými kandidátmi **pred limitom a stránkovaním**. Pri rovnakom čísle
uprednostniť najskôr končiace okno, potom najstarší dopyt a stabilné ID. Pri viacerých makléroch
určiť jedného oprávneného vlastníka bez zdieľania cudzích leadov; nejasná identita → `UNKNOWN`.
Výstup: vlastný lead, dôvod a okno; počty vylúčení len za vlastné záznamy. Žiadne cudzie ID, odtlačky ani právne doklady.

**Prístup je samostatná brána.** [Politika pre agentúru](../../apps/crm/supabase/migrations/20260616123000_rls_wave_a_hardening.sql)
nenahrádza overenie makléra. Lokálny výsledok A2 pre `authenticated` (čítanie `profiles` a `lead_events`
odmietnuté) nie je dôkaz o PROD. Pred B treba samostatne schváliť, kto môže v agentúre vyhodnotiť
kolíziu bez sprístupnenia cudzieho leadu, kto zaznamená pokus a kto spravuje námietky.
Maklér nemá dostať celý register ani právo zrušiť zákaz iba preto, že je mu lead pridelený.

## História rozhodnutí (logický návrh, nie schéma DB)

`phone_contact_decisions` je pracovný názov. Kľúč zákazu je **agentúra + normalizované číslo**.
Kľúč pozitívneho dôvodu navyše viaže žiadateľa, stabilný `request_id`, príjemcu, účel a kanál.
`lead_id` je voliteľná stopa, nie identita žiadosti. [Záznam extrakcie](../../apps/crm/supabase/migrations/20260929120000_lead_demands.sql)
nie je pôvodný dopyt. Rovnaké číslo neznamená rovnakú osobu.

| Udalosť | Kto a na základe čoho zapisuje | Účinok pre výber a kliknutie |
|---|---|---|
| `BLOCK` | Oprávnený človek pri námietke alebo autorizovaný import z doloženého zdroja, aj bez leadu | Zastaviť dotknutý rozsah naprieč duplicitami v tejto agentúre |
| `RELEASE` | Len určená rola po overení dôkazu podľa právneho stanoviska | Ruší iba uvedený `BLOCK`, nikdy iný zákaz ani neobnovuje starý dôvod |
| `BASIS_RECORDED` | Overený príjem konkrétnej žiadosti s dokladom, nie skóre či samotný import | Kandidát iba v rozsahu dokladu a počas platnosti, nikdy cez zákaz |
| `BASIS_REVOKED` | Oprávnený príjem odvolania alebo doloženého zániku dôvodu | Zneplatní konkrétny `BASIS_RECORDED`; neruší námietku |

Požadované väzby a dôkazy:

- Spoločné: `id`, `agency_id`, `phone_key`, `key_version`, `decision`, rozsah zákazu alebo `purpose`,
  `source`, `source_ref`, `evidence_ref`, autor (`actor_profile_id` alebo identita importu),
  `effective_at`, serverový `recorded_at`, `idempotency_key`. Odkaz na dôkaz musí viesť na overiteľnú
  verziu v tej istej agentúre, nie na voľný text alebo celý export.
- `target_decision_id` je povinný pre obe zrušenia. Musí označiť platný cieľ správneho typu,
  agentúry, čísla a rozsahu; pri dôvode aj rovnakú žiadosť. Dva zákazy a jedno zrušenie = jeden aktívny zákaz.
  Po zrušení zákazu treba nový preukázaný dôvod. Import nikdy nevydá `RELEASE`.
- `BASIS_REVOKED` ruší jeden doklad. **Zrušenie alebo vybavenie žiadosti** je konečný stav
  pôvodného dopytu podľa `(agency_id, request_id)`, nie iba zrušenie dokladu ani celej kategórie.
  Zneplatní všetky jeho doklady vrátane duplikátov a neskorých zápisov. Iný dopyt ostáva samostatný.
  Nová žiadosť potrebuje nový identifikátor a vlastný dôkaz. Ak nie je jasné, čo osoba odvolala,
  zadržať všetky potenciálne dotknuté hovory do objasnenia.
- Doklad podľa [Seller Trust, § 5–6](../legal/seller-trust-legal-trust-contract.md): identita prevádzkovateľa
  a oznámeného príjemcu, `request_id`, `request_kind=one_shot_callback`, kanál, `contact_window` s pásmom,
  `legal_basis_type`, `valid_until`, čas a pôvod žiadosti, `wording_version` a `wording_hash`,
  čas a kanál odvolania alebo vybavenia. Chýbajúci dôkaz či uplynuté okno → neponúkať.
  Zrušenie odberu noviniek a zrušenie žiadosti sú odlišné; nejasný rozsah námietky blokuje hovor do objasnenia.
- Všeobecné „nevolať“ blokuje všetky telefonické účely. Výlučne marketingová námietka blokuje marketing;
  sama nie je dôvodom na vybavenie ani zrušenie inej žiadosti. Kým právnik nepotvrdí pravidlá pre konflikt
  účelov, aj novú servisnú žiadosť po takejto námietke zadržať. Zmena držiteľa čísla neprenáša oprávnenie.
- História sa dopĺňa, neprepisuje. Rovnaký kľúč operácie v agentúre a rovnaký obsah majú jediný účinok;
  iný obsah pod tým istým kľúčom → zastaviť a preveriť. Oneskorený zápis prepočíta stav podľa účinnosti
  a väzieb, nie podľa posledného zápisu. Pri rozpore, chýbajúcom cieli či nerozhodnom poradí nič nepovoliť.
  Evidencia času v UTC; koniec platnosti a okna je vylúčený. Zákaz neexpiruje len pre vek leadu.

## Kroky spracovania

1. **Zachytiť námietku pred validáciou leadu.** Pri CSV/XLSX, portálovom CSV aj Realvia JSON najprv
   vyhodnotiť pôvodný zákaz a číslo. Až potom kontrolovať meno, preskakovať riadky, deduplikovať e-mail
   alebo meniť číslo. Aj odmietnutý lead môže niesť platný zákaz. Pri neúplnej dávke zadržať dotknutý
   rozsah až do zosúladenia. Stav importu `done` ani analytický súhrn nedokazujú spracovanie všetkých námietok.
2. **Overiť číslo pred vytvorením odtlačku.** Povoliť iba jedno jednoznačné E.164 číslo (najviac 15 číslic)
   s overenou predvoľbou. Domáci formát iba so známou krajinou. Nelepiť čísla, písmená ani klapky.
   Pri zmene čísla ponechať zákaz na starom; na nové nepreniesť pôvodný dôvod. Nejasnú námietku neoznačiť ako spracovanú.
3. **Overiť históriu.** Navrhovaný HMAC-SHA-256 s oddelením agentúr je pseudonym, nie anonymizácia.
   Pred rotáciou overiť prekrytie verzií, vyhľadanie starého zákazu aj spoločný denný limit.
   `key_version` sama nestačí; ak nemožno overiť staršiu verziu, zastaviť výber. Kľúče ani čisté čísla nepatria do logu.
4. **Pred otvorením vytáčača** server opäť overí aktuálne číslo, doklad, vlastníka a zákazy.
   Kontrolu a vyhradenie jedného pokusu koordinovať atomicky pre agentúru, číslo naprieč verziami a deň
   `[miestna polnoc, ďalšia miestna polnoc)` v `Europe/Bratislava`. Opakovanie tej istej požiadavky
   nesmie znovu otvoriť vytáčač. Pri zmene čísla alebo námietke pred odovzdaním akciu zastaviť.
   Žiadny priamy odkaz `tel:` v podporovaných cestách bez tejto kontroly. Zoznam hovor neiniciuje.
5. **Rozlíšiť vyhradenie, pokus a spojenie.** Až ľudská akcia je podkladom pre existujúce
   `lead_events` (`type=contact_attempted`, `channel=call`). Evidovať agentúru, lead,
   makléra, `occurred_at`, číslo odtlačkom s verziou, účel, odkaz na rozhodnutie a kľúč operácie.
   Nevytvárať druhú tabuľku telefonátov. Vyhradenie nie je pokus, kliknutie nie je rozhovor.
   Autoritou vyhradenia je trvalý serverový stav operácie (zdroj v mape 1c zatiaľ chýba), nie klient.
   Potvrdený pokus spotrebuje denný limit. Uvoľniť bez pokusu možno len po doložení,
   že k odovzdaniu nedošlo. Pri strate potvrdenia držať `UNKNOWN` na čísle v agentúre pre všetky
   cesty a maklérov, aj po polnoci. Časový limit, ručné kliknutie ani iné ID neistotu nezrušia.
   Až oprávnená rola po doloženom zosúladení uzavrie operáciu; bez dôkazu nepredpokladať výsledok.

## Riziká a návrat

História nesmie závisieť od životnosti leadu. Pred výmazom posúdiť samostatne minimálnu stopu zákazu,
doklady, udalosti, pôvodné aj mapované riadky, chyby importu a zálohy. Pridávanie udalostí nie je povolenie
na trvalé uchovanie. Lehoty, výnimky, postup výmazu a obnovenie námietok zo zálohy čakajú na stanovisko.
Pri návrate vypnúť odporúčania a akciu, zachovať všetky oprávnene držané zákazy, overiť ich počty aj účinok.
Neobnoviť starú nechránenú cestu a nič nemať za povolené iba preto, že dôkaz chýba.

## Akceptačné kritériá

Budúce testy B na izolovanej lokálnej DB, výhradne synteticky. Nie sú výsledkom A5. Pre každý zákaz
treba aj pozitívnu kontrolu s oprávneným vlastným dopytom. Výsledky označuje človek nezávisle od modelu.

- **D1 — číslo:** tri formáty jedného čísla a tri leady → najviac 1 ponuka, po zákaze 0. Dva zákazy,
  jedno zrušenie → 0. Po oboch zrušeniach bez nového dôvodu → 0. Otestovať aj zdieľané číslo a rotáciu.
  Dva doklady k zrušenej alebo vybavenej žiadosti vrátane oneskoreného → 0; druhá platná žiadosť
  rovnakého typu na tom istom čísle bez inej prekážky → 1.
- **D2 — izolácia:** 2 agentúry, 3 makléri, rovnaké číslo v oboch. Zákaz v A nemení B.
  Zoznam, priame ID, vyhľadávanie aj náhradná cesta → 0 cudzích údajov, počtov či zápisov; vlastný platný prípad → 1.
- **D3 — import:** všetky tri cesty, chýbajúce meno, druhý riadok rovnakého e-mailu, opakovanie, výmena čísla
  a prerušená dávka → 0 stratených námietok, 0 prenesených dôvodov. Overiť aj neskoro doručený zákaz.
- **D4 — neistota:** chýbajúce pole, `null` v príznaku, neplatný stav, archív, dve čísla, klapka, písmená,
  viac než 15 číslic, nedoložená žiadosť, iný príjemca alebo účel, nejasný rozsah námietky,
  nečitateľná história alebo výpadok DB → 0 povolených akcií. Pri výpadku žiadna falošná nula.
  Oprávnený lead za prvými 100 zo 120 sa nesmie stratiť.
- **D5 — čas a súbeh:** 23/24/25-hodinový deň, obe polnoci, koniec okna, včerajší e-mail a dnešný hovor,
  dve karty a rôzne ID → najviac 1 povolenie a 1 udalosť na pokus. Námietka pred kliknutím → 0 otvorení.
  Strata potvrdenia → 0 ďalších povolení aj na inej karte, u druhého makléra a po polnoci do zosúladenia.
  Pred UI overiť serverové rozhodnutie; skutočnú navigáciu neskôr iba simulovať.
- **D6 — návrat:** po lokálnom návrate aj obnove zostane účinných 100 % platných zákazov; pri nedostupnom
  kľúči 0 povolení, pri obnove bez duplicít. Žiadne skutočné hovory, externé API ani platené volania.

## Brány

| Kto rozhoduje | Čo musí byť doložené pred B | Stav A5 |
|---|---|---|
| Právnik/DPO a prevádzkovateľ | Písomné odpovede na [13 otázok](../legal/zadanie-pravnik-zakaz-telefonovania-2026.md), právny základ podľa účelu, lehoty a vyhodnotenie DPIA; pri čl. 6 ods. 1 písm. f) aj test vyváženosti | BLOCKED |
| Founder | Potvrdiť rozsah hovorov, [návrh zdrojov 1c](master-data-sourcing-map.md), zdroj archivácie, roly a prípustný postup s kľúčmi; určiť ľudského hodnotiteľa | Čaká na rozhodnutie |
| Architekt a nezávislý recenzent | Zapracovať odpovede do dotknutých kontraktov vrátane Seller Trust, uzavrieť výhrady A4 a doložiť minimálne prístupy a plán testov | NEOVERENÉ |
| Founder | Samostatné **FOUNDER GO** na B s presným rozsahom; oprávnenia, RLS, tajomstvá a vzdialené operácie iba s osobitným súhlasom | Neudelené týmto dokumentom |

## Mimo rozsahu

A5 nemení produkt, databázu, prístupy ani konfiguráciu. Nie je právnym stanoviskom, súhlasom na
kontaktovanie, odoslanie zadania alebo novým nákladom. Testy D1–D6, nezávislá kontrola implementácie,
CI a samostatné rozhodnutia o zlúčení a nasadení zostávajú ďalšími bránami.
