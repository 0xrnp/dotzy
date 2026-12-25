import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Motion } from '../engine/wire'
import { Dotwork } from '../look/provider'
import { Burst, useBurst } from '.'
import { flights } from './launch'
import { outline } from './outline'

function Like({ show = true }: { show?: boolean }) {
  const [ref, burst] = useBurst<HTMLButtonElement>({ color: 'good' })
  return (
    <>
      {show ? (
        <button ref={ref} type="button">
          like
        </button>
      ) : null}
      <button type="button" onClick={burst}>
        go
      </button>
    </>
  )
}

const rings = () => document.querySelectorAll('.dw-burst-dots')

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 80, 30))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  for (const ring of rings()) ring.remove()
})

describe('outline', () => {
  it('goes evenly around a box, as far away as asked', () => {
    const points = outline(80, 30, 0, 10, 60)
    expect(points[0]).toEqual([40, -10])
    for (const [x, y] of points) {
      const far = Math.hypot(Math.max(0, -x, x - 80), Math.max(0, -y, y - 30))
      expect(far).toBeGreaterThan(9.3)
      expect(far).toBeLessThan(10.1)
    }
  })

  it('follows a round element', () => {
    for (const [x, y] of outline(40, 40, 99, 5, 24)) {
      expect(Math.hypot(x - 20, y - 20)).toBeCloseTo(25, 0)
    }
  })
})

it('sends every dot outwards, and not too many of them', () => {
  const all = flights(900, 60, 0)
  expect(all.length).toBeLessThanOrEqual(180)
  const beside = ([x, y]: readonly [number, number]) =>
    Math.hypot(Math.max(0, -x, x - 900), Math.max(0, -y, y - 60))
  expect(all.every(({ start, end }) => beside(end) > beside(start))).toBe(true)
})

describe('Burst', () => {
  const page = (when: boolean, motion: Motion = 'lively') => (
    <Dotwork motion={motion}>
      <Burst when={when} className="mine">
        Saved
      </Burst>
    </Dotwork>
  )

  it('waits until it becomes true, each time, and clears up', () => {
    vi.useFakeTimers()
    const { rerender, container } = render(page(true))
    expect(rings()).toHaveLength(0)
    rerender(page(false))
    rerender(page(true))
    expect(rings()).toHaveLength(1)
    expect(container.querySelector('[data-dw-portal] .dw-burst-dots[aria-hidden]')).toBeTruthy()
    rerender(page(true))
    expect(rings()).toHaveLength(1)
    act(() => vi.advanceTimersByTime(3000))
    expect(rings()).toHaveLength(0)
    expect(screen.getByText('Saved').className).toBe('dw-burst mine')
  })

  it('shows nothing when motion is off', () => {
    const { rerender } = render(page(false, 'off'))
    rerender(page(true, 'off'))
    expect(rings()).toHaveLength(0)
  })
})

describe('useBurst', () => {
  it('works without a provider, in the colour that was asked for', async () => {
    render(<Like />)
    await userEvent.click(screen.getByRole('button', { name: 'go' }))
    const [ring] = rings()
    expect(ring?.parentElement).toBe(document.body)
    expect((ring as SVGElement | undefined)?.style.color).toBe('var(--dw-good)')
  })

  it('does nothing when the element is gone', async () => {
    render(<Like show={false} />)
    await userEvent.click(screen.getByRole('button', { name: 'go' }))
    expect(rings()).toHaveLength(0)
  })
})
