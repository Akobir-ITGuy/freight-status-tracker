'use client'

import { useEffect, useState } from 'react'
import { applyTheme } from '@/lib/theme'

type Ev = { text: string; at: string }

const fmt = (iso: string) => {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Tashkent' })
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' })
  return { date, time }
}

// the phone shows a digits-only keypad, so the hyphen is added automatically: 23512345678 -> 235-12345678
const formatAwb = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 11)
  return d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d
}

export default function TrackPage() {
  const [awb, setAwb] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ awb: string; previous?: string[]; events: Ev[] } | null>(null)
  const [dark, setDark] = useState(false)

  const search = async (value: string) => {
    setError(''); setResult(null)
    if (!value.trim()) return
    setLoading(true)
    try {
      const r = await fetch(`/api/track?awb=${encodeURIComponent(value.trim())}`)
      const j = await r.json()
      if (!r.ok) setError(j.error || 'Something went wrong')
      else setResult(j)
    } catch { setError('Connection problem. Please try again.') }
    setLoading(false)
  }

  useEffect(() => {
    let d = false
    try {
      const saved = localStorage.getItem('trackDark')
      d = saved !== null ? saved === 'true' : window.matchMedia('(prefers-color-scheme: dark)').matches
    } catch {}
    document.documentElement.dataset.page = 'track'
    setDark(d)
    applyTheme(d)
    const q = new URLSearchParams(window.location.search).get('awb')
    if (q) { setAwb(formatAwb(q)); search(q) }
  }, [])

  const toggleDark = () => {
    const d = !dark
    setDark(d)
    applyTheme(d)
    try { localStorage.setItem('trackDark', String(d)) } catch {}
  }

  const events = result?.events || []
  const isDone = events.length > 0 && events[events.length - 1].text === 'Shipment completed'

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-900 text-slate-900 dark:text-gray-100 flex flex-col">
      <header className="bg-white dark:bg-gray-900 border-b border-slate-200 dark:border-gray-700">
        <div className="max-w-2xl mx-auto px-4 sm:px-5 py-3 sm:py-4 flex items-center justify-between gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={dark ? '/cargopoint-logo-white.svg' : '/cargopoint-logo.svg'} alt="CargoPoint LLC" className="h-8 sm:h-11 w-auto shrink-0" />
          <div className="flex items-center gap-3">
            <span className="hidden min-[380px]:inline text-xs sm:text-sm font-medium text-slate-500 dark:text-gray-400 text-right">Shipment Tracking</span>
            <button
              onClick={toggleDark}
              aria-label={dark ? 'Light mode' : 'Dark mode'}
              title={dark ? 'Light mode' : 'Dark mode'}
              className="w-9 h-9 flex items-center justify-center rounded-lg text-lg bg-slate-100 hover:bg-slate-200 dark:bg-gray-700 dark:hover:bg-gray-600 transition-colors"
            >
              {dark ? '☀️' : '🌙'}
            </button>
          </div>
        </div>
        <div className="h-1 bg-[#ff7900]" />
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-5 py-6 sm:py-8">
        <h1 className="text-xl sm:text-2xl font-semibold mb-1">Track your shipment</h1>
        <p className="text-slate-500 dark:text-gray-400 mb-5 text-sm">Enter your Air Waybill (AWB) number.</p>
        <form noValidate onSubmit={(e) => { e.preventDefault(); search(awb) }} className="flex gap-2">
          <input
            value={awb}
            onChange={(e) => setAwb(formatAwb(e.target.value))}
            placeholder="235-12345678"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            className="flex-1 min-w-0 border border-slate-300 dark:border-gray-600 rounded-lg px-3 sm:px-4 py-3 text-base bg-white dark:bg-gray-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#ff7900]"
          />
          <button disabled={loading} className="bg-[#ff7900] hover:bg-[#e66d00] text-white font-medium rounded-lg px-4 sm:px-6 disabled:opacity-60 shrink-0">
            {loading ? '…' : 'Track'}
          </button>
        </form>

        {error && <p className="mt-5 text-sm text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900 rounded-lg px-4 py-3">{error}</p>}

        {result && (
          <section className="mt-8">
            <p className="text-sm text-slate-500 dark:text-gray-400">AWB</p>
            <p className={`text-xl font-semibold break-all ${result.previous?.length ? 'mb-1' : 'mb-5'}`}>{result.awb}</p>
            {!!result.previous?.length && (
              <p className="text-sm text-slate-500 dark:text-gray-400 mb-5 break-all">Previous AWB: {result.previous.join(', ')}</p>
            )}
            {events.length === 0 ? (
              <p className="text-slate-500 dark:text-gray-300 bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-lg px-4 py-4 text-sm">
                Your shipment is registered. Status updates will appear here as soon as they are available.
              </p>
            ) : (
              <ol>
                {events.map((e, i) => {
                  const { date, time } = fmt(e.at)
                  const last = i === events.length - 1
                  const done = last && isDone
                  return (
                    <li key={i} className={`relative pl-8 ${last ? '' : 'pb-6'}`}>
                      {/* the thread runs from this dot to the next one and stops at the last status */}
                      {!last && <span className="absolute left-[7px] top-5 -bottom-1 w-0.5 bg-slate-300 dark:bg-gray-600" />}
                      {done ? (
                        <span className="absolute left-0 top-0.5 w-4 h-4 rounded-full bg-green-500 flex items-center justify-center">
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
                        </span>
                      ) : (
                        <span className={`absolute left-0 top-1 w-4 h-4 rounded-full border-2 ${last ? 'bg-[#ff7900] border-[#ff7900]' : 'bg-white dark:bg-gray-900 border-slate-300 dark:border-gray-500'}`} />
                      )}
                      <p className={`font-medium ${done ? 'text-green-600 dark:text-green-400' : last ? '' : 'text-slate-600 dark:text-gray-300'}`}>{e.text}</p>
                      <p className="text-sm text-slate-500 dark:text-gray-400">{date} · {time}</p>
                    </li>
                  )
                })}
              </ol>
            )}
            <p className="text-xs text-slate-400 dark:text-gray-500 mt-6">Times are shown in Tashkent time (UTC+5).</p>
          </section>
        )}
      </main>

      <footer className="flex flex-col items-center gap-2 py-8">
        <p className="text-xs text-slate-400 dark:text-gray-500">© CargoPoint LLC</p>
      </footer>
    </div>
  )
}
