import { renderToString } from 'react-dom/server'
import { expect, test } from 'vitest'
import { VIEW } from './text'
import { ViewSwitches } from './ViewSwitches'

const nothing = () => {}

/** The opening tag of the switch with this name. */
function switchTag(html: string, label: string): string | undefined {
  return html.match(new RegExp(`<button [^>]*role="switch"[^>]*aria-label="${label}"[^>]*>`))?.[0]
}

test.each([
  [true, false],
  [false, true],
])('labels %s and low graphics %s show as their switch states', (showLabels, lowGraphics) => {
  const html = renderToString(
    <ViewSwitches view={{ showLabels, lowGraphics }} onChange={nothing} />,
  )
  expect(html).toContain(`aria-label="${VIEW.title}"`)
  expect(switchTag(html, VIEW.labels)).toContain(`aria-checked="${showLabels}"`)
  expect(switchTag(html, VIEW.lowGraphics)).toContain(`aria-checked="${lowGraphics}"`)
})

test('each view switch has its help text and says its state in words', () => {
  const html = renderToString(
    <ViewSwitches view={{ showLabels: true, lowGraphics: false }} onChange={nothing} />,
  )
  expect(html).toContain(VIEW.labelsHelp)
  expect(html).toContain(VIEW.lowGraphicsHelp)
  expect(html).toMatch(/>On<.*>Off</s)
})
