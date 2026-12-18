import { Color } from 'three'
import { COOLANT_THEMES } from '../../data/theme'
import type { CoolantId } from '../../data/types'

/** What a fluid looks like. Steam is water that has boiled, so it needs its own look. */
export type Phase = 'liquid' | 'gas' | 'steam'

export interface CoolantLook {
  /** Linear colour of the fluid. */
  readonly colour: Color
  /** How much the fluid hides what is behind it, 0 to 1. */
  readonly cover: number
  readonly roughness: number
  readonly metalness: number
  /** How strongly streaks in the fluid show its temperature, 0 to 1. The pipe edge always does. */
  readonly heat: number
  /** Light that the fluid gives off itself. */
  readonly light: number
  /** Particles for each metre of pipe, for each metre of radius. */
  readonly particles: number
  /** Particle size as a share of the pipe radius. */
  readonly size: number
  /** How long particles get at rated flow, compared with their width. */
  readonly stretch: number
}

const BASE: Record<Phase, Omit<CoolantLook, 'colour'>> = {
  liquid: {
    cover: 0.62,
    roughness: 0.12,
    metalness: 0,
    heat: 0.62,
    light: 0.16,
    particles: 70,
    size: 0.05,
    stretch: 5,
  },
  gas: {
    cover: 0.2,
    roughness: 0.6,
    metalness: 0,
    heat: 0.08,
    light: 0.3,
    particles: 120,
    size: 0.022,
    stretch: 26,
  },
  steam: {
    cover: 0.5,
    roughness: 1,
    metalness: 0,
    heat: 0.1,
    light: 0.3,
    particles: 70,
    size: 0.03,
    stretch: 9,
  },
}

/** Liquid metals hide what is inside them and shine. Molten salt glows. */
const SPECIAL: Partial<Record<CoolantId, Partial<CoolantLook>>> = {
  sodium: { cover: 0.82, roughness: 0.22, metalness: 0.55, heat: 0.3, light: 0.12 },
  lead: { cover: 0.94, roughness: 0.34, metalness: 0.8, heat: 0.07, light: 0.03 },
  'molten-salt': { cover: 0.72, heat: 0.2, light: 0.42 },
}

export function coolantPhase(coolant: CoolantId): Phase {
  return coolant === 'co2' || coolant === 'helium' || coolant === 'heat-pipe' ? 'gas' : 'liquid'
}

export function coolantLook(coolant: CoolantId, phase: Phase): CoolantLook {
  const colour = new Color(COOLANT_THEMES[coolant].flow)
  // Steam is dense white cloud with cool blue shade, so it never looks like a clear gas such as CO2.
  if (phase === 'steam') return { ...BASE.steam, colour: new Color('#f2f8ff') }
  return { ...BASE[phase], ...(phase === 'liquid' ? SPECIAL[coolant] : undefined), colour }
}
