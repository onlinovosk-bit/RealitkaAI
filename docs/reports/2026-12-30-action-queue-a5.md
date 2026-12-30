# Ranný zoznam A5 — podklady na rozhodnutie

**Iba návrh. B zostáva BLOCKED.** Základ: `main` na `143ae2b2`. Zo [zatvoreného PR #1003](https://github.com/onlinovosk-bit/RealitkaAI/pull/1003)
na `3598fa28` vychádzajú dva dokumenty, nie kód. A5 nepreberá modul ani jeho testy a nemení správanie importu ani vytáčania.
Žiadna migrácia, zmena oprávnení, práca s produkčnými údajmi ani odoslanie právnikovi.

## Čo sa musí preukázať

V [kontrakte](../architecture/action-queue-data-contract.md) je prvým kandidátom iba výslovne
vyžiadaný spätný hovor. Zákaz sa kontroluje aj cez duplicity v jednej agentúre.
Naopak, oprávnenie sa z iného dopytu ani zo samotnej absencie zákazu nededí.

| Nález A4 | Požiadavka A5 | Budúci dôkaz |
|---|---|---|
| P0.1 Neúplný vstup a duplicity | Overiť vlastníka, surové polia, históriu, dôvod aj číslo pred stránkovaním | D1, D2, D4 |
| P0.2 Strata námietky | Spracovať pred kontrolou mena, zmenou čísla a deduplikáciou vo všetkých troch cestách | D3 |
| P0.3 Nejednoznačné číslo | Prísna validácia pred odtlačkom, zohľadniť zmenu držiteľa a kľúča | D1, D4, D6 |
| P0.4 Zastarané rozhodnutie | Pred vytáčaním opätovná kontrola a súbežné vyhradenie najviac jedného pokusu | D2, D5 |
| P0.5 Neúplná história | Adresné rušenie, doklad žiadosti, zachovanie zákazu pri návrate | D1, D3, D6 |

## Rozsah overenia A5

- `node scripts/ci/revolis-verify.mjs plan-lint docs/architecture/action-queue-data-contract.md` → `PLAN OK`; `git diff --check` bez chýb.
- Lokálna štrukturálna kontrola štyroch podkladov: 13 otázok v poradí, D1–D6, štyri druhy rozhodnutí,
  šesť väzieb požadovaných v A4 a existujúce ciele miestnych odkazov v doplnených častiach.
- Nezávislá revízia návrhu vrátila dve nejasnosti. Po úprave recenzent overil, že D1 odlišuje
  zrušenie dokladu od uzavretia dopytu a D5 pri strate potvrdenia blokuje aj iného makléra
  a ďalší deň až do zosúladenia. Obe pripomienky sú uzavreté iba v texte.
- To nie je dôkaz správania aplikácie. D1–D6 sa v A5 nespúšťali. Oprávnenia, úplnosť zdrojov,
  právny základ a stav produkcie sú **NEOVERENÉ**. Mechanická kontrola textu nenahrádza právnu revíziu.
- Návrat A5: vrátiť iba dokumentačnú zmenu. Návrat budúceho B musí samostatne preukázať D6.

## Rozhodnutie

Odporúčanie: najprv písomné posúdenie [13 otázok](../legal/zadanie-pravnik-zakaz-telefonovania-2026.md)
vrátane otvorených bodov [Seller Trust](../legal/seller-trust-legal-trust-contract.md).
[Mapa 1c](../architecture/master-data-sourcing-map.md) je návrh, nie súhlas s čítaním údajov.
Founder rozhoduje o príjemcovi a prípadnom náklade, následne o zdrojoch, rolách a rozsahu B.
Právnik posúdi účely, právne základy a lehoty. Žiadna z týchto brán nenahrádza ostatné.

**Návrh sprievodnej správy, neodoslané:**

> Predmet: Posúdenie vyžiadaných spätných hovorov a evidencie námietok v CRM
>
> Dobrý deň, prosíme o potvrdenie, či viete posúdiť priložených 13 otázok podľa práva SR a EÚ.
> Potrebujeme odlíšiť vybavenie konkrétnej žiadosti od marketingu a určiť, ako zachovať námietky
> aj pri opätovnom importe. Prosíme najskôr o návrh rozsahu a cenu bez DPH.
> Platenú prácu si zatiaľ neobjednávame. Ďakujeme.

Po samostatnom GO priložiť len oddiely 1–4 zadania bez interných odkazov. Neprikladať CRM dáta ani interné dokumenty.
