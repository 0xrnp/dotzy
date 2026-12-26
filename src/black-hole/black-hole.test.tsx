import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import { Dotzy } from '../look/provider'
import { BlackHole } from '.'
import { seenAt } from './light'
import { moveStar, throwAt } from './star'

afterEach(stop)
keepsToScenes(<BlackHole />)

const view = () => screen.getByRole('group', { name: /Turn it with the arrow keys/ })

describe('the way of light', () => {
  it('is straight far from the hole, and bends more the closer it passes', () => {
    // Seen from 24 radii away, something beside the hole at 20 would be at 20 without gravity.
    expect(seenAt(Math.PI / 2, 1 / 20)).toBeGreaterThan(20)
    expect(seenAt(Math.PI / 2, 1 / 20)).toBeLessThan(23)
    const bent = (far: number) => seenAt(Math.PI / 2, 1 / far) / far
    expect(bent(3)).toBeGreaterThan(bent(9))
  })

  it('shows the ring behind the hole above it, and once more at the edge of the shadow', () => {
    const behind = seenAt(Math.PI * 0.95, 1 / 5)
    expect(behind).toBeGreaterThan(3.5)
    const again = seenAt(Math.PI * 1.5, 1 / 5)
    expect(again).toBeGreaterThan(2.55)
    expect(again).toBeLessThan(3)
  })
})

describe('a star that is thrown', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    sizeOf(400, 250)
    watchCanvas()
  })

  it.each([
    [4, 0],
    [-3, 2],
    [0.2, 0.1],
  ])('is torn apart and swallowed whole, from %d, %d', (x, y) => {
    const star = throwAt({ x, y })
    let [eaten, seconds] = [0, 0]
    while (star.bits.length > 0 && seconds < 20) {
      eaten += moveStar(star, 1 / 60)
      seconds += 1 / 60
    }
    expect(star.torn).toBe(true)
    expect(seconds).toBeGreaterThan(2)
    expect(seconds).toBeLessThan(16.1)
    expect(eaten).toBeLessThan(1.001)
  })

  it('can be thrown with the keyboard, but not with a key of the browser', async () => {
    const swallow = vi.fn()
    const at = (motion: 'lively' | 'calm') => (
      <Dotzy motion={motion}>
        <BlackHole onSwallow={swallow} />
      </Dotzy>
    )
    const { rerender } = render(at('lively'))
    fireEvent.keyDown(view(), { key: 'Enter', metaKey: true })
    fireEvent.keyDown(view(), { key: 'Enter' })
    fireEvent.keyDown(view(), { key: 'Enter', repeat: true })
    fireEvent.click(view(), { detail: 1, clientX: 30, clientY: 40 })
    await pass(0.1)
    expect(swallow).not.toHaveBeenCalled()
    // None is left hanging when the page comes to rest.
    rerender(at('calm'))
    await pass(0.1)
    expect(swallow).toHaveBeenCalledTimes(2)
  })

  it('goes in at once where nothing may move', async () => {
    const swallow = vi.fn()
    render(
      <Dotzy motion="off">
        <BlackHole onSwallow={swallow} />
      </Dotzy>,
    )
    fireEvent.keyDown(view(), { key: ' ' })
    await act(() => pass(0.2))
    expect(swallow).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
