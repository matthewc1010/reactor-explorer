import { renderToString } from 'react-dom/server'
import { expect, test } from 'vitest'
import { pwr } from '../data/reactors/pwr'
import type { ActionControl } from '../data/types'
import { ActionButton } from './ActionButton'
import { ControlSlider } from './ControlSlider'
import { ScramButton } from './ScramButton'
import { StatusBanner } from './StatusBanner'

const nothing = () => {}
const inlet = pwr.controls.controls.find((c) => c.kind === 'slider' && c.unit === '°C')!

test('a control slider shows display units and speaks the unit', () => {
  if (inlet.kind !== 'slider') throw new Error('expected a slider')
  const html = renderToString(<ControlSlider control={inlet} value={565.15} onChange={nothing} />)
  expect(html).toContain('aria-valuetext="292 degrees Celsius"')
  expect(html).toMatch(/value="292"/)
  expect(html).toContain(inlet.help)
})

test('an action is a switch or a button, and a running one is not available', () => {
  const action: ActionControl = {
    kind: 'action',
    action: 'loss-of-flow',
    behaviour: 'toggle',
    label: 'Stop the pumps',
    help: 'Help',
  }
  const render = (control: ActionControl) =>
    renderToString(<ActionButton control={control} active onChange={nothing} />)
  expect(render(action)).toMatch(/role="switch" aria-checked="true"/)
  expect(render({ ...action, behaviour: 'momentary' })).toContain('aria-disabled="true"')
})

test('the SCRAM button says when the reactor has shut down', () => {
  expect(renderToString(<ScramButton active={false} onScram={nothing} />)).toContain('SCRAM')
  expect(renderToString(<ScramButton active onScram={nothing} />)).toMatch(/Shut down/)
})

test.each(['normal', 'unknown', 'amber', 'red', 'scram'] as const)(
  'the %s banner has its own icon',
  (level) => {
    const html = renderToString(<StatusBanner status={{ level, message: 'One sentence.' }} />)
    expect(html).toContain(`data-icon="${level}"`)
    expect(html).toContain('One sentence.')
  },
)

test.each([
  ['normal', 'polite'],
  ['unknown', 'polite'],
  ['amber', 'polite'],
  ['red', 'assertive'],
  ['scram', 'assertive'],
] as const)('%s is announced in the %s way', (level, way) => {
  const html = renderToString(<StatusBanner status={{ level, message: 'One sentence.' }} />)
  const [polite, assertive] = html.split('aria-live="assertive"')
  expect((way === 'polite' ? polite : assertive)!).toContain('One sentence.')
  expect((way === 'polite' ? assertive : polite)!).not.toContain('One sentence.')
})
