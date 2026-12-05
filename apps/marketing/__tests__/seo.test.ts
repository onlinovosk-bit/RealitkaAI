import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import robots, { EXPLICIT_ROBOTS_AGENTS, marketingSitemapUrl } from '../app/robots'
import sitemap from '../app/sitemap'
import {
  AI_LISTING_ARTICLE_SLUG,
  CRM_CHECKLIST_ARTICLE_SLUG,
  HYPOTEKY_2027_ARTICLE_SLUG,
  Q3_2026_ARTICLE_SLUG,
  blogArticlePath,
  listAllArticles,
  listPublishedArticles,
  selectPublishedArticles,
  type BlogArticle,
} from '../lib/blog'
import {
  homepageJsonLd,
  HOMEPAGE_DESCRIPTION,
  jsonLdContainsForbiddenCommercialSchema,
} from '../lib/json-ld'
import {
  MARKETING_SITE_ORIGIN,
  PUBLIC_SITEMAP_PATHS,
  ROBOTS_DISALLOW,
  marketingUrl,
} from '../lib/site'

describe('marketing site origin', () => {
  it('is the www host, never the apex', () => {
    expect(MARKETING_SITE_ORIGIN).toBe('https://www.revolis.ai')
    expect(marketingUrl('/')).toBe('https://www.revolis.ai/')
    expect(marketingUrl('/demo')).toBe('https://www.revolis.ai/demo')
    expect(marketingUrl('balik')).toBe('https://www.revolis.ai/balik')
  })
})

describe('robots()', () => {
  it('allows marketing pages, disallows app/api/private routes, and points at the www sitemap', () => {
    const doc = robots()
    const rules = Array.isArray(doc.rules) ? doc.rules : [doc.rules]
    const wildcard = rules.find((rule) => rule.userAgent === '*')
    const named = rules.find((rule) => Array.isArray(rule.userAgent))

    expect(EXPLICIT_ROBOTS_AGENTS).toEqual([
      'GPTBot',
      'OAI-SearchBot',
      'ChatGPT-User',
      'ClaudeBot',
      'PerplexityBot',
      'Google-Extended',
      'Bingbot',
      'Googlebot',
    ])
    expect(wildcard?.userAgent).toBe('*')
    expect(wildcard?.allow).toBe('/')
    expect(wildcard?.disallow).toEqual(['/api/', '/app/', '/private/', '/zakulisie/'])
    expect(ROBOTS_DISALLOW).toEqual(wildcard?.disallow)
    expect(named?.userAgent).toEqual([...EXPLICIT_ROBOTS_AGENTS])
    expect(named?.allow).toBe('/')
    expect(named?.disallow).toEqual([...ROBOTS_DISALLOW])
    expect(doc.sitemap).toBe('https://www.revolis.ai/sitemap.xml')
    expect(doc.sitemap).toBe(marketingSitemapUrl())
    expect(doc.host).toBe(MARKETING_SITE_ORIGIN)
  })
})

