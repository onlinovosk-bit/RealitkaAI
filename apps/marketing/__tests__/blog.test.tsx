import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import BlogIndexPage from '../app/blog/page'
import BlogArticlePage, { generateMetadata, generateStaticParams } from '../app/blog/[slug]/page'
import BalikPage from '../app/balik/page'
import DemoPage from '../app/demo/page'
import { BlogChrome } from '../components/blog/BlogChrome'
import {
  AI_LISTING_ARTICLE_SLUG,
  BLOG_INDEX_INTRO,
  CRM_CHECKLIST_ARTICLE_SLUG,
  FIRST_ARTICLE_SLUG,
  HYPOTEKY_2027_ARTICLE_SLUG,
  Q3_2026_ARTICLE_SLUG,
  STATIC_SITEMAP_LASTMOD,
  formatBlogDate,
  getArticle,
  getPublishedArticle,
  getPublishedBlogPaths,
  lastModifiedForSitemapPath,
  listAllArticles,
  listPublishedArticles,
} from '../lib/blog'
import {
  articleBreadcrumbJsonLd,
  blogCollectionJsonLd,
  blogPostingJsonLd,
  jsonLdContainsForbiddenCommercialSchema,
  jsonLdScript,
} from '../lib/json-ld'
import { renderMarkdown } from '../lib/markdown'
import sitemap from '../app/sitemap'
import { PUBLIC_SITEMAP_PATHS } from '../lib/site'

const ARTICLE_PATH = `/blog/${FIRST_ARTICLE_SLUG}`
const Q3_ARTICLE_PATH = `/blog/${Q3_2026_ARTICLE_SLUG}`
const HYPOTEKY_PATH = `/blog/${HYPOTEKY_2027_ARTICLE_SLUG}`

