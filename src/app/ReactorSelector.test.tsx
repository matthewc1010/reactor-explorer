import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { FAMILIES, PAGES } from '../data/catalog'
import { ReactorSelector } from './ReactorSelector'

function render(address: string): string {
  return renderToString(
    <MemoryRouter initialEntries={[address]}>
      <ReactorSelector />
    </MemoryRouter>,
  )
}

/** The link tags only, so the attributes can come in any order. */
function links(html: string): string[] {
  return html.match(/<a [^>]*>/g) ?? []
}

test('the selector links to every reactor page, in four families', () => {
  const html = render('/')
  expect(links(html)).toHaveLength(13)
  for (const page of PAGES) expect(html).toContain(`href="/reactor/${page.id}"`)
  expect(html.match(/<section/g)).toHaveLength(FAMILIES.length)
})

test('only the current reactor is marked', () => {
  const current = links(render('/reactor/smr-bwr')).filter((link) => link.includes('aria-current'))
  expect(current).toHaveLength(1)
  expect(current[0]).toContain('href="/reactor/smr-bwr"')
})

test.each(['/', '/compare', '/reactor/PWR', '/reactor/pwr/foo', '/reactor/toaster'])(
  'nothing is marked on %s',
  (address) => {
    expect(links(render(address)).join()).not.toContain('aria-current')
  },
)
