// CargoJet logo + product name. `dark` picks the white-lettered logo for dark backgrounds.
export default function BrandMark({ dark = false, size = 'md' }: { dark?: boolean; size?: 'sm' | 'md' }) {
  return (
    <span className="inline-flex items-center gap-2 sm:gap-3 min-w-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={dark ? '/logo-white.svg' : '/logo.svg'}
        alt="CargoJet"
        className={size === 'sm' ? 'h-7 w-auto shrink-0' : 'h-8 sm:h-10 w-auto shrink-0'}
      />
      <span className={`hidden sm:inline font-semibold whitespace-nowrap ${dark ? 'text-gray-300' : 'text-gray-600'} text-sm sm:text-lg border-l pl-2 sm:pl-3 ${dark ? 'border-gray-600' : 'border-gray-300'}`}>
        Ops Tracker
      </span>
    </span>
  )
}