describe('blog articles', () => {
  it('publishes the first market article with required metadata', () => {
    const articles = listPublishedArticles()
    const article = getPublishedArticle(FIRST_ARTICLE_SLUG)

    expect(articles).toHaveLength(5)
    expect(articles.map((item) => item.slug)).toEqual([
      Q3_2026_ARTICLE_SLUG,
      HYPOTEKY_2027_ARTICLE_SLUG,
      AI_LISTING_ARTICLE_SLUG,
      CRM_CHECKLIST_ARTICLE_SLUG,
      FIRST_ARTICLE_SLUG,
    ])
    expect(article?.slug).toBe(FIRST_ARTICLE_SLUG)
    expect(article?.title).toBe('Ceny nehnuteľností 2026: spomalenie, sadzby a nové LTV')
    expect(article?.description).toContain('NBS:')
    expect(article?.keyword).toBe('ceny nehnuteľností 2026')
    expect(article?.author).toBe('Andrej Ondruš')
    expect(article?.date).toBe('2026-10-19')
    expect(article?.published).toBe(true)
    expect(article?.title).toMatch(/ľ|ť|č/)
    expect(formatBlogDate('2026-10-19')).toBe('19. októbra 2026')
  })

  it('keeps the approved trial CTA and sources note, without pilot or Revolis pricing', () => {
    const article = getPublishedArticle(FIRST_ARTICLE_SLUG)
    expect(article?.body).toContain('14 dní zadarmo, bez platobnej karty')
    expect(article?.body).toContain('https://app.revolis.ai/register')
    expect(article?.body).toContain('Zdroje: Národná banka Slovenska')
    expect(article?.body).not.toMatch(/pilot/i)
    expect(article?.body).not.toMatch(/cenník/i)
    expect(article?.body).not.toMatch(/\b(25|60|79|149)\s*€/)
  })

  it('returns undefined for an unknown slug', () => {
    expect(getPublishedArticle('neexistuje')).toBeUndefined()
  })

  it('publishes the Q3 2026 market article with the approved copy', () => {
    const article = getPublishedArticle(Q3_2026_ARTICLE_SLUG)
    expect(article?.published).toBe(true)
    expect(article?.slug).toBe('ceny-nehnutelnosti-3-stvrtrok-2026-male-byty')
    expect(article?.title).toBe('Ceny nehnuteľností v 3. štvrťroku 2026: malé byty ťahajú trh')
    expect(article?.description).toBe(
      'NBS: bývanie v 3. štvrťroku 2026 zdraželo o 2,6 %, najviac 1- a 2-izbové a staršie byty. ECB sadzby nezmenila. Čo z toho plynie pre maklérov?',
    )
    expect(article?.keyword).toBe('ceny nehnuteľností 3. štvrťrok 2026')
    expect(article?.author).toBe('Andrej Ondruš')
    expect(article?.date).toBe('2026-11-30')
    expect(article?.body.startsWith('# Ceny nehnuteľností v 3. štvrťroku 2026: malé a staršie byty ťahajú trh')).toBe(
      true,
    )
    expect(article?.body).toContain('https://nbs.sk/komentare/drahsie-hypoteky-zatial-rast-cien-nehnutelnosti-nepribrzdili/')
    expect(article?.body).toContain('https://nbs.sk/statisticke-udaje/vybrane-makroekonomicke-ukazovatele/ceny-nehnutelnosti-na-byvanie/')
    expect(article?.body).toContain('https://nbs.sk/export/sk/real-estate-price-total/csv')
    expect(article?.body).toContain('https://nbs.sk/export/sk/real-estate-price-by-type/csv')
    expect(article?.body).toContain('https://nbs.sk/export/sk/real-estate-price-by-region/csv')
    expect(article?.body).toContain('https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261029~9a493adf17.en.html')
    expect(article?.body).toContain('https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html')
    expect(article?.body).toContain('https://www.revolis.ai')
    expect(article?.body).toContain('https://app.revolis.ai/register')
    expect(article?.body).toContain('14-dňovú skúšku zdarma bez karty')
    expect(article?.body).not.toMatch(/pilot/i)
    expect(formatBlogDate('2026-11-30')).toBe('30. novembra 2026')
  })

  it('publishes the hypotéky 2027 LTV article with the approved copy', () => {
    const article = getPublishedArticle(HYPOTEKY_2027_ARTICLE_SLUG)
    expect(article?.published).toBe(true)
    expect(article?.slug).toBe('hypoteky-2027-nove-pravidla-ltv-nbs')
    expect(article?.title).toBe('Hypotéky 2027: nové pravidlá LTV od NBS a čo to znamená pre makléra')
    expect(article?.description).toBe(
      'Od 1. 1. 2027 NBS mení limity LTV pri hypotékach. Mladí na prvé bývanie môžu ísť do 90 %, limit 70 % pri tretej nehnuteľnosti platí až od júla.',
    )
    expect(article?.keyword).toBe('hypotéky 2027')
    expect(article?.author).toBe('Andrej Ondruš')
    expect(article?.date).toBe('2026-11-30')
    expect(article?.body.startsWith('# Hypotéky 2027: nové pravidlá LTV od NBS a čo to znamená pre makléra')).toBe(true)
    expect(article?.body).toContain('https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261029~9a493adf17.en.html')
    expect(article?.body).toContain('https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html')
    expect(article?.body).toContain(
      'https://nbs.sk/komentare/drahsie-hypoteky-zatial-rast-cien-nehnutelnosti-nepribrzdili/',
    )
    expect(article?.body).toContain('https://nbs.sk/aktuality/nbs-upravuje-pravidla-pri-hypotekach/')
    expect(article?.body).toContain(
      'https://nbs.sk/financna-stabilita/otazky-a-odpovede-k-zavedeniu-rozdielnych-limitov-pre-ltv/',
    )
    expect(article?.body).toContain('https://nbs.sk/dokument/13564064-a078-4a9c-9f14-978bcbedd342/stiahnut')
    expect(article?.body).toContain(
      'https://nbs.sk/dokument/24f81e42-8e1a-43fc-a6c7-92c0632f3d20/stiahnut/?force=true',
    )
    expect(article?.body).toContain('https://nbs.sk/legislativa/vestnik-nbs/2026-2/')
    expect(article?.body).toContain('https://nbs.sk/financna-stabilita/nastroje-fs/dsti/')
    expect(article?.body).toContain('https://nbs.sk/financna-stabilita/nastroje-fs/dti/')
    expect(article?.body).toContain('https://www.revolis.ai')
    expect(article?.body).toContain('https://app.revolis.ai/register')
    expect(article?.body).toContain('14-dňovú skúšku zdarma bez karty')
    expect(article?.body).toContain('Limit 70 % pri tretej a ďalšej nehnuteľnosti začína až 1. júla 2027.')
    expect(article?.body).not.toMatch(/pilot/i)
  })
})

