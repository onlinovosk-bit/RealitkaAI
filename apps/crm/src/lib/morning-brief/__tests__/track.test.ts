import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { LEGACY_UNSIGNED_BRIEFS_BEFORE, recordBriefClick, recordBriefOpen } from '../track'
import { signBriefClickToken, signBriefOpenToken } from '../track-token'

const BRIEF = '11111111-1111-4111-8111-111111111111'
const LEAD = '22222222-2222-4222-8222-222222222222'
const PROFILE = '55555555-5555-4555-8555-555555555555'
const AGENCY_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const AGENCY_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const AFTER_CUTOFF = '2027-01-10T06:00:00Z'
const BEFORE_CUTOFF = '2026-12-01T06:00:00Z'

type Rows = {
  brief?: { id: string; profile_id: string | null; generated_at: string | null } | null
  profileAgency?: string | null
  leadAgency?: string | null
}

function fakeAdmin(rows: Rows) {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: null })
  const from = vi.fn((table: string) => {
    const data =
      table === 'morning_briefs'
        ? rows.brief ?? null
        : table === 'profiles'
          ? rows.profileAgency === undefined ? null : { agency_id: rows.profileAgency }
          : rows.leadAgency === undefined ? null : { agency_id: rows.leadAgency }
    const chain: Record<string, unknown> = {}
    chain.select = () => chain
    chain.eq = () => chain
    chain.maybeSingle = () => Promise.resolve({ data, error: null })
    return chain
  })
  return { client: { from, rpc } as unknown as SupabaseClient, rpc, from }
}

const brief = (generated_at: string) => ({ id: BRIEF, profile_id: PROFILE, generated_at })

