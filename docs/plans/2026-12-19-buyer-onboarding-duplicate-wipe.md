# Plan — buyer-onboarding duplicate lead field wipe

## Rozsah
- Opraviť `submitBuyerOnboarding` duplicate UPDATE, ktorý pri opätovnom odoslaní formulára prepíše `financing` na vymyslené „Hotovosť“ a natvrdo timeline/property_type.
- Pridať unit test + report. Žiadna migrácia, žiadny PROD zápis.

## Znovupoužitie
- Rovnaký omit-empty vzor ako `/api/import` a opravovaný universal-import duplicate path (#987): prázdne / default hodnoty sa do UPDATE nedávajú.

## Akceptačné kritériá
- Duplicate UPDATE bez `needsMortgageHelp` neobsahuje `financing: "Hotovosť"`.
- Duplicate UPDATE s `needsMortgageHelp=on` nastaví `financing: "Hypotéka"`.
- `npx vitest run src/app/(public)/buyer-onboarding/__tests__/actions.test.ts` exit 0.

## Riziká
- Re-submit už nebude „resetovať“ financovanie na Hotovosť — to je žiaduce; buyer_intents upsert ostáva zdrojom pravdy pre intent.

## Brány
- Merge / PROD iba na FOUNDER GO. Tento PR je draft-ready fix + dôkaz.

## Kroky
1. Extrahovať `duplicateLeadUpdatePayload` (omit invented financing / empty phone/city/budget).
2. Unit test na duplicate path.
3. Report do `docs/reports/`.
4. Push + PR.

## Mimo rozsahu
- Insert path (prvý submit) môže ďalej mapovať checkbox → Hotovosť/Hypotéka; to nie je wipe existujúceho CRM riadku.
- Cross-tenant sofia #981 a matching #843/#924 — už tracked.
