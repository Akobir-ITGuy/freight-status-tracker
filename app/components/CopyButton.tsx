'use client'

import { useState } from 'react'

// Copies text to the clipboard; stops the click from opening the shipment row.
export default function CopyButton({ text, label = 'Copy AWB', className = '' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false)

  const copy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text)
      } else {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      setDone(true)
      setTimeout(() => setDone(false), 1500)
    } catch {
      window.prompt('Copy:', text)
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center rounded-md px-2 py-1 text-xs font-medium transition-colors ${
        done ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
      } ${className}`}
    >
      {done ? '✓ Copied' : '📋 Copy'}
    </button>
  )
}
