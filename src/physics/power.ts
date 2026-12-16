import type { PowerConversionParams } from '../data/types'

/**
 * Net efficiency of the power cycle: a fixed share of the Carnot limit, with a cap. Hotter reactors
 * can turn more of their heat into electricity. Below the cold temperature there is no output.
 */
export function netEfficiency(params: PowerConversionParams, hotTemperatureK: number): number {
  const carnotLimit = 1 - params.coldTemperatureK / hotTemperatureK
  return Math.max(0, Math.min(params.maxEfficiency, params.carnotFraction * carnotLimit))
}
