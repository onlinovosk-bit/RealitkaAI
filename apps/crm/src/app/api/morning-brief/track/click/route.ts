// GET /api/morning-brief/track/click?brief=[briefId]&lead=[leadId]&t=[podpis]
// Records click (iba pri platnom podpise a leade z agentúry briefu), vždy redirectuje na detail leadu
import { NextRequest, NextResponse } from 'next/server'
import { recordBriefClick }           from '@/lib/morning-brief/track'

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.revolis.ai'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest) {
  const briefId = request.nextUrl.searchParams.get('brief') ?? ''
  const leadId  = request.nextUrl.searchParams.get('lead') ?? ''

  if (UUID_RE.test(briefId) && UUID_RE.test(leadId)) {
    try {
      await recordBriefClick({
        briefId,
        leadId,
        token: request.nextUrl.searchParams.get('t'),
      })
    } catch (err) {
      console.error('[brief-track] click failed:', err)
    }
  }

  const destination = UUID_RE.test(leadId)
    ? `${BASE_URL}/leads/${leadId}`
    : `${BASE_URL}/leads`

  return NextResponse.redirect(destination, { status: 302 })
}
