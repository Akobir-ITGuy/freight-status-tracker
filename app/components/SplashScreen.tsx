'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

// Short branded loading screen, shown once per opening of the app (not on every page change).
export default function SplashScreen() {
  const [show, setShow] = useState(false)
  const [dark, setDark] = useState(false)
  const pathname = usePathname()
  const isPublic = !!pathname?.startsWith('/track')

  useEffect(() => {
    if (isPublic) return
    try {
      if (sessionStorage.getItem('splashShown')) return
      sessionStorage.setItem('splashShown', '1')
      setDark(localStorage.getItem('darkMode') === 'true')
    } catch {}
    setShow(true)
    const t = setTimeout(() => setShow(false), 1400)
    return () => clearTimeout(t)
  }, [])

  if (!show || isPublic) return null
  return (
    <div className={`splash fixed inset-0 z-[100] flex flex-col items-center justify-center ${dark ? 'bg-gray-900' : 'bg-white'}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={dark ? '/logo-white.svg' : '/logo.svg'} alt="CargoJet" className="splash-logo w-64 max-w-[70vw] h-auto" />
      <p className={`mt-4 text-sm tracking-wide ${dark ? 'text-gray-400' : 'text-gray-500'}`}>Ops Tracker</p>
      <div className={`mt-8 h-1 w-40 rounded-full overflow-hidden ${dark ? 'bg-gray-700' : 'bg-gray-200'}`}>
        <div className="splash-bar h-full rounded-full" style={{ background: '#ee9b00' }} />
      </div>
    </div>
  )
}
