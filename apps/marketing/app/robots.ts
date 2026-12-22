import type { MetadataRoute } from 'next'
import { MARKETING_SITE_ORIGIN, ROBOTS_DISALLOW } from '../lib/site'

/**
 * A named user-agent group replaces `*`. These crawlers therefore repeat the
 * same allow and disallow as the wildcard group.
 */
export const EXPLICIT_ROBOTS_AGENTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'PerplexityBot',
  'Google-Extended',
  'Bingbot',
  'Googlebot',
] as const

function publicCrawlRule(userAgent: string | string[]) {
  return {
    userAgent,
    allow: '/' as const,
    disallow: [...ROBOTS_DISALLOW],
  }
}

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [publicCrawlRule('*'), publicCrawlRule([...EXPLICIT_ROBOTS_AGENTS])],
    sitemap: marketingSitemapUrl(),
    host: MARKETING_SITE_ORIGIN,
  }
}

export function marketingSitemapUrl(): string {
  return `${MARKETING_SITE_ORIGIN}/sitemap.xml`
}
