import { NextRequest, NextResponse } from 'next/server'
import { adminClient } from '@/lib/pushServer'
import { CLIENT_TEXT } from '@/lib/trackTexts'

// Public tracking: returns ONLY the status timeline (client wording + time) for an exact AWB number.
// No client names, weights, notes, expenses or internal codes ever leave this route.
const hits = new Map<string, { n: number; t: number }>()

function limited(ip: string) {
  const now = Date.now()
  const h = hits.get(ip)
  if (!h || now - h.t > 60_000) { hits.set(ip, { n: 1, t: now }); return false }
  h.n++
  return h.n > 20
}

export async function GET(request: NextRequest) {
  const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim()
  if (limited(ip)) return NextResponse.json({ error: 'Too many requests. Please try again in a minute.' }, { status: 429 })

  const raw = (request.nextUrl.searchParams.get('awb') || '').trim()
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 8) return NextResponse.json({ error: 'Please enter a full AWB number (e.g. 235-12345678).' }, { status: 400 })
  const prefix = digits.slice(0, 3), serial = digits.slice(3)
  const pattern = digits.length === 11 ? `%${prefix}-${serial}%` : `%${digits}%`

  const db = adminClient()
  const { data: found } = await db
    .from('shipments')
    .select('id, tracking_number, created_at')
    .ilike('tracking_number', pattern)
    .eq('sheet_cancelled', false)
    .order('created_at', { ascending: false })
    .limit(1)
  const s = found?.[0]
  if (!s) return NextResponse.json({ error: 'No shipment found for this AWB number.' }, { status: 404 })

  const { data: hist } = await db
    .from('status_history')
    .select('status, changed_at')
    .eq('shipment_id', s.id)
    .order('changed_at', { ascending: true })

  const events: { text: string; at: string }[] = []
  let last = ''
  for (const h of hist || []) {
    const text = CLIENT_TEXT[h.status]
    if (!text || text === last) continue
    last = text
    events.push({ text, at: h.changed_at })
  }
  return NextResponse.json({ awb: String(s.tracking_number).split('/')[0].trim(), events })
}
