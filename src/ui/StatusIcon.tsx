import type { StatusLevel } from './status'
import styles from './StatusIcon.module.css'

/** A different shape for each level, so the meaning does not depend on colour. */
const SHAPES: Readonly<Record<StatusLevel, string>> = {
  // Circle with a tick
  normal: 'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1ZM7 11.2 3.9 8.1 5 7l2 2 4-4 1.1 1.1Z',
  // Triangle with a bar and a dot
  amber: 'M8 1 .6 14.5h14.8ZM7.1 6h1.8v4.2H7.1Zm0 5.4h1.8v1.7H7.1Z',
  // Octagon with a bar and a dot
  red: 'M5 .8h6L15.2 5v6L11 15.2H5L.8 11V5ZM7.1 4h1.8v4.8H7.1Zm0 6h1.8v1.8H7.1Z',
  // Ring with a bar across
  unknown:
    'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.8a5.2 5.2 0 1 1 0 10.4A5.2 5.2 0 0 1 8 2.8ZM5 7.1h6v1.8H5Z',
  // Square with an arrow down: the rods are in
  scram: 'M1.5 1.5h13v13h-13ZM7.1 4v4.8H4.5L8 12.5l3.5-3.7H8.9V4Z',
}

export function StatusIcon({ level }: { readonly level: StatusLevel }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" data-icon={level} className={styles.icon}>
      <path d={SHAPES[level]} />
    </svg>
  )
}
