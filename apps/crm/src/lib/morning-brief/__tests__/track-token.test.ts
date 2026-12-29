import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  signBriefClickToken,
  signBriefOpenToken,
  verifyBriefClickToken,
  verifyBriefOpenToken,
} from '../track-token'

const BRIEF = '11111111-1111-4111-8111-111111111111'
const OTHER_BRIEF = '33333333-3333-4333-8333-333333333333'
const LEAD = '22222222-2222-4222-8222-222222222222'
const OTHER_LEAD = '44444444-4444-4444-8444-444444444444'

beforeEach(() => {
  vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', 'test-unsubscribe-secret-0123456789abcdef')
})
afterEach(() => vi.unstubAllEnvs())

describe('brief tracking token', () => {
  it('round-trips an open token', () => {
    const t = signBriefOpenToken(BRIEF)!
    expect(verifyBriefOpenToken(BRIEF, t)).toBe(true)
  })

  it('round-trips a click token', () => {
    const t = signBriefClickToken(BRIEF, LEAD)!
    expect(verifyBriefClickToken(BRIEF, LEAD, t)).toBe(true)
  })

  it('is case-insensitive on UUIDs (mail clients may upper-case links)', () => {
    const t = signBriefClickToken(BRIEF, LEAD)!
    expect(verifyBriefClickToken(BRIEF.toUpperCase(), LEAD.toUpperCase(), t)).toBe(true)
  })

  it('rejects a token for a different brief or lead', () => {
    const open = signBriefOpenToken(BRIEF)!
    expect(verifyBriefOpenToken(OTHER_BRIEF, open)).toBe(false)
    const click = signBriefClickToken(BRIEF, LEAD)!
    expect(verifyBriefClickToken(OTHER_BRIEF, LEAD, click)).toBe(false)
    expect(verifyBriefClickToken(BRIEF, OTHER_LEAD, click)).toBe(false)
  })

  it('does not accept an open token as a click token and vice versa', () => {
    const open = signBriefOpenToken(BRIEF)!
    expect(verifyBriefClickToken(BRIEF, LEAD, open)).toBe(false)
    const click = signBriefClickToken(BRIEF, LEAD)!
    expect(verifyBriefOpenToken(BRIEF, click)).toBe(false)
  })

  it('rejects missing, empty, garbage and oversized tokens', () => {
    expect(verifyBriefOpenToken(BRIEF, null)).toBe(false)
    expect(verifyBriefOpenToken(BRIEF, '')).toBe(false)
    expect(verifyBriefOpenToken(BRIEF, 'not-a-token')).toBe(false)
    expect(verifyBriefOpenToken(BRIEF, 'a'.repeat(500))).toBe(false)
  })

  it('does not accept the unsubscribe-style tokens (separate message prefix)', () => {
    expect(verifyBriefOpenToken(BRIEF, Buffer.from('x'.repeat(32)).toString('base64url'))).toBe(false)
  })

  it('rejects non-UUID ids and refuses to sign them', () => {
    expect(signBriefOpenToken('abc')).toBeNull()
    expect(signBriefClickToken(BRIEF, 'abc')).toBeNull()
    expect(verifyBriefOpenToken('abc', 'x')).toBe(false)
  })

  it('fails closed without a long enough secret', () => {
    const t = signBriefOpenToken(BRIEF)!
    vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', 'short')
    expect(signBriefOpenToken(BRIEF)).toBeNull()
    expect(verifyBriefOpenToken(BRIEF, t)).toBe(false)
    vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', '')
    expect(signBriefClickToken(BRIEF, LEAD)).toBeNull()
  })

  it('a different secret does not verify', () => {
    const t = signBriefOpenToken(BRIEF)!
    vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', 'another-secret-0123456789abcdef-xyz')
    expect(verifyBriefOpenToken(BRIEF, t)).toBe(false)
  })
})
