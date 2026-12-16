import { Readout, type ReadoutProps } from './Readout'
import { TrendChart, type TrendChartProps } from './TrendChart'

/** A large value with its trend below. For readouts with `trend: true`. */
export function TrendReadout({
  definition,
  getValue,
  getTimeS,
  getRun,
  limits,
}: Omit<ReadoutProps, 'size'> & Pick<TrendChartProps, 'getTimeS' | 'getRun'>) {
  return (
    <div>
      <Readout definition={definition} getValue={getValue} limits={limits} size="large" />
      <TrendChart
        definition={definition}
        getValue={getValue}
        getTimeS={getTimeS}
        getRun={getRun}
        limits={limits}
      />
    </div>
  )
}
