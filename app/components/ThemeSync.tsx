'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { applyTheme } from '@/lib/theme'

// Keeps the saved Light/Dark choice (localStorage "darkMode") applied on every page,
// including pages that use Tailwind "dark:" classes such as the shipment details page.
export default function ThemeSync() {
  const pathname = usePathname()
  useEffect(() => {
    if (pathname?.startsWith('/track')) return
    try {
      applyTheme(localStorage.getItem('darkMode') === 'true')
    } catch {}
  }, [pathname])
  return null
}
