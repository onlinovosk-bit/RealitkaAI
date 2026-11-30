# Plán: publikovať existujúce blog drafty (ten istý draft PR)

## Rozsah
- Rebase `cursor/blog-ceny-q3-2026-611f` na aktuálny `origin/main` (`8d61d2f9`, #964).
- `published: true` na `crm-pre-realitnych-maklerov-ako-vybrat` a `ai-inzerat-nehnutelnosti`. Copy sa nemení.
- Sitemap: obe URL + `lastmod` z `article.date`.
- `hypoteky-2027-nove-pravidla-ltv-nbs` na `main` nie je — nevytvárať. Report missing.
- Draft PR ostáva draft. Merge, ready, deploy mimo rozsahu.

## Znovupoužitie
- Existujúci katalog `ARTICLES`, `listPublishedArticles`, `getPublishedBlogPaths`, `lastModifiedForSitemapPath`.
- Žiadny nový článok, žiadna zmena copy.

## Akceptačné kritériá
- `getArticle(CRM_CHECKLIST_ARTICLE_SLUG)?.published === true` a rovnaké telo ako pred zmenou.
- `getArticle(AI_LISTING_ARTICLE_SLUG)?.published === true` a rovnaké telo ako pred zmenou.
- `PUBLIC_SITEMAP_PATHS` obsahuje `/blog/crm-pre-realitnych-maklerov-ako-vybrat` a `/blog/ai-inzerat-nehnutelnosti`.
- `sitemap()` lastModified pre tieto dve URL = `2026-11-16`.
- `getArticle('hypoteky-2027-nove-pravidla-ltv-nbs')` je `undefined`; URL nie je v sitemape.
- `npm test` v `apps/marketing` exit 0; `npx tsc --noEmit` exit 0; `npx next build --webpack` SSG štyroch slugov.

## Riziká
- `listPublishedArticles` radí dátum desc, pri rovnakom dátume slug asc — sitemap poradie sa zmení.
- CI `Lint, test, build` sa na draft PR z tohto agenta predtým nespustil.

## Brány
- **FOUNDER GO** na merge. PR ostáva draft. Žiadny deploy.

## Kroky
1. Rebase na `origin/main`.
2. Prepínač `published: true` na dvoch existujúcich článkoch.
3. Aktualizovať testy (blog, seo, CRM verification).
4. Marketing test, tsc, webpack build.
5. Push na ten istý draft PR.

## Mimo rozsahu
Merge, ready-for-review, inventovaný hypotéky-2027 článok, zmena copy, `vercel.json`, ceny, `.env`.
