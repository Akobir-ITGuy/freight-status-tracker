'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { supabase } from '@/lib/supabase'

// If the login session is lost (expired, signed out elsewhere), send the user back to the login page
// instead of letting pages work "read-only" and silently drop writes.
export default function AuthGuard() {
  const pathname = usePathname()

  useEffect(() => {
    if (pathname === '/' || pathname?.startsWith('/track')) return
    let cancelled = false
    const check = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!cancelled && !session) window.location.href = '/'
    }
    check()
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) window.location.href = '/'
    })
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { cancelled = true; sub.subscription.unsubscribe(); document.removeEventListener('visibilitychange', onVisible) }
  }, [pathname])

  return null
}
