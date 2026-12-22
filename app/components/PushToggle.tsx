'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

type State = 'loading' | 'unsupported' | 'denied' | 'off' | 'on'

export default function PushToggle({ darkMode }: { darkMode: boolean }) {
  const [state, setState] = useState<State>('loading')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
        setState('unsupported'); return
      }
      if (Notification.permission === 'denied') { setState('denied'); return }
      const reg = await navigator.serviceWorker.register('/sw.js')
      const sub = await reg.pushManager.getSubscription()
      setState(sub && Notification.permission === 'granted' ? 'on' : 'off')
      // keep the stored subscription fresh for this user
      if (sub) await save(sub)
    })().catch(() => setState('unsupported'))
  }, [])

  const save = async (sub: PushSubscription) => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const j = sub.toJSON()
    await supabase.from('push_subscriptions').upsert({
      user_id: user.id,
      endpoint: sub.endpoint,
      p256dh: j.keys?.p256dh,
      auth: j.keys?.auth,
      user_agent: navigator.userAgent.slice(0, 200),
    }, { onConflict: 'endpoint' })
  }

  const enable = async () => {
    setBusy(true)
    try {
      const perm = await Notification.requestPermission()
      if (perm !== 'granted') { setState(perm === 'denied' ? 'denied' : 'off'); return }
      const reg = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      const sub = (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
        }))
      await save(sub)
      setState('on')
    } catch (e) {
      console.error(e)
      alert('Не удалось включить уведомления')
    } finally { setBusy(false) }
  }

  const disable = async () => {
    setBusy(true)
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js')
      const sub = await reg?.pushManager.getSubscription()
      if (sub) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        await sub.unsubscribe()
      }
      setState('off')
    } finally { setBusy(false) }
  }

  if (state === 'loading') return null
  const base = `w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-lg transition-colors disabled:opacity-50`
  if (state === 'unsupported')
    return (
      <button
        onClick={() => alert('Уведомления недоступны в этом браузере. На iPhone: откройте сайт в Safari → «Поделиться» → «На экран Домой», затем запустите приложение с иконки.')}
        className={`${base} ${darkMode ? 'bg-gray-700 text-gray-400' : 'bg-gray-100 text-gray-400'}`}
        title="Уведомления недоступны"
      >🔕</button>
    )
  if (state === 'denied')
    return (
      <button
        onClick={() => alert('Уведомления заблокированы в настройках браузера или телефона для этого сайта. Разрешите их и обновите страницу.')}
        className={`${base} bg-red-100 text-red-600`}
        title="Уведомления заблокированы"
      >🔕</button>
    )
  return (
    <button
      disabled={busy}
      onClick={state === 'on' ? disable : enable}
      className={`${base} ${state === 'on'
        ? 'bg-green-100 text-green-700 hover:bg-green-200'
        : darkMode ? 'bg-gray-700 text-gray-200 hover:bg-gray-600' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
      title={state === 'on' ? 'Уведомления включены (нажмите, чтобы выключить)' : 'Включить уведомления'}
    >
      {state === 'on' ? '🔔' : <span className="opacity-50">🔔</span>}
    </button>
  )
}
