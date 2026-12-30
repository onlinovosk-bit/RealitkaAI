# Zadanie pre právnika: evidencia zákazu telefonovania a právny dôvod oslovenia

**A5 · 30. 12. 2026 · NÁVRH na posúdenie, nie právne stanovisko.** Právna brána: **BLOCKED**.
Pripravil: Revolis.AI (vývoj) po kontrole A4. Určené právnikovi/DPO so znalosťou práva SR a EÚ.
Prosíme posúdiť, kedy smie kancelária zaradiť dopyt do zoznamu na telefonovanie a aké dôkazy má uchovať.
Tento podklad neobsahuje osobné údaje klientov. Na posúdenie neposielame žiadne exporty.

## 1. Kontext
Revolis.AI je CRM pre realitné kancelárie. Predpoklad na potvrdenie: kancelária rozhoduje o účele
a je prevádzkovateľom, Revolis.AI spracúva údaje podľa jej pokynov. Maklér by v zozname videl vlastné
priradené dopyty. Volá človek, nie automat. Vstupom môžu byť webové dopyty aj súbory od kancelárie.
Samotný import, potvrdenie oboznámenia sa s ochranou údajov ani odber noviniek nepovažujeme za žiadosť o hovor.

Prosíme rozlíšiť tieto prípady; tabuľka opisuje navrhovanú opatrnosť produktu, nie právnu kvalifikáciu.

| Prípad | Čo by maklér urobil | Predbežné obmedzenie |
|---|---|---|
| Výslovná žiadosť o jeden telefonát | Odpovedal by výhradne na konkrétny dopyt v dohodnutom čase | Kandidát až po potvrdení účelu, príjemcu, kanála, lehoty a dôkazu |
| Neúspešný prvý pokus alebo dohodnutá obhliadka | Skúsil by druhý hovor alebo potvrdil termín | Oddelené od prvého hovoru; bez pravidiel pre konkrétny prípad neponúkať |
| Starší import alebo ponuka ďalšej služby | Ponúkol by sprostredkovanie nad rámec odpovede | Vylúčené z prvého rozsahu; uplynutie času ani skóre nie sú dôvod |
| Námietka alebo odvolanie žiadosti | Kancelária by zastavila dotknuté hovory | Pri nejasnom rozsahu nevolať; samotné zrušenie zákazu nestačí na nový hovor |

## 2. Navrhovaný kontrakt (na posúdenie)
- Zákaz sa posudzuje naprieč duplicitami **v jednej kancelárii** podľa normalizovaného čísla (E.164).
  Odtlačok s kľúčom považujeme za pseudonym, nie za anonymný údaj. Číslo sa do registra nekopíruje.
- Dôvod pre konkrétnu žiadosť sa dokladuje oddelene. Navrhujeme uchovať väzbu na žiadateľa,
  identifikáciu príjemcu, druh žiadosti, účel, kanál, časové okno, pôvod, text zobrazený pri žiadosti
  (verzia a odtlačok), čas a spôsob odvolania. Prosíme určiť nevyhnutné minimum.
- `BLOCK` zaznamená zákaz; `RELEASE` sa vzťahuje iba na jednu konkrétnu námietku.
  `BASIS_RECORDED` eviduje dôvod; `BASIS_REVOKED` jeho zánik. Zrušenie jedného zákazu neruší ďalší
  ani neobnovuje staré oprávnenie. Opravy majú zachovať auditnú stopu v rámci schválených lehôt.
- Námietku treba zachytiť aj bez mena či úspešného importu. Kontrola prebehne pri výbere aj pred
  odovzdaním čísla vytáčaču. Neznáme údaje znamenajú zastavenie akcie.

Ak prichádza do úvahy čl. 6 ods. 1 písm. f) GDPR, prosíme posúdiť **každý účel zvlášť**.
Pracovná hypotéza: kancelária chce vybaviť konkrétny dopyt a predísť opätovnému osloveniu po námietke.
Treba porovnať potrebu spracovania s menej invazívnou alternatívou, očakávanie záujemcu s rizikom
neželanej ponuky a zásahom do práv ďalšej osoby pri zdieľanom čísle. Obmedzenie na prideleného makléra,
časové okno, kontrola námietok a minimálne údaje sú navrhované záruky, nie výsledok testu vyváženosti.

