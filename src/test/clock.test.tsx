import { afterEach, expect, it, vi } from 'vitest'
import type { Demo } from '../../site/demo'

const found = import.meta.glob<Demo>('../*/*.demo.tsx', { import: 'default' })

/** Every demo as a server draws it on that day, with everything loaded on that day too. */
async function drawnOn(day: string) {
  vi.resetModules()
  vi.setSystemTime(new Date(day))
  const { renderToString } = await import('react-dom/server')
  const { Dotwork } = await import('../look/provider')
  const demos = await Promise.all(
    Object.entries(found).map(async ([path, load]) => [path, await load()] as const),
  )
  return new Map(
    demos.map(([path, { Demo }]) => [
      path,
      renderToString(
        <Dotwork>
          <Demo />
        </Dotwork>,
      ),
    ]),
  )
}

afterEach(() => {
  vi.useRealTimers()
})

/** A website is built on one day and read on another, and React compares the two. */
it('draws every demo the same on another day', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const built = await drawnOn('2026-12-25T10:00:00Z')
  const read = await drawnOn('2027-02-03T21:30:00Z')
  expect(built.size).toBeGreaterThan(130)
  expect(
    [...built].filter(([path, html]) => read.get(path) !== html).map(([path]) => path),
  ).toEqual([])
}, 20_000)
