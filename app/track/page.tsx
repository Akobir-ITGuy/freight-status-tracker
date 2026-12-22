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
      <header className="bg-[#0b2a4a] text-white">
        <div className="max-w-2xl mx-auto px-5 py-5 flex items-center gap-3">
          {/* replace with the CargoPoint logo: put /public/cargopoint-logo.svg and use <img> here */}
          <span className="text-2xl font-bold tracking-tight">Cargo<span className="text-[#f5a623]">Point</span></span>
          <span className="text-sm text-slate-300 border-l border-slate-500 pl-3">Shipment Tracking</span>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-5 py-8">
        <h1 className="text-2xl font-semibold mb-1">Track your shipment</h1>
        <p className="text-slate-500 mb-5 text-sm">Enter your Air Waybill (AWB) number.</p>
        <form onSubmit={(e) => { e.preventDefault(); search(awb) }} className="flex gap-2">
          <input
            value={awb}
            onChange={(e) => setAwb(e.target.value)}
            placeholder="e.g. 235-12345678"
            inputMode="numeric"
            className="flex-1 min-w-0 border border-slate-300 rounded-lg px-4 py-3 text-base bg-white focus:outline-none focus:ring-2 focus:ring-[#0b2a4a]"
          />
          <button disabled={loading} className="bg-[#0b2a4a] hover:bg-[#12395f] text-white font-medium rounded-lg px-5 disabled:opacity-60">
            {loading ? '…' : 'Track'}
          </button>
        </form>

        {error && <p className="mt-5 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-4 py-3">{error}</p>}

        {result && (
          <section className="mt-8">
            <p className="text-sm text-slate-500">AWB</p>
            <p className="text-xl font-semibold mb-5">{result.awb}</p>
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
                      <span className={`absolute -left-[9px] top-1 w-4 h-4 rounded-full border-2 ${current ? 'bg-[#f5a623] border-[#f5a623]' : 'bg-white border-slate-300'}`} />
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

      <footer className="text-center text-xs text-slate-400 py-6">© CargoPoint Logistics &amp; Forwarding</footer>
    </div>
  )
}