beforeEach(() => {
  vi.stubEnv('UNSUBSCRIBE_TOKEN_SECRET', 'test-unsubscribe-secret-0123456789abcdef')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
  vi.stubEnv('SUPABASE_SECRET_KEY', '')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('recordBriefOpen', () => {
  it('records an open with a valid signature (no DB lookup needed)', async () => {
    const { client, rpc, from } = fakeAdmin({})
    const out = await recordBriefOpen({ briefId: BRIEF, token: signBriefOpenToken(BRIEF) }, client)
    expect(out).toBe('recorded')
    expect(rpc).toHaveBeenCalledWith('record_brief_open', { p_brief_id: BRIEF })
    expect(from).not.toHaveBeenCalled()
  })

  it('rejects a forged token for a brief created after the signing cutoff', async () => {
    const { client, rpc } = fakeAdmin({ brief: brief(AFTER_CUTOFF) })
    expect(await recordBriefOpen({ briefId: BRIEF, token: 'forged' }, client)).toBe('rejected')
    expect(await recordBriefOpen({ briefId: BRIEF, token: null }, client)).toBe('rejected')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects an unsigned open for a brief that does not exist', async () => {
    const { client, rpc } = fakeAdmin({ brief: null })
    expect(await recordBriefOpen({ briefId: BRIEF, token: null }, client)).toBe('rejected')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('accepts an unsigned open only for a legacy brief (e-mail sent before signing)', async () => {
    const { client, rpc } = fakeAdmin({ brief: brief(BEFORE_CUTOFF) })
    expect(await recordBriefOpen({ briefId: BRIEF, token: null }, client)).toBe('recorded')
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('reports an RPC failure instead of pretending success', async () => {
    const { client, rpc } = fakeAdmin({})
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'permission denied for function record_brief_open' } })
    expect(await recordBriefOpen({ briefId: BRIEF, token: signBriefOpenToken(BRIEF) }, client)).toBe('error')
  })

  it('fails closed without the service role key (no fallback to the public key)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    vi.stubEnv('SUPABASE_SECRET_KEY', '')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'public-anon-key')
    expect(await recordBriefOpen({ briefId: BRIEF, token: signBriefOpenToken(BRIEF) })).toBe('error')
  })
})

describe('recordBriefClick', () => {
  const token = () => signBriefClickToken(BRIEF, LEAD)

  it('records a signed click for a lead from the same agency as the brief owner', async () => {
    const { client, rpc } = fakeAdmin({ brief: brief(AFTER_CUTOFF), profileAgency: AGENCY_A, leadAgency: AGENCY_A })
    expect(await recordBriefClick({ briefId: BRIEF, leadId: LEAD, token: token() }, client)).toBe('recorded')
    expect(rpc).toHaveBeenCalledWith('record_brief_click', { p_brief_id: BRIEF, p_lead_id: LEAD })
  })

  it('rejects a signed click whose lead belongs to ANOTHER agency', async () => {
    const { client, rpc } = fakeAdmin({ brief: brief(AFTER_CUTOFF), profileAgency: AGENCY_A, leadAgency: AGENCY_B })
    expect(await recordBriefClick({ briefId: BRIEF, leadId: LEAD, token: token() }, client)).toBe('rejected')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects when the lead does not exist or the brief owner has no agency', async () => {
    const noLead = fakeAdmin({ brief: brief(AFTER_CUTOFF), profileAgency: AGENCY_A })
    expect(await recordBriefClick({ briefId: BRIEF, leadId: LEAD, token: token() }, noLead.client)).toBe('rejected')
    const noAgency = fakeAdmin({ brief: brief(AFTER_CUTOFF), profileAgency: null, leadAgency: AGENCY_A })
    expect(await recordBriefClick({ briefId: BRIEF, leadId: LEAD, token: token() }, noAgency.client)).toBe('rejected')
    expect(noLead.rpc).not.toHaveBeenCalled()
    expect(noAgency.rpc).not.toHaveBeenCalled()
  })

  it('rejects an unsigned or forged click on a brief created after the cutoff', async () => {
    const { client, rpc } = fakeAdmin({ brief: brief(AFTER_CUTOFF), profileAgency: AGENCY_A, leadAgency: AGENCY_A })
    expect(await recordBriefClick({ briefId: BRIEF, leadId: LEAD, token: null }, client)).toBe('rejected')
    expect(await recordBriefClick({ briefId: BRIEF, leadId: LEAD, token: 'forged' }, client)).toBe('rejected')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects a token signed for a different lead', async () => {
    const { client, rpc } = fakeAdmin({ brief: brief(AFTER_CUTOFF), profileAgency: AGENCY_A, leadAgency: AGENCY_A })
    const other = signBriefClickToken(BRIEF, '44444444-4444-4444-8444-444444444444')
    expect(await recordBriefClick({ briefId: BRIEF, leadId: LEAD, token: other }, client)).toBe('rejected')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('accepts an unsigned click on a legacy brief, but still checks the agency', async () => {
    const same = fakeAdmin({ brief: brief(BEFORE_CUTOFF), profileAgency: AGENCY_A, leadAgency: AGENCY_A })
    expect(await recordBriefClick({ briefId: BRIEF, leadId: LEAD, token: null }, same.client)).toBe('recorded')
    const cross = fakeAdmin({ brief: brief(BEFORE_CUTOFF), profileAgency: AGENCY_A, leadAgency: AGENCY_B })
    expect(await recordBriefClick({ briefId: BRIEF, leadId: LEAD, token: null }, cross.client)).toBe('rejected')
    expect(cross.rpc).not.toHaveBeenCalled()
  })

  it('rejects an unknown brief', async () => {
    const { client, rpc } = fakeAdmin({ brief: null, profileAgency: AGENCY_A, leadAgency: AGENCY_A })
    expect(await recordBriefClick({ briefId: BRIEF, leadId: LEAD, token: token() }, client)).toBe('rejected')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('cutoff constant is a valid date', () => {
    expect(Number.isFinite(Date.parse(LEGACY_UNSIGNED_BRIEFS_BEFORE))).toBe(true)
  })
})