describe('renderMarkdown', () => {
  it('renders headings, lists, bold, links and the sources note', () => {
    const article = getPublishedArticle(FIRST_ARTICLE_SLUG)
    const html = renderToStaticMarkup(<>{renderMarkdown(article!.body)}</>)

    expect(html).toContain('<h1>')
    expect(html).toContain('Ceny nehnuteľností 2026: rast spomalil')
    expect(html).toContain('<h2>')
    expect(html).toContain('Ceny bývania: stále hore, ale pomalšie')
    expect(html).toContain('<h3>')
    expect(html).toContain('Byty verzus domy')
    expect(html).toContain('<ul>')
    expect(html).toContain('<strong>3 041 €/m²</strong>')
    expect(html).toContain('href="https://app.revolis.ai/register"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('Vytvoriť účet na app.revolis.ai')
    expect(html).toContain('class="blog-sources"')
    expect(html).toContain('Zdroje: Národná banka Slovenska')
    expect(html).not.toMatch(/pilot/i)
  })
})

describe('blog pages', () => {
  it('lists the published article on /blog', () => {
    const html = renderToStaticMarkup(<BlogIndexPage />)
    expect(html).toContain('Prehľad pre maklérov')
    expect(html).toContain('Ceny nehnuteľností 2026: spomalenie, sadzby a nové LTV')
    expect(html).toContain('Ceny nehnuteľností v 3. štvrťroku 2026: malé byty ťahajú trh')
    expect(html).toContain('Hypotéky 2027: nové pravidlá LTV od NBS a čo to znamená pre makléra')
    expect(html).toContain(`href="${ARTICLE_PATH}"`)
    expect(html).toContain(`href="${Q3_ARTICLE_PATH}"`)
    expect(html).toContain(`href="${HYPOTEKY_PATH}"`)
    expect(html).toContain('19. októbra 2026')
    expect(html).toContain('30. novembra 2026')
    expect(html).toContain('slovenským trhom nehnuteľností')
    expect(html).not.toMatch(/pilot/i)
    const introWords = BLOG_INDEX_INTRO.trim().split(/\s+/).length
    expect(introWords).toBeGreaterThanOrEqual(100)
    expect(introWords).toBeLessThanOrEqual(150)
  })

  it('renders the article page with chrome, metadata helpers and register CTA', async () => {
    const el = await BlogArticlePage({ params: Promise.resolve({ slug: FIRST_ARTICLE_SLUG }) })
    const html = renderToStaticMarkup(
      <BlogChrome>
        {el}
      </BlogChrome>,
    )

    expect(html).toContain('Andrej Ondruš')
    expect(html).toContain('19. októbra 2026')
    expect(html).toContain('href="https://app.revolis.ai/register"')
    expect(html).toContain('14 dní zadarmo, bez platobnej karty')
    expect(html).toContain('Všetky články')
    expect(html).toContain('REVOLIS')
    expect(html).toContain('pozrite si ukážku Revolis')
    expect(html).toContain('href="/demo"')
    expect(html).toContain('"@type":"BlogPosting"')
    expect(html).toContain('"@type":"BreadcrumbList"')
    expect(html).toContain('Domov')
    const posting = blogPostingJsonLd(getArticle(FIRST_ARTICLE_SLUG)!)
    expect(posting.headline).toBe('Ceny nehnuteľností 2026: spomalenie, sadzby a nové LTV')
    expect(posting.datePublished).toBe('2026-10-19')
    expect(posting.dateModified).toBe('2026-10-19')
    expect(posting.author).toEqual({ '@type': 'Person', name: 'Andrej Ondruš' })
    expect(posting.publisher.name).toBe('Revolis.ai')
    expect(posting.inLanguage).toBe('sk')
    expect(html).toContain(jsonLdScript(posting))
    expect(jsonLdContainsForbiddenCommercialSchema(posting)).toBe(false)
    expect(html).not.toMatch(/pilot/i)
    expect(html).not.toMatch(/cenník/i)

    expect(await generateStaticParams()).toEqual([
      { slug: Q3_2026_ARTICLE_SLUG },
      { slug: HYPOTEKY_2027_ARTICLE_SLUG },
      { slug: AI_LISTING_ARTICLE_SLUG },
      { slug: CRM_CHECKLIST_ARTICLE_SLUG },
      { slug: FIRST_ARTICLE_SLUG },
    ])
    const meta = await generateMetadata({ params: Promise.resolve({ slug: FIRST_ARTICLE_SLUG }) })
    expect(meta.alternates).toEqual({ canonical: ARTICLE_PATH })
    expect(meta.description).toContain('NBS:')
  })
})

describe('blog sitemap contract', () => {
  it('exposes /blog and all published article slugs', () => {
    const checklistPath = `/blog/${CRM_CHECKLIST_ARTICLE_SLUG}`
    const listingPath = `/blog/${AI_LISTING_ARTICLE_SLUG}`
    expect(getPublishedBlogPaths()).toEqual([
      '/blog',
      Q3_ARTICLE_PATH,
      HYPOTEKY_PATH,
      listingPath,
      checklistPath,
      ARTICLE_PATH,
    ])
    expect(PUBLIC_SITEMAP_PATHS).toContain('/blog')
    expect(PUBLIC_SITEMAP_PATHS).toContain(ARTICLE_PATH)
    expect(PUBLIC_SITEMAP_PATHS).toContain(Q3_ARTICLE_PATH)
    expect(PUBLIC_SITEMAP_PATHS).toContain(HYPOTEKY_PATH)
    expect(PUBLIC_SITEMAP_PATHS).toContain(listingPath)
    expect(PUBLIC_SITEMAP_PATHS).toContain(checklistPath)
    const urls = sitemap().map((entry) => entry.url)
    expect(urls).toContain('https://www.revolis.ai/blog')
    expect(urls).toContain(`https://www.revolis.ai${ARTICLE_PATH}`)
    expect(urls).toContain(`https://www.revolis.ai${Q3_ARTICLE_PATH}`)
    expect(urls).toContain(`https://www.revolis.ai${HYPOTEKY_PATH}`)
    expect(urls).toContain(`https://www.revolis.ai${listingPath}`)
    expect(urls).toContain(`https://www.revolis.ai${checklistPath}`)
  })

  it('stamps lastmod from the article date and a fixed date for static pages', () => {
    const byUrl = Object.fromEntries(sitemap().map((entry) => [entry.url, entry.lastModified]))
    expect(STATIC_SITEMAP_LASTMOD).toBe('2026-11-16')
    expect(lastModifiedForSitemapPath('/')).toBe('2026-11-16')
    expect(lastModifiedForSitemapPath('/demo')).toBe('2026-11-16')
    expect(lastModifiedForSitemapPath('/balik')).toBe('2026-11-16')
    expect(lastModifiedForSitemapPath('/blog')).toBe('2026-11-30')
    expect(lastModifiedForSitemapPath(Q3_ARTICLE_PATH)).toBe('2026-11-30')
    expect(lastModifiedForSitemapPath(HYPOTEKY_PATH)).toBe('2026-11-30')
    expect(lastModifiedForSitemapPath(`/blog/${AI_LISTING_ARTICLE_SLUG}`)).toBe('2026-11-16')
    expect(lastModifiedForSitemapPath(`/blog/${CRM_CHECKLIST_ARTICLE_SLUG}`)).toBe('2026-11-16')
    expect(lastModifiedForSitemapPath(ARTICLE_PATH)).toBe('2026-10-19')
    expect(byUrl['https://www.revolis.ai/']).toBe('2026-11-16')
    expect(byUrl['https://www.revolis.ai/blog']).toBe('2026-11-30')
    expect(byUrl[`https://www.revolis.ai${Q3_ARTICLE_PATH}`]).toBe('2026-11-30')
    expect(byUrl[`https://www.revolis.ai${HYPOTEKY_PATH}`]).toBe('2026-11-30')
    expect(byUrl[`https://www.revolis.ai/blog/${AI_LISTING_ARTICLE_SLUG}`]).toBe('2026-11-16')
    expect(byUrl[`https://www.revolis.ai/blog/${CRM_CHECKLIST_ARTICLE_SLUG}`]).toBe('2026-11-16')
    expect(byUrl[`https://www.revolis.ai${ARTICLE_PATH}`]).toBe('2026-10-19')
  })

  it('keeps retired slugs and any unpublished catalog article out of the public sitemap', () => {
    for (const slug of ['crm-pre-realitnych-maklerov']) {
      const draftPath = `/blog/${slug}`
      expect(PUBLIC_SITEMAP_PATHS).not.toContain(draftPath)
      expect(getPublishedBlogPaths()).not.toContain(draftPath)
      expect(sitemap().map((entry) => entry.url)).not.toContain(`https://www.revolis.ai${draftPath}`)
      expect(getPublishedArticle(slug)).toBeUndefined()
    }
    for (const article of listAllArticles()) {
      if (article.published === true) continue
      const draftPath = `/blog/${article.slug}`
      expect(PUBLIC_SITEMAP_PATHS).not.toContain(draftPath)
      expect(getPublishedBlogPaths()).not.toContain(draftPath)
      expect(sitemap().map((entry) => entry.url)).not.toContain(`https://www.revolis.ai${draftPath}`)
      expect(getPublishedArticle(article.slug)).toBeUndefined()
    }
    expect(getArticle(CRM_CHECKLIST_ARTICLE_SLUG)?.published).toBe(true)
    expect(getArticle(AI_LISTING_ARTICLE_SLUG)?.published).toBe(true)
    expect(getArticle(HYPOTEKY_2027_ARTICLE_SLUG)?.published).toBe(true)
  })
})

describe('removed older CRM draft', () => {
  it('no longer stores crm-pre-realitnych-maklerov in the catalog', () => {
    expect(getArticle('crm-pre-realitnych-maklerov')).toBeUndefined()
    expect(getPublishedArticle('crm-pre-realitnych-maklerov')).toBeUndefined()
  })
})

function expectCatalogArticle(opts: {
  slug: string
  title: string
  keyword: string
  h2: string[]
}) {
  const article = getArticle(opts.slug)
  expect(article).toBeDefined()
  expect(getPublishedArticle(opts.slug)?.slug).toBe(opts.slug)
  expect(article?.published).toBe(true)
  expect(article?.title).toBe(opts.title)
  expect(article?.keyword).toBe(opts.keyword)
  expect(article?.author).toBe('Andrej Ondruš')
  expect(article?.date).toBe('2026-11-16')
  expect(article?.description.length).toBeGreaterThan(80)
  expect(article?.description.length).toBeLessThanOrEqual(155)
  for (const heading of opts.h2) {
    expect(article?.body).toContain(heading)
  }
  expect(article?.body).toContain('## Čo to znamená pre makléra')
  expect(article?.body).toContain('14 dní zadarmo, bez platobnej karty')
  expect(article?.body).toContain('https://app.revolis.ai/register')
  expect(article?.body).not.toMatch(/pilot/i)
  expect(article?.body).not.toMatch(/cenník/i)
  expect(article?.body).not.toMatch(/\b(25|60|79|149)\s*€/)
  const words = article!.body.trim().split(/\s+/).length
  expect(words).toBeGreaterThanOrEqual(700)
  expect(words).toBeLessThanOrEqual(1200)
}

describe('CRM checklist article', () => {
  it('stores published selection-checklist metadata with merged portal and import claims', () => {
    expectCatalogArticle({
      slug: CRM_CHECKLIST_ARTICLE_SLUG,
      title: 'Ako vybrať CRM pre realitných maklérov: 10 otázok pred rozhodnutím',
      keyword: 'ako vybrať CRM pre realitných maklérov',
      h2: [
        '## Prečo desať otázok namiesto porovnávacej tabuľky',
        '## 1. Kam dnes padne dopyt, keď maklér nie je pri počítači?',
        '## 10. Nájdete človeka, keď klient zavolá?',
      ],
    })
    const body = getArticle(CRM_CHECKLIST_ARTICLE_SLUG)!.body
    expect(body).toContain('Nehnuteľnosti.sk')
    expect(body).toContain('TopReality')
    expect(body).toContain('Reality.sk')
    expect(body).toContain('Bazoš')
    expect(body).toContain('Byty.sk')
    expect(body).toContain('Excel, Google Sheets')
    expect(body).toContain('RealSoft')
    expect(body).toContain('dve knihy naraz')
    expect(body).toContain('tri oddelené záznamy')
    expect(body).not.toMatch(/100 % peňazí/i)
    expect(body).not.toMatch(/refund/i)
    expect(body).not.toMatch(/uvítacie/i)
    expect(body).toContain('skúšobnej doby')
    expect(body).toContain('skúšobná verzia prejde do režimu len na čítanie')
    expect(getArticle(CRM_CHECKLIST_ARTICLE_SLUG)?.keyword).toBe(
      'ako vybrať CRM pre realitných maklérov',
    )
  })
})

describe('AI listing article', () => {
  it('stores published listing-copy metadata, H2 and content rules', () => {
    expectCatalogArticle({
      slug: AI_LISTING_ARTICLE_SLUG,
      title: 'AI inzerát nehnuteľnosti: ako ho pripraviť rýchlo a bez chýb',
      keyword: 'AI inzerát nehnuteľnosti',
      h2: [
        '## Čo je AI inzerát nehnuteľnosti',
        '## Najprv parametre, potom text',
        '## Čo model nesmie vymyslieť',
      ],
    })
  })
})

describe('internal blog links on demo and balik', () => {
  it('points /demo at the blog with the market-overview anchor', () => {
    const html = renderToStaticMarkup(<DemoPage />)
    expect(html).toContain('href="/blog"')
    expect(html).toContain('prehľad trhu pre maklérov')
  })

  it('points /balik at the blog with the extra-tips anchor', () => {
    const html = renderToStaticMarkup(<BalikPage />)
    expect(html).toContain('href="/blog"')
    expect(html).toContain('ďalšie tipy pre maklérov')
  })
})

describe('blog JSON-LD', () => {
  it('adds CollectionPage on /blog and BreadcrumbList on the article without offers', () => {
    const indexHtml = renderToStaticMarkup(<BlogIndexPage />)
    const collection = JSON.parse(
      indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1].replace(/&quot;/g, '"'),
    )
    expect(collection).toEqual(blogCollectionJsonLd())
    expect(collection['@type']).toBe('CollectionPage')
    expect(jsonLdContainsForbiddenCommercialSchema(collection)).toBe(false)

    const breadcrumb = articleBreadcrumbJsonLd(getArticle(FIRST_ARTICLE_SLUG)!)
    expect(breadcrumb['@type']).toBe('BreadcrumbList')
    expect(breadcrumb.itemListElement.map((item: { name: string }) => item.name)).toEqual([
      'Domov',
      'Blog',
      'Ceny nehnuteľností 2026: spomalenie, sadzby a nové LTV',
    ])
    expect(jsonLdContainsForbiddenCommercialSchema(breadcrumb)).toBe(false)
  })
})
