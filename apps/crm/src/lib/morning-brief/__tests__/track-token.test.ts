import { createHmac } from 'node:crypto'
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

const SERVICE_KEY = 'sb_secret_0123456789abcdef0123456789abcdef'

beforeEach(() => {
  vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', 'test-unsubscribe-secret-0123456789abcdef')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
  vi.stubEnv('SUPABASE_SECRET_KEY', '')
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

  describe('without UNSUBSCRIBE_TOKEN_SECRET (Vercel Production today)', () => {
    beforeEach(() => {
      vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', '')
    })

    it('derives the key from SUPABASE_SECRET_KEY and round-trips', () => {
      vi.stubEnv('SUPABASE_SECRET_KEY', SERVICE_KEY)
      const open = signBriefOpenToken(BRIEF)!
      const click = signBriefClickToken(BRIEF, LEAD)!
      expect(open).toBeTruthy()
      expect(verifyBriefOpenToken(BRIEF, open)).toBe(true)
      expect(verifyBriefClickToken(BRIEF, LEAD, click)).toBe(true)
      expect(verifyBriefClickToken(BRIEF, OTHER_LEAD, click)).toBe(false)
    })

    it('derives the key from SUPABASE_SERVICE_ROLE_KEY as well', () => {
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', SERVICE_KEY)
      expect(verifyBriefOpenToken(BRIEF, signBriefOpenToken(BRIEF))).toBe(true)
    })

    it('never uses the raw service key as the HMAC key (the token differs from a direct HMAC)', () => {
      vi.stubEnv('SUPABASE_SECRET_KEY', SERVICE_KEY)
      const direct = createHmac('sha256', SERVICE_KEY).update(`brief-track.v1.open.${BRIEF}`).digest('base64url')
      expect(signBriefOpenToken(BRIEF)).not.toBe(direct)
      expect(verifyBriefOpenToken(BRIEF, direct)).toBe(false)
    })

    it('does not derive from a service key that is too short', () => {
      vi.stubEnv('SUPABASE_SECRET_KEY', 'short')
      expect(signBriefOpenToken(BRIEF)).toBeNull()
    })

    it('links signed with the derived key stay valid after UNSUBSCRIBE_TOKEN_SECRET is set later', () => {
      vi.stubEnv('SUPABASE_SECRET_KEY', SERVICE_KEY)
      const old = signBriefClickToken(BRIEF, LEAD)!
      vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', 'test-unsubscribe-secret-0123456789abcdef')
      expect(verifyBriefClickToken(BRIEF, LEAD, old)).toBe(true)
      const fresh = signBriefClickToken(BRIEF, LEAD)!
      expect(fresh).not.toBe(old)
      expect(verifyBriefClickToken(BRIEF, LEAD, fresh)).toBe(true)
    })

    it('a token from another service key does not verify', () => {
      vi.stubEnv('SUPABASE_SECRET_KEY', SERVICE_KEY)
      const t = signBriefOpenToken(BRIEF)!
      vi.stubEnv('SUPABASE_SECRET_KEY', `${SERVICE_KEY}-rotated`)
      expect(verifyBriefOpenToken(BRIEF, t)).toBe(false)
    })
  })
})
