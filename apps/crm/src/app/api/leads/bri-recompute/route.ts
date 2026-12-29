// ================================================================
// Revolis.AI — POST /api/leads/bri-recompute
// On-demand BRI recompute for a single lead
// ================================================================
import { NextRequest, NextResponse } from 'next/server'
import { z }                         from 'zod'
import { createClient }              from '@/lib/supabase/server'
import { computeBRI }                from '@/lib/bri/engine'
import { UUIDSchema, validateBody }  from '@/lib/api-validate'
import { sameAgency }                from '@/lib/tenant-scope'

const BRIRecomputeSchema = z.object({
  leadId:  UUIDSchema,
  trigger: z.string().max(100).optional(),
})

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    // agency_id is required for the session-agency gate below. Under
    // profile_agencies_for_auth, RLS can return sibling-tenant leads; the
    // compute_bri_score*_v2 path is SECURITY DEFINER (admin) and upserts
    // lead_scores ON CONFLICT (lead_id) while rewriting profile_id — without
    // sameAgency a dual-membership caller steals/overwrites sibling scores.
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, agency_id')
      .eq('auth_user_id', user.id)
      .single()
    if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })

    const validation = await validateBody(request, BRIRecomputeSchema)
    if (!validation.ok) return validation.response

    const { leadId, trigger } = validation.data

    const { data: leadRow } = await supabase
      .from('leads')
      .select('agency_id')
      .eq('id', leadId)
      .maybeSingle()
    if (!sameAgency(profile.agency_id, leadRow?.agency_id)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const result = await computeBRI(leadId, profile.id, trigger ?? 'manual_recompute')
    if (!result) return NextResponse.json({ error: 'Compute failed' }, { status: 500 })

    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    console.error('[bri-recompute]', err)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
