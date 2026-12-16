import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { App } from './App'

function render(address: string): string {
  return renderToString(
    <MemoryRouter initialEntries={[address]}>
      <App />
    </MemoryRouter>,
  )
}

test('the app shows the project name', () => {
  expect(render('/')).toContain('Reactor Explorer')
})

test('an unknown address shows the not found page', () => {
  expect(render('/nowhere')).toContain('Page not found')
})
