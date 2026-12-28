// Search and sort for the shipment lists (nothing is saved: a page reload resets both).
import { formatFlight } from '@/lib/flight'
import { STATUS_LIST, statusLabels } from '@/lib/statuses'
import { grossKg } from '@/lib/weights'

export type SortKey = 'awb' | 'sales' | 'dest' | 'std' | 'flight' | 'pcs' | 'gw' | 'status' | 'expenses' | 'handler'
export type SortState = { key: SortKey; dir: 'asc' | 'desc' } | null

export const SORT_LABELS: Record<SortKey, string> = {
  awb: 'AWB', sales: 'Sales', dest: 'Destination', std: 'Departure date', flight: 'Flight',
  pcs: 'Pcs', gw: 'Gross weight', status: 'Status', expenses: 'Expenses', handler: 'Handler',
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// A date can be searched as 2026-12-16, 16 dec 2026, 16.12.2026, 16/12/2026 or 16-12-2026
function dateForms(iso?: string | null): string[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  if (!m) return []
  const [, y, mo, d] = m
  return [`${y}-${mo}-${d}`, `${d} ${MONTHS[Number(mo) - 1]} ${y}`, `${d}.${mo}.${y}`, `${d}/${mo}/${y}`, `${d}-${mo}-${y}`]
}

const num = (v: any) => (v === null || v === undefined || v === '' || Number(v) === 0 ? '' : String(Number(v)))

export function searchText(s: any, handler: string): string {
  return [
    s.tracking_number, s.client_name, s.sales_rep_name, s.sales_rep_email, s.team,
    s.origin, s.destination, s.origin && s.destination ? `${s.origin}-${s.destination}` : '',
    s.carrier, s.flight_number, formatFlight(s),
    ...dateForms(s.estimated_departure),
    num(s.pcs), num(grossKg(s)), num(s.weight_kg), num(s.ops_weight_kg),
    s.product, s.cargo_type, statusLabels[s.status] || s.status,
    handler, s.notes, s.ops_note, s.sheet_no ? `#${s.sheet_no}` : '',
  ].filter(Boolean).join(' | ').toLowerCase()
}

// Every word typed must be found somewhere in the row
export function matchesSearch(s: any, handler: string, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const text = searchText(s, handler)
  return words.every(w => text.includes(w))
}

const statusIndex = (code: string) => STATUS_LIST.findIndex(x => x.code === code)
const expensesSum = (s: any) => (s.expenses || []).reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0)

function sortValue(s: any, key: SortKey, handler: string): string | number | null {
  switch (key) {
    case 'awb': return s.tracking_number || null
    case 'sales': return s.sales_rep_name || null
    case 'dest': return s.destination || null
    case 'std': return s.estimated_departure || null
    case 'flight': return s.flight_number || s.carrier ? formatFlight(s) : null
    case 'pcs': return Number(s.pcs) > 0 ? Number(s.pcs) : null
    case 'gw': return grossKg(s) > 0 ? grossKg(s) : null
    case 'status': return statusIndex(s.status)
    case 'expenses': return expensesSum(s) > 0 ? expensesSum(s) : null
    case 'handler': return handler || null
  }
}

// Empty values always go to the bottom, whatever the direction
export function sortShipments(data: any[], sort: SortState, handlerOf: (s: any) => string): any[] {
  if (!sort) return data
  const sign = sort.dir === 'asc' ? 1 : -1
  return data
    .map((s, i) => ({ s, i, v: sortValue(s, sort.key, handlerOf(s)) }))
    .sort((a, b) => {
      if (a.v === null && b.v === null) return a.i - b.i
      if (a.v === null) return 1
      if (b.v === null) return -1
      const c = typeof a.v === 'number' && typeof b.v === 'number'
        ? a.v - b.v
        : String(a.v).localeCompare(String(b.v), undefined, { numeric: true, sensitivity: 'base' })
      return c !== 0 ? c * sign : a.i - b.i
    })
    .map(x => x.s)
}

// click on a header: ascending -> descending -> back to the default order
export function nextSort(cur: SortState, key: SortKey): SortState {
  if (!cur || cur.key !== key) return { key, dir: 'asc' }
  return cur.dir === 'asc' ? { key, dir: 'desc' } : null
}
