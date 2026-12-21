import * as webpushNs from 'web-push'
import { createClient } from '@supabase/supabase-js'

export const adminClient = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

// web-push is a CommonJS package: work with both ESM/CJS interop shapes
const webpush: typeof webpushNs = (webpushNs as any).default ?? webpushNs

let configured = false
function configure() {
  if (configured) return
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:ayuldashev@cargopoint.one',
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  )
  configured = true
}

export type PushPayload = { title: string; body: string; url: string; tag?: string }

/** Sends a push to every device of the given users; dead subscriptions are removed. */
export async function sendPushToUsers(userIds: string[], payload: PushPayload) {
  if (!userIds.length) return { sent: 0, removed: 0 }
  configure()
  const db = adminClient()
  const { data: subs } = await db.from('push_subscriptions').select('*').in('user_id', userIds)
  let sent = 0, removed = 0
  await Promise.all((subs || []).map(async (s: any) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        // high urgency + 1 day TTL: wakes a sleeping/backgrounded phone instead of waiting for the app to open
        { urgency: 'high', TTL: 60 * 60 * 24 }
      )
      sent++
    } catch (err: any) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        await db.from('push_subscriptions').delete().eq('id', s.id)
        removed++
      } else {
        console.error('push failed', err?.statusCode, err?.body)
      }
    }
  }))
  return { sent, removed }
}

export function shipmentSummary(s: any) {
  const route = [s.origin, s.destination].filter(Boolean).join(' → ')
  const w = s.weight_kg ? `${s.weight_kg} kg` : ''
  return [route, w].filter(Boolean).join(', ')
}
