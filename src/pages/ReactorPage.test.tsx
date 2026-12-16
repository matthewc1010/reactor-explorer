import { renderToString } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, test } from 'vitest'
import { PAGES } from '../data/catalog'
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

/** The value of the chosen radio button. */
function chosenVariant(html: string): string | undefined {
  const input = html.match(/<input [^>]*>/g)?.find((tag) => tag.includes('checked'))
  return input?.match(/value="([^"]+)"/)?.[1]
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
