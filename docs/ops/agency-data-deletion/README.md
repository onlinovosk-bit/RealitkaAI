# Vymazanie dát agentúry po skončení zmluvy (30 dní)

Zdroj záväzku: VOP 7.5 a 12.4, DPA 9.1 až 9.3 (`apps/crm/docs/legal/`). Lehota: **aktívne dáta najneskôr do 30 dní od skončenia zmluvy**,
zálohy najneskôr do 90 dní, export na žiadosť do 14 dní od skončenia. Nič z tohto sa nespúšťa automaticky: mazanie je ručný krok
s vlastným GO foundera (nevratné), preto tu je postup, nie skript, ktorý niečo zmaže.

## Stav (overené v repe, 2026-12-28)
- Samoobslužné mazanie agentúry v aplikácii **neexistuje** (ani API, ani cron). Tento postup je prevádzkový.
- Export pred mazaním: Nastavenia → „Export údajov vašej agentúry“ (ZIP), alebo `GET /api/settings/data-export?dataset=all`.
- `leads.agency_id` a `properties.agency_id` majú `ON DELETE SET NULL`: **zmazanie riadku v `agencies` dáta agentúry nevymaže**,
  len ich osirotí (a RLS ich potom skryje pred tenantmi, no ostanú v DB). Preto sa najprv mažú leady a nehnuteľnosti.

## Postup
1. **Deň skončenia zmluvy = deň 0.** Zapíš ho do `memory/decisions.md` spolu s agentúrou (UUID) a dátumom, do ktorého sa musí zmazať (deň 30).
2. Ak Zákazník požiadal o export (do dňa 14): vygeneruj ho jeho účtom, alebo ako admin cez `inventory.sql` zisti rozsah a dodaj export ručne.
3. **Pred mazaním:** `psql ... -v agency_id='<uuid>' -f docs/ops/agency-data-deletion/inventory.sql` a výstup ulož. To je zoznam toho, čo sa maže.
4. **Mazanie (GO foundera, jedna transakcia, najprv `ROLLBACK`, potom `COMMIT`)**, v tomto poradí:
   1. `delete from public.leads where agency_id = :'agency_id';` (kaskáduje na aktivity, úlohy, odporúčania, skóre…; tabuľky s `SET NULL` na lead
      zostanú, viď sekcia B inventára a skontroluj ich ručne).
   2. `delete from public.properties where agency_id = :'agency_id';`
   3. Zvyšné tabuľky zo sekcie A inventára s počtom > 0 (vymaž podľa `agency_id`; ak FK bráni, najprv vymaž závislú tabuľku).
   4. `delete from public.profiles where agency_id = :'agency_id';`, potom `delete from public.agencies where id = :'agency_id';`
   5. Prihlasovacie účty (`auth.users`) zmaž cez Supabase Auth Admin API: `auth_user_id` si zapíš **pred** krokom 4.4 (`inventory.sql`, sekcia C).
5. **Mimo databázy** (ručne, v zozname v poradí kontroly): Stripe zákazník a predplatné (účtovné doklady sa uchovávajú zo zákona, VOP 7.5 posledná veta),
   Resend (zoznam odhlásených adries je odtlačok, nie e-mail), Supabase Storage (ak agentúra nahrala súbory), Google Gmail pripojenie
   (`agency_gmail_inbound_oauth` sa maže v kroku 4.3, token je v nej; odvolaj aj prístup v Google účte Zákazníka, ak ho Zákazník nezrušil).
6. **Po mazaní:** znova `inventory.sql`: sekcie A, B, C musia byť samé nuly. Výstup ulož; na jeho základe sa vystaví písomné potvrdenie o vymazaní.
7. **Zálohy:** prepíšu sa v bežnom cykle záloh Supabase, najneskôr do dňa 90. Zapíš dátum kontroly, že záloha staršia než deň 0 + 90 už neexistuje.
8. Záznam do `memory/decisions.md`: dátum vymazania (≤ deň 30), počty z „pred“ a „po“, kto vykonal.

## Čo ešte chýba (rozhodnutie foundera)
- **Automatizácia:** pripomienka „deň 25“ a samotné mazanie ako kontrolovaný nástroj (dry-run, potvrdenie, zápis do auditu). Dnes je postup ručný;
  kým nie je automatizovaný, tvrdenie „do 30 dní“ stojí na tom, že sa postup naozaj vykoná. Odporúčam pripomienku v kalendári pri každom ukončení.
- **Uvítacie obdobie bez objednávky** (VOP 2.5): rovnaký postup; kým sa nerozhodne o automatickom mazaní skončených uvítacích účtov, platí ručne.
