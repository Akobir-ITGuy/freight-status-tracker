'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function ChangePassword({ darkMode }: { darkMode: boolean }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const save = async () => {
    setMsg(null)
    if (pw.length < 8) { setMsg({ ok: false, text: 'Password must be at least 8 characters' }); return }
    if (pw !== pw2) { setMsg({ ok: false, text: 'Passwords do not match' }); return }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setPw(''); setPw2('')
    setMsg({ ok: true, text: 'Password changed' })
  }

  const input = `w-full border rounded-lg px-3 py-2 text-sm ${darkMode ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'bg-white border-gray-300 text-gray-900'}`
  return (
    <div className={`max-w-md rounded-xl shadow-sm p-5 ${darkMode ? 'bg-gray-700 text-white' : 'bg-white text-gray-900'}`}>
      <h2 className="text-xl font-semibold mb-4">Change password</h2>
      <div className="flex flex-col gap-3">
        <input type="password" autoComplete="new-password" placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} className={input} />
        <input type="password" autoComplete="new-password" placeholder="Repeat new password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={input} />
        <button onClick={save} disabled={busy} className="bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg py-2 disabled:opacity-50">
          {busy ? 'Saving…' : 'Save'}
        </button>
        {msg && <p className={`text-sm ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.text}</p>}
      </div>
    </div>
  )
}
