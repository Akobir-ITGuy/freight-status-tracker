'use client'

import { useEffect, useState } from 'react'

type Ev = { text: string; at: string }

const fmt = (iso: string) => {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Tashkent' })
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' })
  return { date, time }
}

export default function TrackPage() {
  const [awb, setAwb] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ awb: string; events: Ev[] } | null>(null)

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
    const q = new URLSearchParams(window.location.search).get('awb')
    if (q) { setAwb(q); search(q) }
  }, [])

  const events = result?.events || []
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-2xl mx-auto px-4 sm:px-5 py-3 sm:py-4 flex items-center justify-between gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/cargopoint-logo.svg" alt="CargoPoint" className="h-8 sm:h-11 w-auto shrink-0" />
          <span className="hidden min-[380px]:inline text-xs sm:text-sm font-medium text-slate-500 text-right">Shipment Tracking</span>
        </div>
        <div className="h-1 bg-[#ff7900]" />
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-5 py-6 sm:py-8">
        <h1 className="text-xl sm:text-2xl font-semibold mb-1">Track your shipment</h1>
        <p className="text-slate-500 mb-5 text-sm">Enter your Air Waybill (AWB) number.</p>
        <form onSubmit={(e) => { e.preventDefault(); search(awb) }} className="flex gap-2">
          <input
            value={awb}
            onChange={(e) => setAwb(e.target.value)}
            placeholder="e.g. 235-12345678"
            inputMode="text"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            className="flex-1 min-w-0 border border-slate-300 rounded-lg px-3 sm:px-4 py-3 text-base bg-white focus:outline-none focus:ring-2 focus:ring-[#ff7900]"
          />
          <button disabled={loading} className="bg-[#ff7900] hover:bg-[#e66d00] text-white font-medium rounded-lg px-4 sm:px-6 disabled:opacity-60 shrink-0">
            {loading ? '…' : 'Track'}
          </button>
        </form>

        {error && <p className="mt-5 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-4 py-3">{error}</p>}

        {result && (
          <section className="mt-8">
            <p className="text-sm text-slate-500">AWB</p>
            <p className="text-xl font-semibold mb-5 break-all">{result.awb}</p>
            {events.length === 0 ? (
              <p className="text-slate-500 bg-white border border-slate-200 rounded-lg px-4 py-4 text-sm">
                Your shipment is registered. Status updates will appear here as soon as they are available.
              </p>
            ) : (
              <ol className="relative border-l-2 border-slate-200 ml-2">
                {events.map((e, i) => {
                  const { date, time } = fmt(e.at)
                  const current = i === events.length - 1
                  return (
                    <li key={i} className="pl-6 pb-6 last:pb-0 relative">
                      <span className={`absolute -left-[9px] top-1 w-4 h-4 rounded-full border-2 ${current ? 'bg-[#ff7900] border-[#ff7900]' : 'bg-white border-slate-300'}`} />
                      <p className={`font-medium ${current ? 'text-slate-900' : 'text-slate-600'}`}>{e.text}</p>
                      <p className="text-sm text-slate-500">{date} · {time}</p>
                    </li>
                  )
                })}
              </ol>
            )}
            <p className="text-xs text-slate-400 mt-6">Times are shown in Tashkent time (UTC+5).</p>
          </section>
        )}
      </main>

      <footer className="flex flex-col items-center gap-2 py-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/cargopoint-slogan.svg" alt="solutions beyond logistics" className="h-12 sm:h-14 w-auto" />
        <p className="text-xs text-slate-400">© CargoPoint</p>
      </footer>
    </div>
  )
}
