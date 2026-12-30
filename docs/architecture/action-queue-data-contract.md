# Action Queue — dátový kontrakt „komu volať dnes" (bez migrácie)

Stav: **DEFINED, nie LIVE.** Modul `apps/crm/src/lib/action-queue/eligibility.ts` fixuje pravidlá a je pokrytý testami,
do dashboardu zapojený nie je. Dôvod: audit 2026-12-30 (verdikt FAIL, baseline `143ae2b`).

## Zistenia, ktoré kontrakt rieši
- `getActionQueueLeads` dostane `Lead` bez `createdAt` (`mapRowToLead` ho neprenáša) → front je v reálnej ceste prázdny.
- Dashboard číta len prvých 50 leadov podľa `score desc`.
- `Neoslovovať` a archivovaný stav sa v `mapRowToLead` menia na „Nový" → po naivnej oprave `createdAt` by sa zobrazili.
- `last_contact` (text), `last_contact_at` (timestamp, len odoslaný e-mail) a `contact_attempted` (`lead_events`) nie sú ekvivalentné.

## Kontrakt (pravidlá, poradie = poradie kontrol)
1. `agency_id` a `assigned_profile_id` sa porovnávajú so session (`getCurrentProfile`), nikdy s hodnotou z tela požiadavky.
2. Stav sa čte z RAW riadka pred mapovaním. `Neoslovovať`, `Archivovaný`, `Stratený`, `Uzavretý` = vylúčený.
3. `doNotContact` a `archived` sú explicitné príznaky. `null` (zdroj nevie povedať) = lead sa **skryje**, nie zobrazí.
4. Okno 14 dní podľa `created_at`; chýbajúci alebo budúci dátum = skryť.
5. **Prvý kontakt**: neexistuje `contact_attempted` (`firstContactAttempt.state = none`) A `last_contact_at IS NULL`.
   **Opakovaný kontakt**: existuje pokus → patrí do inej fronty, do „prvého hovoru" sa nezapočíta.
   `unknown` ≠ `none` → skryť.
6. Fronta vracia aj počty dôvodov vylúčenia, aby UI mohlo povedať „X leadov skryté, chýbajú dáta" namiesto prázdnej fronty.

## Čo ešte nie je (podmienky zapojenia)
| # | Podmienka | Stav |
|---|---|---|
| 1 | `lead_events` doplnené do `master-data-sourcing-map.md` (ZHLUK 1) | NOT_IN_MAP |
| 2 | Právny základ 6(1)(f) + balancing test (skill `gdpr-advisor` neexistuje) | BLOCKED, píše človek |
| 3 | Zdroj pre archiváciu a zákaz kontaktu v `leads` (stĺpec alebo odvodenie) | otvorená neznáma |
| 4 | Server-side výber kandidátov (nie len prvých 50 podľa score) | nenavrhnuté |
| 5 | Gold labels pre „má sa volať" robí človek | chýba |
