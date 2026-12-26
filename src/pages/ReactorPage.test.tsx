import { renderToString } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, test } from 'vitest'
import { PAGES } from '../data/catalog'
import { pwr } from '../data/reactors/pwr'
import { REACTOR_DATA } from '../data/reactors'
import { SPEEDS } from '../store/simulation'
import { REACTOR_PAGE, SIMULATION, SITE } from '../ui/text'
import { ReactorPage } from './ReactorPage'

function render(address: string): string {
  return renderToString(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/reactor/:pageId" element={<ReactorPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const radios = (html: string) => html.match(/<input [^>]*type="radio"[^>]*>/g) ?? []
const valueOf = (tag: string) => tag.match(/value="([^"]+)"/)?.[1]

/** The value of the chosen variant. The speed switch has radio buttons too, with numbers. */
function chosenVariant(html: string): string | undefined {
  const variants = radios(html).filter((tag) => Number.isNaN(Number(valueOf(tag))))
  return valueOf(variants.find((tag) => tag.includes('checked')) ?? '')
}

test('every page in the catalogue has a heading with its name', () => {
  for (const page of PAGES) expect(render(`/reactor/${page.id}`)).toContain(`${page.name}</h1>`)
})

test('only the floating page has a variant switch, and the address sets it', () => {
  expect(chosenVariant(render('/reactor/pwr'))).toBeUndefined()
  expect(chosenVariant(render('/reactor/floating'))).toBe('floating-pwr')
  expect(chosenVariant(render('/reactor/floating?variant=floating-lfr'))).toBe('floating-lfr')
  expect(chosenVariant(render('/reactor/floating?variant=submarine'))).toBe('floating-pwr')
})

test('an unknown reactor shows the not found page with the address', () => {
  const html = render('/reactor/toaster')
  expect(html).toContain('Page not found')
  expect(html).toContain('/reactor/toaster')
})

test('a reactor with data has live controls, and the others say what is coming', () => {
  for (const page of PAGES) {
    const html = render(`/reactor/${page.id}`)
    const live = page.reactorIds.some((id) => REACTOR_DATA[id])
    expect(html.includes(SIMULATION.reset), page.id).toBe(live)
    expect(html.includes(REACTOR_PAGE.controlsPlan[0].title), page.id).toBe(!live)
    expect(html, page.id).toContain(SITE.disclaimer)
  }
})

test('the PWR page has every slider at its default, every reading, SCRAM and the speeds', () => {
  const html = render('/reactor/pwr')
  for (const control of pwr.controls.controls) {
    if (control.kind !== 'slider') continue
    const label = `<label for="([^"]+)"[^>]*>${control.label}<span[^>]*>[^<]*</span></label>`
    const id = html.match(new RegExp(label))?.[1]
    const slider = html.match(new RegExp(`<input id="${id}" [^>]*>`))?.[0]
    expect(slider, control.label).toContain('type="range"')
    expect(slider, control.label).toContain(`value="${control.default}"`)
  }
  for (const readout of pwr.controls.readouts) expect(html).toContain(readout.label)
  expect(html).toContain('SCRAM')

  const speeds = radios(html).filter((tag) => !Number.isNaN(Number(valueOf(tag))))
  expect(speeds.map(valueOf)).toEqual(SPEEDS.map(String))
  expect(speeds.filter((tag) => tag.includes('checked')).map(valueOf)).toEqual(['1'])
  for (const speed of SPEEDS)
    expect(html).toContain(`aria-label="${SIMULATION.speeds[speed].spoken}"`)
})