## 3. Otázky (pre každú prosíme o odpoveď, odporúčanie a prípadné podmienky)
1. **Záznam po námietke alebo výmaze.** Aký právny základ oprávňuje uchovať záznam o zákaze po námietke alebo žiadosti o výmaz (čl. 6 ods. 1 písm. c) alebo f), čl. 17 ods. 3)? Aké minimum údajov je prípustné?
2. **Odtlačok čísla.** Je odtlačok telefónneho čísla osobný údaj (pseudonymizácia)? Aký typ kľúča, správa kľúča a rotácia sú právne udržateľné, ak sa zákaz musí zachovať dlhodobo?
3. **Telefonický marketing v SR.** Aké pravidlá platia pre oslovenie telefonicky (zákon o elektronických komunikáciách, súhlas, výnimka pre existujúcich zákazníkov, zoznamy odmietnutí)? Je hovor pri vybavení dopytu odlišný účel, a čo presne ho od marketingu odlišuje (čas, obsah, spôsob zberu dopytu)?
4. **Doba uchovávania.** Aká je lehota a od akej udalosti plynie pre každý zo štyroch druhov rozhodnutí, doklady, pokusy, pôvodné a mapované importy, chybové záznamy a zálohy? Ako zabezpečiť výmaz, prístup, opravu, obmedzenie a obnovu bez straty účinných námietok?
5. **Zdieľané čísla.** Ako naložiť s číslom, ktoré používa viac osôb (rodina, kancelária), ak zákaz podá jedna z nich?
6. **Rozsah zákazu a roly.** Potvrďte roly pri príjme dopytu, evidencii námietky a importe. Kedy by bolo potrebné zohľadniť zákaz presahujúci jednu kanceláriu? Zdieľanie interných registrov medzi kanceláriami nenavrhujeme.
7. **Informačná povinnosť.** Kto, kedy a v akom znení plní čl. 13 pri priamom dopyte a čl. 14 pri importe? Ako preukázať splnenie alebo prípadnú výnimku?
8. **Zrušenie zákazu (RELEASE).** Stačí úkon agentúry, alebo musí prísť od dotknutej osoby? Aký dôkaz o tom uchovať?
9. **Import starých kontaktov.** Smie importovaný kontakt, ktorý bol v zdrojovom systéme označený ako „neoslovovať", niesť tento príznak ďalej? Čo s kontaktom bez príznaku, ale s námietkou známou mimo systému?
10. **Prenos čísla k novej osobe.** Čo robiť, ak sa číslo po čase pridelí inej osobe?
11. **Dôkaz žiadosti o spätný hovor.** Kedy je hovor nevyhnutným krokom na žiadosť osoby podľa čl. 6 ods. 1 písm. b) a kedy treba iný základ? Ktorý úkon, text, príjemca, kanál, lehota a doklad sú nutné? Čím preukázať, že žiadosť nezanikla?
12. **Hranica opakovaného kontaktu.** Kedy je jednorazová žiadosť vybavená? Koľko pokusov a v akom čase možno urobiť pri nedvíhaní? Kedy sa z ďalšieho hovoru alebo ponuky nad rámec žiadosti stáva priamy marketing podľa aktuálneho § 116 zákona č. 452/2021 Z. z.? Aké zoznamy, výnimky, overenia a identifikácia volajúceho sa potom vyžadujú?
13. **Konflikt účelov.** Ako rozlíšiť všeobecné „nevolať“, námietku proti marketingu podľa čl. 21 GDPR, odvolanie súhlasu a zrušenie jednej žiadosti? Čo s neskoršou výslovnou žiadosťou o servisný hovor po marketingovej námietke? Aký je postup pri ústnom alebo nejednoznačnom prejave?

## 4. Čo od právnika potrebujeme späť
Prosíme o datované písomné stanovisko k bodom 1 až 13 s uvedením posudzovateľa,
účinného znenia predpisov a podmienok. Pre každý účel samostatne vyplniť:

| Účel a kanál | Prípustné / neprípustné / podmienky | Základ GDPR a pravidlá SR | Nutný dôkaz, poučenie a zodpovedná rola | Lehota, začiatok, výmaz a výnimky |
|---|---|---|---|---|
| Vyžiadaný telefonát | Otvorené | — | — | — |
| Ďalší pokus alebo potvrdenie termínu | Otvorené | — | — | — |
| Telefonický marketing | Otvorené | — | — | — |
| Uchovanie a uplatnenie námietky | Otvorené | — | — | — |

Uveďte aj zakázané údaje, znenie oznámenia klientovi, potrebu posúdenia vplyvu (DPIA)
a pri oprávnenom záujme zdokumentované vyváženie záujmov. Nejasné prípady nechajte výslovne otvorené.

## 5. Interné odovzdanie

Prevádzkovateľ doloží pôvod a úplnosť údajov. Závery treba zosúladiť s [návrhom Seller Trust, najmä § 5, 6 a 10](seller-trust-legal-trust-contract.md),
[mapou zdrojov 1c](../architecture/master-data-sourcing-map.md) a [rozhodovacou maticou](../architecture/action-queue-data-contract.md).
Do verejného repozitára nepatria osobné údaje, dôverné stanovisko ani identifikátory klientov.
Právne posúdenie nenahrádza rozhodnutie foundera a naopak. Bez uzavretia oboch brán zostáva B zastavené.
