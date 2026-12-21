'use client'

import { useState, useEffect } from 'react'
import PushToggle from '@/app/components/PushToggle'
import DetailsButton from '@/app/components/DetailsButton'
import CopyButton from '@/app/components/CopyButton'
import { supabase } from '@/lib/supabase'
import TrucksSection from '../components/TrucksSection'
import { useRouter } from 'next/navigation'

const OPS_STATUSES = ['heading_to_tas', 'at_airport', 'departed', 'arrived_destination', 'completed', 'postponed']

export default function SpecialistPage() {
  const [shipments, setShipments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string>('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('darkMode') === 'true'
    }
    return true
  })
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [activeSection, setActiveSection] = useState('active')
  const router = useRouter()

  useEffect(() => {
    getUser()
  }, [])

  // Auto-refresh: every 20 s while the tab is visible, and right when it is opened again
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') { if (userId) fetchShipments(userId) } }
    const timer = setInterval(refresh, 20000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [userId])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  const getUser = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      setUserId(user.id)
      fetchShipments(user.id)
      const { data } = await supabase
        .from('users')
        .select('full_name, role, team')
        .eq('id', user.id)
        .single()
      setCurrentUser(data)
    }
  }

  const fetchShipments = async (uid: string) => {
    const { data } = await supabase
      .from('shipments')
      .select('*')
      .eq('assigned_specialist', uid)
      .eq('sheet_cancelled', false)
      .or(`status.in.(${OPS_STATUSES.join(',')}),sheet_no.not.is.null`)
      .order('created_at', { ascending: false })
    setShipments(data || [])
    setLoading(false)
  }

  const updateStatus = async (shipmentId: string, status: string) => {
    await supabase
      .from('shipments')
      .update({ status })
      .eq('id', shipmentId)
    fetchShipments(userId)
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

  const activeShipments = shipments.filter(s => s.status !== 'completed')
  const completedShipments = shipments.filter(s => s.status === 'completed')

  const menuItems = [
    { id: 'active', label: 'Active Shipments', icon: '📦' },
    { id: 'completed', label: 'Completed Shipments', icon: '✅' },
    { id: 'trucks', label: 'Trucks', icon: '🚛' },
    { id: 'guide', label: 'User Guide', icon: '📖' },
    { id: 'feedback', label: 'Feedback', icon: '💬' },
  ]

  const renderTable = (data: any[], showDropdown: boolean) => (
    <>
    {/* Phone: cards */}
    <div className="md:hidden flex flex-col gap-3">
      {loading ? (
        <p className="text-center py-10 text-gray-400">Loading...</p>
      ) : data.length === 0 ? (
        <p className="text-center py-10 text-gray-400">No AWBs assigned yet</p>
      ) : (
        data.map((s) => (
          <div
            key={s.id}
            className={`rounded-xl shadow-sm p-4 ${darkMode ? 'bg-gray-700' : 'bg-white'}`}
          >
            <p className={`font-bold break-all ${darkMode ? 'text-white' : 'text-gray-900'}`}>{s.tracking_number}</p>
            <div className="mt-1 flex items-center gap-2" onClick={(e) => e.stopPropagation()}><CopyButton text={s.tracking_number} /><DetailsButton id={s.id} /></div>
            {s.client_name && <p className="text-sm text-gray-400 truncate">{s.client_name}</p>}
            <div className="mt-3" onClick={(e) => e.stopPropagation()}>
              {showDropdown ? (
                <select
                  value={s.status}
                  onChange={(e) => updateStatus(s.id, e.target.value)}
                  className={`text-base border rounded-lg px-2 py-2 ${darkMode ? 'bg-gray-600 border-gray-500 text-white' : 'bg-white border-gray-200 text-gray-700'}`}
                >
                  {Object.entries(statusLabels)
                    .filter(([value]) => value !== 'completed' && (OPS_STATUSES.includes(value) || value === s.status))
                    .map(([value, label]) => (
                      <option key={value} value={value}>{label as string}</option>
                    ))}
                </select>
              ) : (
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${statusColors[s.status]}`}>
                  {statusLabels[s.status]}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-x-3 gap-y-3 mt-3">
              {[
                ['Sales', s.sales_rep_name || '—'],
                ['Dest', s.destination],
                ['STD', s.estimated_departure ? new Date(s.estimated_departure).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—'],
                ['Flight', s.flight_number || '—'],
                ['Pcs', s.pcs || '—'],
              ].map(([l, v]) => (
                <div key={l as string}>
                  <p className="text-xs text-gray-400">{l}</p>
                  <p className={`text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>{v}</p>
                </div>
              ))}
              <div>
                <p className="text-xs text-gray-400">GW</p>
                <p className={`text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                  {s.weight_kg} kg
                  {s.ops_weight_kg != null && Number(s.ops_weight_kg) !== Number(s.weight_kg) && (
                    <span className="block text-xs text-orange-500">Ops: {s.ops_weight_kg} kg</span>
                  )}
                </p>
              </div>
            </div>
            {(s.notes || s.ops_note) && (
              <div className={`mt-3 text-sm ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                <p className="text-xs text-gray-400">Notes</p>
                {s.ops_note && <span className="block text-xs text-blue-500">Task: {s.ops_note}</span>}
                {s.notes}
              </div>
            )}
          </div>
        ))
      )}
    </div>

    {/* Desktop: table */}
    <div className={`hidden md:block rounded-xl shadow-sm overflow-hidden ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
      <div className="overflow-x-auto">
      <table className="w-full">
        <thead className={`border-b ${darkMode ? 'bg-gray-800' : 'bg-gray-50'}`}>
          <tr>
            {['AWB', 'Sales', 'DEST', 'STD', 'Flight', 'Pcs', 'GW', 'Status', 'Notes'].map(h => (
              <th key={h} className={`text-left px-6 py-3 text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className={`divide-y ${darkMode ? 'divide-gray-600' : 'divide-gray-100'}`}>
          {loading ? (
            <tr><td colSpan={9} className="text-center py-10 text-gray-400">Loading...</td></tr>
          ) : data.length === 0 ? (
            <tr><td colSpan={9} className="text-center py-10 text-gray-400">No AWBs assigned yet</td></tr>
          ) : (
            data.map((s) => (
              <tr key={s.id} className={darkMode ? 'hover:bg-gray-600' : 'hover:bg-gray-50'}>
                <td className={`px-6 py-4 font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                  <div className="flex items-center gap-2">
                    <span>{s.tracking_number}</span>
                    <CopyButton text={s.tracking_number} />
                    <DetailsButton id={s.id} />
                  </div>
                </td>
                <td className={`px-6 py-4 text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>{s.sales_rep_name || '—'}</td>
                <td className={`px-6 py-4 text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>{s.destination}</td>
                <td className={`px-6 py-4 text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                  {s.estimated_departure ? new Date(s.estimated_departure).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                </td>
                <td className={`px-6 py-4 text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>{s.flight_number || '—'}</td>
                <td className={`px-6 py-4 text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>{s.pcs || '—'}</td>
                <td className={`px-6 py-4 text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>{s.weight_kg} kg{s.ops_weight_kg != null && Number(s.ops_weight_kg) !== Number(s.weight_kg) && (<span className="block text-xs text-orange-500">Ops: {s.ops_weight_kg} kg</span>)}</td>
                <td className="px-6 py-4">
                  {showDropdown ? (
                    <select
                      value={s.status}
                      onChange={(e) => updateStatus(s.id, e.target.value)}
                      className={`text-sm border rounded-lg px-2 py-1 ${darkMode ? 'bg-gray-600 border-gray-500 text-white' : 'bg-white border-gray-200 text-gray-700'}`}
                    >
                      {Object.entries(statusLabels)
                        .filter(([value]) => value !== 'completed' && (OPS_STATUSES.includes(value) || value === s.status))
                        .map(([value, label]) => (
                          <option key={value} value={value}>{label as string}</option>
                        ))}
                    </select>
                  ) : (
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${statusColors[s.status]}`}>
                      {statusLabels[s.status]}
                    </span>
                  )}
                </td>
                <td className={`px-6 py-4 text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                  {s.ops_note && (
                    <span className="block text-xs text-blue-500 font-normal" title={s.ops_note}>
                      Task: {s.ops_note.substring(0, 30) + (s.ops_note.length > 30 ? '...' : '')}
                    </span>
                  )}
                  {s.notes ? s.notes.substring(0, 30) + (s.notes.length > 30 ? '...' : '') : (s.ops_note ? '' : '—')}
                </td>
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

      {/* Header */}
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
          <h1 className={`text-base sm:text-2xl font-bold truncate ${darkMode ? 'text-white' : 'text-gray-900'}`}>
            Freight Status Tracker
          </h1>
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
            className={`px-2 sm:px-3 py-2 rounded-lg text-sm font-medium transition-colors ${darkMode ? 'bg-gray-700 text-yellow-400 hover:bg-gray-600' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            {darkMode ? '☀️ Light' : '🌙 Dark'}
          </button>
          <button
            onClick={handleLogout}
            className="px-2 sm:px-3 py-2 rounded-lg text-sm font-medium bg-red-100 text-red-600 hover:bg-red-200 transition-colors"
          >
            🚪 Logout
          </button>
        </div>
      </div>

      <div className="flex">
        {/* Sidebar */}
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

        {/* Main Content */}
        <div className="flex-1 min-w-0 p-3 sm:p-8">
          {activeSection === 'active' && (
            <>
              <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-4 sm:mb-6">
                {[
                  { label: 'Total Active', value: activeShipments.length, color: darkMode ? 'text-white' : 'text-gray-900' },
                  { label: 'In Progress', value: activeShipments.filter(s => ['at_airport', 'departed'].includes(s.status)).length, color: 'text-orange-500' },
                  { label: 'Heading to TAS', value: activeShipments.filter(s => s.status === 'heading_to_tas').length, color: 'text-green-500' },
                ].map((stat) => (
                  <div key={stat.label} className={`rounded-xl p-3 sm:p-5 shadow-sm ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
                    <p className={`text-sm ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{stat.label}</p>
                    <p className={`text-2xl sm:text-3xl font-bold ${stat.color}`}>{stat.value}</p>
                  </div>
                ))}
              </div>
              <h2 className={`text-lg font-semibold mb-4 ${darkMode ? 'text-white' : 'text-gray-900'}`}>My Active Shipments</h2>
              {renderTable(activeShipments, true)}
            </>
          )}

          {activeSection === 'completed' && (
            <>
              <h2 className={`text-lg font-semibold mb-4 ${darkMode ? 'text-white' : 'text-gray-900'}`}>Completed Shipments</h2>
              {renderTable(completedShipments, false)}
            </>
          )}

          {activeSection === 'trucks' && (
            <TrucksSection darkMode={darkMode} currentUser={currentUser} />
          )}

          {activeSection === 'guide' && (
            <div className={`rounded-xl shadow-sm p-10 text-center ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
              <p className="text-4xl mb-4">📖</p>
              <h2 className={`text-xl font-semibold mb-2 ${darkMode ? 'text-white' : 'text-gray-900'}`}>User Guide</h2>
              <p className="text-gray-400">Coming soon...</p>
            </div>
          )}

          {activeSection === 'feedback' && (
            <div className={`rounded-xl shadow-sm p-10 text-center ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
              <p className="text-4xl mb-4">💬</p>
              <h2 className={`text-xl font-semibold mb-2 ${darkMode ? 'text-white' : 'text-gray-900'}`}>Feedback</h2>
              <p className="text-gray-400">Coming soon...</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}