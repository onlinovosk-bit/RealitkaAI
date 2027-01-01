import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { blogArticlePath, listAllArticles, type BlogArticle } from '../lib/blog'
import { checkBlogSeo, checkExistingBlog, formatSeoReport, sitemapPathsFromUrls, type SeoCheckInput } from '../lib/blog-seo-check'
import { articleBreadcrumbJsonLd, blogPostingJsonLd } from '../lib/json-ld'

const FILLER = 'syntetický text '.repeat(360)
const BODY = [
  '# Testovací článok',
  '',
  'Úvod podľa NBS.',
  '',
  '## Čo to znamená pre makléra',
  '',
  FILLER,
  '',
  '[Ukážka](/demo)',
  '',
  '## Zdroje',
  '',
  '- Národná banka Slovenska: syntetický zdroj.',
].join('\n')

function fixture(overrides: Partial<BlogArticle> = {}): BlogArticle {
  return {
    slug: 'testovaci-clanok',
    title: 'Testovací článok',
    description: 'Syntetický popis testovacieho článku, ktorý má dosť znakov na to, aby prešiel kontrolou dĺžky.',
    keyword: 'testovací článok',
    author: 'Testovací Autor',
    date: '2026-01-15',
    published: true,
    body: BODY,
    ...overrides,
  }
}

function sibling(overrides: Partial<BlogArticle> = {}): BlogArticle {
  return fixture({
    slug: 'druhy-clanok',
    title: 'Druhý článok',
    description: 'Iný syntetický popis druhého článku, ktorý má tiež dosť znakov na to, aby prešiel kontrolou.',
    keyword: 'druhý článok',
    ...overrides,
  })
}

function run(articles: BlogArticle[], extra: Partial<SeoCheckInput> = {}) {
  const sitemapPaths = ['/', '/demo', '/blog', ...articles.filter((a) => a.published === true).map((a) => blogArticlePath(a.slug))]
  return checkBlogSeo({ articles, sitemapPaths, ...extra })
}

const rules = (report: ReturnType<typeof run>) => report.findings.map((f) => `${f.severity}:${f.rule}`)
const withBody = (from: string, to: string) => run([fixture({ body: BODY.replace(from, to) })])

