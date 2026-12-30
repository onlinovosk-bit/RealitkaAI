# Zadanie pre právnika: evidencia zákazu telefonovania a právny dôvod oslovenia

Stav: NÁVRH na posúdenie. Nejde o právne stanovisko ani o rozhodnutie. Nič sa neimplementuje, kým nepríde odpoveď.
Pripravil: Revolis.AI (vývoj), na základe nezávislej kontroly A4. Príjemca: externý právnik so znalosťou SR/EÚ práva ochrany osobných údajov a elektronických komunikácií.

## 1. Kontext
Revolis.AI je CRM pre realitné kancelárie (agentúry). Agentúra je prevádzkovateľ, Revolis.AI spracúva údaje pre ňu. Agentúry importujú kontakty (CSV, export z realitného softvéru) a telefonujú záujemcom. Dnes systém:
- nemá evidenciu zákazu telefonovania; pri e-maile existuje tabuľka odhlásení, ktorá ukladá len SHA-256 odtlačok adresy s rozsahom `global` alebo konkrétna agentúra,
- pri importe nekontroluje žiadny zákaz, takže osoba, ktorá namietala, sa po novom importe znova objaví ako nový kontakt,
- eviduje pokus o kontakt (kanál hovor/e-mail), ale nie účel hovoru.

## 2. Navrhovaný kontrakt (na posúdenie)
1. Zákaz telefonovania sa eviduje podľa agentúry a normalizovaného čísla (E.164), ako odtlačok s kľúčom (nie čisté číslo).
2. Pozitívny právny dôvod oslovenia je samostatný záznam viazaný na dopyt, účel a číslo.
3. História rozhodnutí je len pridávacia a zachová udalosti BLOCK, RELEASE, BASIS_RECORDED, BASIS_REVOKED. Aktuálny stav sa z nej odvodzuje.
4. Pri nejasnom stave sa kontakt nepovažuje za povolený (fail-closed).
5. Vybavenie dopytu (záujemca sa ozval sám) je oddelený účel od priameho marketingu.

## 3. Otázky (pre každú prosíme o odpoveď, odporúčanie a prípadné podmienky)
1. **Záznam po námietke alebo výmaze.** Aký právny základ oprávňuje uchovať záznam o zákaze po námietke alebo žiadosti o výmaz (čl. 6 ods. 1 písm. c) alebo f), čl. 17 ods. 3)? Aké minimum údajov je prípustné?
2. **Odtlačok čísla.** Je odtlačok telefónneho čísla osobný údaj (pseudonymizácia)? Aký typ kľúča, správa kľúča a rotácia sú právne udržateľné, ak sa zákaz musí zachovať dlhodobo?
3. **Telefonický marketing v SR.** Aké pravidlá platia pre oslovenie telefonicky (zákon o elektronických komunikáciách, súhlas, výnimka pre existujúcich zákazníkov, zoznamy odmietnutí)? Je hovor pri vybavení dopytu odlišný účel, a čo presne ho od marketingu odlišuje (čas, obsah, spôsob zberu dopytu)?
4. **Doba uchovávania.** Ako dlho smú trvať záznamy BLOCK, RELEASE, BASIS_RECORDED, BASIS_REVOKED?
5. **Zdieľané čísla.** Ako naložiť s číslom, ktoré používa viac osôb (rodina, kancelária), ak zákaz podá jedna z nich?
6. **Rozsah zákazu.** Môže existovať zákaz platný naprieč agentúrami (`global`) a kto je pri ňom prevádzkovateľ a kto sprostredkovateľ? Alebo má byť vždy len pre konkrétnu agentúru?
7. **Informačná povinnosť.** Platí čl. 14 pre kontakty importované agentúrou zo starších zdrojov, a kto ju plní?
8. **Zrušenie zákazu (RELEASE).** Stačí úkon agentúry, alebo musí prísť od dotknutej osoby? Aký dôkaz o tom uchovať?
9. **Import starých kontaktov.** Smie importovaný kontakt, ktorý bol v zdrojovom systéme označený ako „neoslovovať", niesť tento príznak ďalej? Čo s kontaktom bez príznaku, ale s námietkou známou mimo systému?
10. **Prenos čísla k novej osobe.** Čo robiť, ak sa číslo po čase pridelí inej osobe?

## 4. Čo od právnika potrebujeme späť
- krátke písomné stanovisko k bodom 1 až 10, s odporúčaným znením právneho základu a poučenia,
- zoznam povinných polí záznamu (čo sa smie a nesmie ukladať),
- odporúčaná doba uchovávania,
- potvrdenie, či treba posúdenie vplyvu (DPIA) alebo záznam o vyvažovacom teste.

## 5. Pre vývoj: čo je a nie je overené (stav kódu k tejto verzii)
- Zdroje a tabuľky pre zákaz telefonovania nie sú v mape zdrojov (`docs/architecture/master-data-sourcing-map.md`) ani v prehľadanom adresári migrácií.
- Import (`universal-import/import-runner.ts`) deduplikuje len podľa e-mailu a nekontroluje žiadny zákaz.
- Zápis pokusu o kontakt (`lead-contact-events/store.ts`) nemá idempotentný kľúč a nekontroluje zákaz.
- Neoverené: či RLS na `lead_events` pripúšťa záznamy s prázdnou agentúrou.
- Do doby odpovede nič z tohto kontraktu nepostavíme. Kontakty sa nesmú považovať za povolené bez výslovného základu.

## 6. Nepoužité
Bez reálnych osobných údajov, bez mien klientov, bez ukážok čísiel.
