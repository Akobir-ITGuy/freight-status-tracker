'use client'

import { useState, useEffect } from 'react'
import { formatFlight } from '@/lib/flight'
import PushToggle from '@/app/components/PushToggle'
import DetailsButton from '@/app/components/DetailsButton'
import ExpensesSection from '@/app/components/ExpensesSection'
import ActivityLog from '@/app/components/ActivityLog'
import CopyButton from '@/app/components/CopyButton'
import BrandMark from '@/app/components/BrandMark'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import TrucksSection from '../components/TrucksSection'

export default function ManagerPage() {
  const [shipments, setShipments] = useState<any[]>([])
  const [specialists, setSpecialists] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeSection, setActiveSection] = useState('active')
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('darkMode') === 'true'
    }
    return true
  })
  const [currentUser, setCurrentUser] = useState<any>(null)
  const router = useRouter()

  useEffect(() => {
    fetchData()
    fetchCurrentUser()
  }, [])

  // Auto-refresh: every 20 s while the tab is visible, and right when it is opened again
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') fetchData() }
    const timer = setInterval(refresh, 20000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [])

  const fetchCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data } = await supabase
        .from('users')
        .select('full_name, role, team')
        .eq('id', user.id)
        .single()
      setCurrentUser(data)
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  const fetchData = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: me } = await supabase.from('users').select('role').eq('id', user.id).single()
    // Ops manager sees everything; a specialist sees only AWBs assigned to them
    let q = supabase
      .from('shipments')
      .select('*, expenses(*)')
      .eq('sheet_cancelled', false)
      .order('created_at', { ascending: false })
    if (me?.role === 'ops_specialist') q = q.eq('assigned_specialist', user.id)
    const { data: shipmentsData } = await q

    const { data: specialistsData } = await supabase
      .from('users')
      .select('id, full_name')
      .eq('role', 'ops_specialist')

    setShipments(shipmentsData || [])
    setSpecialists(specialistsData || [])
    setLoading(false)
  }

  const assignSpecialist = async (shipmentId: string, specialistId: string) => {
    await supabase
      .from('shipments')
      .update({ assigned_specialist: specialistId })
      .eq('id', shipmentId)
    if (specialistId) {
      // push to the specialist who just got the task (does not block the UI)
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (!session) return
        fetch('/api/push/assigned', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ shipment_id: shipmentId }),
        }).catch(() => {})
      })
    }
    fetchData()
  }

  const updateStatus = async (shipmentId: string, status: string) => {
    await supabase
      .from('shipments')
      .update({ status })
      .eq('id', shipmentId)
    fetchData()
  }

  const deleteShipment = async (shipmentId: string) => {
    if (!confirm('Are you sure you want to delete this AWB?')) return
    await supabase.from('expenses').delete().eq('shipment_id', shipmentId)
    await supabase.from('documents').delete().eq('shipment_id', shipmentId)
    await supabase.from('shipment_logs').delete().eq('shipment_id', shipmentId)
    await supabase.from('shipment_statuses').delete().eq('shipment_id', shipmentId)
    await supabase.from('shipments').delete().eq('id', shipmentId)
    fetchData()
  }

  const statusLabels: any = {
    shipment_confirmed: 'Shipment Confirmed',
    arrived_at_wh: 'Arrived at W/H',
    departed_from_wh: 'Departed from W/H',
    arrived_cn_kz: 'Arrived at CN/KZ Border',
    arrived_kz_uz: 'Heading KZ/UZ Border',
    heading_to_tas: 'Heading to TAS',
    at_airport: 'At Airport',
    departed: 'Departed',
    arrived_destination: 'Arrived at Destination',
    completed: 'Completed',
    postponed: 'Postponed'
  }

  const statusColors: any = {
    shipment_confirmed: 'bg-yellow-100 text-yellow-800',
    arrived_at_wh: 'bg-yellow-100 text-yellow-800',
    departed_from_wh: 'bg-yellow-100 text-yellow-800',
    arrived_cn_kz: 'bg-red-100 text-red-800',
    arrived_kz_uz: 'bg-orange-100 text-orange-800',
    heading_to_tas: 'bg-green-100 text-green-800',
    at_airport: 'bg-indigo-100 text-indigo-800',
    departed: 'bg-cyan-100 text-cyan-800',
    arrived_destination: 'bg-emerald-100 text-emerald-800',
    completed: 'bg-gray-100 text-gray-800',
    postponed: 'bg-red-100 text-red-800'
  }

  const role = currentUser?.role
  const isManager = role === 'ops_manager' || role === 'admin'
  const isAdmin = role === 'admin'
  const isSales = role === 'sales'
  const isFinance = role === 'finance'
  const canEditStatus = isManager || role === 'ops_specialist'
  const [search, setSearch] = useState('')
  const opsStatuses = ['heading_to_tas', 'at_airport', 'departed', 'arrived_destination', 'completed', 'postponed']
  // A shipment is visible to Ops once it is ops-status OR synced from the sheet (Ops tick = visible)
  const activeShipments = shipments.filter(s => (isSales || opsStatuses.includes(s.status) || s.sheet_no) && s.status !== 'completed')
  const completedShipments = shipments.filter(s => s.status === 'completed')

  const filterShipments = (data: any[]) => {
    if (!search) return data
    return data.filter(s =>
      s.tracking_number?.toLowerCase().includes(search.toLowerCase()) ||
      s.sales_rep_name?.toLowerCase().includes(search.toLowerCase()) ||
      s.client_name?.toLowerCase().includes(search.toLowerCase()) ||
      s.origin?.toLowerCase().includes(search.toLowerCase()) ||
      s.destination?.toLowerCase().includes(search.toLowerCase())
    )
  }

  const menuItemsAll = [
    { id: 'active', label: 'Active Shipments', icon: '📦' },
    { id: 'completed', label: 'Completed Shipments', icon: '✅' },
    { id: 'trucks', label: 'Trucks', icon: '🚛' },
    { id: 'expenses', label: 'Expenses', icon: '💰' },
    { id: 'guide', label: 'User Guide', icon: '📖' },
    { id: 'feedback', label: 'Feedback', icon: '💬' },
    ...(isAdmin ? [{ id: 'log', label: 'Activity Log', icon: '🕑' }] : []),
  ]
  const menuItems = menuItemsAll.filter(m =>
    isSales ? !['expenses', 'log'].includes(m.id)
    : isFinance ? m.id !== 'log'
    : m.id === 'expenses' ? (isManager || isFinance) : true)

  const fmtDate = (d?: string) =>
    d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
  const txtColor = darkMode ? 'text-white' : 'text-gray-900'
  const selectColor = darkMode ? 'bg-gray-600 border-gray-500 text-white' : 'bg-white border-gray-200 text-gray-700'

  const weightCell = (s: any) => (
    <>
      {s.weight_kg} kg
      {s.ops_weight_kg != null && Number(s.ops_weight_kg) !== Number(s.weight_kg) && (
        <span className="block text-xs text-orange-500">Ops: {s.ops_weight_kg} kg</span>
      )}
    </>
  )

  const statusControl = (s: any, editable: boolean, big = false) =>
    editable && canEditStatus ? (
      <select
        value={s.status}
        onChange={(e) => updateStatus(s.id, e.target.value)}
        className={`border rounded-lg px-2 ${big ? 'text-base py-2' : 'text-sm py-1'} ${selectColor}`}
      >
        {Object.entries(statusLabels)
          .filter(([value]) => opsStatuses.includes(value) || value === s.status)
          .map(([value, label]) => (
            <option key={value} value={value}>{label as string}</option>
          ))}
      </select>
    ) : (
      <span className={`text-xs px-2 py-1 rounded-full font-medium ${statusColors[s.status]}`}>
        {statusLabels[s.status]}
      </span>
    )

  const expensesText = (s: any) =>
    s.expenses?.length > 0
      ? s.expenses.reduce((sum: number, e: any) => sum + e.amount, 0).toLocaleString() + ' UZS'
      : '—'

  const handlerControl = (s: any, editable: boolean, big = false) =>
    editable && isManager && !isSales ? (
      <select
        value={s.assigned_specialist || ''}
        onChange={(e) => assignSpecialist(s.id, e.target.value)}
        className={`border rounded-lg px-2 ${big ? 'text-base py-2 w-full' : 'text-sm py-1'} ${darkMode ? 'bg-gray-600 border-gray-500 text-white' : 'border-gray-200 text-gray-700'}`}
      >
        <option value="">Not assigned</option>
        {specialists.map((sp) => (
          <option key={sp.id} value={sp.id}>{sp.full_name}</option>
        ))}
      </select>
    ) : (
      <span className={`text-sm ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
        {specialists.find(sp => sp.id === s.assigned_specialist)?.full_name || '—'}
      </span>
    )

  const clip = (t: string, n: number) => (n > 0 && t.length > n ? t.substring(0, n) + '...' : t)
  const notesCell = (s: any, max: number) => (
    <>
      {s.ops_note && (
        <span className="block text-xs text-blue-500 font-normal" title={s.ops_note}>
          Task: {clip(s.ops_note, max)}
        </span>
      )}
      {s.notes ? clip(s.notes, max) : (s.ops_note ? '' : '—')}
    </>
  )

  const deleteControl = (s: any) =>
    !isManager ? null : s.sheet_no ? (
      <span className="text-xs text-gray-400" title="Synced from Google Sheets: remove the Ops tick in the sheet instead">📋</span>
    ) : (
      <button
        onClick={() => deleteShipment(s.id)}
        className="text-red-500 hover:text-red-600 text-sm font-medium"
      >
        🗑️
      </button>
    )

  const field = (label: string, value: any) => (
    <div>
      <p className="text-xs text-gray-400">{label}</p>
      <p className={`text-sm font-medium ${txtColor}`}>{value}</p>
    </div>
  )

  const renderTable = (data: any[], showStatusDropdown: boolean) => (
    <>
      {/* Phone: cards */}
      <div className="md:hidden flex flex-col gap-3">
        {loading ? (
          <p className="text-center py-10 text-gray-400">Loading...</p>
        ) : data.length === 0 ? (
          <p className="text-center py-10 text-gray-400">No AWBs yet</p>
        ) : (
          data.map((s) => (
            <div
              key={s.id}
              className={`rounded-xl shadow-sm p-4 ${darkMode ? 'bg-gray-700' : 'bg-white'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className={`font-bold break-all ${txtColor}`}>{s.tracking_number}</p>
                  <div className="mt-1 flex items-center gap-2" onClick={(e) => e.stopPropagation()}><CopyButton text={s.tracking_number} /><DetailsButton id={s.id} /></div>
                  {s.client_name && <p className="text-sm text-gray-400 truncate">{s.client_name}</p>}
                </div>
                <div className="shrink-0" onClick={(e) => e.stopPropagation()}>{deleteControl(s)}</div>
              </div>
              <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                {statusControl(s, showStatusDropdown, true)}
              </div>
              <div className="grid grid-cols-3 gap-x-3 gap-y-3 mt-3">
                {field('Sales', s.sales_rep_name || '—')}
                {field('Dest', s.destination)}
                {field('STD', fmtDate(s.estimated_departure))}
                {field('Flight', formatFlight(s))}
                {field('Pcs', s.pcs || '—')}
                {field('GW', weightCell(s))}
              </div>
              {!isSales && <div className="mt-3">
                <p className="text-xs text-gray-400">Expenses</p>
                <p className="text-sm font-medium text-orange-600">{expensesText(s)}</p>
              </div>}
              <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                <p className="text-xs text-gray-400 mb-1">Handler</p>
                {handlerControl(s, showStatusDropdown, true)}
              </div>
              {(s.notes || s.ops_note) && (
                <div className={`mt-3 text-sm ${txtColor}`}>
                  <p className="text-xs text-gray-400">Notes</p>
                  {notesCell(s, 120)}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Desktop: table */}
      <div className={`hidden md:block rounded-xl shadow-sm overflow-hidden ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max">
            <thead className={`border-b ${darkMode ? 'bg-gray-800' : 'bg-gray-50'}`}>
              <tr>
                {['AWB', 'Sales', 'DEST', 'STD', 'Flight', 'Pcs', 'GW', 'Status', ...(isSales ? [] : ['Expenses']), 'Handler', 'Notes', ''].filter(Boolean).map(h => (
                  <th key={h} className={`text-left px-6 py-3 text-sm font-bold ${txtColor}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className={`divide-y ${darkMode ? 'divide-gray-600' : 'divide-gray-100'}`}>
              {loading ? (
                <tr><td colSpan={12} className="text-center py-10 text-gray-400">Loading...</td></tr>
              ) : data.length === 0 ? (
                <tr><td colSpan={12} className="text-center py-10 text-gray-400">No AWBs yet</td></tr>
              ) : (
                data.map((s) => (
                  <tr key={s.id} className={darkMode ? 'hover:bg-gray-600' : 'hover:bg-gray-50'}>
                    <td className={`px-6 py-4 font-medium ${txtColor}`}>
                      <div className="flex items-center gap-2">
                        <span>{s.tracking_number}</span>
                        <CopyButton text={s.tracking_number} />
                        <DetailsButton id={s.id} />
                      </div>
                    </td>
                    <td className={`px-6 py-4 text-sm font-medium ${txtColor}`}>{s.sales_rep_name || '—'}</td>
                    <td className={`px-6 py-4 text-sm font-medium ${txtColor}`}>{s.destination}</td>
                    <td className={`px-6 py-4 text-sm font-medium ${txtColor}`}>{fmtDate(s.estimated_departure)}</td>
                    <td className={`px-6 py-4 text-sm font-medium ${txtColor}`}>{formatFlight(s)}</td>
                    <td className={`px-6 py-4 text-sm font-medium ${txtColor}`}>{s.pcs || '—'}</td>
                    <td className={`px-6 py-4 text-sm font-medium ${txtColor}`}>{weightCell(s)}</td>
                    <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>{statusControl(s, showStatusDropdown)}</td>
                    {!isSales && <td className="px-6 py-4 text-sm font-medium text-orange-600" onClick={(e) => e.stopPropagation()}>{expensesText(s)}</td>}
                    <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>{handlerControl(s, showStatusDropdown)}</td>
                    <td className={`px-6 py-4 text-sm font-medium ${txtColor}`} onClick={(e) => e.stopPropagation()}>{notesCell(s, 30)}</td>
                    <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>{deleteControl(s)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )

  return (
    <div className={`min-h-screen ${darkMode ? 'bg-gray-800' : 'bg-gray-50'}`}>
      <div className={`border-b px-3 sm:px-8 py-3 sm:py-4 flex items-center justify-between gap-2 ${darkMode ? 'bg-gray-900 border-gray-700' : 'bg-white'}`}>
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className={`flex flex-col gap-1 p-2 rounded-lg transition-colors ${darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-100'}`}
          >
            <span className={`w-5 h-0.5 block ${darkMode ? 'bg-gray-300' : 'bg-gray-700'}`}></span>
            <span className={`w-5 h-0.5 block ${darkMode ? 'bg-gray-300' : 'bg-gray-700'}`}></span>
            <span className={`w-5 h-0.5 block ${darkMode ? 'bg-gray-300' : 'bg-gray-700'}`}></span>
          </button>
          <BrandMark dark={darkMode} />
        </div>
        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          {currentUser && (
            <span className={`hidden md:inline text-sm font-medium ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
              👤 {currentUser.full_name}
            </span>
          )}
          <PushToggle darkMode={darkMode} />
          <button
            onClick={() => {
              const newMode = !darkMode
              setDarkMode(newMode)
              localStorage.setItem('darkMode', String(newMode))
            }}
            title={darkMode ? 'Light mode' : 'Dark mode'}
            aria-label={darkMode ? 'Light mode' : 'Dark mode'}
            className={`w-10 h-10 flex items-center justify-center rounded-lg text-lg transition-colors ${darkMode ? 'bg-gray-700 hover:bg-gray-600' : 'bg-gray-100 hover:bg-gray-200'}`}
          >
            {darkMode ? '☀️' : '🌙'}
          </button>
          <button
            onClick={handleLogout}
            title="Logout"
            aria-label="Logout"
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-red-100 text-red-600 hover:bg-red-200 transition-colors"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </button>
        </div>
      </div>

      <div className="flex">
        {menuOpen && (
          <div className="fixed inset-0 z-30 bg-black/30 md:bg-transparent" onClick={() => setMenuOpen(false)} />
        )}
        {menuOpen && (
          <div className={`fixed md:relative inset-y-0 left-0 z-40 w-64 min-h-screen border-r shadow-lg md:shadow-sm ${darkMode ? 'bg-gray-900 border-gray-700' : 'bg-white'}`}>
            <nav className="p-4 flex flex-col gap-1">
              {menuItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => { setActiveSection(item.id); setMenuOpen(false) }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${
                    item.id === 'log' ? 'mt-10 text-xs opacity-60 hover:opacity-100 py-2 ' : ''}${
                    activeSection === item.id
                      ? 'bg-blue-50 text-blue-700 font-medium'
                      : darkMode ? 'text-gray-300 hover:bg-gray-800' : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </div>
        )}

        <div className="flex-1 min-w-0 p-3 sm:p-8">
          {activeSection === 'active' && (
            <>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 mb-4">
                <h2 className={`text-lg font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Active Shipments</h2>
                <input
                  type="text"
                  placeholder="Search by AWB, client, route..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`border rounded-lg px-4 py-2 text-sm w-full sm:w-72 focus:outline-none focus:ring-2 focus:ring-blue-500 ${darkMode ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'border-gray-300 text-gray-900'}`}
                />
              </div>
              {renderTable(filterShipments(activeShipments), true)}
            </>
          )}

          {activeSection === 'completed' && (
            <>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 mb-4">
                <h2 className={`text-lg font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Completed Shipments</h2>
                <input
                  type="text"
                  placeholder="Search by AWB, client, route..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`border rounded-lg px-4 py-2 text-sm w-full sm:w-72 focus:outline-none focus:ring-2 focus:ring-blue-500 ${darkMode ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'border-gray-300 text-gray-900'}`}
                />
              </div>
              {renderTable(filterShipments(completedShipments), false)}
            </>
          )}

          {activeSection === 'expenses' && (
            <ExpensesSection darkMode={darkMode} currentUser={currentUser} />
          )}

          {activeSection === 'trucks' && (
            <TrucksSection darkMode={darkMode} currentUser={currentUser} />
          )}

          {activeSection === 'log' && isAdmin && <ActivityLog darkMode={darkMode} />}

          {activeSection === 'guide' && (
            <div className={`rounded-xl shadow-sm p-10 text-center max-w-lg mx-auto ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
              <p className="text-5xl mb-4">📖</p>
              <h2 className={`text-xl font-semibold mb-4 ${darkMode ? 'text-white' : 'text-gray-900'}`}>User Guide</h2>
              <div className={`rounded-lg p-4 mb-4 ${darkMode ? 'bg-yellow-900/30 border border-yellow-700' : 'bg-yellow-50 border border-yellow-200'}`}>
                <p className="text-yellow-600 text-sm font-medium">⚠️ Beta Version</p>
              </div>
              <p className={`text-sm leading-relaxed ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                This is a Test Product and has not been officially released yet. If you have access to it, please refer to <span className="font-semibold">Akobir</span> regarding the usage of this application.
              </p>
            </div>
          )}

          {activeSection === 'feedback' && (
            <div className={`rounded-xl shadow-sm p-10 text-center max-w-lg mx-auto ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
              <p className="text-5xl mb-4">💬</p>
              <h2 className={`text-xl font-semibold mb-4 ${darkMode ? 'text-white' : 'text-gray-900'}`}>Feedback</h2>
              <p className={`text-sm leading-relaxed mb-6 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                Should you have any questions or feedback, please reach out to:
              </p>
              <div className={`rounded-lg p-4 ${darkMode ? 'bg-gray-600' : 'bg-gray-50'}`}>
                <p className={`font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Akobir Yuldashev</p>
                <button
                  onClick={() => window.location.href = 'mailto:ayuldashev@gmail.com'}
                  className="text-blue-500 hover:text-blue-600 text-sm font-medium"
                >
                  ayuldashev@gmail.com
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}