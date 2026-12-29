import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderBriefEmail } from '../email-html'
import { verifyBriefClickToken, verifyBriefOpenToken } from '../../track-token'
import type { MorningBriefData } from '@/types/morning-brief'

const BRIEF = '11111111-1111-4111-8111-111111111111'
const LEAD = '22222222-2222-4222-8222-222222222222'
const PROFILE = '55555555-5555-4555-8555-555555555555'

function brief(): MorningBriefData {
  return {
    briefId: BRIEF,
    profileId: PROFILE,
    generatedAt: '2027-01-10T06:00:00Z',
    topLead: {
      id: LEAD, name: 'Test Klient', score: 80, trajectory: 'rising', reason: 'test',
      lastAction: 'test', phone: null, email: null, property: null,
    },
    overnight: { totalChanges: 0, newLeads: 0, lvChanges: [], arbitrage: [], priceDrops: [], replies: [] },
    action: { verb: 'Zavolajte', target: 'Test Klient', context: 'test', deepLink: 'https://app.revolis.ai/leads/x', urgency: 'high' },
    stats: { hotLeads: 1, activeLeads: 1, newInquiries: 0, scoreIncreases: 0, weeklyRevForecast: null },
    aiText: 'text',
    subjectLine: 'subject',
    variant: 'A',
  }
}

beforeEach(() => {
  vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', 'test-unsubscribe-secret-0123456789abcdef')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
  vi.stubEnv('SUPABASE_SECRET_KEY', '')
})
afterEach(() => vi.unstubAllEnvs())

describe('renderBriefEmail tracking links', () => {
  it('signs the pixel and the click links so the public routes accept them', () => {
    const html = renderBriefEmail(brief())

    const pixel = html.match(/track\/open\?id=([0-9a-f-]+)&t=([A-Za-z0-9_-]+)/)
    expect(pixel).not.toBeNull()
    expect(verifyBriefOpenToken(pixel![1], pixel![2])).toBe(true)

    const clicks = [...html.matchAll(/track\/click\?brief=([0-9a-f-]+)&lead=([0-9a-f-]+)&t=([A-Za-z0-9_-]+)/g)]
    expect(clicks.length).toBeGreaterThan(0)
    for (const c of clicks) expect(verifyBriefClickToken(c[1], c[2], c[3])).toBe(true)
  })

  it('without UNSUBSCRIBE_TOKEN_SECRET the links are signed with the key derived from SUPABASE_SECRET_KEY', () => {
    vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', '')
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_0123456789abcdef0123456789abcdef')
    const html = renderBriefEmail(brief())
    const pixel = html.match(/track\/open\?id=([0-9a-f-]+)&t=([A-Za-z0-9_-]+)/)
    expect(pixel).not.toBeNull()
    expect(verifyBriefOpenToken(pixel![1], pixel![2])).toBe(true)
  })

  it('without any key the links carry no token (tracking is skipped, links still work)', () => {
    vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', '')
    const html = renderBriefEmail(brief())
    expect(html).toMatch(/track\/open\?id=[0-9a-f-]+"/)
    expect(html).not.toMatch(/track\/open\?id=[0-9a-f-]+&t=/)
  })
})
