'use client'

import Link from 'next/link'

// Explicit way into a shipment (rows are no longer clickable, so a stray tap does not open it)
export default function DetailsButton({ id }: { id: string }) {
  return (
    <Link
      href={`/shipment/${id}`}
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center justify-center rounded-md px-3 py-1 text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
    >
      Details →
    </Link>
  )
}
