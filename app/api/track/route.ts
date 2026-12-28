import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { adminClient } from '@/lib/pushServer'
import { CLIENT_TEXT } from '@/lib/trackTexts'

// Public tracking: returns ONLY the status timeline (client wording + time) for an exact AWB number.
// No client names, weights, notes, expenses or internal codes ever leave this route.
const AWB_RE = /^\d{3}-\d{8}$/
const tokens = (t?: string | null) => String(t || '').split('/').map((x) => x.trim()).filter(Boolean)
const hits = new Map<string, { n: number; t: number }>()

// fallback only (used if the database is unreachable): per-instance memory
function limitedLocal(ip: string) {
  const now = Date.now()
  const h = hits.get(ip)
  if (!h || now - h.t > 60_000) { hits.set(ip, { n: 1, t: now }); return false }
  h.n++
  return h.n > 20
}

// shared across all server instances: 15 per minute and 120 per hour per visitor, 400 per minute overall
async function limited(db: ReturnType<typeof adminClient>, ip: string) {
  const key = createHash('sha256').update(ip).digest('hex').slice(0, 32)
  try {
    const checks = await Promise.all([
      db.rpc('track_rate_hit', { p_key: `m:${key}`, p_window_seconds: 60, p_limit: 15 }),
      db.rpc('track_rate_hit', { p_key: `h:${key}`, p_window_seconds: 3600, p_limit: 120 }),
      db.rpc('track_rate_hit', { p_key: 'all', p_window_seconds: 60, p_limit: 400 }),
    ])
    if (checks.some((c) => c.error)) return limitedLocal(ip)
    return checks.some((c) => c.data === true)
  } catch { return limitedLocal(ip) }
}

export async function GET(request: NextRequest) {
  const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim()
  const db = adminClient()
  if (await limited(db, ip)) return NextResponse.json({ error: 'Too many requests. Please try again in a few minutes.' }, { status: 429 })

  const raw = (request.nextUrl.searchParams.get('awb') || '').trim()
  const digits = raw.replace(/\D/g, '')
  // exact AWB only (3-digit prefix + 8-digit serial): no partial matches, so numbers cannot be guessed piece by piece
  if (digits.length !== 11) return NextResponse.json({ error: 'Please enter a full AWB number (e.g. 235-12345678).' }, { status: 400 })
  const pattern = `%${digits.slice(0, 3)}-${digits.slice(3)}%`

  const { data: found } = await db
    .from('shipments')
    .select('id, tracking_number, created_at')
    .ilike('tracking_number', pattern)
    .eq('sheet_cancelled', false)
    .order('created_at', { ascending: false })
    .limit(1)
  let s = found?.[0]
  if (!s) {
    // an AWB that was replaced: the history keeps the number that was valid at the time, so the old number still finds the shipment
    const { data: old } = await db
      .from('status_history')
      .select('shipment_id')
      .ilike('tracking_number', pattern)
      .order('changed_at', { ascending: false })
      .limit(5)
    const ids = [...new Set((old || []).map((o) => o.shipment_id))]
    if (ids.length) {
      const { data: viaOld } = await db
        .from('shipments')
        .select('id, tracking_number, created_at')
        .in('id', ids)
        .eq('sheet_cancelled', false)
        .order('created_at', { ascending: false })
        .limit(1)
      s = viaOld?.[0]
    }
  }
  if (!s) return NextResponse.json({ error: 'No shipment found for this AWB number.' }, { status: 404 })

  const { data: hist } = await db
    .from('status_history')
    .select('status, changed_at, tracking_number')
    .eq('shipment_id', s.id)
    .order('changed_at', { ascending: true })

  const events: { text: string; at: string }[] = []
  let last = ''
  let prev: string[] = []
  const seen = new Set<string>()
  for (const h of hist || []) {
    const cur = tokens(h.tracking_number)
    cur.forEach((t) => seen.add(t))
    if (h.status === 'awb_assigned') {
      // the AWB was replaced (or one was added): show only real AWB numbers, never internal references
      const added = cur.filter((t) => AWB_RE.test(t) && !prev.includes(t))
      prev = cur
      if (!added.length) continue
      last = `New AWB assigned: ${added.join(', ')}`
      events.push({ text: last, at: h.changed_at })
      continue
    }
    prev = cur
    const text = CLIENT_TEXT[h.status]
    if (!text || text === last) continue
    last = text
    events.push({ text, at: h.changed_at })
  }
  const current = tokens(s.tracking_number)
  const previous = [...seen].filter((t) => AWB_RE.test(t) && !current.includes(t))
  return NextResponse.json({ awb: String(s.tracking_number).split('/')[0].trim(), previous, events })
}
