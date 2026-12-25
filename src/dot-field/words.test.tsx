import { render } from '@testing-library/react'
import type { ComponentType } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { Particles } from '../particles'
import { DotField } from '.'

/** Both find the words in the same way. */
const both: [string, ComponentType<{ children?: string }>][] = [
  ['DotField', DotField],
  ['Particles', Particles],
]
let ready = () => {}

beforeEach(() => {
  vi.useFakeTimers()
  sizeOf(320, 160)
  fakeCanvases()
  const fonts = {
    ready: new Promise<void>((resolve) => {
      ready = resolve
    }),
  }
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts })
})
afterEach(() => {
  Reflect.deleteProperty(document, 'fonts')
  stop()
})

it.each(both)('%s rests for good when it is gone before the fonts are there', async (_, Field) => {
  const { unmount } = render(<Field>words</Field>)
  await pass(0.5)
  unmount()
  await pass(0.1)
  const frames = vi.spyOn(globalThis, 'requestAnimationFrame')
  ready()
  await pass(0.5)
  expect(frames).not.toHaveBeenCalled()
})

it.each(both)('%s reads its words seldom while something in it moves', async (_, Field) => {
  const { container } = render(<Field>words</Field>)
  await pass(0.5)
  const read = vi.spyOn(document, 'createTreeWalker')
  const moving = container.firstElementChild?.appendChild(document.createElement('b'))
  for (let i = 0; i < 60; i++) {
    if (moving) moving.style.left = `${i}px`
    await pass(1 / 60)
  }
  expect(read.mock.calls.length).toBeGreaterThan(2)
  expect(read.mock.calls.length).toBeLessThan(7)
  read.mockClear()
  // Where the words are at the end is what counts.
  await pass(0.5)
  expect(read.mock.calls.length).toBeLessThanOrEqual(1)
})
