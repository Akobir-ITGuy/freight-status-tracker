// Airline IATA code (Carrier) + flight number -> "TK 123". Avoids doubling if the number already has the code.
export function formatFlight(s: { carrier?: string | null; flight_number?: string | null }): string {
  const num = (s.flight_number || '').trim()
  const car = (s.carrier || '').trim().toUpperCase()
  if (!num) return car || '—'
  if (!car) return num
  if (num.toUpperCase().replace(/\s+/g, '').startsWith(car)) return num
  return `${car} ${num}`
}
