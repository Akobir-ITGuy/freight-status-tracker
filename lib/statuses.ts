// Shipment statuses (order = order in the dropdown)
export const STATUS_LIST: { code: string; label: string; color: string }[] = [
  { code: 'new', label: 'New', color: 'bg-gray-100 text-gray-700' },
  { code: 'picked_up', label: 'Picked Up', color: 'bg-yellow-100 text-yellow-800' },
  { code: 'delivered_to_airport', label: 'Delivered to Airport', color: 'bg-yellow-100 text-yellow-800' },
  { code: 'transferred_to_airline', label: 'Transferred to Airline', color: 'bg-yellow-100 text-yellow-800' },
  { code: 'repacked', label: 'Repacked', color: 'bg-yellow-100 text-yellow-800' },
  { code: 'flight_departed', label: 'Flight Departed', color: 'bg-cyan-100 text-cyan-800' },
  { code: 'flight_arrived', label: 'Flight Arrived', color: 'bg-emerald-100 text-emerald-800' },
  { code: 'documents_collected', label: 'Documents Collected', color: 'bg-indigo-100 text-indigo-800' },
  { code: 'truck_loaded', label: 'Truck Loaded', color: 'bg-orange-100 text-orange-800' },
  { code: 'truck_unloaded', label: 'Truck Unloaded', color: 'bg-green-100 text-green-800' },
  { code: 'shipment_xrayed', label: 'Shipment X-Rayed', color: 'bg-indigo-100 text-indigo-800' },
  { code: 'buildup_completed', label: 'Build-Up Completed', color: 'bg-indigo-100 text-indigo-800' },
  { code: 'truck_departed', label: 'Truck Departed', color: 'bg-orange-100 text-orange-800' },
  { code: 'truck_arrived', label: 'Truck Arrived', color: 'bg-green-100 text-green-800' },
  { code: 'etransit_issued', label: 'E-Transit Issued', color: 'bg-blue-100 text-blue-800' },
  { code: 'cmr_issued', label: 'CMR Issued', color: 'bg-blue-100 text-blue-800' },
  { code: 'cargo_inspection', label: 'Cargo inspection', color: 'bg-red-100 text-red-800' },
  { code: 'completed', label: 'Completed', color: 'bg-gray-200 text-gray-800' },
]
export const statusLabels: Record<string, string> = Object.fromEntries(STATUS_LIST.map(s => [s.code, s.label]))
export const statusColors: Record<string, string> = Object.fromEntries(STATUS_LIST.map(s => [s.code, s.color]))
