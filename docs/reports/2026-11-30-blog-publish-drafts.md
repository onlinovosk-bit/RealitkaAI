# Blog — publikovať existujúce drafty (draft PR #972)

**GO:** founder 30. 11. 2026 13:21 (relayed via Priority Revolis). Ten istý draft PR. Merge zakázaný.

## Čo

- Rebase `cursor/blog-ceny-q3-2026-611f` na `origin/main` `8d61d2f9` (#964).
- `published: true` na `crm-pre-realitnych-maklerov-ako-vybrat` a `ai-inzerat-nehnutelnosti`. Copy nezmenené (diff v `blog.ts` sú dva riadky `published`).
- Sitemap ich pridáva cez `getPublishedBlogPaths()`; `lastmod` = `2026-11-16`.

## Chýba

`hypoteky-2027-nove-pravidla-ltv-nbs` **nie je** v `apps/marketing/lib/blog.ts` na `main` ani na tejto vetve. Článok som nevytváral. Vety o ešte neprebehnutom rozhodnutí ECB v ňom teda nie sú.

Poznámka mimo tohto slugu (nezmenené): existujúci článok `ceny-nehnutelnosti-2026-sadzby-nove-ltv` stále obsahuje:
- „Ďalšie rozhodnutie o sadzbách príde **29. októbra 2026**.“
- „**5. Sledujte 29. október.** Rozhodnutie ECB ovplyvní nálady klientov aj ponuky bánk.“

## Dôkaz (lokálne)

| kontrola | výsledok |
|---|---|
| `npm test` v `apps/marketing` | 91/91 |
| `npx tsc --noEmit` | exit 0 |
| `npx next build --webpack` | SSG 4 slugy: Q3, AI inzerát, CRM checklist, Q2 ceny |
