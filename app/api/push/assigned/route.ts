import { NextRequest, NextResponse } from 'next/server'
import { adminClient, sendPushToUsers, shipmentSummary } from '@/lib/pushServer'

// Called by the app when a manager assigns a specialist. Notifies that specialist.
export async function POST(request: NextRequest) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const db = adminClient()
  const { data: auth } = await db.auth.getUser(token)
  if (!auth?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const { data: caller } = await db.from('users').select('role').eq('id', auth.user.id).single()
  if (caller?.role !== 'ops_manager' && caller?.role !== 'admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const { shipment_id } = await request.json().catch(() => ({}))
  if (!shipment_id) return NextResponse.json({ error: 'shipment_id required' }, { status: 400 })
  const { data: s } = await db.from('shipments').select('*').eq('id', shipment_id).single()
  if (!s?.assigned_specialist) return NextResponse.json({ skipped: true })
  if (s.assigned_specialist === auth.user.id) return NextResponse.json({ skipped: true })

  const result = await sendPushToUsers([s.assigned_specialist], {
    title: `Вам назначена накладная ${s.tracking_number}`,
    body: [s.client_name, shipmentSummary(s)].filter(Boolean).join(' · '),
    url: `/shipment/${s.id}`,
    tag: `assigned-${s.id}`,
  })
  return NextResponse.json(result)
}
