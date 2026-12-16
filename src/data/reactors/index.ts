import type { ReactorData, ReactorId } from '../types'
import { pwr } from './pwr'

/** Reactors that have data. The rest show a "coming soon" page. Only the orchestrator edits this list. */
export const REACTOR_DATA: Readonly<Partial<Record<ReactorId, ReactorData>>> = { pwr }