describe('checkBlogSeo', () => {
  it('passes a clean synthetic article with no findings', () => {
    expect(run([fixture()])).toEqual({ status: 'PASS', checked: 1, errors: 0, warnings: 0, findings: [] })
  })

  it('is deterministic and does not mutate its input', () => {
    const article = Object.freeze(fixture({ title: '' }))
    expect(run([article])).toEqual(run([article]))
    expect(article.title).toBe('')
  })

  it('fails closed on an empty catalog', () => {
    const report = run([])
    expect(report.status).toBe('FAIL')
    expect(rules(report)).toContain('error:catalog-empty')
  })

  it.each(['slug', 'title', 'description', 'keyword', 'author', 'date', 'body'] as const)(
    'fails when %s is missing',
    (field) => {
      const report = run([fixture({ [field]: '  ' })])
      expect(report.status).toBe('FAIL')
      expect(rules(report)).toContain('error:field-missing')
    },
  )

  it.each<[string, Partial<BlogArticle>]>([
    ['slug-format', { slug: 'Zlý_Slug' }],
    ['date-format', { date: '2026-02-30' }],
    ['date-format', { date: '15. 1. 2026' }],
    ['published-type', { published: 'true' as unknown as boolean }],
    ['wording-forbidden', { title: 'Testovací článok o pilote' }],
    ['jsonld-unsafe', { author: '</script>' }],
  ])('fails on %s', (rule, overrides) => {
    const report = run([sibling(), fixture(overrides)])
    expect(report.status).toBe('FAIL')
    expect(rules(report)).toContain(`error:${rule}`)
  })

  it.each([
    ['h1-count', '# Testovací článok', 'Testovací článok'],
    ['h1-count', '# Testovací článok', '# Testovací článok\n# Druhý'],
    ['broker-section-missing', '## Čo to znamená pre makléra', '## Niečo iné'],
    ['sources-missing', '## Zdroje', '## Odkazy'],
    ['sources-missing', 'Úvod podľa NBS.', 'Úvod podľa ECB.'],
    ['link-broken', '(/demo)', '(/blog/neexistuje)'],
    ['link-broken', '(/demo)', '(https://www.revolis.ai/neexistuje)'],
    ['link-broken', '[Ukážka](/demo)', '[Ukážka](/demo) a [iná\nstránka](/blog/neexistuje)'],
    ['link-broken', '(/demo)', '(https://www.revolis.ai./neexistuje)'],
    ['sources-missing', 'Úvod podľa NBS.', 'Úvod podľa Národnej banky Slovenska.'.normalize('NFD') + '\n\n## Iné\n\nECB'],
    ['sources-missing', '- Národná banka Slovenska: syntetický zdroj.', '- Iný zdroj.\n\n## Dodatok\n\nNBS'],
    ['link-invalid', '(/demo)', '(javascript:alert)'],
    ['link-broken', '[Ukážka](/demo)', '[Ukážka](/demo) a [iná\nstránka](/blog/neexistuje)'],
    ['link-broken', '(/demo)', '(https://www.revolis.ai./neexistuje)'],
    ['sources-missing', 'Úvod podľa NBS.', 'Úvod podľa Národnej banky Slovenska.'.normalize('NFD') + '\n\n## Iné\n\nECB'],
    ['sources-missing', '- Národná banka Slovenska: syntetický zdroj.', '- Iný zdroj.\n\n## Dodatok\n\nNBS'],
    ['link-invalid', '(/demo)', '(//example.com)'],
    ['link-insecure', '(/demo)', '(http://example.com)'],
    ['link-apex', '(/demo)', '(https://revolis.ai/demo)'],
    ['link-own-missing', '(/demo)', '(https://example.com)'],
    ['link-own-missing', '[Ukážka](/demo)', '**[Ukážka](/demo)**'],
  ])('fails on %s', (rule, from, to) => {
    const report = withBody(from, to)
    expect(report.status).toBe('FAIL')
    expect(rules(report)).toContain(`error:${rule}`)
  })

  it('accepts wrapped links and mailto, and warns on anchors', () => {
    expect(withBody('[Ukážka](/demo)', '[Naša\nukážka](/demo) [mail](mailto:test@example.com)').findings).toEqual([])
    expect(rules(withBody('(/demo)', '(/demo) [hore](#top)'))).toEqual(['warning:link-anchor'])
  })

  it('treats zero-width text as missing', () => {
    expect(rules(run([fixture({ author: '\u200B\u00AD' })]))).toContain('error:field-missing')
  })

  it('fails when the body has no H2', () => {
    expect(rules(run([fixture({ body: BODY.replace(/^## /gm, '') })]))).toContain('error:h2-missing')
  })

  it('accepts an inline sources paragraph', () => {
    const body = BODY.replace('## Zdroje\n\n- Národná banka Slovenska: syntetický zdroj.', '*Zdroje: NBS.*')
    expect(run([fixture({ body })]).findings).toEqual([])
  })

  it.each<[string, Partial<BlogArticle>]>([
    ['title-length', { title: `Testovací článok ${'x'.repeat(70)}` }],
    ['description-length', { description: 'Krátky popis.' }],
    ['description-length', { description: 'x'.repeat(156) }],
    ['keyword-absent', { keyword: 'úplne iné' }],
    ['body-short', { body: BODY.replace(FILLER, 'krátko') }],
    ['link-internal-missing', { body: BODY.replace('(/demo)', '(https://app.revolis.ai/register)') }],
    ['link-self', { body: `${BODY}\n\n[Sem](/blog/testovaci-clanok)` }],
  ])('only warns on %s', (rule, overrides) => {
    const report = run([fixture(overrides)])
    expect(report.status).toBe('PASS')
    expect(rules(report)).toEqual([`warning:${rule}`])
  })

  it.each(['slug', 'title', 'description', 'keyword'] as const)('fails on duplicate %s', (field) => {
    const report = run([fixture(), sibling({ [field]: fixture()[field] })])
    expect(rules(report)).toContain(`error:duplicate-${field}`)
  })

  it('keeps drafts out of the sitemap and softens their content errors', () => {
    const draft = sibling({ published: false, body: 'rozpracované' })
    const report = run([fixture(), draft])
    expect(report.status).toBe('PASS')
    expect(rules(report)).toContain('warning:h1-count')

    const leaked = run([fixture(), draft], { sitemapPaths: ['/demo', '/blog', '/blog/testovaci-clanok', '/blog/druhy-clanok'] })
    expect(rules(leaked)).toContain('error:sitemap-unpublished')
    expect(rules(run([fixture(), sibling({ published: false, slug: 'Zle' })]))).toContain('error:slug-format')
    expect(rules(run([fixture({ body: BODY.replace('(/demo)', '(/blog/druhy-clanok)') }), draft]))).toContain('error:link-broken')
  })

  it('fails on a missing or duplicated sitemap entry', () => {
    expect(rules(run([fixture()], { sitemapPaths: ['/demo', '/blog'] }))).toContain('error:sitemap-missing')
    expect(rules(run([fixture()], { sitemapPaths: ['/demo', '/blog/testovaci-clanok'] }))).toContain('error:sitemap-missing')
    expect(rules(run([fixture()], { sitemapPaths: ['/demo', '/blog', '/blog', '/blog/testovaci-clanok'] }))).toContain(
      'error:sitemap-duplicate',
    )
  })

  it('fails on broken JSON-LD', () => {
    const check = (posting: object, breadcrumb?: object) =>
      rules(
        run([fixture()], {
          jsonLd: (a) => ({
            posting: { ...blogPostingJsonLd(a), ...posting },
            breadcrumb: { ...articleBreadcrumbJsonLd(a), ...breadcrumb },
          }),
        }),
      )
    for (const field of ['@type', 'headline', 'description', 'datePublished', 'keywords', 'mainEntityOfPage', 'author']) {
      expect(check({ [field]: 'iné' })).toEqual(['error:jsonld-mismatch'])
    }
    const shifted = articleBreadcrumbJsonLd(fixture()).itemListElement.map((item) => ({ ...item, position: 9 }))
    expect(check({}, { itemListElement: shifted })).toEqual(['error:jsonld-breadcrumb'])
    expect(check({ offers: {} })).toEqual(['error:jsonld-commercial'])
    expect(check({}, { itemListElement: [] })).toEqual(['error:jsonld-breadcrumb'])
  })

  it('formats a readable report', () => {
    const output = formatSeoReport(run([fixture({ date: 'x' })]))
    expect(output).toContain('FAIL')
    expect(output).toContain('CHYBA [date-format] testovaci-clanok')
  })

  it('has no network, model or write access', () => {
    for (const file of ['../lib/blog-seo-check.ts', '../scripts/blog-seo-check.ts']) {
      const source = readFileSync(resolve(__dirname, file), 'utf-8')
      expect(source).not.toMatch(
        /fetch|globalThis|WebSocket|XMLHttpRequest|eval\(|Function\(|node:|model-gateway|require\(|import\s*\(|process\.(?!argv|exit)/,
      )
      for (const [, spec] of source.matchAll(/(?:from|import)\s*['"]([^'"]+)['"]/g)) {
        expect(spec).toMatch(/^(\.\.\/app\/sitemap|\.\.?\/(lib\/)?(blog|json-ld|site|blog-seo-check))$/)
      }
    }
  })
})

describe('checkExistingBlog', () => {
  it('reads paths from sitemap URLs and rejects a foreign origin', () => {
    expect(sitemapPathsFromUrls(['https://www.revolis.ai/', 'https://www.revolis.ai/blog', 'https://example.com/blog'])).toEqual([
      '/',
      '/blog',
      'https://example.com/blog',
    ])
  })

  it('reports no errors for the current catalog', () => {
    const report = checkExistingBlog()
    expect(report.checked).toBe(listAllArticles().length)
    expect(report.status).toBe('PASS')
    expect(report.findings.filter((f) => f.severity === 'error')).toEqual([])
  })
})
