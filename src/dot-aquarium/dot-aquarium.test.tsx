import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import { Dotzy } from '../look/provider'
import { DotAquarium, type DotAquariumFish } from '.'
import { type DotAquariumKind, dotsOf, KINDS } from './fish'
import { Tank } from './tank'

const crew: DotAquariumFish[] = [
  { id: 'mina', name: 'Mina', kind: 'angel' },
  { id: 'otto', name: 'Otto', kind: 'eel', color: 'good' },
]
const wanted = (count: number, kind: DotAquariumKind = 'small') =>
  Array.from({ length: count }, (_, i) => ({ id: `${i}`, kind, color: undefined, size: 1 }))
/** A tank, and where its fish are. */
function made(fish: ReturnType<typeof wanted>) {
  const tank = new Tank()
  tank.show({ fish, speed: 1 })
  tank.fit(800, 450)
  const places = () => {
    const found = new Map<string, { x: number; y: number }>()
    tank.onPlace = (id, x, y) => found.set(id, { x, y })
    tank.draw({ dot: () => {} })
    return [...found.values()]
  }
  const swim = (seconds: number) => {
    for (let i = 0; i < seconds * 30; i++) tank.step(1 / 30, 'lively')
  }
  return { tank, places, swim }
}
const middle = (all: { x: number; y: number }[]) => ({
  x: all.reduce((sum, { x }) => sum + x, 0) / all.length,
  y: all.reduce((sum, { y }) => sum + y, 0) / all.length,
})

afterEach(stop)
keepsToScenes(<DotAquarium fish={crew} />)

describe('the fish', () => {
  it('look like something, each of its own kind', () => {
    for (const kind of ['small', 'gold', 'angel', 'puffer', 'eel'] as const) {
      const count = dotsOf(kind, 60 * KINDS[kind].long).length / 4
      expect(count).toBeGreaterThan(40)
      expect(count).toBeLessThan(700)
    }
  })

  it('stay in the water, and a school stays together but not in one place', () => {
    const { places, swim } = made(wanted(12))
    swim(25)
    const all = places()
    for (const { x, y } of all) {
      expect(x).toBeGreaterThan(20)
      expect(x).toBeLessThan(780)
      expect(y).toBeGreaterThan(20)
      expect(y).toBeLessThan(440)
    }
    const { x, y } = middle(all)
    const away = all.map((fish) => Math.hypot(fish.x - x, fish.y - y))
    expect(away.reduce((sum, n) => sum + n, 0) / 12).toBeLessThan(190)
    for (const [i, one] of all.entries())
      for (const other of all.slice(i + 1))
        expect(Math.hypot(one.x - other.x, one.y - other.y)).toBeGreaterThan(3)
  })

  it('come to the pointer', () => {
    const { tank, places, swim } = made(wanted(8))
    swim(3)
    const far = (all: { x: number; y: number }[]) => Math.abs(middle(all).x - 700)
    const before = far(places())
    tank.pointer.to({ x: 700, y: 200 })
    swim(9)
    expect(far(places())).toBeLessThan(before * 0.6)
  })

  it('eat what falls, until nothing is left', () => {
    const { tank, swim } = made(wanted(8))
    let crumbs = 0
    // Food is the only thing in gold here.
    const count = () => {
      crumbs = 0
      tank.draw({
        dot: (_x, _y, radius, _strength, tone) => {
          if (tone === 5 && radius >= 1.7) crumbs++
        },
      })
      return crumbs
    }
    const before = count()
    tank.feed({ x: 400, y: 60 })
    expect(count()).toBeGreaterThan(before)
    swim(24)
    expect(count()).toBe(before)
  })
})

describe('DotAquarium', () => {
  it('names its fish for everybody', () => {
    const { rerender } = render(<DotAquarium fish={crew} />)
    const tank = screen.getByRole('figure', { name: 'Aquarium' })
    const items = within(tank).getAllByRole('option')
    expect(items.map((item) => item.textContent)).toEqual(['Mina', 'Otto'])
    expect(items[0]?.dataset.shown).toBeUndefined()
    rerender(<DotAquarium fish={crew} names />)
    expect(items[0]?.dataset.shown).toBeDefined()
  })

  it('drops food by a press and by a button, and by none while it stands', async () => {
    vi.useFakeTimers()
    sizeOf(300, 200)
    watchCanvas()
    const feed = vi.spyOn(Tank.prototype, 'feed')
    render(<DotAquarium />)
    const view = document.querySelector('.dz-dot-aquarium-view') ?? document.body
    fireEvent.click(view, { clientX: 50, clientY: 40 })
    expect(feed).toHaveBeenCalledTimes(1)
    act(() => screen.getByRole('button', { name: 'Drop some food' }).click())
    expect(feed).toHaveBeenCalledTimes(2)
    act(() => screen.getByRole('button', { name: 'Stop the fish' }).click())
    fireEvent.click(view, { clientX: 50, clientY: 40 })
    expect(feed).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: 'Drop some food' })).toBeNull()
    await pass(0.1)
  })

  it('says the name of a tapped fish for a while, and feeds by a tap elsewhere', async () => {
    vi.useFakeTimers()
    sizeOf(300, 200)
    watchCanvas()
    const feed = vi.spyOn(Tank.prototype, 'feed')
    const at = vi.spyOn(Tank.prototype, 'at').mockReturnValue('otto')
    render(<DotAquarium fish={crew} />)
    const view = document.querySelector('.dz-dot-aquarium-view') ?? document.body
    const otto = screen.getByRole('option', { name: 'Otto' })
    fireEvent.click(view)
    expect(otto.dataset.shown).toBeDefined()
    expect(feed).not.toHaveBeenCalled()
    await pass(5)
    expect(otto.dataset.shown).toBeUndefined()
    at.mockReturnValue(null)
    fireEvent.click(view)
    expect(feed).toHaveBeenCalledTimes(1)
    await pass(0.1)
  })

  it('shows the names one by one to the keyboard', async () => {
    const user = userEvent.setup()
    render(<DotAquarium fish={crew} />)
    const list = screen.getByRole('listbox', { name: 'Fish' })
    act(() => list.focus())
    const [mina, otto] = screen.getAllByRole('option')
    expect(mina?.dataset.shown).toBeDefined()
    await user.keyboard('{ArrowRight}')
    expect(mina?.dataset.shown).toBeUndefined()
    expect(otto?.dataset.shown).toBeDefined()
    expect(list.getAttribute('aria-activedescendant')).toBe(otto?.id)
  })

  it('takes odd fish, too many, and none', async () => {
    vi.useFakeTimers()
    const wrong = vi.fn()
    vi.stubGlobal('reportError', wrong)
    sizeOf(300, 200)
    watchCanvas()
    const odd = (value: unknown) => value as never
    const many = Array.from({ length: 5000 }, (_, i) => ({ id: `${i % 4000}`, name: 'x' }))
    for (const fish of [null, 'text', [null, 3, {}], [], many])
      render(<DotAquarium fish={odd(fish)} speed={Number.NaN} />).unmount()
    const { rerender } = render(
      <Dotzy>
        <DotAquarium fish={[{ id: 'a', name: 'A', kind: odd('constructor'), size: Number.NaN }]} />
      </Dotzy>,
    )
    await pass(0.3)
    rerender(
      <Dotzy>
        <DotAquarium fish={crew} />
      </Dotzy>,
    )
    await pass(0.3)
    expect(screen.queryByText('A')).toBeNull()
    expect(wrong).not.toHaveBeenCalled()
  })
})
