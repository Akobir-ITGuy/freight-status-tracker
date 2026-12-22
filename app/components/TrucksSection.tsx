'use client'

import { useState, useEffect } from 'react'
import ContactPicker from '@/app/components/ContactPicker'
import { supabase } from '@/lib/supabase'

// Weight used for cost distribution: the actual weight entered by Ops, otherwise the booked weight
const effWeight = (s: any) => (Number(s.ops_weight_kg) > 0 ? Number(s.ops_weight_kg) : Number(s.weight_kg) || 0)

interface TrucksSectionProps {
  darkMode: boolean
  currentUser: any
}

export default function TrucksSection({ darkMode, currentUser }: TrucksSectionProps) {
  const [trucks, setTrucks] = useState<any[]>([])
  const [shipments, setShipments] = useState<any[]>([])
  const [truckShipments, setTruckShipments] = useState<{[key: string]: any[]}>({})
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [showExpenseForm, setShowExpenseForm] = useState(false)
  const [selectedTruck, setSelectedTruck] = useState<any>(null)
  const [activeTab, setActiveTab] = useState('active')
  const [categories, setCategories] = useState<string[]>([])
  const [confirmUnload, setConfirmUnload] = useState<{ truck: any; to: 'unloaded' | 'loading' } | null>(null)

  const [truckForm, setTruckForm] = useState({
    truck_number: '',
    truck_reference: '',
    departure_date: '',
    arrival_date: ''
  })

  const [expenseForm, setExpenseForm] = useState({
    category: '',
    amount: '',
    description: ''
  })

  useEffect(() => {
    fetchTrucks()
    fetchShipments()
    supabase.from('expense_categories').select('name').order('name').then(({ data }) => {
      if (data && data.length) setCategories(data.map((c: any) => c.name))
    })
  }, [])

  const fetchTrucks = async () => {
    const { data } = await supabase
      .from('trucks')
      .select('*, truck_expenses(*)')
      .order('created_at', { ascending: false })
    setTrucks(data || [])

    if (data) {
      const truckShipmentsMap: {[key: string]: any[]} = {}
      for (const truck of data) {
        const { data: sData } = await supabase
          .from('shipments')
          .select('*')
          .eq('truck_id', truck.id)
        truckShipmentsMap[truck.id] = sData || []
      }
      setTruckShipments(truckShipmentsMap)
    }
    setLoading(false)
  }

  const [shipmentSearch, setShipmentSearch] = useState<{[key: string]: string}>({})

  const fetchShipments = async () => {
    const { data } = await supabase
      .from('shipments')
      .select('*')
      .is('truck_id', null)
      .not('status', 'eq', 'completed')
    setShipments(data || [])
  }

  const createTruck = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('trucks').insert({
      truck_number: truckForm.truck_number,
      truck_reference: truckForm.truck_reference,
      origin: 'China',
      destination: 'Tashkent',
      departure_date: truckForm.departure_date,
      arrival_date: truckForm.arrival_date,
      created_by: user?.id
    })
    if (!error) {
      setShowForm(false)
      setTruckForm({ truck_number: '', truck_reference: '', departure_date: '', arrival_date: '' })
      fetchTrucks()
    }
  }

  const addExpense = async () => {
    if (!selectedTruck) return
    const amount = parseFloat(String(expenseForm.amount).replace(/\s/g, '').replace(',', '.'))
    if (!expenseForm.category) { alert('Select a contact from the list'); return }
    if (!(amount > 0)) { alert('Enter the amount'); return }
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { alert('Your session has expired. Please log in again.'); window.location.href = '/'; return }
    const { error } = await supabase.from('truck_expenses').insert({
      truck_id: selectedTruck.id,
      category: expenseForm.category,
      amount,
      currency: 'UZS',
      description: expenseForm.description,
      created_by: session.user.id
    })
    if (error) { alert('Expense was NOT saved: ' + error.message); return }
    setExpenseForm({ category: '', amount: '', description: '' })
    fetchTrucks()
  }

  const assignShipment = async (shipmentId: string, truckId: string) => {
    await supabase.from('shipments').update({ truck_id: truckId }).eq('id', shipmentId)
    fetchShipments()
    fetchTrucks()
  }

  const removeShipment = async (shipmentId: string) => {
    await supabase.from('shipments').update({ truck_id: null }).eq('id', shipmentId)
    fetchShipments()
    fetchTrucks()
  }

  const deleteTruck = async (truckId: string) => {
    if (isSales && (truckShipments[truckId] || []).some(x => x.team !== currentUser?.team)) { alert('This truck has AWBs of other teams and cannot be deleted.'); return }
    if (isSales && trucks.find(t => t.id === truckId)?.status === 'unloaded') { alert('This truck is already unloaded and cannot be deleted.'); return }
    const { data: tes } = await supabase.from('truck_expenses').select('id').eq('truck_id', truckId)
    const teIds = (tes || []).map((x: any) => x.id)
    if (teIds.length) {
      const { data: shares } = await supabase.from('expenses').select('id').in('truck_expense_id', teIds).limit(1)
      if (shares && shares.length) {
        alert('This truck cannot be deleted: its expenses are already split over AWBs. Delete those expenses in the Expenses section first.')
        return
      }
    }
    if (!confirm('Are you sure you want to delete this truck? All assigned AWBs will be unassigned.')) return
    const assignedShipments = truckShipments[truckId] || []
    for (const s of assignedShipments) {
      await supabase.from('shipments').update({ truck_id: null }).eq('id', s.id)
    }
    await supabase.from('truck_expenses').delete().eq('truck_id', truckId)
    const { error } = await supabase.from('trucks').delete().eq('id', truckId)
    if (error) alert('Truck was NOT deleted: ' + error.message)
    fetchTrucks()
    fetchShipments()
  }

  const deleteTruckExpense = async (exp: any, unloaded: boolean) => {
    let text = `Delete the expense "${exp.category}" ${Number(exp.amount).toLocaleString()} UZS?`
    if (unloaded) text += '\n\nThe truck is already unloaded: the shares of this expense on the AWBs will be deleted too.'
    if (exp.paid) text += '\n\nIt is already marked as PAID.'
    if (!confirm(text + '\n\nThis cannot be undone.')) return
    const r1 = await supabase.from('expenses').delete().eq('truck_expense_id', exp.id)
    if (r1.error) { alert('Not deleted: ' + r1.error.message); return }
    const r2 = await supabase.from('truck_expenses').delete().eq('id', exp.id).select('id')
    if (r2.error) { alert('Not deleted: ' + r2.error.message); return }
    if (!r2.data?.length) { alert('Not deleted (no permission?)'); return }
    fetchTrucks()
  }

  const updateTruckStatus = async (truckId: string, status: string) => {
    // when a truck becomes "Unloaded", the database splits its expenses over the AWBs by weight (trigger)
    const { error } = await supabase.from('trucks').update({ status }).eq('id', truckId)
    if (error) alert('Status was NOT changed: ' + error.message)
    fetchTrucks()
  }

  const role = currentUser?.role
  const isManager = role === 'ops_manager' || role === 'admin'
  const isSales = role === 'sales'
  const canManageTrucks = isManager || isSales

  const activeTrucks = trucks.filter(t => t.status !== 'unloaded')
  const archivedTrucks = trucks.filter(t => t.status === 'unloaded')

  const confirmInfo = (() => {
    if (!confirmUnload) return null
    const t = confirmUnload.truck
    const ships = truckShipments[t.id] || []
    const weight = ships.reduce((sum: number, x: any) => sum + effWeight(x), 0)
    const exps = t.truck_expenses || []
    const total = exps.reduce((sum: number, e: any) => sum + Number(e.amount), 0)
    const blocked = confirmUnload.to === 'unloaded' && exps.length > 0 && !(weight > 0)
    return { ships, weight, exps, total, blocked }
  })()

  const doConfirm = async () => {
    if (!confirmUnload || confirmInfo?.blocked) return
    const { truck, to } = confirmUnload
    setConfirmUnload(null)
    await updateTruckStatus(truck.id, to)
  }

  return (
    <div>
      {confirmUnload && confirmInfo && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={() => setConfirmUnload(null)}>
          <div className={`rounded-xl shadow-xl w-full max-w-md p-6 ${darkMode ? 'bg-gray-700 text-white' : 'bg-white text-gray-900'}`} onClick={(e) => e.stopPropagation()}>
            {confirmUnload.to === 'unloaded' ? (
              <>
                <h3 className="text-lg font-bold mb-2">Mark {confirmUnload.truck.truck_number} as Unloaded?</h3>
                {confirmInfo.blocked ? (
                  <p className="text-sm text-red-600 mb-4">
                    This truck has expenses but no AWBs with weight, so they cannot be split. Add AWBs to the truck first.
                  </p>
                ) : (
                  <ul className={`text-sm mb-4 list-disc pl-5 space-y-1 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                    <li>AWBs on the truck: <b>{confirmInfo.ships.length}</b> ({confirmInfo.weight.toLocaleString()} kg)</li>
                    <li>
                      Truck expenses: <b>{confirmInfo.exps.length}</b> ({confirmInfo.total.toLocaleString()} UZS) will be split over the AWBs by weight
                    </li>
                    <li>All AWBs on the truck (except Completed) get the status <b>Truck Unloaded</b></li>
                    <li>The truck moves to the Archive</li>
                  </ul>
                )}
              </>
            ) : (
              <>
                <h3 className="text-lg font-bold mb-2">Remove the Unloaded mark from {confirmUnload.truck.truck_number}?</h3>
                <p className={`text-sm mb-4 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                  The truck returns to Active. Expenses that were already split over the AWBs stay on the AWBs. AWBs still at "Truck Unloaded" go back to "Truck Loaded".
                </p>
              </>
            )}
            <div className="flex gap-2">
              <button onClick={() => setConfirmUnload(null)} className={`flex-1 py-2 rounded-lg font-medium ${darkMode ? 'bg-gray-600' : 'bg-gray-100 text-gray-700'}`}>Cancel</button>
              {!confirmInfo.blocked && (
                <button onClick={doConfirm} className={`flex-1 py-2 rounded-lg font-semibold text-white ${confirmUnload.to === 'unloaded' ? 'bg-green-600 hover:bg-green-700' : 'bg-orange-500 hover:bg-orange-600'}`}>
                  {confirmUnload.to === 'unloaded' ? 'Yes, unloaded' : 'Yes, remove'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Trucks Header */}
      <div className="flex justify-between items-center mb-6">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('active')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'active'
                ? 'bg-blue-600 text-white'
                : darkMode ? 'bg-gray-700 text-gray-300' : 'bg-white text-gray-600'
            }`}
          >
            🚛 Active ({activeTrucks.length})
          </button>
          <button
            onClick={() => setActiveTab('archived')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'archived'
                ? 'bg-blue-600 text-white'
                : darkMode ? 'bg-gray-700 text-gray-300' : 'bg-white text-gray-600'
            }`}
          >
            📦 Archived ({archivedTrucks.length})
          </button>
        </div>
        {canManageTrucks && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg text-sm transition-colors"
          >
            + New Truck
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-gray-400">Loading...</p>
      ) : (
        <div className="flex flex-col gap-6">
          {(activeTab === 'active' ? activeTrucks : archivedTrucks).map((truck) => {
            const totalExpense = truck.truck_expenses?.reduce((sum: number, e: any) => sum + e.amount, 0) || 0
            const assignedShipments = truckShipments[truck.id] || []
            const totalWeight = assignedShipments.reduce((sum, s) => sum + effWeight(s), 0)

            return (
              <div key={truck.id} className={`rounded-xl shadow-sm p-4 sm:p-6 ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className={`text-xl font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                        🚛 {truck.truck_number}
                      </h3>
                      {truck.truck_reference && (
                        <span className={`text-sm ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                          Ref: {truck.truck_reference}
                        </span>
                      )}
                      {truck.status === 'unloaded' && (
                        <span className="text-xs px-2 py-1 rounded-full font-medium bg-green-100 text-green-800">✓ Unloaded</span>
                      )}
                    </div>
                    <p className={`text-sm mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                      China → Tashkent | Departure: {truck.departure_date || '—'} | Arrival: {truck.arrival_date || '—'}
                    </p>
                    <p className={`text-sm font-medium mt-1 ${darkMode ? 'text-blue-400' : 'text-blue-600'}`}>
                      Total Weight: {totalWeight.toLocaleString()} kg | AWBs: {assignedShipments.length}
                    </p>
                  </div>
                  {canManageTrucks && (
                    <div className="flex gap-2">
                      {isManager && <label className={`flex items-center gap-2 text-sm font-medium px-3 py-1 rounded-lg border cursor-pointer select-none ${
                        truck.status === 'unloaded'
                          ? 'bg-green-50 border-green-200 text-green-800'
                          : darkMode ? 'border-gray-500 text-gray-200' : 'border-gray-200 text-gray-700'
                      }`}>
                        <input
                          type="checkbox"
                          className="w-4 h-4"
                          checked={truck.status === 'unloaded'}
                          onChange={() => setConfirmUnload({ truck, to: truck.status === 'unloaded' ? 'loading' : 'unloaded' })}
                        />
                        Unloaded
                      </label>}
                      {isManager && <button
                        onClick={() => { setSelectedTruck(truck); setShowExpenseForm(true) }}
                        className="bg-orange-100 text-orange-700 hover:bg-orange-200 text-sm font-medium px-3 py-1 rounded-lg"
                      >
                        + Expense
                      </button>}
                      <button
                        onClick={() => deleteTruck(truck.id)}
                        className="bg-red-100 text-red-600 hover:bg-red-200 text-sm font-medium px-3 py-1 rounded-lg"
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  )}
                </div>

                {/* Assigned AWBs */}
                {assignedShipments.length > 0 && (
                  <div className={`rounded-lg p-4 mb-4 ${darkMode ? 'bg-gray-600' : 'bg-blue-50'}`}>
                    <p className={`text-sm font-medium mb-2 ${darkMode ? 'text-gray-300' : 'text-blue-700'}`}>
                      Assigned AWBs ({assignedShipments.length})
                    </p>
                    <div className="flex flex-col gap-2">
                      {assignedShipments.map((s) => (
                        <div key={s.id} className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <span className={`text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                              {s.tracking_number}
                            </span>
                            <span className={`text-sm ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                              {s.client_name} — {effWeight(s)} kg
                            </span>
                          </div>
                          {(isManager || (isSales && s.team && s.team === currentUser?.team)) && (
                            <button
                              onClick={() => removeShipment(s.id)}
                              className="text-red-500 hover:text-red-600 text-xs font-medium"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Expenses */}
                {truck.truck_expenses?.length > 0 && (
                  <div className={`rounded-lg p-4 mb-4 ${darkMode ? 'bg-gray-600' : 'bg-orange-50'}`}>
                    <p className={`text-sm font-medium mb-2 ${darkMode ? 'text-gray-300' : 'text-orange-700'}`}>
                      Expenses — Total: {totalExpense.toLocaleString()} UZS
                    </p>
                    <div className="flex flex-col gap-1">
                      {truck.truck_expenses.map((exp: any) => (
                        <div key={exp.id} className="flex justify-between text-sm">
                          <span className={darkMode ? 'text-gray-400' : 'text-gray-600'}>
                            {exp.category}{exp.description ? ` — ${exp.description}` : ''}
                          </span>
                          <span className={`font-medium flex items-center ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                            {exp.amount.toLocaleString()} UZS
                            <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${exp.paid ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                              {exp.paid ? 'Paid' : 'Unpaid'}
                            </span>
                            {isManager && (
                              <button
                                onClick={() => deleteTruckExpense(exp, truck.status === 'unloaded')}
                                title="Delete this expense"
                                className="ml-2 text-red-500 hover:text-red-600"
                              >
                                🗑️
                              </button>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Assign Shipments */}
                {activeTab === 'active' && role !== 'finance' && (
                  <div>
                    <p className={`text-sm font-medium mb-2 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                      Assign AWB to this truck:
                    </p>
                    <div className="relative">
                    <input
                      type="text"
                      placeholder="Search or select AWB..."
                      value={shipmentSearch[truck.id] || ''}
                      onChange={(e) => setShipmentSearch({ ...shipmentSearch, [truck.id]: e.target.value })}
                      onFocus={() => setShipmentSearch({ ...shipmentSearch, [truck.id]: shipmentSearch[truck.id] || ' ' })}
                      className={`text-sm border rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500 ${darkMode ? 'bg-gray-600 border-gray-500 text-white placeholder-gray-400' : 'bg-white border-gray-200 text-gray-700'}`}
                    />
                    {shipmentSearch[truck.id] && (
                      <div className={`border rounded-lg overflow-hidden ${darkMode ? 'border-gray-500' : 'border-gray-200'}`}>
                        {shipments
                          .filter(s =>
                            shipmentSearch[truck.id].trim() === '' ||
                            s.tracking_number?.toLowerCase().includes(shipmentSearch[truck.id].toLowerCase()) ||
                            s.client_name?.toLowerCase().includes(shipmentSearch[truck.id].toLowerCase())
                          )
                          .slice(0, 8)
                          .map((s) => (
                            <button
                              key={s.id}
                              onClick={() => {
                                assignShipment(s.id, truck.id)
                                setShipmentSearch({ ...shipmentSearch, [truck.id]: '' })
                              }}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${darkMode ? 'text-white hover:bg-gray-600' : 'text-gray-900 hover:bg-blue-50'}`}
                            >
                              <span className="font-medium">{s.tracking_number}</span>
                              <span className={`ml-2 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                {s.client_name} — {effWeight(s)} kg
                              </span>
                            </button>
                          ))}
                        {shipments.filter(s =>
                          shipmentSearch[truck.id].trim() === '' ||
                          s.tracking_number?.toLowerCase().includes(shipmentSearch[truck.id].toLowerCase()) ||
                          s.client_name?.toLowerCase().includes(shipmentSearch[truck.id].toLowerCase())
                        ).length === 0 && (
                          <p className={`px-4 py-2 text-sm ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                            No AWBs found
                          </p>
                        )}
                      </div>
                    )}
                    </div>
                  </div>
                )}
              </div>
            )
          })}

          {(activeTab === 'active' ? activeTrucks : archivedTrucks).length === 0 && (
            <div className={`rounded-xl shadow-sm p-10 text-center ${darkMode ? 'bg-gray-700' : 'bg-white'}`}>
              <p className="text-4xl mb-2">🚛</p>
              <p className="text-gray-400">No trucks yet</p>
            </div>
          )}
        </div>
      )}

      {/* New Truck Form */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
            <h2 className="text-xl font-bold text-gray-900 mb-6">New Truck</h2>
            <div className="flex flex-col gap-4">
              {[
                { label: 'Plate Number', key: 'truck_number', placeholder: '01 A 123 BC' },
                { label: 'Reference Number', key: 'truck_reference', placeholder: 'REF-12345' },
                { label: 'Departure Date', key: 'departure_date', type: 'date' },
                { label: 'Arrival Date', key: 'arrival_date', type: 'date' },
              ].map(({ label, key, placeholder, type }) => (
                <div key={key}>
                  <label className="text-sm font-medium text-gray-700 mb-1 block">{label}</label>
                  <input
                    type={type || 'text'}
                    value={(truckForm as any)[key]}
                    onChange={(e) => setTruckForm({ ...truckForm, [key]: e.target.value })}
                    placeholder={placeholder}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={createTruck} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg">
                Create Truck
              </button>
              <button onClick={() => setShowForm(false)} className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-3 rounded-lg">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expense Form */}
      {showExpenseForm && selectedTruck && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
            <h2 className="text-xl font-bold text-gray-900 mb-2">Add Expense</h2>
            <p className="text-gray-500 text-sm mb-6">Truck: {selectedTruck.truck_number}</p>
            <div className="flex flex-col gap-4">
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Contact *</label>
                <ContactPicker
                  value={expenseForm.category}
                  onChange={(v) => setExpenseForm({ ...expenseForm, category: v })}
                  options={categories}
                />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Amount (UZS)</label>
                <input
                  type="number"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  placeholder="500000"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Description (optional)</label>
                <input
                  type="text"
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  placeholder="Additional details..."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={addExpense} className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-semibold py-3 rounded-lg">
                Add Expense
              </button>
              <button onClick={() => setShowExpenseForm(false)} className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-3 rounded-lg">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}