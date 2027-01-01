import sitemap from '../app/sitemap'
import { BLOG_INDEX_PATH, blogArticlePath, listAllArticles, type BlogArticle } from './blog'
import {
  articleBreadcrumbJsonLd,
  blogPostingJsonLd,
  jsonLdContainsForbiddenCommercialSchema,
} from './json-ld'
import { MARKETING_SITE_ORIGIN, marketingUrl } from './site'

/**
 * Deterministická SEO kontrola katalógu blogu (lib/blog.ts).
 * Iba číta: nevolá model ani sieť, nič nezapisuje a nič nepublikuje.
 * Výsledok PASS znamená len splnené pravidlá nižšie; nie je to skóre ani odhad poradia.
 * Hranice: zdroje sa vyžadujú len pri zmienke NBS alebo ECB, cesty na app.revolis.ai
 * a externé odkazy sa neoverujú a JSON-LD sa kontroluje na generátoroch, nie v HTML.
 * Rozsah zdroja: docs/architecture/master-data-sourcing-map.md, ZHLUK 9.
 */

export type SeoSeverity = 'error' | 'warning'

export type SeoFinding = {
  severity: SeoSeverity
  rule: string
  /** Slug článku, alebo `/blog` pri náleze za celý katalóg. */
  target: string
  message: string
}

export type SeoCheckReport = {
  status: 'PASS' | 'FAIL'
  checked: number
  errors: number
  warnings: number
  findings: SeoFinding[]
}

export type SeoCheckInput = {
  articles: readonly BlogArticle[]
  sitemapPaths: readonly string[]
  /** Len na testy; predvolene skutočné generátory z lib/json-ld.ts. */
  jsonLd?: (article: BlogArticle) => { posting: unknown; breadcrumb: unknown }
}

export const SEO_LIMITS = {
  titleMax: 70,
  descriptionMin: 81,
  descriptionMax: 155,
  wordsMin: 700,
} as const

export const BROKER_SECTION = 'Čo to znamená pre makléra'

const APP_HOST = 'app.revolis.ai'
const SITE_HOST = new URL(MARKETING_SITE_ORIGIN).host
const APEX_HOST = SITE_HOST.replace(/^www\./, '')

const REQUIRED_TEXT_FIELDS = ['slug', 'title', 'description', 'keyword', 'author', 'date', 'body'] as const

/** Rovnaká syntax odkazov ako lib/markdown.tsx; odkaz vnútri **tučného** sa nevykreslí. */
const INLINE_PATTERN = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\*[^*]+\*)/g
const LINK_PATTERN = /^\[([^\]]+)\]\(([^)]+)\)$/

const INSTITUTIONS: readonly { name: string; pattern: RegExp }[] = [
  { name: 'NBS', pattern: /\bNBS\b|Národn\S* bank\S* Slovenska|nbs\.sk/i },
  { name: 'ECB', pattern: /\bECB\b|Európsk\S* centráln\S* bank|ecb\.europa\.eu/i },
]

function text(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFC') : ''
}

function isBlank(value: unknown): boolean {
  return !text(value).replace(/[\u00AD\u180E\u200B-\u200F\u2060-\u2064\u2800\uFEFF]/g, '').trim()
}

