import { NextRequest, NextResponse } from 'next/server'
import { adminClient, sendPushToUsers } from '@/lib/pushServer'

// Called by a database trigger when a new shipment appears. Notifies the Ops managers and Admins.
export async function POST(request: NextRequest) {
  const secret = process.env.PUSH_WEBHOOK_SECRET
  if (!secret || request.headers.get('x-push-secret') !== secret) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }
  const { shipment_id } = await request.json().catch(() => ({}))
  if (!shipment_id) return NextResponse.json({ error: 'shipment_id required' }, { status: 400 })

  const db = adminClient()
  const { data: s } = await db.from('shipments').select('*').eq('id', shipment_id).single()
  if (!s || s.sheet_cancelled) return NextResponse.json({ skipped: true })

  const { data: managers } = await db.from('users').select('id').in('role', ['ops_manager', 'admin'])
  const result = await sendPushToUsers((managers || []).map((m: any) => m.id), {
    title: `New AWB: ${s.tracking_number}`,
    body: `Note: ${String(s.ops_note || s.notes || '—').replace(/\s+/g, ' ').trim().slice(0, 200)}`,
    url: `/shipment/${s.id}`,
    tag: `new-${s.id}`,
  })
  return NextResponse.json(result)
}
