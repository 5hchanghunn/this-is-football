import type { JSX } from 'react'

const ICONS: Record<string, JSX.Element> = {
  remote: (
    <>
      <rect x="2" y="6" width="16" height="11" rx="1.4" stroke="currentColor" strokeWidth="2" />
      <rect x="0.5" y="17.4" width="19" height="2.2" rx="1.1" fill="currentColor" />
      <circle cx="10" cy="11.5" r="1.6" fill="currentColor" />
      <path d="M21 8a6 6 0 010 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M23.3 5.7a9.5 9.5 0 010 13.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
  stubborn: (
    <>
      <rect x="3" y="9" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="2" />
      <rect x="9" y="6" width="6" height="4" rx="1" fill="currentColor" />
      <path
        d="M7 15l3.2 3.2L7 21.4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="17" cy="14" r="1.8" fill="currentColor" />
      <path d="M13 21h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M20 4l4 4M24 4l-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  improviser: (
    <>
      <rect
        x="2"
        y="13"
        width="10"
        height="10"
        rx="2.4"
        stroke="currentColor"
        strokeWidth="2"
        transform="rotate(-8 7 18)"
      />
      <circle cx="5.6" cy="16.5" r="1" fill="currentColor" transform="rotate(-8 7 18)" />
      <circle cx="9" cy="20" r="1" fill="currentColor" transform="rotate(-8 7 18)" />
      <rect
        x="14"
        y="4"
        width="10"
        height="10"
        rx="2.4"
        stroke="currentColor"
        strokeWidth="2"
        transform="rotate(10 19 9)"
      />
      <circle cx="17" cy="7" r="1" fill="currentColor" transform="rotate(10 19 9)" />
      <circle cx="21" cy="7" r="1" fill="currentColor" transform="rotate(10 19 9)" />
      <circle cx="19" cy="11" r="1" fill="currentColor" transform="rotate(10 19 9)" />
    </>
  ),
  analyst: (
    <>
      <path d="M4 22V15M9.5 22V10M15 22V13M20.5 22V6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="20" cy="10" r="5.4" stroke="currentColor" strokeWidth="2" fill="none" />
      <path d="M25.8 17.8l3 3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
}

export default function ManagerIcon({ id, size = 28 }: { id: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      {ICONS[id]}
    </svg>
  )
}
