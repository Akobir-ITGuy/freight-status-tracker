'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { matches } from '@/lib/contacts'
import ContactPicker from './ContactPicker'

type Entry = {
  key: string
  kind: 'shipment' | 'truck'
  id: string
  category: string
  amount: number
  paid: boolean
  paid_at: string | null
  description: string | null
  created_at: string
  group: string            // AWB or truck label
  groupId: string
  link: string | null      // page to open
  truckExpenseId?: string  // this entry is one AWB's share of a truck expense
  truckLabel?: string
  parts?: number           // number of AWB shares of that truck expense
  partsTotal?: number      // total truck expense amount
}

const LEGACY = '__legacy__'
const LEGACY_NAME = 'Without contact (old entries)'
const money = (n: number) => Math.round(n).toLocaleString() + ' UZS'
const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '')

export default function ExpensesSection({ darkMode, currentUser }: { darkMode: boolean; currentUser: any }) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState<string | null>(null)
  const [filter, setFilter] = useState<'unpaid' | 'paid' | 'all'>('unpaid')
  const [newCat, setNewCat] = useState('')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)

  const role = currentUser?.role
  const isManager = role === 'ops_manager' || role === 'admin' || role === 'finance'
  const canDelete = role === 'ops_manager' || role === 'admin'
  const card = darkMode ? 'bg-gray-700' : 'bg-white'
  const ink = darkMode ? 'text-white' : 'text-gray-900'
  const mute = darkMode ? 'text-gray-400' : 'text-gray-500'

  const load = async () => {
    const [cats, exp, trk] = await Promise.all([
      supabase.from('expense_categories').select('name').order('name'),
      supabase.from('expenses').select('*, shipments(id, tracking_number, client_name)').order('created_at', { ascending: false }),
      supabase.from('truck_expenses').select('*, trucks(id, truck_number)').order('created_at', { ascending: false }),
    ])
    const rows: any[] = exp.data || []
    const list: Entry[] = []

    // truck expenses that were already split over AWBs: each AWB share is its own entry (like any AWB expense)
    const trkRows: any[] = trk.data || []
    const teInfo: Record<string, any> = {}
    trkRows.forEach(t => { teInfo[t.id] = t })
    const parts: Record<string, number> = {}
    rows.filter(r => r.truck_expense_id).forEach(r => { parts[r.truck_expense_id] = (parts[r.truck_expense_id] || 0) + 1 })

    rows.forEach(r => {
      const te = r.truck_expense_id ? teInfo[r.truck_expense_id] : null
      list.push({
        key: 's' + r.id, kind: 'shipment', id: r.id, category: r.category, amount: Number(r.amount),
        paid: !!r.paid, paid_at: r.paid_at, description: te ? (te.description || null) : r.description, created_at: r.created_at,
        group: r.shipments?.tracking_number || 'AWB', groupId: r.shipment_id, link: r.shipment_id ? `/shipment/${r.shipment_id}` : null,
        truckExpenseId: r.truck_expense_id || undefined,
        truckLabel: te ? '🚛 ' + (te.trucks?.truck_number || 'Truck') : undefined,
        parts: te ? parts[r.truck_expense_id] : undefined,
        partsTotal: te ? Number(te.amount) : undefined,
      })
    })
    // truck expenses not split yet (truck not unloaded): one line per truck
    trkRows.filter(t => !parts[t.id]).forEach((t: any) => list.push({
      key: 't' + t.id, kind: 'truck', id: t.id, category: t.category, amount: Number(t.amount),
      paid: !!t.paid, paid_at: t.paid_at, description: t.description, created_at: t.created_at,
      group: '🚛 ' + (t.trucks?.truck_number || 'Truck'), groupId: t.truck_id, link: null,
    }))
    setEntries(list)
    const names = (cats.data || []).map((c: any) => c.name as string)
    const known = new Set(names)
    // entries made before the contact list existed
    list.forEach(e => { if (!known.has(e.category)) e.category = LEGACY })
    setCategories(names.sort((a, b) => a.localeCompare(b, 'ru')))
    setLoading(false)
  }

  useEffect(() => { load() }, [])
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') load() }, 30000)
    return () => clearInterval(t)
  }, [])

  const totals = useMemo(() => {
    const m: Record<string, { unpaid: number; paid: number; count: number }> = {}
    ;[...categories, LEGACY].forEach(c => (m[c] = { unpaid: 0, paid: 0, count: 0 }))
    entries.forEach(e => {
      const t = (m[e.category] = m[e.category] || { unpaid: 0, paid: 0, count: 0 })
      if (e.paid) t.paid += e.amount; else { t.unpaid += e.amount; t.count++ }
    })
    return m
  }, [entries, categories])

  const grand = [...categories, LEGACY].reduce((s, c) => s + (totals[c]?.unpaid || 0), 0)

  const setPaid = async (list: Entry[], paid: boolean) => {
    if (!list.length) return
    setBusy(true)
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { alert('Your session has expired. Please log in again.'); window.location.href = '/'; return }
    const patch = { paid, paid_at: paid ? new Date().toISOString() : null, paid_by: paid ? session.user.id : null }
    const ids = (k: Entry['kind']) => list.filter(e => e.kind === k).map(e => e.id)
    const errs: string[] = []
    if (ids('shipment').length) {
      const { error } = await supabase.from('expenses').update(patch).in('id', ids('shipment'))
      if (error) errs.push(error.message)
    }
    if (ids('truck').length) {
      const { error } = await supabase.from('truck_expenses').update(patch).in('id', ids('truck'))
      if (error) errs.push(error.message)
    }
    setBusy(false)
    if (errs.length) alert('Not saved: ' + errs.join('; '))
    await load()
  }

  const remove = async (e: Entry) => {
    let text: string
    if (e.truckExpenseId) {
      text = `This is the share of ${e.group} in the truck expense ${e.truckLabel} (total ${money(e.partsTotal || 0)}, split over ${e.parts} AWB(s)).\n\nThe WHOLE truck expense with all its AWB shares will be deleted. Continue?`
    } else if (e.kind === 'truck') {
      text = `Delete the truck expense ${money(e.amount)} (${e.group})?`
    } else {
      text = `Delete the expense ${money(e.amount)} of ${e.group}?`
    }
    if (e.paid) text += '\n\nIt is already marked as PAID.'
    if (!confirm(text + '\n\nThis cannot be undone.')) return
    setBusy(true)
    const errs: string[] = []
    if (e.truckExpenseId || e.kind === 'truck') {
      const teId = e.truckExpenseId || e.id
      const r1 = await supabase.from('expenses').delete().eq('truck_expense_id', teId)
      if (r1.error) errs.push(r1.error.message)
      const r2 = await supabase.from('truck_expenses').delete().eq('id', teId).select('id')
      if (r2.error) errs.push(r2.error.message)
      else if (!r2.data?.length) errs.push('not deleted (no permission?)')
    } else {
      const r = await supabase.from('expenses').delete().eq('id', e.id).select('id')
      if (r.error) errs.push(r.error.message)
      else if (!r.data?.length) errs.push('not deleted (no permission?)')
    }
    setBusy(false)
    if (errs.length) alert('Not deleted: ' + errs.join('; '))
    await load()
  }

  const reassign = async (e: Entry, contact: string) => {
    if (!contact) return
    const table = e.kind === 'truck' ? 'truck_expenses' : 'expenses'
    const { error } = await supabase.from(table).update({ category: contact }).eq('id', e.id)
    if (error) { alert('Not saved: ' + error.message); return }
    load()
  }

  const addCategory = async () => {
    const name = newCat.trim()
    if (!name) return
    const { error } = await supabase.from('expense_categories').insert({ name })
    if (error && !/duplicate/i.test(error.message)) { alert('Not saved: ' + error.message); return }
    setNewCat('')
    load()
  }

  if (!isManager && currentUser) {
    return <div className={`${card} rounded-xl p-8 text-center ${mute}`}>This section is available to Ops management and Finance.</div>
  }

  /* ---------- category details ---------- */
  if (open) {
    const all = entries.filter(e => e.category === open)
    const shown = all.filter(e => filter === 'all' ? true : filter === 'paid' ? e.paid : !e.paid)
    const groups: Record<string, Entry[]> = {}
    shown.forEach(e => { (groups[e.group + '|' + e.groupId] = groups[e.group + '|' + e.groupId] || []).push(e) })
    const unpaidList = all.filter(e => !e.paid)
    const t = totals[open] || { unpaid: 0, paid: 0, count: 0 }

    return (
      <div>
        <button onClick={() => setOpen(null)} className="text-blue-500 hover:text-blue-600 text-sm font-medium mb-3">← All contacts</button>
        <div className={`${card} rounded-xl shadow-sm p-4 sm:p-5 mb-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className={`text-xl font-bold ${ink}`}>{open === LEGACY ? LEGACY_NAME : open}</h2>
              <p className={`text-sm ${mute}`}>Paid so far: {money(t.paid)}</p>
            </div>
            <div className="text-right">
              <p className={`text-xs ${mute}`}>Current debt</p>
              <p className="text-2xl font-bold text-orange-600">{money(t.unpaid)}</p>
            </div>
          </div>
          {unpaidList.length > 0 && (
            <button
              disabled={busy}
              onClick={() => { if (confirm(`Mark ${unpaidList.length} expense(s) of "${open === LEGACY ? LEGACY_NAME : open}" as PAID?\nTotal: ${money(t.unpaid)}`)) setPaid(unpaidList, true) }}
              className="mt-4 w-full sm:w-auto bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-medium px-4 py-2 rounded-lg text-sm"
            >
              ✓ Mark all as paid ({money(t.unpaid)})
            </button>
          )}
        </div>

        <div className="flex gap-2 mb-3">
          {(['unpaid', 'paid', 'all'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${filter === f ? 'bg-blue-600 text-white' : darkMode ? 'bg-gray-700 text-gray-300' : 'bg-white text-gray-600'}`}>
              {f === 'unpaid' ? 'Unpaid' : f === 'paid' ? 'Paid' : 'All'}
            </button>
          ))}
        </div>

        {Object.keys(groups).length === 0 ? (
          <div className={`${card} rounded-xl p-8 text-center ${mute}`}>Nothing here</div>
        ) : (
          <div className="flex flex-col gap-3">
            {Object.entries(groups).map(([k, list]) => {
              const sub = list.filter(e => !e.paid).reduce((s, e) => s + e.amount, 0)
              const first = list[0]
              return (
                <div key={k} className={`${card} rounded-xl shadow-sm p-4`}>
                  <div className="flex justify-between items-start gap-2 mb-2">
                    {first.link ? (
                      <a href={first.link} className={`font-bold break-all hover:underline ${ink}`}>{first.group}</a>
                    ) : (
                      <span className={`font-bold ${ink}`}>{first.group}</span>
                    )}
                    <span className={`text-sm font-semibold ${sub > 0 ? 'text-orange-600' : 'text-green-600'}`}>
                      {sub > 0 ? `Debt: ${money(sub)}` : 'Settled'}
                    </span>
                  </div>
                  <div className="flex flex-col divide-y divide-gray-200/20">
                    {list.map(e => (
                      <div key={e.key} className="py-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className={`text-sm font-medium ${ink}`}>{money(e.amount)}
                            <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${e.paid ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                              {e.paid ? 'Paid' : 'Unpaid'}
                            </span>
                          </p>
                          <p className={`text-xs ${mute}`}>
                            {day(e.created_at)}{e.description ? ` · ${e.description}` : ''}{e.paid && e.paid_at ? ` · paid ${day(e.paid_at)}` : ''}
                          </p>
                          {e.truckLabel && (
                            <p className={`text-xs ${mute}`}>{e.truckLabel} · share of {money(e.partsTotal || 0)}, split over {e.parts} AWB(s) by weight</p>
                          )}
                        </div>
                        {open === LEGACY && (
                          <div className="w-44 shrink-0">
                            <ContactPicker value="" onChange={(v) => reassign(e, v)} options={categories} placeholder="Assign contact..." dark={darkMode} compact />
                          </div>
                        )}
                        <button
                          disabled={busy}
                          onClick={() => setPaid([e], !e.paid)}
                          className={`shrink-0 px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-50 ${
                            e.paid ? (darkMode ? 'bg-gray-600 text-gray-200' : 'bg-gray-100 text-gray-600') : 'bg-green-600 text-white hover:bg-green-700'}`}
                        >
                          {e.paid ? 'Undo' : 'Paid ✓'}
                        </button>
                        {canDelete && <button
                          disabled={busy}
                          onClick={() => remove(e)}
                          title="Delete"
                          className={`shrink-0 px-2 py-2 rounded-lg text-sm disabled:opacity-50 ${darkMode ? 'text-red-300 hover:bg-gray-600' : 'text-red-500 hover:bg-red-50'}`}
                        >
                          🗑️
                        </button>}
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  /* ---------- list of categories ("contacts") ---------- */
  const hasLegacy = (totals[LEGACY]?.count || 0) + (totals[LEGACY]?.paid || 0) > 0
  const sorted = [...categories, ...(hasLegacy ? [LEGACY] : [])]
    .filter(c => c === LEGACY || matches(c, search))
    .sort((a, b) => (totals[b]?.unpaid || 0) - (totals[a]?.unpaid || 0) || a.localeCompare(b, 'ru'))
  return (
    <div>
      <div className={`${card} rounded-xl shadow-sm p-4 sm:p-5 mb-4 flex items-center justify-between`}>
        <div>
          <p className={`text-sm ${mute}`}>Total debt (all contacts)</p>
          <p className="text-2xl font-bold text-orange-600">{money(grand)}</p>
        </div>
        <span className="text-3xl">💰</span>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search contact: Шерзод / Sherzod / loader..."
        className={`w-full mb-3 border rounded-lg px-4 py-2 text-sm ${darkMode ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'border-gray-300 text-gray-900'}`}
      />

      {loading ? (
        <p className={`text-center py-10 ${mute}`}>Loading...</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {sorted.map(c => {
            const t = totals[c] || { unpaid: 0, paid: 0, count: 0 }
            return (
              <button key={c} onClick={() => { setOpen(c); setFilter('unpaid') }}
                className={`${card} rounded-xl shadow-sm p-4 text-left hover:ring-2 hover:ring-blue-400 transition`}>
                <div className="flex items-center justify-between">
                  <span className={`font-semibold ${ink}`}>{c === LEGACY ? LEGACY_NAME : c}</span>
                  <span className={`text-xs ${mute}`}>{t.count > 0 ? `${t.count} unpaid` : 'no debt'}</span>
                </div>
                <p className={`mt-2 text-xl font-bold ${t.unpaid > 0 ? 'text-orange-600' : 'text-green-600'}`}>{money(t.unpaid)}</p>
                <p className={`text-xs ${mute}`}>Paid: {money(t.paid)}</p>
              </button>
            )
          })}
        </div>
      )}

      {canDelete && <div className="flex gap-2 mt-5">
        <input value={newCat} onChange={e => setNewCat(e.target.value)} placeholder="New contact (e.g. Role - Name)"
          className={`flex-1 min-w-0 border rounded-lg px-3 py-2 text-sm ${darkMode ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'border-gray-300 text-gray-900'}`} />
        <button onClick={addCategory} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 rounded-lg">+ Add</button>
      </div>}
    </div>
  )
}
