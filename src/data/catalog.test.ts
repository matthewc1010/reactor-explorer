import { expect, test } from 'vitest'
import { FAMILIES, PAGES, findPage, getReactorMeta } from './catalog'

test('there are 13 pages and 14 reactors, with no repeats', () => {
  expect(new Set(PAGES.map((page) => page.id)).size).toBe(13)
  const reactorIds = PAGES.flatMap((page) => page.reactorIds)
  expect(reactorIds).toHaveLength(14)
  expect(new Set(reactorIds).size).toBe(14)
})

test('the four families have the pages from section 5 of the spec', () => {
  const sizes = FAMILIES.map(({ id }) => PAGES.filter((page) => page.family === id).length)
  expect(sizes).toEqual([5, 4, 3, 1])
})

test('each reactor points back to its own page and family', () => {
  for (const page of PAGES) {
    for (const id of page.reactorIds) {
      expect(getReactorMeta(id)).toMatchObject({ id, pageId: page.id, family: page.family })
    }
  }
})

test('findPage handles unknown addresses', () => {
  expect(findPage('pwr')?.shortName).toBe('PWR')
  expect(findPage('toaster')).toBeUndefined()
  expect(findPage(undefined)).toBeUndefined()
})
