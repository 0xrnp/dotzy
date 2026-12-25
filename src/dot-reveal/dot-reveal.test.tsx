import { act, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import type { Motion } from '../engine/wire'
import { Dotzy } from '../look/provider'
import { DotReveal, type DotRevealProps } from '.'
import { Gather } from './gather'
import { ghostOf } from './ghost'

/** Tells every box on the page whether it is in sight. */
let tell: (seen: boolean, ratio?: number) => void

beforeEach(() => {
  vi.useFakeTimers()
  sizeOf(200, 80)
  fakeCanvases()
  const watching = new Set<(seen: boolean, ratio: number) => void>()
  tell = (seen, ratio = 1) =>
    act(() => {
      for (const one of watching) one(seen, ratio)
    })
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      #told: (seen: boolean, ratio: number) => void
      constructor(told: (entries: unknown[]) => void) {
        this.#told = (isIntersecting, intersectionRatio) =>
          told([{ isIntersecting, intersectionRatio, intersectionRect: { height: 10 } }])
      }
      observe() {
        watching.add(this.#told)
      }
      unobserve() {}
      disconnect() {
        watching.delete(this.#told)
      }
    },
  )
})
afterEach(stop)

const page = (props: DotRevealProps = {}, motion: Motion = 'lively') => (
  <Dotzy motion={motion}>
    <DotReveal data-testid="box" {...props}>
      <a href="#letter">A letter</a>
    </DotReveal>
  </Dotzy>
)
const box = () => screen.getByTestId('box')
const state = () => box().dataset.state
const maskOf = () =>
  (box().firstElementChild as HTMLElement).style.getPropertyValue('--dz-dot-reveal-mask')

it('waits until it is in sight, flies, and leaves nothing behind', async () => {
  render(page())
  expect(state()).toBe('waiting')
  // For a reader it was never gone.
  expect(screen.getByRole('link', { name: 'A letter' })).toBeDefined()
  tell(false)
  expect(state()).toBe('waiting')
  tell(true)
  expect(state()).toBe('moving')
  await pass(0.3)
  expect(maskOf()).toContain('url(')
  await pass(2)
  expect(state()).toBe('shown')
  expect(maskOf()).toBe('')
  expect(box().querySelector('canvas')).toBeNull()
  await pass(0.1)
  expect(vi.getTimerCount()).toBe(0)
})

it('begins also for a box of which only an edge ever comes into sight', async () => {
  render(page())
  tell(true, 0.05)
  expect(state()).toBe('waiting')
  await pass(1)
  expect(state()).not.toBe('waiting')
})

it.each([
  [true, 'shown'],
  [false, 'waiting'],
] as const)('from a server it stays if it is in sight: %s', async (seen, expected) => {
  const element = document.body.appendChild(document.createElement('div'))
  const whole = <StrictMode>{page()}</StrictMode>
  element.innerHTML = renderToString(whole)
  expect(element.innerHTML).toContain('data-state="shown"')
  expect(element.textContent).toBe('A letter')
  const root = await act(async () => hydrateRoot(element, whole))
  expect(state()).toBe('shown')
  tell(seen)
  expect(state()).toBe(expected)
  tell(true)
  await pass(3)
  expect(state()).toBe('shown')
  act(() => root.unmount())
  element.remove()
})

it('comes and goes as the page says, and turns round on its way', async () => {
  const { rerender } = render(page({ shown: false }))
  tell(true)
  expect(state()).toBe('waiting')
  rerender(page({ shown: true }))
  expect(state()).toBe('moving')
  await pass(0.5)
  rerender(page({ shown: false }))
  await pass(0.3)
  expect(state()).toBe('moving')
  await pass(2)
  expect(state()).toBe('waiting')
  rerender(page({ shown: true }))
  await pass(2.5)
  expect(state()).toBe('shown')
})

it('waits for its turn', async () => {
  render(page({ delay: 1 }))
  tell(true)
  await pass(0.8)
  expect(state()).toBe('waiting')
  await pass(0.4)
  expect(state()).toBe('moving')
})

it.each(['calm', 'off'] as const)('has no flying dots in %s', (motion) => {
  render(page({ delay: 5 }, motion))
  tell(true)
  expect(state()).toBe('shown')
  expect(box().querySelector('canvas')).toBeNull()
})

it('is there at once when movement is turned off on the way', async () => {
  const { rerender } = render(page())
  tell(true)
  await pass(0.2)
  rerender(page({}, 'off'))
  expect(state()).toBe('shown')
  expect(maskOf()).toBe('')
})

it('is there at once for the keyboard', () => {
  render(page())
  act(() => screen.getByRole('link').focus())
  expect(state()).toBe('shown')
})

it('is shown without dots when nothing can be read', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  render(page())
  tell(true)
  expect(state()).toBe('shown')
})

it('is not taken back by the delay once the keyboard has asked for it', async () => {
  render(page({ delay: 1 }))
  tell(true)
  act(() => screen.getByRole('link').focus())
  await pass(1.5)
  expect(state()).toBe('shown')
})

it('is shown when nothing ever says whether it is in sight', async () => {
  render(page())
  await pass(5)
  expect(state()).toBe('shown')
})

it('keeps its dots for later in a tab that draws no frames yet', async () => {
  vi.stubGlobal('requestAnimationFrame', () => 1)
  render(page())
  await act(() => vi.advanceTimersByTimeAsync(20_000))
  expect(state()).toBe('waiting')
})

it('is shown whole when a frame cannot be drawn', async () => {
  const wrong = vi.fn()
  vi.stubGlobal('reportError', wrong)
  vi.spyOn(Gather.prototype, 'draw').mockImplementation(() => {
    throw new Error('no ink')
  })
  render(page())
  tell(true)
  await pass(0.3)
  expect(state()).toBe('shown')
  expect(maskOf()).toBe('')
  expect(wrong).toHaveBeenCalled()
})

it('makes no dots of what is very tall', () => {
  sizeOf(1000, 20_000)
  expect(ghostOf(document.body.appendChild(document.createElement('div')), undefined)).toBeNull()
})

it('draws no words that are only for screen readers', () => {
  const drawn: string[] = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    canvas: {},
    scale: () => {},
    translate: () => {},
    fillRect: () => {},
    fillText: (word: string) => drawn.push(word),
    measureText: () => ({}),
    getImageData: (_x: number, _y: number, width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4),
    }),
  } as never)
  Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 30, 10)
  const element = document.body.appendChild(document.createElement('div'))
  element.innerHTML = '<span style="clip-path: inset(50%)"><b>unseen</b></span><span>seen</span>'
  ghostOf(element, undefined)
  expect(drawn).toEqual(['seen'])
  element.remove()
})
