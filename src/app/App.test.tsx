import { renderToString } from 'react-dom/server'
import { expect, test } from 'vitest'
import { App } from './App'

test('the app shows the project name', () => {
  expect(renderToString(<App />)).toContain('Reactor Explorer')
})
