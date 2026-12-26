import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import { Dotzy } from '../look/provider'
import { Multiverse, type MultiverseUniverse } from '.'

const worlds: MultiverseUniverse[] = [
  { id: 'a', name: 'Lantern', content: <a href="#lantern">A map of the night</a> },
  { id: 'b', name: 'Harbour', kind: 'planets' },
  { id: 'c', color: 'good' },
]

afterEach(stop)
keepsToScenes(<Multiverse universes={worlds} />)

describe('going in', () => {
  it('opens one, shows what is in it, and closes with the same press or Escape', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(<Multiverse universes={worlds} onSelectedChange={change} />)
    const lantern = screen.getByRole('button', { name: 'Lantern' })
    expect(screen.getByRole('button', { name: 'Universe 3' })).toBeTruthy()
    await user.click(lantern)
    expect(lantern.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('link', { name: 'A map of the night' })).toBeTruthy()
    await user.click(lantern)
    expect(screen.queryByRole('link')).toBeNull()
    await user.keyboard('{Enter}')
    await user.keyboard('{Escape}')
    expect(change.mock.calls).toEqual([['a'], [null], ['a'], [null]])
  })

  it('leaves the choice to a page that keeps it, also when it names none', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Multiverse universes={worlds} selected="b" />)
    const harbour = screen.getByRole('button', { name: 'Harbour' })
    await user.click(harbour)
    expect(harbour.getAttribute('aria-expanded')).toBe('true')
    rerender(<Multiverse universes={worlds} selected="gone" />)
    expect(harbour.getAttribute('aria-expanded')).toBe('false')
  })
})

describe('where they are', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    sizeOf(400, 250)
    watchCanvas()
  })
  const circles = () =>
    screen.getAllByRole('button', { name: /Universe/ }).map(({ style }) => {
      const [x = 0, y = 0] = style.transform.match(/-?[\d.]+/g)?.map(Number) ?? []
      const radius = Number.parseFloat(style.width) / 2
      return { x: x + radius, y: y + radius, radius }
    })

  it('puts a button on each bubble, inside the picture and apart from the others', async () => {
    render(
      <Dotzy motion="off">
        <Multiverse />
      </Dotzy>,
    )
    await pass(0.1)
    const all = circles()
    expect(all).toHaveLength(11)
    for (const [i, one] of all.entries()) {
      expect(one.radius).toBeGreaterThan(12)
      expect(one.x - one.radius).toBeGreaterThan(-3)
      expect(one.x + one.radius).toBeLessThan(403)
      for (const other of all.slice(i + 1))
        expect(Math.hypot(one.x - other.x, one.y - other.y)).toBeGreaterThan(
          (one.radius + other.radius) * 0.9,
        )
    }
  })

  it('has nothing to draw without universes, and does not break', async () => {
    const { container } = render(<Multiverse universes={[]} />)
    await pass(0.2)
    expect(container.querySelectorAll('li')).toHaveLength(0)
  })
})
