// ================================================================
// Revolis.AI — zápis otvorenia a kliku z rannej správy
//
// Volá sa z verejných route `/api/morning-brief/track/{open,click}` (bez session, odkaz z e-mailu).
// RPC `record_brief_open` / `record_brief_click` smie volať iba service_role, preto všetka kontrola žije tu:
//   1. podpis odkazu (track-token.ts),
//   2. pri kliku: lead musí patriť do agentúry profilu, ktorému brief patrí (inak by sa dal do cudzieho
//      briefu zapísať ľubovoľný lead_id_clicked).
//
// Staré e-maily (odoslané pred zavedením podpisu) nesú odkaz bez tokenu. Zápis z nich sa prijíma iba pre brief
// vytvorený pred LEGACY_UNSIGNED_BRIEFS_BEFORE; brief z čias po nasadení bez platného podpisu je podvrh.
// Konštantu možno odstrániť, keď sa už nečítajú e-maily spred nasadenia (najneskôr 2027-02-01).
// ================================================================
import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceRoleClient } from '@/lib/supabase/admin'
import { sameAgency } from '@/lib/tenant-scope'
import { verifyBriefClickToken, verifyBriefOpenToken } from './track-token'

export const LEGACY_UNSIGNED_BRIEFS_BEFORE = '2026-12-31T00:00:00Z'

export type TrackOutcome = 'recorded' | 'rejected' | 'error'

interface BriefRow {
  id:           string
  profile_id:   string | null
  generated_at: string | null
}

function isLegacyBrief(brief: BriefRow): boolean {
  if (!brief.generated_at) return false
  const generated = Date.parse(brief.generated_at)
  return Number.isFinite(generated) && generated < Date.parse(LEGACY_UNSIGNED_BRIEFS_BEFORE)
}

async function loadBrief(admin: SupabaseClient, briefId: string): Promise<BriefRow | null> {
  const { data, error } = await admin
    .from('morning_briefs')
    .select('id, profile_id, generated_at')
    .eq('id', briefId)
    .maybeSingle()
  if (error) {
    console.error('[brief-track] brief lookup failed:', error.message)
    return null
  }
  return (data as BriefRow | null) ?? null
}

/**
 * Striktný service-role klient: bez kľúča sa nevráti klient s verejným kľúčom (ako pri `createAdminClient`),
 * lebo EXECUTE na RPC má už len service_role a tichý pád na anon by skončil „permission denied" bez dôvodu.
 */
function serviceClient(): SupabaseClient | null {
  const client = createServiceRoleClient()
  if (!client) console.error('[brief-track] chýba SUPABASE_SERVICE_ROLE_KEY aj SUPABASE_SECRET_KEY — zápis sa nevykoná')
  return client
}

export async function recordBriefOpen(
  input: { briefId: string; token: string | null },
  injected?: SupabaseClient,
): Promise<TrackOutcome> {
  const admin = injected ?? serviceClient()
  if (!admin) return 'error'
  if (!verifyBriefOpenToken(input.briefId, input.token)) {
    const brief = await loadBrief(admin, input.briefId)
    if (!brief || !isLegacyBrief(brief)) return 'rejected'
  }

  const { error } = await admin.rpc('record_brief_open', { p_brief_id: input.briefId })
  if (error) {
    console.error('[brief-track] record_brief_open failed:', error.message)
    return 'error'
  }
  return 'recorded'
}

export async function recordBriefClick(
  input: { briefId: string; leadId: string; token: string | null },
  injected?: SupabaseClient,
): Promise<TrackOutcome> {
  const admin = injected ?? serviceClient()
  if (!admin) return 'error'
  const brief = await loadBrief(admin, input.briefId)
  if (!brief?.profile_id) return 'rejected'

  if (!verifyBriefClickToken(input.briefId, input.leadId, input.token) && !isLegacyBrief(brief)) {
    return 'rejected'
  }

  const [profile, lead] = await Promise.all([
    admin.from('profiles').select('agency_id').eq('id', brief.profile_id).maybeSingle(),
    admin.from('leads').select('agency_id').eq('id', input.leadId).maybeSingle(),
  ])
  if (profile.error || lead.error) {
    console.error('[brief-track] agency lookup failed:', profile.error?.message ?? lead.error?.message)
    return 'error'
  }
  if (!sameAgency(profile.data?.agency_id, lead.data?.agency_id)) return 'rejected'

  const { error } = await admin.rpc('record_brief_click', {
    p_brief_id: input.briefId,
    p_lead_id:  input.leadId,
  })
  if (error) {
    console.error('[brief-track] record_brief_click failed:', error.message)
    return 'error'
  }
  return 'recorded'
}
