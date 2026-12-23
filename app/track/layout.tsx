import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'CargoPoint LLC | Shipment Tracking',
  description: 'Track your shipment by AWB number.',
  icons: { icon: '/track-favicon.svg' },
  appleWebApp: { capable: false },
}

export default function TrackLayout({ children }: { children: React.ReactNode }) {
  return children
}