describe('sitemap()', () => {
  it('lists only existing public www marketing URLs', () => {
    const entries = sitemap()
    const urls = entries.map((entry) => entry.url)

    expect(PUBLIC_SITEMAP_PATHS).toEqual([
      '/',
      '/demo',
      '/balik',
      '/blog',
      `/blog/${Q3_2026_ARTICLE_SLUG}`,
      `/blog/${HYPOTEKY_2027_ARTICLE_SLUG}`,
      `/blog/${AI_LISTING_ARTICLE_SLUG}`,
      `/blog/${CRM_CHECKLIST_ARTICLE_SLUG}`,
      '/blog/ceny-nehnutelnosti-2026-sadzby-nove-ltv',
    ])
    expect(urls).toEqual([
      'https://www.revolis.ai/',
      'https://www.revolis.ai/demo',
      'https://www.revolis.ai/balik',
      'https://www.revolis.ai/blog',
      'https://www.revolis.ai/blog/ceny-nehnutelnosti-3-stvrtrok-2026-male-byty',
      'https://www.revolis.ai/blog/hypoteky-2027-nove-pravidla-ltv-nbs',
      'https://www.revolis.ai/blog/ai-inzerat-nehnutelnosti',
      'https://www.revolis.ai/blog/crm-pre-realitnych-maklerov-ako-vybrat',
      'https://www.revolis.ai/blog/ceny-nehnutelnosti-2026-sadzby-nove-ltv',
    ])
    expect(entries.map((entry) => entry.lastModified)).toEqual([
      '2026-11-16',
      '2026-11-16',
      '2026-11-16',
      '2026-11-30',
      '2026-11-30',
      '2026-11-30',
      '2026-11-16',
      '2026-11-16',
      '2026-10-19',
    ])
    expect(urls.every((url) => url.startsWith('https://www.revolis.ai'))).toBe(true)
    expect(urls.some((url) => url.includes('revolis.ai/') && !url.includes('www.'))).toBe(false)
    expect(urls.some((url) => url.includes('/zakulisie') || url.includes('/api/') || url.includes('app.revolis.ai'))).toBe(
      false,
    )
    expect(PUBLIC_SITEMAP_PATHS).not.toContain('/blog/crm-pre-realitnych-maklerov')
    expect(PUBLIC_SITEMAP_PATHS).toContain(`/blog/${HYPOTEKY_2027_ARTICLE_SLUG}`)

    const published = listPublishedArticles()
    expect(published.length).toBeGreaterThan(0)
    expect(published.every((article) => article.published)).toBe(true)
    for (const article of published) {
      const path = blogArticlePath(article.slug)
      expect(PUBLIC_SITEMAP_PATHS).toContain(path)
      expect(entries.find((entry) => entry.url === marketingUrl(path))?.lastModified).toBe(article.date)
    }
    const articleEntries = entries.filter((entry) => /\/blog\/[^/]+$/.test(entry.url))
    expect(articleEntries).toHaveLength(published.length)
    for (const article of listAllArticles()) {
      if (article.published === true) continue
      const path = blogArticlePath(article.slug)
      expect(PUBLIC_SITEMAP_PATHS).not.toContain(path)
      expect(urls).not.toContain(marketingUrl(path))
    }
  })

  it('keeps an unpublished fixture out of sitemap paths and keeps its published sibling', () => {
    const publishedFixture: BlogArticle = {
      slug: 'fixture-publikovany-clanok',
      title: 'Publikovaný fixture',
      description: 'Popis',
      keyword: 'fixture',
      author: 'Autor',
      date: '2026-02-02',
      published: true,
      body: 'Text',
    }
    const draftFixture: BlogArticle = {
      slug: 'fixture-nepublikovany-clanok',
      title: 'Nepublikovaný fixture',
      description: 'Popis',
      keyword: 'fixture',
      author: 'Autor',
      date: '2026-02-01',
      published: false,
      body: 'Text',
    }
    const selected = selectPublishedArticles([draftFixture, publishedFixture])
    expect(selected.map((article) => article.slug)).toEqual([publishedFixture.slug])
    expect(selected[0]?.date).toBe(publishedFixture.date)
    expect(blogArticlePath(draftFixture.slug)).toBe('/blog/fixture-nepublikovany-clanok')
    expect(selected.map((article) => blogArticlePath(article.slug))).not.toContain(
      blogArticlePath(draftFixture.slug),
    )
  })
})

describe('homepage metadata', () => {
  it('keeps the App Router layout title and description in Slovak without the expired deadline', () => {
    const layout = readFileSync(resolve(__dirname, '../app/layout.tsx'), 'utf-8')
    expect(layout).toContain(
      "title: 'Revolis.ai – AI CRM pre realitných maklérov | Inzerát hotový za minúty'",
    )
    expect(layout).toContain('HOMEPAGE_DESCRIPTION')
    expect(HOMEPAGE_DESCRIPTION).toBe(
      'AI CRM pre realitných maklérov na Slovensku: inzerát hotový za minúty, dopyty v CRM a denné priority. Vyskúšajte 14 dní zadarmo bez karty.',
    )
    expect(layout).not.toMatch(/23\. ?10/)
  })
})

describe('homepage JSON-LD', () => {
  it('embeds Organization and WebSite on the live homepage HTML without offers or ratings', () => {
    const html = readFileSync(resolve(__dirname, '../public/index.html'), 'utf-8')
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
    expect(match).toBeTruthy()
    const parsed = JSON.parse(match![1])
    expect(parsed).toEqual(homepageJsonLd())
    const types = parsed['@graph'].map((node: { '@type': string }) => node['@type'])
    expect(types).toEqual(['Organization', 'WebSite'])
    expect(jsonLdContainsForbiddenCommercialSchema(parsed)).toBe(false)
    expect(html).toContain('href="/blog">Blog pre maklérov</a>')

    const layout = readFileSync(resolve(__dirname, '../app/layout.tsx'), 'utf-8')
    expect(layout).toContain('homepageJsonLd()')
    expect(layout).toContain('application/ld+json')
  })
})
