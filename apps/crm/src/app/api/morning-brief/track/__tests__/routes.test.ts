import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const recordBriefOpen = vi.fn()
const recordBriefClick = vi.fn()

vi.mock('@/lib/morning-brief/track', () => ({
  recordBriefOpen: (...a: unknown[]) => recordBriefOpen(...a),
  recordBriefClick: (...a: unknown[]) => recordBriefClick(...a),
}))

import { GET as openGET } from '../open/route'
import { GET as clickGET } from '../click/route'

const BRIEF = '11111111-1111-4111-8111-111111111111'
const LEAD = '22222222-2222-4222-8222-222222222222'

const open = (qs: string) => new NextRequest(`http://localhost/api/morning-brief/track/open${qs}`)
const click = (qs: string) => new NextRequest(`http://localhost/api/morning-brief/track/click${qs}`)

beforeEach(() => {
  vi.clearAllMocks()
  recordBriefOpen.mockResolvedValue('recorded')
  recordBriefClick.mockResolvedValue('recorded')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('GET /api/morning-brief/track/open', () => {
  it('passes the signature to the recorder and returns the GIF', async () => {
    const res = await openGET(open(`?id=${BRIEF}&t=abc`))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/gif')
    expect(recordBriefOpen).toHaveBeenCalledWith({ briefId: BRIEF, token: 'abc' })
  })

  it('passes a null token when the legacy link has none', async () => {
    await openGET(open(`?id=${BRIEF}`))
    expect(recordBriefOpen).toHaveBeenCalledWith({ briefId: BRIEF, token: null })
  })

  it('still returns the GIF when the recorder rejects or throws', async () => {
    recordBriefOpen.mockResolvedValueOnce('rejected')
    expect((await openGET(open(`?id=${BRIEF}&t=bad`))).headers.get('content-type')).toBe('image/gif')
    recordBriefOpen.mockRejectedValueOnce(new Error('boom'))
    expect((await openGET(open(`?id=${BRIEF}&t=bad`))).status).toBe(200)
  })

  it('returns 204 for a non-UUID id and records nothing', async () => {
    const res = await openGET(open('?id=not-a-uuid'))
    expect(res.status).toBe(204)
    expect(recordBriefOpen).not.toHaveBeenCalled()
  })
})

describe('GET /api/morning-brief/track/click', () => {
  it('records the click and redirects to the lead detail', async () => {
    const res = await clickGET(click(`?brief=${BRIEF}&lead=${LEAD}&t=abc`))
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toMatch(new RegExp(`/leads/${LEAD}$`))
    expect(recordBriefClick).toHaveBeenCalledWith({ briefId: BRIEF, leadId: LEAD, token: 'abc' })
  })

  it('redirects even when the click is rejected or the recorder throws', async () => {
    recordBriefClick.mockResolvedValueOnce('rejected')
    expect((await clickGET(click(`?brief=${BRIEF}&lead=${LEAD}`))).status).toBe(302)
    recordBriefClick.mockRejectedValueOnce(new Error('boom'))
    expect((await clickGET(click(`?brief=${BRIEF}&lead=${LEAD}&t=x`))).status).toBe(302)
  })

  it('redirects to the lead list and records nothing for invalid ids', async () => {
    const res = await clickGET(click('?brief=x&lead=y'))
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toMatch(/\/leads$/)
    expect(recordBriefClick).not.toHaveBeenCalled()
  })

  it('never redirects to a caller-chosen host', async () => {
    const res = await clickGET(click(`?brief=${BRIEF}&lead=${LEAD}&next=https://evil.example`))
    expect(res.headers.get('location')).not.toContain('evil.example')
  })
})
