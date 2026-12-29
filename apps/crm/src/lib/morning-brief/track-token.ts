// ================================================================
// Revolis.AI — podpis sledovacích odkazov rannému briefu
//
// Pixel otvorenia a odkaz s klikom volajú cez service role RPC `record_brief_open` / `record_brief_click`.
// EXECUTE na nich má už iba service_role (migrácia 20261229060000_rls_balik_d_close.sql), takže jediná cesta,
// ktorou ich môže spustiť cudzí človek, je táto verejná route. Podpis zaručuje, že zápis vyvolá odkaz, ktorý
// vyrobil náš e-mail, a nie ľubovoľný `?id=<uuid>` z internetu.
//
// Kľúč: UNSUBSCRIBE_TOKEN_SECRET (min. 32 znakov) s vlastným prefixom správy, aby sa podpis z jedného účelu
// nedal použiť na druhý. Keď ten nie je nastavený (vo Vercel Production dnes nie je), kľúč sa odvodí
// z kľúča service_role cez HMAC s pevným štítkom — kľúč sa tým nikde nezverejní. Podpisuje sa primárnym
// kľúčom, overuje sa oboma, takže neskoršie nastavenie UNSUBSCRIBE_TOKEN_SECRET neznehodnotí odkazy
// z už odoslaných e-mailov. Bez oboch sa token nedá vyrobiť ani overiť (fail-closed): odkaz presmeruje
// ako doteraz, zápis sa nevykoná.
// ================================================================
import { createHmac, timingSafeEqual } from 'node:crypto'
import { resolveServiceRoleKey } from '@/lib/supabase/service-key'

const MIN_SECRET_LENGTH = 32
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Key = string | Buffer

/** Primárny kľúč prvý; odvodený z service_role ako záloha. */
function signingKeys(): Key[] {
  const keys: Key[] = []
  const primary = process.env.UNSUBSCRIBE_TOKEN_SECRET?.trim()
  if (primary && primary.length >= MIN_SECRET_LENGTH) keys.push(primary)
  const service = resolveServiceRoleKey()
  if (service && service.length >= MIN_SECRET_LENGTH) {
    keys.push(createHmac('sha256', service).update('brief-track.key.v1').digest())
  }
  return keys
}

function mac(key: Key, message: string): Buffer {
  return createHmac('sha256', key).update(`brief-track.v1.${message}`).digest()
}

function sign(message: string): string | null {
  const [key] = signingKeys()
  return key ? mac(key, message).toString('base64url') : null
}

function verify(message: string, token: string | null | undefined): boolean {
  if (!token || token.length > 128) return false
  let given: Buffer
  try {
    given = Buffer.from(token, 'base64url')
  } catch {
    return false
  }
  return signingKeys().some((key) => {
    const expected = mac(key, message)
    return given.length === expected.length && timingSafeEqual(given, expected)
  })
}

const openMessage = (briefId: string) => `open.${briefId.toLowerCase()}`
const clickMessage = (briefId: string, leadId: string) => `click.${briefId.toLowerCase()}.${leadId.toLowerCase()}`

export function signBriefOpenToken(briefId: string): string | null {
  return UUID_RE.test(briefId) ? sign(openMessage(briefId)) : null
}

export function signBriefClickToken(briefId: string, leadId: string): string | null {
  return UUID_RE.test(briefId) && UUID_RE.test(leadId) ? sign(clickMessage(briefId, leadId)) : null
}

export function verifyBriefOpenToken(briefId: string, token: string | null | undefined): boolean {
  return UUID_RE.test(briefId) && verify(openMessage(briefId), token)
}

export function verifyBriefClickToken(briefId: string, leadId: string, token: string | null | undefined): boolean {
  return UUID_RE.test(briefId) && UUID_RE.test(leadId) && verify(clickMessage(briefId, leadId), token)
}
