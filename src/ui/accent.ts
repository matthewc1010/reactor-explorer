import type { CSSProperties } from 'react'
import { COOLANT_THEMES } from '../data/theme'
import type { CoolantId } from '../data/types'

/** Sets the coolant accent colour for an element and everything inside it. */
export function accentStyle(coolant: CoolantId): CSSProperties {
  return { '--accent': COOLANT_THEMES[coolant].accent } as CSSProperties
}
