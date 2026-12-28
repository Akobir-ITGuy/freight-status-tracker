// What the CLIENT sees for each internal status (English only). Empty text = hidden from clients.
export const CLIENT_TEXT: Record<string, string> = {
  new: '',
  awb_assigned: '', // shown by the tracking route itself, together with the new AWB number
  picked_up: 'Cargo picked up',
  delivered_to_airport: 'Cargo delivered to airport',
  transferred_to_airline: 'Cargo transferred to airline',
  repacked: 'Cargo repacked',
  flight_departed: 'Flight departed',
  flight_arrived: 'Flight arrived',
  documents_collected: 'Documents collected',
  truck_loaded: 'Cargo loaded onto truck',
  truck_unloaded: 'Truck unloaded',
  shipment_xrayed: 'Cargo X-ray screening completed',
  buildup_completed: 'Build-up completed',
  truck_departed: 'Truck departed',
  truck_arrived: 'Truck arrived',
  etransit_issued: 'E-Transit issued',
  cmr_issued: 'CMR issued',
  cargo_inspection: 'Cargo inspection',
  completed: 'Shipment completed',
}
