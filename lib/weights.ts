// Weights of a shipment synced from the team tracker:
//   awt_kg    = GWT, gross weight (the tracker column was called AWT before)
//   weight_kg = CWT, chargeable weight
// Ops compares the weighed (actual) cargo with the GROSS weight, so "GW" in the app is GWT.
// Rows that have no GWT yet fall back to CWT.
export function grossKg(s: { awt_kg?: number | string | null; weight_kg?: number | string | null }): number {
  const g = Number(s.awt_kg)
  if (g > 0) return g
  return Number(s.weight_kg) || 0
}
