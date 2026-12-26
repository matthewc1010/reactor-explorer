import { renderToString } from 'react-dom/server'
import { expect, test } from 'vitest'
import { pwr } from '../data/reactors/pwr'
import { DEFAULT_VIEW, useSimulation } from '../store/simulation'
import { createTestRoot, waitFor } from '../ui/testRenderer'
import { UNITS, VIEW } from '../ui/text'
import { LiveControls, LiveViewSwitches } from './LiveControls'

const render = () => renderToString(<LiveControls data={pwr} />)

test('the live controls have the view switches', () => {
  const html = render()
  expect(html).toContain(`aria-label="${VIEW.title}"`)
  expect(html).toContain(`aria-label="${VIEW.labels}"`)
  expect(html).toContain(`aria-label="${VIEW.lowGraphics}"`)
})

test('each slider name says its unit', () => {
  const html = render()
  for (const control of pwr.controls.controls) {
    if (control.kind !== 'slider') continue
    const unit = UNITS[control.unit].spoken
    expect(html, control.label).toMatch(
      new RegExp(`>${control.label}<span class="visually-hidden">, in ${unit}</span></label>`),
    )
  }
})

test('the view switches write the store view settings, and show the new state', async () => {
  const { setView } = useSimulation.getState()
  setView(DEFAULT_VIEW)
  const root = createTestRoot()
  const checked = (label: string) => root.find('aria-label', label)?.props['aria-checked']
  /** Presses a switch, then waits until it shows the state the test expects. */
  const press = async (label: string, expected: boolean) => {
    const onClick = root.find('aria-label', label)?.props.onClick
    if (typeof onClick !== 'function') throw new Error(`no switch "${label}"`)
    onClick()
    await waitFor(() => checked(label) === expected)
  }
  try {
    root.render(<LiveViewSwitches />)
    await waitFor(() => checked(VIEW.lowGraphics) !== undefined)

    await press(VIEW.lowGraphics, true)
    expect(useSimulation.getState().view).toEqual({ ...DEFAULT_VIEW, lowGraphics: true })
    expect(checked(VIEW.lowGraphics)).toBe(true)

    await press(VIEW.labels, false)
    expect(useSimulation.getState().view).toEqual({ showLabels: false, lowGraphics: true })
    expect(checked(VIEW.labels)).toBe(false)

    await press(VIEW.lowGraphics, false)
    expect(useSimulation.getState().view.lowGraphics).toBe(false)
    expect(checked(VIEW.lowGraphics)).toBe(false)
  } finally {
    root.unmount()
    setView(DEFAULT_VIEW)
  }
})