function normalize(value: string): string {
  return value.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ')
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function isBlockStart(line: string): boolean {
  return /^#{1,3} /.test(line) || line.startsWith('- ') || line.trim() === '---'
}

/** Bloky tak, ako ich skladá renderMarkdown: riadky odseku sa spájajú medzerou. */
function inlineBlocks(body: string): string[] {
  const lines = body.split('\n')
  const blocks: string[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i++]
    if (line.trim() === '' || line.trim() === '---') continue
    if (isBlockStart(line)) {
      blocks.push(line.replace(/^(#{1,3}|-) /, ''))
      continue
    }
    const para = [line]
    while (i < lines.length && lines[i].trim() !== '' && !isBlockStart(lines[i])) para.push(lines[i++])
    blocks.push(para.join(' '))
  }
  return blocks
}

function extractLinks(body: string): string[] {
  const links: string[] = []
  for (const block of inlineBlocks(body)) {
    const pattern = new RegExp(INLINE_PATTERN.source, 'g')
    let match: RegExpExecArray | null
    while ((match = pattern.exec(block))) {
      const link = match[0].match(LINK_PATTERN)
      if (link) links.push(link[2])
    }
  }
  return links
}

function parseUrl(href: string): URL | null {
  try {
    return new URL(href)
  } catch {
    return null
  }
}

function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname
}

function splitSources(lines: readonly string[]): { content: string; sources: string } {
  const content: string[] = []
  const sources: string[] = []
  let inSources = false
  for (const line of lines) {
    if (/^## Zdroje\s*$/.test(line)) {
      inSources = true
      continue
    }
    if (inSources && /^#{1,2} /.test(line)) inSources = false
    if (inSources) sources.push(line)
    else if (/^\*Zdroje:/.test(line)) sources.push(line)
    else content.push(line)
  }
  return { content: content.join('\n'), sources: sources.join('\n').trim() }
}

type Add = (severity: SeoSeverity, rule: string, message: string) => void

function checkLinks(article: BlogArticle, body: string, knownPaths: ReadonlySet<string>, add: Add) {
  const ownPath = blogArticlePath(text(article.slug))
  let ownLinks = 0
  let siteLinks = 0

  const checkSitePath = (pathname: string, href: string) => {
    const path = normalizePath(pathname)
    if (!knownPaths.has(path)) {
      add('error', 'link-broken', `Odkaz ${href} nevedie na verejnú stránku webu.`)
      return
    }
    if (path === ownPath) {
      add('warning', 'link-self', `Odkaz ${href} vedie na ten istý článok.`)
      return
    }
    ownLinks += 1
    siteLinks += 1
  }

  for (const href of extractLinks(body)) {
    if (/^mailto:[^\s]+$/i.test(href)) continue
    if (href.startsWith('#')) {
      add('warning', 'link-anchor', `Kotva ${href} nemusí mať cieľ, nadpisy článku nemajú id.`)
      continue
    }
    if (href.startsWith('/') && !href.startsWith('//') && !href.includes('\\')) {
      checkSitePath(href.split(/[?#]/)[0], href)
      continue
    }
    const url = /^https?:\/\//i.test(href) ? parseUrl(href) : null
    if (!url) {
      add('error', 'link-invalid', `Odkaz ${href} musí začínať / alebo https://.`)
      continue
    }
    if (url.protocol !== 'https:') {
      add('error', 'link-insecure', `Odkaz ${href} nepoužíva https.`)
      continue
    }
    const host = url.host.replace(/\.$/, '')
    if (host === APEX_HOST) {
      add('error', 'link-apex', `Odkaz ${href} má použiť ${SITE_HOST}.`)
    } else if (host === SITE_HOST) {
      checkSitePath(url.pathname, href)
    } else if (host === APP_HOST) {
      ownLinks += 1
    }
  }

  if (ownLinks === 0) add('error', 'link-own-missing', 'Chýba odkaz na web alebo aplikáciu Revolis.')
  else if (siteLinks === 0) add('warning', 'link-internal-missing', 'Chýba interný odkaz na inú stránku webu.')
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function defaultJsonLd(article: BlogArticle) {
  return { posting: blogPostingJsonLd(article), breadcrumb: articleBreadcrumbJsonLd(article) }
}

function checkJsonLd(article: BlogArticle, build: NonNullable<SeoCheckInput['jsonLd']>, add: Add) {
  const { posting, breadcrumb } = build(article)
  const url = marketingUrl(blogArticlePath(article.slug))
  const node = asRecord(posting)
  const expected: [string, unknown, unknown][] = [
    ['@type', node['@type'], 'BlogPosting'],
    ['headline', node.headline, article.title],
    ['description', node.description, article.description],
    ['datePublished', node.datePublished, article.date],
    ['keywords', node.keywords, article.keyword],
    ['mainEntityOfPage', node.mainEntityOfPage, url],
    ['author.name', asRecord(node.author).name, article.author],
  ]
  for (const [field, actual, wanted] of expected) {
    if (actual !== wanted) add('error', 'jsonld-mismatch', `JSON-LD pole ${field} nesedí s článkom.`)
  }

  const crumbs = asRecord(breadcrumb)
  const items = Array.isArray(crumbs.itemListElement) ? crumbs.itemListElement.map(asRecord) : []
  const trail = items.map((item) => item.item).join(' ')
  const wantedTrail = [marketingUrl('/'), marketingUrl(BLOG_INDEX_PATH), url].join(' ')
  if (
    crumbs['@type'] !== 'BreadcrumbList' ||
    trail !== wantedTrail ||
    items.some((item, index) => item.position !== index + 1)
  ) {
    add('error', 'jsonld-breadcrumb', 'JSON-LD BreadcrumbList nevedie cez Domov a Blog na článok.')
  }

  if (jsonLdContainsForbiddenCommercialSchema([posting, breadcrumb])) {
    add('error', 'jsonld-commercial', 'JSON-LD obsahuje zakázanú obchodnú schému.')
  }
  if (/<\/script/i.test(JSON.stringify([posting, breadcrumb]) ?? '')) {
    add('error', 'jsonld-unsafe', 'JSON-LD obsahuje ukončenie značky script.')
  }
}

function checkArticle(
  article: BlogArticle,
  knownPaths: ReadonlySet<string>,
  build: NonNullable<SeoCheckInput['jsonLd']>,
  add: Add,
) {
  for (const field of REQUIRED_TEXT_FIELDS) {
    if (isBlank(article[field])) add('error', 'field-missing', `Chýba pole ${field}.`)
  }

  const slug = text(article.slug)
  const title = text(article.title).trim()
  const description = text(article.description).trim()
  const keyword = text(article.keyword).trim()
  const date = text(article.date)
  const body = text(article.body).replace(/\r\n/g, '\n')

  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    add('error', 'slug-format', 'Slug smie obsahovať len a-z, 0-9 a jednotlivé pomlčky.')
  }
  if (date && !isIsoDate(date)) add('error', 'date-format', 'Dátum musí byť platný deň v tvare RRRR-MM-DD.')

  if (title.length > SEO_LIMITS.titleMax) {
    add('warning', 'title-length', `Titulok má ${title.length} znakov, odporúčané je najviac ${SEO_LIMITS.titleMax}.`)
  }
  if (description && (description.length < SEO_LIMITS.descriptionMin || description.length > SEO_LIMITS.descriptionMax)) {
    add(
      'warning',
      'description-length',
      `Popis má ${description.length} znakov, odporúčané je ${SEO_LIMITS.descriptionMin} až ${SEO_LIMITS.descriptionMax}.`,
    )
  }
  if (/pilot/i.test([slug, title, description, keyword, body].join('\n'))) {
    add('error', 'wording-forbidden', 'Text obsahuje slovo, ktoré blog nepoužíva.')
  }

  if (body.trim()) {
    const lines = body.split('\n')
    const h1 = lines.filter((line) => line.startsWith('# '))
    const h2 = lines.filter((line) => line.startsWith('## ')).map((line) => line.slice(3).trim())
    if (h1.length !== 1 || !h1[0].slice(2).trim()) {
      add('error', 'h1-count', `Text musí mať práve jeden nadpis H1, má ${h1.length}.`)
    }
    if (h2.length === 0) add('error', 'h2-missing', 'Text nemá žiadny nadpis H2.')
    if (!h2.includes(BROKER_SECTION)) add('error', 'broker-section-missing', `Chýba sekcia „${BROKER_SECTION}“.`)

    const words = body.trim().split(/\s+/).length
    if (words < SEO_LIMITS.wordsMin) {
      add('warning', 'body-short', `Text má ${words} slov, odporúčané je aspoň ${SEO_LIMITS.wordsMin}.`)
    }
    if (keyword && !normalize(`${title} ${h1.join(' ')} ${description}`).includes(normalize(keyword))) {
      add('warning', 'keyword-absent', 'Kľúčové slovo nie je doslovne v titulku, H1 ani popise.')
    }

    const { content, sources } = splitSources(lines)
    for (const institution of INSTITUTIONS) {
      if (institution.pattern.test(`${title}\n${description}\n${content}`) && !institution.pattern.test(sources)) {
        add('error', 'sources-missing', `Článok uvádza ${institution.name}, ale v zdrojoch chýba.`)
      }
    }

    checkLinks(article, body, knownPaths, add)
  }

  checkJsonLd(article, build, add)
}

/** Chyby, ktoré pri koncepte nepoľavia, lebo zasahujú celý katalóg. */
const CATALOG_RULES = new Set(['slug-format'])

export function checkBlogSeo(input: SeoCheckInput): SeoCheckReport {
  const findings: SeoFinding[] = []
  const articles = input.articles ?? []
  const sitemapPaths = input.sitemapPaths ?? []
  const build = input.jsonLd ?? defaultJsonLd
  const push = (severity: SeoSeverity, rule: string, target: string, message: string) =>
    findings.push({ severity, rule, target, message })
  const targetOf = (article: BlogArticle, index: number) => text(article.slug) || `#${index + 1}`

  const published = articles.filter((article) => article.published === true)
  if (published.length === 0) push('error', 'catalog-empty', BLOG_INDEX_PATH, 'Katalóg nemá žiadny zverejnený článok.')

  const publishedPaths = new Set(published.map((article) => blogArticlePath(text(article.slug))))
  const sitemap = new Set(sitemapPaths)
  const knownPaths = new Set<string>(publishedPaths)
  for (const path of sitemapPaths) {
    if (!path.startsWith(`${BLOG_INDEX_PATH}/`)) knownPaths.add(path)
  }

  if (!sitemap.has(BLOG_INDEX_PATH)) push('error', 'sitemap-missing', BLOG_INDEX_PATH, 'Sitemap neobsahuje /blog.')
  if (sitemap.size !== sitemapPaths.length) {
    push('error', 'sitemap-duplicate', BLOG_INDEX_PATH, 'Sitemap obsahuje rovnakú cestu viackrát.')
  }
  for (const path of Array.from(sitemap)) {
    if (path.startsWith(`${BLOG_INDEX_PATH}/`) && !publishedPaths.has(path)) {
      push('error', 'sitemap-unpublished', path, 'Sitemap obsahuje článok, ktorý nie je zverejnený.')
    }
  }

  const seen = new Map<string, string>()
  articles.forEach((article, index) => {
    const target = targetOf(article, index)
    const isPublished = article.published === true

    if (typeof article.published !== 'boolean') {
      push('error', 'published-type', target, 'Pole published musí byť true alebo false.')
    }
    if (isPublished && !sitemap.has(blogArticlePath(text(article.slug)))) {
      push('error', 'sitemap-missing', target, 'Zverejnený článok chýba v sitemap.')
    }

    for (const field of ['slug', 'title', 'description', 'keyword'] as const) {
      const value = normalize(text(article[field]))
      if (!value || (field !== 'slug' && !isPublished)) continue
      const key = `${field}:${value}`
      const first = seen.get(key)
      if (first) push('error', `duplicate-${field}`, target, `Pole ${field} je rovnaké ako pri ${first}.`)
      else seen.set(key, target)
    }

    checkArticle(article, knownPaths, build, (severity, rule, message) => {
      const keep = isPublished || CATALOG_RULES.has(rule) || (rule === 'field-missing' && !text(article.slug).trim())
      push(keep ? severity : 'warning', rule, target, message)
    })
  })

  const errors = findings.filter((finding) => finding.severity === 'error').length
  return {
    status: errors === 0 ? 'PASS' : 'FAIL',
    checked: articles.length,
    errors,
    warnings: findings.length - errors,
    findings,
  }
}

/** Cesty zo skutočného výstupu app/sitemap.ts. Cudzí origin ostane celou URL, takže neprejde. */
export function sitemapPathsFromUrls(urls: readonly string[]): string[] {
  const prefix = `${MARKETING_SITE_ORIGIN}/`
  return urls.map((url) => (url.startsWith(prefix) ? url.slice(MARKETING_SITE_ORIGIN.length) : url))
}

export function checkExistingBlog(): SeoCheckReport {
  return checkBlogSeo({
    articles: listAllArticles(),
    sitemapPaths: sitemapPathsFromUrls(sitemap().map((entry) => entry.url)),
  })
}

export function formatSeoReport(report: SeoCheckReport): string {
  const lines = [
    `SEO kontrola blogu: ${report.status} (články: ${report.checked}, chyby: ${report.errors}, upozornenia: ${report.warnings})`,
  ]
  for (const finding of report.findings) {
    const label = finding.severity === 'error' ? 'CHYBA' : 'UPOZORNENIE'
    lines.push(`${label} [${finding.rule}] ${finding.target}: ${finding.message}`)
  }
  lines.push('Kontrola iba číta pravidlá nad katalógom. Neoveruje pravdivosť faktov ani poradie vo vyhľadávaní.')
  return lines.join('\n')
}
