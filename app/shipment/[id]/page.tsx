'use client'

import { formatFlight } from '@/lib/flight'
import { useState, useEffect } from 'react'
import CopyButton from '@/app/components/CopyButton'
import ContactPicker from '@/app/components/ContactPicker'
import { supabase } from '@/lib/supabase'
import { useParams, useRouter } from 'next/navigation'

export default function ShipmentPage() {
  const { id } = useParams()
  const router = useRouter()
  const [shipment, setShipment] = useState<any>(null)
  const [documents, setDocuments] = useState<any[]>([])
  const [logs, setLogs] = useState<any[]>([])
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<any>({})
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [expenses, setExpenses] = useState<any[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [showExpenseForm, setShowExpenseForm] = useState(false)
  const [expenseForm, setExpenseForm] = useState({
    category: '',
    amount: '',
    description: ''
  })

  useEffect(() => {
    fetchShipment()
    fetchDocuments()
    fetchLogs()
    fetchCurrentUser()
    fetchExpenses()
    fetchCategories()
  }, [id])

  const role = currentUser?.role
  const canEdit = role === 'admin' || role === 'ops_manager' || role === 'ops_specialist'
  const canSeeCosts = canEdit || role === 'finance'

  const fetchCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data } = await supabase
        .from('users')
        .select('full_name, role')
        .eq('id', user.id)
        .single()
      setCurrentUser({ ...data, id: user.id })
    }
  }

  const fetchShipment = async () => {
    const { data } = await supabase
      .from('shipments')
      .select('*')
      .eq('id', id)
      .single()
    setShipment(data)
    setForm(data)
    setLoading(false)
  }

  const fetchDocuments = async () => {
    const { data } = await supabase
      .from('documents')
      .select('*')
      .eq('shipment_id', id)
      .order('created_at', { ascending: false })
    setDocuments(data || [])
  }

  const fetchLogs = async () => {
    const { data } = await supabase
      .from('shipment_logs')
      .select('*, users(full_name)')
      .eq('shipment_id', id)
      .order('created_at', { ascending: false })
    setLogs(data || [])
  }

  const fetchCategories = async () => {
    const { data } = await supabase.from('expense_categories').select('name').order('name')
    if (data && data.length) setCategories(data.map((c: any) => c.name))
  }

  const fetchExpenses = async () => {
    const { data } = await supabase
      .from('expenses')
      .select('*')
      .eq('shipment_id', id)
      .order('created_at', { ascending: false })
    setExpenses(data || [])
  }

  const addExpense = async () => {
    const amount = parseFloat(String(expenseForm.amount).replace(/\s/g, '').replace(',', '.'))
    if (!expenseForm.category) { alert('Select a contact from the list'); return }
    if (!(amount > 0)) { alert('Enter the amount'); return }
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { alert('Your session has expired. Please log in again.'); window.location.href = '/'; return }
    const { error } = await supabase.from('expenses').insert({
      shipment_id: id,
      category: expenseForm.category,
      amount,
      currency: 'UZS',
      description: expenseForm.description,
      is_shared: false,
      created_by: session.user.id
    })
    if (error) { alert('Expense was NOT saved: ' + error.message); return }
    await addLog('Uploaded', 'Expense', '', `${expenseForm.category} — ${amount} UZS`)
    setExpenseForm({ category: '', amount: '', description: '' })
    setShowExpenseForm(false)
    fetchExpenses()
    fetchLogs()
  }

  const addLog = async (action: string, fieldName: string, oldValue: string, newValue: string) => {
    await supabase.from('shipment_logs').insert({
      shipment_id: id,
      user_id: currentUser?.id,
      action,
      field_name: fieldName,
      old_value: oldValue,
      new_value: newValue
    })
  }

  const handleSave = async () => {
    const fields = [
      { key: 'client_name', label: 'Client' },
      { key: 'origin', label: 'Origin' },
      { key: 'destination', label: 'Destination' },
      { key: 'cargo_type', label: 'Cargo Type' },
      { key: 'weight_kg', label: 'Weight' },
      { key: 'ops_weight_kg', label: 'Actual weight (Ops)' },
      { key: 'estimated_departure', label: 'Est. Departure' },
      { key: 'notes', label: 'Notes' },
    ]

    for (const field of fields) {
      const oldVal = String(shipment[field.key] || '')
      const newVal = String(form[field.key] || '')
      if (oldVal !== newVal) {
        await addLog('Updated', field.label, oldVal, newVal)
      }
    }

    // Rows synced from Google Sheets: the sheet owns client/route/cargo/weight/departure,
    // so only the fields that belong to the app are saved.
    const changes = shipment.sheet_no
      ? {
          ops_weight_kg: form.ops_weight_kg === '' || form.ops_weight_kg == null ? null : parseFloat(form.ops_weight_kg),
          notes: form.notes
        }
      : {
          client_name: form.client_name,
          origin: form.origin,
          destination: form.destination,
          cargo_type: form.cargo_type,
          weight_kg: parseFloat(form.weight_kg),
          estimated_departure: form.estimated_departure,
          notes: form.notes
        }

    await supabase
      .from('shipments')
      .update(changes)
      .eq('id', id)

    setEditing(false)
    fetchShipment()
    fetchLogs()
  }

  // Files live in the private "Shipping-Docs" bucket. We store the storage PATH in documents.file_url
  // and create a short-lived signed link whenever someone opens a file.
  const docPath = (doc: any) => {
    const u: string = doc.file_url || ''
    const m = u.match(/Shipping-Docs\/(.+)$/)
    return m ? decodeURIComponent(m[1]) : u
  }

  const safeName = (name: string) => {
    const dot = name.lastIndexOf('.')
    const ext = dot > 0 ? name.slice(dot).replace(/[^A-Za-z0-9.]/g, '') : ''
    const base = (dot > 0 ? name.slice(0, dot) : name).normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60) || 'file'
    return base + ext
  }

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    setUploading(true)
    const { data: { user } } = await supabase.auth.getUser()
    const failed: string[] = []
    for (const file of files) {
      const path = `${id}/${Date.now()}_${safeName(file.name)}`
      const { error: upErr } = await supabase.storage.from('Shipping-Docs').upload(path, file, { contentType: file.type || undefined })
      if (upErr) { failed.push(`${file.name}: ${upErr.message}`); continue }
      const { error: dbErr } = await supabase.from('documents').insert({
        shipment_id: id,
        file_name: file.name,
        file_url: path,
        file_type: file.type,
        uploaded_by: user?.id
      })
      if (dbErr) {
        await supabase.storage.from('Shipping-Docs').remove([path])
        failed.push(`${file.name}: ${dbErr.message}`)
        continue
      }
      await addLog('Uploaded', 'Document', '', file.name)
    }
    if (failed.length) alert('Не удалось загрузить:\n' + failed.join('\n'))
    await fetchDocuments()
    fetchLogs()
    setUploading(false)
  }

  const openDoc = async (doc: any) => {
    const { data, error } = await supabase.storage.from('Shipping-Docs').createSignedUrl(docPath(doc), 3600)
    if (error || !data) { alert('Не удалось открыть файл: ' + (error?.message || '')); return }
    window.open(data.signedUrl, '_blank')
  }

  const handleDelete = async (doc: any) => {
    if (!confirm(`Delete "${doc.file_name}"?`)) return
    await supabase.storage.from('Shipping-Docs').remove([docPath(doc)])
    await supabase.from('documents').delete().eq('id', doc.id)
    await addLog('Deleted', 'Document', doc.file_name, '')
    fetchDocuments()
    fetchLogs()
  }

  if (loading) return <div className="p-8 text-gray-500 dark:text-gray-400">Loading...</div>
  if (!shipment) return <div className="p-8 text-gray-500 dark:text-gray-400">Shipment not found</div>

  const statusLabels: any = {
    shipment_confirmed: 'Shipment Confirmed',
    arrived_at_wh: 'Arrived at W/H',
    departed_from_wh: 'Departed from W/H',
    under_customs: 'Under Customs Formalities',
    arrived_cn_kz: 'Arrived at CN/KZ Border',
    arrived_kz_uz: 'Arrived at KZ/UZ Border',
    heading_to_tas: 'Heading to TAS',
    at_airport: 'At Airport',
    departed: 'Departed',
    arrived_destination: 'Arrived at Destination',
    completed: 'Completed',
    postponed: 'Postponed'
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-600 dark:bg-gray-800">
      <div className="bg-white dark:bg-gray-700 dark:bg-gray-900 dark:border-gray-700 border-b px-3 sm:px-8 py-3 sm:py-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-4 flex-wrap min-w-0">
          <button
            onClick={() => router.back()}
            className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 font-medium"
          >
            Back
          </button>
          <h1 className="text-lg sm:text-2xl font-bold text-gray-900 dark:text-white break-all">
            AWB: {shipment.tracking_number}
          </h1>
          <CopyButton text={shipment.tracking_number} />
          <span className="text-xs sm:text-sm px-2 sm:px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200 font-medium">
            {statusLabels[shipment.status]}
          </span>
        </div>
        {canEdit && <button
          onClick={() => editing ? handleSave() : setEditing(true)}
          className={`shrink-0 px-3 sm:px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            editing
              ? 'bg-green-600 hover:bg-green-700 text-white'
              : 'bg-gray-100 dark:bg-gray-600 hover:bg-gray-200 dark:hover:bg-gray-500 text-gray-700 dark:text-gray-200'
          }`}
        >
          {editing ? 'Save Changes' : 'Edit'}
        </button>}
      </div>

      <div className="p-3 sm:p-8 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="flex flex-col gap-6">
          {/* Shipment Details */}
          <div className="bg-white dark:bg-gray-700 rounded-xl shadow-sm p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Shipment Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: 'Client', key: 'client_name' },
                { label: 'Origin', key: 'origin' },
                { label: 'Destination', key: 'destination' },
                { label: 'Cargo Type', key: 'cargo_type' },
                { label: 'Weight (kg)', key: 'weight_kg', type: 'number' },
                { label: 'Volume (m³)', key: 'volume_m3', type: 'number' },
                { label: 'Est. Departure', key: 'estimated_departure', type: 'date' },
                ...(shipment.sheet_no ? [{ label: 'Actual weight, Ops (kg)', key: 'ops_weight_kg', type: 'number' }] : []),
              ].map(({ label, key, type }) => (
                <div key={key}>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
                  {editing && !(shipment.sheet_no && ['client_name', 'origin', 'destination', 'cargo_type', 'weight_kg', 'estimated_departure', 'volume_m3'].includes(key)) ? (
                    <input
                      type={type || 'text'}
                      value={form[key] || ''}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                      className="w-full border border-gray-300 dark:border-gray-500 dark:bg-gray-600 rounded-lg px-2 py-1 text-gray-900 dark:text-white text-sm mt-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  ) : (
                    <p className="font-medium text-gray-900 dark:text-white">{shipment[key] ?? '—'}</p>
                  )}
                </div>
              ))}
              {shipment.sales_rep_name && (
                <div className="col-span-2">
                  <p className="text-sm text-gray-500 dark:text-gray-400">Sales rep</p>
                  <p className="font-medium text-gray-900 dark:text-white">
                    {shipment.sales_rep_name}
                    {shipment.sales_rep_email && <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{shipment.sales_rep_email}</span>}
                  </p>
                </div>
              )}
              <div className="col-span-2">
                <p className="text-sm text-gray-500 dark:text-gray-400">Team</p>
                <p className="font-medium text-gray-900 dark:text-white">{shipment.team || '—'}</p>
              </div>
              {shipment.sheet_no && (
                <div className="col-span-2 text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-600 rounded-lg px-3 py-2">
                  📋 Synced from Google Sheets (job #{shipment.sheet_no}
                  {shipment.flight_number ? `, ${formatFlight(shipment)}` : ''}
                  {shipment.sales_rep_name ? `, sales: ${shipment.sales_rep_name}` : ''}).
                  Client, route, cargo, weight and departure are edited in the sheet.
                  {shipment.ops_weight_kg != null && Number(shipment.ops_weight_kg) !== Number(shipment.weight_kg) && (
                    <span className="block mt-1 text-orange-600 font-medium">
                      Weight differs: sheet {shipment.weight_kg} kg, actual {shipment.ops_weight_kg} kg
                      ({(Number(shipment.ops_weight_kg) - Number(shipment.weight_kg)).toFixed(1)} kg)
                    </span>
                  )}
                </div>
              )}
              {shipment.ops_note && (
                <div className="col-span-2 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700 rounded-lg px-3 py-2">
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">Task for Ops</p>
                  <p className="text-sm text-blue-900 dark:text-blue-100 whitespace-pre-wrap">{shipment.ops_note}</p>
                </div>
              )}
            </div>
            <div className="mt-4 pt-4 border-t">
              <p className="text-sm text-gray-500 dark:text-gray-400">Notes</p>
              {editing ? (
                <textarea
                  value={form.notes || ''}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full border border-gray-300 dark:border-gray-500 dark:bg-gray-600 rounded-lg px-2 py-1 text-gray-900 dark:text-white text-sm mt-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows={3}
                />
              ) : (
                <p className="text-gray-700 dark:text-gray-200 mt-1">{shipment.notes || '—'}</p>
              )}
            </div>
            {editing && (
              <button
                onClick={() => setEditing(false)}
                className="mt-4 w-full bg-gray-100 dark:bg-gray-600 hover:bg-gray-200 dark:hover:bg-gray-500 text-gray-700 dark:text-gray-200 font-medium py-2 rounded-lg transition-colors"
              >
                Cancel
              </button>
            )}
          </div>

          {canSeeCosts && (<>
          {/* Expenses */}
          <div className="bg-white dark:bg-gray-700 rounded-xl shadow-sm p-4 sm:p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Expenses
                {expenses.length > 0 && (
                  <span className="ml-2 text-sm font-normal text-gray-500 dark:text-gray-400">
                    Total: {expenses.reduce((sum, e) => sum + e.amount, 0).toLocaleString()} UZS
                  </span>
                )}
              </h2>
              {canEdit && <button
                onClick={() => setShowExpenseForm(!showExpenseForm)}
                className="bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 hover:bg-orange-200 text-sm font-medium px-3 py-1 rounded-lg"
              >
                + Add Expense
              </button>}
            </div>

            {showExpenseForm && (
              <div className="bg-orange-50 dark:bg-orange-900/20 rounded-lg p-4 mb-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1 block">Contact *</label>
                    <ContactPicker
                      value={expenseForm.category}
                      onChange={(v) => setExpenseForm({ ...expenseForm, category: v })}
                      options={categories}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1 block">Amount (UZS)</label>
                    <input
                      type="number"
                      value={expenseForm.amount}
                      onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                      placeholder="500000"
                      className="w-full border border-gray-300 dark:border-gray-500 dark:bg-gray-600 rounded-lg px-3 py-2 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                </div>
                <div className="mb-3">
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1 block">Description</label>
                  <input
                    type="text"
                    value={expenseForm.description}
                    onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                    placeholder="Additional details..."
                    className="w-full border border-gray-300 dark:border-gray-500 dark:bg-gray-600 rounded-lg px-3 py-2 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={addExpense}
                    className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-medium py-2 rounded-lg text-sm"
                  >
                    Save Expense
                  </button>
                  <button
                    onClick={() => setShowExpenseForm(false)}
                    className="flex-1 bg-gray-100 dark:bg-gray-600 hover:bg-gray-200 dark:hover:bg-gray-500 text-gray-700 dark:text-gray-200 font-medium py-2 rounded-lg text-sm"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {expenses.length === 0 ? (
              <div className="text-center py-6 text-gray-400">
                <p className="text-2xl mb-1">💰</p>
                <p className="text-sm">No expenses yet</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {expenses.map((exp) => (
                  <div key={exp.id} className="flex justify-between items-center p-3 bg-gray-50 dark:bg-gray-600 rounded-lg">
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{exp.category}</p>
                      {exp.description && <p className="text-xs text-gray-500 dark:text-gray-400">{exp.description}</p>}
                      {exp.is_shared && <p className="text-xs text-blue-500">Auto-distributed from truck</p>}
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-semibold text-orange-600">
                        {exp.amount.toLocaleString()} UZS
                      </span>
                      <span className={`block mt-1 text-xs px-2 py-0.5 rounded-full ${exp.paid ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300' : 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300'}`}>
                        {exp.paid ? 'Paid' : 'Unpaid'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          </>)}
          {/* Activity Log */}
          <div className="bg-white dark:bg-gray-700 rounded-xl shadow-sm p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Activity Log</h2>
            {logs.length === 0 ? (
              <div className="text-center py-6 text-gray-400">
                <p>No activity yet</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {logs.map((log) => (
                  <div key={log.id} className="flex gap-3 text-sm">
                    <div className="w-2 h-2 rounded-full bg-blue-400 mt-1.5 shrink-0"></div>
                    <div className="flex-1">
                      <p className="text-gray-900 dark:text-white">
                        <span className="font-medium">{log.users?.full_name || 'Unknown'}</span>
                        {' '}{log.action === 'Updated' ? 'updated' : log.action === 'Uploaded' ? 'uploaded' : 'deleted'}{' '}
                        <span className="font-medium">{log.field_name}</span>
                        {log.old_value && log.new_value && (
                          <span className="text-gray-500 dark:text-gray-400"> from <span className="line-through">{log.old_value}</span> to <span className="text-green-600">{log.new_value}</span></span>
                        )}
                        {log.action === 'Uploaded' && (
                          <span className="text-gray-500 dark:text-gray-400"> — {log.new_value}</span>
                        )}
                        {log.action === 'Deleted' && (
                          <span className="text-gray-500 dark:text-gray-400"> — {log.old_value}</span>
                        )}
                      </p>
                      <p className="text-gray-400 text-xs mt-0.5">
                        {new Date(log.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Documents */}
        <div className="bg-white dark:bg-gray-700 rounded-xl shadow-sm p-4 sm:p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Documents and Photos</h2>
            {canEdit && <label className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors">
              {uploading ? 'Uploading...' : '+ Upload'}
              <input
                type="file"
                onChange={handleUpload}
                className="hidden"
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                multiple
              />
            </label>}
          </div>
          {documents.length === 0 ? (
            <div className="text-center py-10 text-gray-400">
              <p className="text-4xl mb-2">📁</p>
              <p>No documents yet</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {documents.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-600 rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">
                      {doc.file_type?.includes('image') ? '🖼️' :
                       doc.file_type?.includes('pdf') ? '📄' : '📎'}
                    </span>
                    <p className="text-sm font-medium text-gray-900 dark:text-white">{doc.file_name}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => openDoc(doc)}
                      className="text-blue-600 hover:text-blue-700 text-sm font-medium"
                    >
                      View
                    </button>
                    {canEdit && <button
                      onClick={() => handleDelete(doc)}
                      className="text-red-500 hover:text-red-600 text-sm font-medium"
                    >
                      Delete
                    </button>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}