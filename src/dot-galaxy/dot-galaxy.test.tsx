import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import { Dotzy } from '../look/provider'
import { DotGalaxy, type DotGalaxyStar } from '.'

const people: DotGalaxyStar[] = [
  { id: 'a', name: 'Asha', content: <a href="#asha">12 changes</a> },
  { id: 'b', name: 'Bruno', size: 3 },
  { id: 'c', name: 'Chidi', color: 'good' },
  { id: 'd', name: 'Bela' },
]
const list = () => screen.getByRole('listbox', { name: 'Stars' })
const option = () => screen.queryByRole('option')

afterEach(stop)
keepsToScenes(<DotGalaxy stars={people} />)

describe('finding a star', () => {
  it('goes through them with the keys, and to a name that is typed', async () => {
    const user = userEvent.setup()
    render(<DotGalaxy stars={people} />)
    await user.tab()
    await user.tab()
    expect(document.activeElement).toBe(list())
    expect(option()?.textContent).toBe('Asha')
    await user.keyboard('{ArrowRight}')
    expect(option()?.textContent).toBe('Bruno')
    expect(option()?.getAttribute('aria-posinset')).toBe('2')
    expect(list().getAttribute('aria-activedescendant')).toBe(option()?.id)
    await user.keyboard('{End}')
    expect(option()?.textContent).toBe('Bela')
    await user.keyboard('br')
    expect(option()?.textContent).toBe('Bruno')
    await user.keyboard('{Control>}{Home}{/Control}')
    expect(option()?.textContent).toBe('Bruno')
  })

  it('opens and closes one, and tells the page', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(<DotGalaxy stars={people} onSelectedChange={change} />)
    await user.tab()
    await user.tab()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('link', { name: '12 changes' })).toBeDefined()
    expect(option()?.getAttribute('aria-selected')).toBe('true')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('link')).toBeNull()
    expect(change.mock.calls).toEqual([['a'], [null]])
  })

  it('has no more names than it draws stars', () => {
    const many = Array.from({ length: 4005 }, (_, i) => ({ id: `${i}`, name: `Star ${i}` }))
    render(<DotGalaxy stars={many} selected="4002" />)
    expect(option()).toBeNull()
  })

  it('shows the one that the page keeps, and nothing for one that is not there', () => {
    const { rerender } = render(<DotGalaxy stars={people} selected="b" />)
    expect(option()?.textContent).toBe('Bruno')
    rerender(<DotGalaxy stars={people.slice(2)} selected="b" />)
    expect(option()).toBeNull()
  })

  it('names the star under the pointer, and a drag is not a press', async () => {
    vi.useFakeTimers()
    sizeOf(300, 200)
    watchCanvas()
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 300, 200),
    )
    const change = vi.fn()
    render(
      <Dotzy motion="calm">
        <DotGalaxy stars={people} selected="b" onSelectedChange={change} />
      </Dotzy>,
    )
    await pass(0.3)
    const [, x = 0, y = 0] =
      /translate\((.+)px, (.+)px\)/.exec(option()?.style.transform ?? '')?.map(Number) ?? []
    expect(x).toBeGreaterThan(0)
    const view = screen.getByRole('group')
    fireEvent.pointerMove(view, { clientX: 2, clientY: 2 })
    fireEvent.click(view, { clientX: x, clientY: y, detail: 1 })
    expect(change).toHaveBeenLastCalledWith(null)
    const at = { pointerId: 1, button: 0, buttons: 1, clientY: y }
    change.mockClear()
    fireEvent.pointerDown(view, { ...at, clientX: x })
    fireEvent.pointerMove(view, { ...at, clientX: x + 40 })
    fireEvent.pointerUp(view, { ...at, buttons: 0, clientX: x + 40 })
    fireEvent.click(view, { clientX: x + 40, clientY: y, detail: 1 })
    expect(change).not.toHaveBeenCalled()
  })
})

it('takes odd stars, thousands of them, and none', async () => {
  vi.useFakeTimers()
  const wrong = vi.fn()
  vi.stubGlobal('reportError', wrong)
  sizeOf(200, 150)
  watchCanvas()
  const odd = (value: unknown) => value as never
  const many = Array.from({ length: 30_000 }, (_, i) => ({ id: `${i % 20_000}`, name: `n${i}` }))
  for (const stars of [null, 'text', {}, [null, 4, {}, { id: 'x', size: Number.NaN }], [], many]) {
    render(<DotGalaxy stars={odd(stars)} arms={Number.NaN} speed={Number.NaN} />).unmount()
  }
  render(<DotGalaxy stars={odd([{ id: 'x' }])} arms={-4} speed={Number.POSITIVE_INFINITY} />)
  list().focus()
  fireEvent.keyDown(list(), { key: 'q' })
  await pass(0.2)
  expect(wrong).not.toHaveBeenCalled()
})

it('has a button that stops it', async () => {
  vi.useFakeTimers()
  sizeOf(240, 150)
  const see = watchCanvas()
  render(<DotGalaxy />)
  await pass(0.2)
  fireEvent.click(screen.getByRole('button', { name: 'Stop the galaxy' }))
  await pass(1.5)
  const before = see()
  await pass(1)
  expect(see()).toBe(before)
  fireEvent.click(screen.getByRole('button', { name: 'Let the galaxy turn' }))
  await pass(1)
  expect(see()).not.toBe(before)
})
