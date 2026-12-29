# 2026-11-30 — technické SEO marketingového webu

Rozsah: `apps/marketing` (www.revolis.ai, `/blog`, `/sitemap.xml`). Draft PR. Merge, ready-for-review, deploy, Vercel, Stripe, Supabase a tajomstvá sa nerobili.

## Čo sa zmenilo

- `app/robots.ts` ostal jediný robots route. Skupina `*` je nezmenená (`Allow: /`, `Disallow` `/api/`, `/app/`, `/private/`, `/zakulisie/`). Druhá skupina menuje GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, Google-Extended, Bingbot a Googlebot a opakuje tie isté allow aj disallow. `Sitemap: https://www.revolis.ai/sitemap.xml` a `Host` ostávajú.
- Organization + WebSite (`homepageJsonLd`) sú v `app/layout.tsx`. Živá homepage `/` ide rewrite na `public/index.html`, ktorý ten istý graf už mal; layout pokrýva App Router stránky.
- Článok má `BlogPosting`: `headline`, `datePublished`, `dateModified`, `author`, `publisher`, `inLanguage: sk`. Zdroj je existujúci frontmatter. Katalóg má jedno pole `date`, preto `dateModified` sa rovná `datePublished`. Žiadny Offer, cena, hodnotenie ani recenzia.
- `sitemap()` už bral `listPublishedArticles()`. Test v `seo.test.ts` pre každý `published: true` kontroluje URL a `lastModified === article.date`. Vylúčenie draftu nerobí cez konkrétny slug: `selectPublishedArticles` na fixture s `published: false` a slučka cez riadky katalógu, kde `published !== true`.

## Ako overené (tento beh)

- `npx vitest run` v `apps/marketing`: 7 súborov, 91/91, exit 0.
- ESLint (konfigurácia `apps/crm/eslint.config.mjs`, tie isté rule override ako CRM `npm run lint`) na zmenených marketing súboroch: exit 0. Marketing `package.json` vlastný lint skript nemá a Next 16 už nemá `next lint`.
- `npx tsc --noEmit` v `apps/marketing`: exit 0.
- `npx next build --webpack` v `apps/marketing`: exit 0, Next.js 16.2.4 (hoisted workspace; `apps/marketing/node_modules` s Next 15 v tomto prostredí nie je). SSG štyroch blog slugov. `npm run build` bez `--webpack` spadne, lebo Next 16 zapne Turbopack a `next.config.ts` má `webpack` alias. `vercel.json` som nemeníl; na Verceli marketing inštaluje vlastný lockfile (Next 15), kde `next build` ide cez webpack.
- Vygenerované `.next/server/app/robots.txt.body`: obe skupiny, sitemap URL.
- Vygenerované `sitemap.xml.body`: štyri články s lastmod `2026-11-30`, `2026-11-16`, `2026-11-16`, `2026-10-19`. Reťazec `hypoteky-2027` v súbore nie je.
- HTML článku `ceny-nehnutelnosti-2026-sadzby-nove-ltv.html`: tri JSON-LD skripty (Organization+WebSite, BlogPosting, BreadcrumbList). `datePublished` aj `dateModified` `2026-10-19`, autor Andrej Ondruš, `inLanguage` sk, publisher Revolis.ai. Reťazec `Offer` v tom HTML nie je.
- `npx vitest run tests/verification/marketing-blog.verification.test.ts` v `apps/crm`: 1/1.

## NEOVERENÉ

- GitHub check `Lint, test, build` na hlave tohto PR (spustí sa až po pushi).
- `node scripts/ci/revolis-verify.mjs completion` neplánuje kontroly pre `apps/marketing` (cesta nie je `apps/*/src`). Verdikt nástroja preto sám od seba nedá DONE. Marketing testy, tsc a build sú spustené priamo, viď vyššie.
- Produkčný `/robots.txt` a `/sitemap.xml` po nasadení. Tento beh ich nenasadil.
- Samostatné pole „naposledy zmenené“ v katalógu článkov neexistuje. `dateModified` je to isté `date`, nie nezávislý dátum úpravy.
