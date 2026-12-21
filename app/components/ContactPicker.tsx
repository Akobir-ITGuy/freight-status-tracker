'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { matches } from '@/lib/contacts'

// Searchable contact selector. Only values from the list can be chosen (no free text).
export default function ContactPicker({
  value, onChange, options, placeholder = 'Select contact...', dark = false, compact = false,
}: { value: string; onChange: (v: string) => void; options: string[]; placeholder?: string; dark?: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent | TouchEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('touchstart', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('touchstart', close) }
  }, [])

  const list = useMemo(() => options.filter((o) => matches(o, q)), [options, q])
  const pad = compact ? 'px-2 py-1 text-sm' : 'px-3 py-2 text-sm'

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => { setOpen(!open); setQ('') }}
        className={`w-full text-left border rounded-lg ${pad} focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          dark ? 'bg-gray-600 border-gray-500 text-white' : 'bg-white border-gray-300 text-gray-900'
        } ${value ? '' : 'text-gray-400'}`}
      >
        {value || placeholder}
      </button>
      {open && (
        <div className={`absolute z-50 mt-1 w-full min-w-[220px] rounded-lg border shadow-lg ${dark ? 'bg-gray-700 border-gray-600' : 'bg-white border-gray-200'}`}>
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search: Шерзод / Sherzod / loader..."
            className={`w-full border-b px-3 py-2 text-base outline-none rounded-t-lg ${dark ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'border-gray-200 text-gray-900'}`}
          />
          <div className="max-h-64 overflow-y-auto">
            {list.length === 0 ? (
              <p className="px-3 py-3 text-sm text-gray-400">Nothing found</p>
            ) : list.map((o) => (
              <button
                type="button"
                key={o}
                onClick={() => { onChange(o); setOpen(false) }}
                className={`block w-full text-left px-3 py-2 text-sm ${
                  o === value ? 'bg-blue-50 text-blue-700 font-medium' : dark ? 'text-gray-100 hover:bg-gray-600' : 'text-gray-800 hover:bg-gray-100'
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
