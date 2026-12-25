import { act, render } from '@testing-library/react'
import { type ReactElement, StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import type { Motion } from '../engine/wire'
import { Dotzy } from '../look/provider'

/** What the canvas in a page shows now, coarsely. Two frames that differ are different here too. */
export function watchCanvas() {
  const read = fakeCanvases()
  return (from: ParentNode = document) =>
    read(from.querySelector('canvas'), 24)
      .map(({ ink }) => ink.toFixed(4))
      .join(' ')
}
const empty = (picture: string) => !/[1-9]/.test(picture)

/**
 * What everything that is made of a scene has to do, whatever it shows. `seconds` is how long it
 * takes to stand in calm motion.
 */
export function keepsToScenes(thing: ReactElement, { seconds = 1 } = {}): void {
  describe('as a scene', () => {
    let see: ReturnType<typeof watchCanvas>
    const wrong = vi.fn()
    beforeEach(() => {
      vi.useFakeTimers()
      sizeOf(240, 150)
      see = watchCanvas()
      wrong.mockClear()
      vi.stubGlobal('reportError', wrong)
    })
    afterEach(stop)
    const show = (motion: Motion) => render(<Dotzy motion={motion}>{thing}</Dotzy>)

    it('is a picture without scripts, and a moving one after them', async () => {
      const page = (
        <StrictMode>
          <Dotzy>{thing}</Dotzy>
        </StrictMode>
      )
      const box = document.body.appendChild(document.createElement('div'))
      box.innerHTML = renderToString(page)
      expect(box.querySelectorAll('svg path').length).toBeGreaterThan(3)
      expect(box.innerHTML.length).toBeLessThan(90_000)
      const root = await act(async () => hydrateRoot(box, page))
      expect(box.querySelector('canvas ~ svg')).toBeNull()
      const first = see(box)
      expect(empty(first)).toBe(false)
      await pass(0.6)
      expect(see(box)).not.toBe(first)
      act(() => root.unmount())
      box.remove()
      await pass(0.1)
      expect(vi.getTimerCount()).toBe(0)
      expect(wrong).not.toHaveBeenCalled()
    })

    it.each(['calm', 'off'] as const)('stands in %s, and asks for no frame', async (motion) => {
      show(motion)
      await pass(seconds)
      const before = see()
      expect(empty(before)).toBe(false)
      expect(vi.getTimerCount()).toBe(0)
      await pass(0.5)
      expect(see()).toBe(before)
    })

    it('goes on where it was when motion comes back', async () => {
      const { rerender } = show('lively')
      await pass(0.3)
      rerender(<Dotzy motion="calm">{thing}</Dotzy>)
      await pass(seconds)
      const before = see()
      rerender(<Dotzy motion="lively">{thing}</Dotzy>)
      await pass(0.6)
      expect(see()).not.toBe(before)
      expect(wrong).not.toHaveBeenCalled()
    })

    it('rests out of sight, and takes a new size', async () => {
      let tell: (seen: boolean) => void = () => {}
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(told: (entries: { isIntersecting: boolean }[]) => void) {
            const before = tell
            tell = (isIntersecting) => {
              before(isIntersecting)
              told([{ isIntersecting }])
            }
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      )
      show('lively')
      await pass(0.2)
      act(() => tell(false))
      await pass(0.2)
      expect(vi.getTimerCount()).toBe(0)
      act(() => tell(true))
      expect(vi.getTimerCount()).toBeGreaterThan(0)
      expect(wrong).not.toHaveBeenCalled()
    })
  })
}
