'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'

type Row = {
  id: number
  at: string
  user_name: string | null
  user_role: string | null
  table_name: string
  action: 'INSERT' | 'UPDATE' | 'DELETE'
  subject: string | null
  changes: Record<string, { old: any; new: any }> | null
  row_data: Record<string, any> | null
  restored_at: string | null
}

const TABLES: Record<string, string> = {
  shipments: 'Shipments',
  expenses: 'Expenses',
  truck_expenses: 'Truck expenses',
  trucks: 'Trucks',
}
const ACTIONS: Record<string, { label: string; cls: string }> = {
  INSERT: { label: 'Added', cls: 'bg-green-100 text-green-700' },
  UPDATE: { label: 'Changed', cls: 'bg-blue-100 text-blue-700' },
  DELETE: { label: 'Deleted', cls: 'bg-red-100 text-red-700' },
}
const HIDDEN_FIELDS = ['id', 'created_at', 'updated_at', 'sheet_synced_at']

const fmtVal = (v: any) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))

export default function ActivityLog({ darkMode }: { darkMode: boolean }) {
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [table, setTable] = useState('all')
  const [action, setAction] = useState('all')
  const [user, setUser] = useState('all')
  const [open, setOpen] = useState<number | null>(null)
  const [limit, setLimit] = useState(200)
  const [msg, setMsg] = useState('')

  const load = async () => {
    const { data } = await supabase
      .from('audit_log')
      .select('id, at, user_name, user_role, table_name, action, subject, changes, row_data, restored_at')
      .order('at', { ascending: false })
      .limit(limit)
    setRows((data as Row[]) || [])
    setLoading(false)
  }
  useEffect(() => { load() }, [limit])

  const users = useMemo(() => Array.from(new Set(rows.map((r) => r.user_name || '—'))), [rows])
  const filtered = rows.filter((r) => {
    if (table !== 'all' && r.table_name !== table) return false
    if (action !== 'all' && r.action !== action) return false
    if (user !== 'all' && (r.user_name || '—') !== user) return false
    if (search && !(r.subject || '').toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const restore = async (r: Row) => {
    if (!confirm(`Restore: ${r.subject}?`)) return
    const { error } = await supabase.rpc('restore_deleted', { p_audit_id: r.id })
    setMsg(error ? `❌ ${error.message}` : '✅ Restored')
    load()
  }

  const card = darkMode ? 'bg-gray-800 border-gray-700 text-gray-100' : 'bg-white border-gray-100 text-gray-900'
  const input = darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-200 text-gray-700'
  const muted = darkMode ? 'text-gray-400' : 'text-gray-500'

  const dt = (d: string) =>
    new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

  return (
    <div>
      <h2 className={`text-xl font-semibold mb-4 ${darkMode ? 'text-white' : 'text-gray-900'}`}>🕑 Activity Log</h2>
      <div className="flex flex-wrap gap-2 mb-4">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search AWB, truck, category…" className={`border rounded-lg px-3 py-2 text-sm flex-1 min-w-[160px] ${input}`} />
        <select value={user} onChange={(e) => setUser(e.target.value)} className={`border rounded-lg px-2 py-2 text-sm ${input}`}>
          <option value="all">All users</option>
          {users.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <select value={table} onChange={(e) => setTable(e.target.value)} className={`border rounded-lg px-2 py-2 text-sm ${input}`}>
          <option value="all">All sections</option>
          {Object.entries(TABLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={action} onChange={(e) => setAction(e.target.value)} className={`border rounded-lg px-2 py-2 text-sm ${input}`}>
          <option value="all">All actions</option>
          {Object.entries(ACTIONS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <button onClick={load} className={`border rounded-lg px-3 py-2 text-sm ${input}`}>↻</button>
      </div>
      {msg && <div className="mb-3 text-sm">{msg}</div>}

      {loading ? (
        <p className={muted}>Loading…</p>
      ) : filtered.length === 0 ? (
        <p className={muted}>No records</p>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((r) => {
            const a = ACTIONS[r.action]
            const isOpen = open === r.id
            const fields = r.changes ? Object.entries(r.changes).filter(([k]) => !HIDDEN_FIELDS.includes(k)) : []
            const canRestore =
              r.action === 'DELETE' && !r.restored_at &&
              (r.table_name === 'truck_expenses' || (r.table_name === 'expenses' && !r.row_data?.truck_expense_id))
            return (
              <div key={r.id} className={`border rounded-xl p-3 ${card}`}>
                <button className="w-full text-left" onClick={() => setOpen(isOpen ? null : r.id)}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${a.cls}`}>{a.label}</span>
                    <span className="text-sm font-medium break-all">{r.subject}</span>
                    {r.restored_at && <span className="text-xs text-green-600">↩ restored</span>}
                  </div>
                  <div className={`text-xs mt-1 ${muted}`}>
                    {dt(r.at)} · {r.user_name || '—'}{r.user_role ? ` (${r.user_role.replace('ops_', '')})` : ''} · {TABLES[r.table_name] || r.table_name}
                  </div>
                </button>
                {isOpen && (
                  <div className="mt-3 text-sm border-t pt-2 border-gray-200/60">
                    {r.action === 'UPDATE' && fields.map(([k, v]) => (
                      <div key={k} className="py-0.5">
                        <span className={muted}>{k.replace(/_/g, ' ')}:</span>{' '}
                        <span className="line-through text-red-500">{fmtVal(v.old)}</span> → <span className="text-green-600 font-medium">{fmtVal(v.new)}</span>
                      </div>
                    ))}
                    {r.action !== 'UPDATE' && r.row_data && Object.entries(r.row_data)
                      .filter(([k, v]) => !HIDDEN_FIELDS.includes(k) && v !== null && v !== '').map(([k, v]) => (
                        <div key={k} className="py-0.5"><span className={muted}>{k.replace(/_/g, ' ')}:</span> {fmtVal(v)}</div>
                      ))}
                    {canRestore && (
                      <button onClick={() => restore(r)} className="mt-2 px-3 py-1.5 rounded-lg bg-orange-500 text-white text-sm">↩ Restore</button>
                    )}
                    {r.action === 'DELETE' && r.table_name === 'expenses' && r.row_data?.truck_expense_id && (
                      <p className={`mt-2 text-xs ${muted}`}>This is a share of a truck expense — restore the truck expense entry instead.</p>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          {rows.length >= limit && (
            <button onClick={() => setLimit(limit + 200)} className={`border rounded-lg px-3 py-2 text-sm ${input}`}>Show more</button>
          )}
        </div>
      )}
    </div>
  )
}
