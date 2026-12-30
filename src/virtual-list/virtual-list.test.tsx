import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef, StrictMode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VirtualList, type VirtualListHandle, type VirtualListProps } from '.'
import { Heights } from './heights'

interface Line {
  id: number
  text: string
}
const lines = (from: number, count: number): Line[] =>
  Array.from({ length: count }, (_, i) => ({ id: from + i, text: `line ${from + i}` }))

/** Rows that have another height than usual. */
const grown = new Map<string, number>()
/** Every fifth row is as high as three. */
const heightOf = (key: string) => grown.get(key) ?? (Number(key) % 5 === 0 ? 90 : 30)
const observers = new Set<() => void>()
/** The browser says that something has another size. */
const resized = () =>
  act(() => {
    for (const notify of [...observers]) notify()
  })
const VIEW = 300

const list = (props: Partial<VirtualListProps<Line>> = {}) => (
  <VirtualList
    label="lines"
    items={lines(0, 100_000)}
    itemKey={({ id }) => id}
    renderItem={({ id, text }) => (
      <button type="button">{`${text}${id === 7 ? ' seven' : ''}`}</button>
    )}
    estimateHeight={30}
    {...props}
  />
)
const view = () => screen.getByRole('region', { name: 'lines' })
/** Where a row is on the screen, from the top of the list. */
const placeOf = (text: string) => {
  const row = screen.getByRole('button', { name: text }).closest<HTMLElement>('li')
  return Number.parseFloat(row?.style.top ?? '') - view().scrollTop
}
const scroll = (top: number) =>
  act(() => {
    view().scrollTop = top
    fireEvent.scroll(view())
  })
/** The reader has stopped, so what waited for that is done. */
const rest = () => act(() => view().dispatchEvent(new Event('scrollend')))

beforeEach(() => {
  // The test browser lays nothing out, so rows and the view get their sizes here.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private notify: () => void) {}
      observe() {
        observers.add(this.notify)
      }
      unobserve() {}
      disconnect() {
        observers.delete(this.notify)
      }
    },
  )
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const key = this.getAttribute('data-key')
    return new DOMRect(0, 0, 400, key === null ? VIEW : heightOf(key))
  })
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW)
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return Number.parseFloat(this.querySelector('ul')?.style.height ?? '') || 0
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  grown.clear()
})

describe('Heights', () => {
  /** The same line stays the same object, as in a page that keeps its lines. */
  const known = new Map<number, Line>()
  const items = lines(0, 1000)
  const key = ({ id }: Line) => id

  it('knows where each row begins, and which row is at a place', () => {
    const rows = new Heights<Line>()
    rows.sync(items, key, 10)
    expect(rows.total).toBe(10_000)
    expect(rows.measure('3', 50)).toBe(true)
    expect(rows.measure('3', 50)).toBe(false)
    expect(rows.offset(3)).toBe(30)
    expect(rows.offset(4)).toBe(80)
    expect(rows.total).toBe(10_040)
    for (const [place, row] of [
      [0, 0],
      [29, 2],
      [30, 3],
      [79, 3],
      [80, 4],
      [10_039, 999],
      [99_999, 999],
      [-5, 0],
    ] as const) {
      expect(rows.at(place)).toBe(row)
    }
  })

  it('agrees with plain sums, whatever was measured', () => {
    const rows = new Heights<Line>()
    rows.sync(items, key, 10)
    const plain = items.map(() => 10)
    for (let n = 0; n < 500; n++) {
      const i = (n * 7919) % 1000
      plain[i] = 1 + ((n * 31) % 90)
      rows.measure(String(i), plain[i] ?? 0)
    }
    let sum = 0
    plain.forEach((height, i) => {
      expect(rows.offset(i)).toBeCloseTo(sum)
      expect(rows.at(sum + height / 2)).toBe(i)
      sum += height
    })
  })

  it('takes 20,000 rows without a key of their own without a wait', () => {
    const rows = new Heights<undefined>()
    const start = performance.now()
    rows.sync(Array(20_000).fill(undefined), () => 'none', 10)
    expect(performance.now() - start).toBeLessThan(500)
    expect(rows.total).toBe(200_000)
    expect(new Set(rows.keys).size).toBe(20_000)
  })

  it('goes on from the rows it knows when old ones are dropped for new ones', () => {
    const rolling = new Heights<Line>()
    const keyOf = vi.fn(key)
    let from = 0
    rolling.sync(lines(from, 100), keyOf, 10)
    keyOf.mockClear()
    // More often than there are rows, so that all of the first ones are long gone.
    for (let n = 0; n < 60; n++) {
      from += 7
      const now = lines(from, 100).map((line) => known.get(line.id) ?? line)
      for (const line of now) known.set(line.id, line)
      rolling.sync(now, keyOf, 10)
      rolling.measure(String(from + 50), 40)
      const plain = new Heights<Line>()
      plain.sync(now, key, 10)
      for (const { id } of now) plain.measure(String(id), rolling.height(rolling.indexOf(`${id}`)))
      expect(rolling.keys).toEqual(plain.keys)
      expect(rolling.total).toBeCloseTo(plain.total)
      for (const i of [0, 1, 49, 50, 51, 99, 100]) {
        expect(rolling.offset(i)).toBeCloseTo(plain.offset(i))
        expect(rolling.at(plain.offset(i) + 5)).toBe(plain.at(plain.offset(i) + 5))
      }
      expect(rolling.at(-5)).toBe(0)
      expect(rolling.indexOf(String(from - 1))).toBe(-1)
    }
    expect(keyOf.mock.calls.length).toBeLessThan(1000)
    // Another width, after which every height is a guess again.
    rolling.forget()
    expect(rolling.total).toBe(1000)
    expect(rolling.at(995)).toBe(99)
  })

  it('keeps heights by key when rows come, go and change places', () => {
    const rows = new Heights<Line>()
    rows.sync(items.slice(0, 10), key, 10)
    rows.measure('5', 40)
    rows.sync([...lines(-3, 3), ...items.slice(0, 10)], key, 10)
    expect(rows.indexOf('5')).toBe(8)
    expect(rows.offset(9)).toBe(120)
    rows.sync(items.slice(0, 5), key, 10)
    expect(rows.total).toBe(50)
    rows.sync(items.slice(0, 11), key, 10)
    expect(rows.total).toBe(140)
    // The same ends, with another row between them.
    rows.sync(
      [items[0], items[5], items[2]].flatMap((line) => line ?? []),
      key,
      10,
    )
    rows.sync(
      [items[0], items[1], items[2]].flatMap((line) => line ?? []),
      key,
      10,
    )
    expect(rows.indexOf('1')).toBe(1)
    expect(rows.indexOf('5')).toBe(-1)
  })

  it('gives two rows with one key a place each', () => {
    const rows = new Heights<Line>()
    rows.sync(
      [items[1], items[1]].flatMap((line) => line ?? []),
      key,
      10,
    )
    expect(new Set(rows.keys).size).toBe(2)
  })
})

describe('VirtualList', () => {
  it('has only the rows in view on the page, and says how many there are', () => {
    render(list())
    const rows = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(rows.length).toBeLessThan(40)
    expect(rows[2]?.getAttribute('aria-posinset')).toBe('3')
    expect(rows[2]?.getAttribute('aria-setsize')).toBe('100000')
  })

  it('puts rows of unequal heights under each other', () => {
    render(list())
    expect([0, 1, 2, 5, 6].map((id) => placeOf(`line ${id}`))).toEqual([0, 90, 120, 210, 300])
  })

  it('makes room when a row grows, and holds what is read when that row is above', () => {
    render(list({ items: lines(0, 1000) }))
    grown.set('1', 70)
    resized()
    expect(placeOf('line 2')).toBe(160)
    scroll(200)
    rest()
    const before = placeOf('line 6')
    grown.set('1', 500)
    resized()
    expect(placeOf('line 6')).toBe(before)
  })

  it('goes to any row', () => {
    const ref = createRef<VirtualListHandle>()
    render(list({ ref }))
    act(() => ref.current?.scrollTo(50_002))
    expect(placeOf('line 50002')).toBe(0)
    act(() => ref.current?.scrollTo(80_000, 'end'))
    expect(placeOf('line 80000')).toBe(VIEW - 90)
    act(() => ref.current?.scrollTo(80_001, 'center'))
    expect(placeOf('line 80001')).toBe((VIEW - 30) / 2)
    act(() => ref.current?.scrollTo(80_002, 'nearest'))
    expect(placeOf('line 80001')).toBe((VIEW - 30) / 2)
    act(() => ref.current?.scrollTo(9e9, 'end'))
    expect(placeOf('line 99999')).toBe(VIEW - 30)
  })

  it('keeps its place when rows are added above, or taken away', () => {
    const items = lines(0, 1000)
    const { rerender } = render(list({ items }))
    scroll(9000)
    rest()
    const before = placeOf('line 290')
    rerender(list({ items: [...lines(-50, 50), ...items] }))
    expect(placeOf('line 290')).toBe(before)
    // The row at the edge of the view goes as well, and the next one takes its place.
    const edge = within(view())
      .getAllByRole('button')
      .map((row) => row.textContent ?? '')
      .findIndex((name) => placeOf(name) >= 0)
    expect(edge).toBeGreaterThan(0)
    rerender(list({ items: items.slice(290) }))
    expect(placeOf('line 290')).toBeLessThan(VIEW)
    expect(placeOf('line 290')).toBeGreaterThanOrEqual(0)
  })

  it('shows new rows when it is at the very top', () => {
    const items = lines(0, 1000)
    const { rerender } = render(list({ items }))
    rerender(list({ items: [...lines(-1, 1), ...items] }))
    expect(placeOf('line -1')).toBe(0)
  })

  it('does not touch the scroll position while the reader scrolls', () => {
    render(list({ items: lines(0, 1000) }))
    scroll(9000)
    scroll(8700)
    // The rows above turned out higher than the guess, and yet nothing was scrolled.
    expect(view().scrollTop).toBe(8700)
    const [row] = within(view()).getAllByRole('button')
    const name = row?.textContent ?? ''
    const before = placeOf(name)
    rest()
    expect(placeOf(name)).toBeCloseTo(before)
    expect(view().scrollTop).not.toBe(8700)
  })

  it('does not undo a scroll that the browser has not told of yet', () => {
    render(list({ items: lines(0, 1000) }))
    scroll(9000)
    rest()
    const before = placeOf('line 290')
    const top = view().scrollTop
    view().scrollTop = top - 60
    resized()
    expect(view().scrollTop).toBe(top - 60)
    expect(placeOf('line 290')).toBe(before + 60)
  })

  it('goes to the very first and last row with Home and End', () => {
    render(list())
    act(() => view().focus())
    fireEvent.keyDown(view(), { key: 'End' })
    expect(placeOf('line 99999')).toBe(VIEW - 30)
    fireEvent.keyDown(view(), { key: 'Home' })
    expect(placeOf('line 0')).toBe(0)
    // These belong to the browser.
    expect(fireEvent.keyDown(view(), { key: 'End', metaKey: true })).toBe(true)
  })

  it('stays at the end of a last row that is higher than the list', () => {
    grown.set('9', 900)
    render(list({ items: lines(0, 10) }))
    const end = () => view().scrollHeight - VIEW
    scroll(end())
    rest()
    resized()
    expect(view().scrollTop).toBe(end())
  })

  it('keeps the row with the focus, and its neighbours, when it is scrolled away', async () => {
    render(list())
    const button = screen.getByRole('button', { name: 'line 3' })
    act(() => button.focus())
    scroll(1_000_000)
    expect(document.activeElement).toBe(button)
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'line 4' }))
    act(() => screen.getByRole('button', { name: 'line 4' }).blur())
    scroll(1_000_100)
    expect(screen.queryByRole('button', { name: 'line 3' })).toBeNull()
  })

  it('takes the focus over when its row is removed', () => {
    const items = lines(0, 100)
    const { rerender } = render(list({ items }))
    act(() => screen.getByRole('button', { name: 'line 3' }).focus())
    rerender(list({ items: items.filter(({ id }) => id !== 3) }))
    expect(document.activeElement).toBe(view())
  })

  it('finds rows that are not on the page', async () => {
    render(list({ searchBy: ({ text }) => text }))
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find' }), 'LINE 9000')
    // 9000 itself, and 90000 to 90009.
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('1 of 11'))
    expect(placeOf('line 9000')).toBe((VIEW - 90) / 2)
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('status').textContent).toBe('2 of 11')
    expect(screen.getByRole('button', { name: 'line 90000' })).toBeTruthy()
    await userEvent.keyboard('{Shift>}{Enter}{Enter}{/Shift}')
    expect(screen.getByRole('status').textContent).toBe('11 of 11')
    await userEvent.type(screen.getByRole('searchbox'), 'x')
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Not found'))
  })

  it('stays at the end while it follows, until the reader scrolls away', () => {
    const items = lines(0, 50)
    const { rerender } = render(list({ items, follow: true }))
    expect(placeOf('line 49')).toBe(VIEW - 30)
    rerender(list({ items: lines(0, 80), follow: true }))
    expect(placeOf('line 79')).toBe(VIEW - 30)
    resized()
    scroll(600)
    rest()
    const before = view().scrollTop
    rerender(list({ items: lines(0, 82), follow: true }))
    expect(view().scrollTop).toBe(before)
    resized()
    fireEvent.click(screen.getByRole('button', { name: '2 new rows' }))
    expect(placeOf('line 81')).toBe(VIEW - 30)
    expect(document.activeElement).toBe(view())
  })

  it('can be empty, and shrink to nothing', () => {
    const { rerender } = render(list({ items: lines(0, 30) }))
    scroll(500)
    rerender(list({ items: [], emptyText: 'no lines' }))
    expect(screen.getByText('no lines')).toBeTruthy()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('gives handlers of the page to its own box', () => {
    const onFocus = vi.fn()
    render(list({ onFocus, id: 'mine', className: 'own' }))
    act(() => screen.getByRole('button', { name: 'line 1' }).focus())
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(document.querySelector('#mine')?.className).toBe('dz-virtual own')
  })
})

/** Loads five lines at a time. */
function Page({ onAsk }: { onAsk: (count: number) => void }) {
  const [count, setCount] = useState(0)
  return list({
    items: lines(0, count),
    onEndReached: async () => {
      onAsk(count)
      await Promise.resolve()
      setCount((now) => now + 5)
    },
  })
}

describe('onEndReached', () => {
  /** Lets what a promise has set off happen. */
  const settled = () => act(async () => {})
  const end = () => scroll(view().scrollHeight - VIEW)
  /** Something to settle by hand, for each call. */
  function calls() {
    const open: { resolve: () => void; reject: (why: Error) => void }[] = []
    const load = vi.fn(() => new Promise<void>((resolve, reject) => open.push({ resolve, reject })))
    return { load, open }
  }

  it('is called when the end comes near, once for each number of items', async () => {
    const load = vi.fn()
    const { rerender } = render(list({ items: lines(0, 100), onEndReached: load }))
    scroll(600)
    expect(load).not.toHaveBeenCalled()
    end()
    expect(load).toHaveBeenCalledTimes(1)
    scroll(600)
    end()
    rerender(list({ items: lines(0, 100), onEndReached: load }))
    expect(load).toHaveBeenCalledTimes(1)
    rerender(list({ items: lines(0, 200), onEndReached: load }))
    expect(load).toHaveBeenCalledTimes(1)
    end()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('goes on until the box is full, and works from no items at all', async () => {
    const asked: number[] = []
    render(
      <StrictMode>
        <Page onAsk={(count) => asked.push(count)} />
      </StrictMode>,
    )
    for (let i = 0; i < 20; i++) await settled()
    // Five rows are 210 high, and the view with what is close to it is 700.
    expect(asked).toEqual([0, 5, 10, 15])
    expect(screen.queryByText('Loading more')).toBeNull()
  })

  it('says that it loads, and does not ask again before that has ended', async () => {
    const { load, open } = calls()
    const { rerender } = render(list({ items: [], onEndReached: load }))
    expect(screen.getByRole('status').textContent).toBe('Loading more')
    expect(screen.queryByText('Nothing here yet')).toBeNull()
    rerender(list({ items: lines(0, 3), onEndReached: load }))
    expect(load).toHaveBeenCalledTimes(1)
    open[0]?.resolve()
    await settled()
    expect(load).toHaveBeenCalledTimes(2)
    open[1]?.resolve()
    await settled()
    // Nothing came, so this is all there is.
    expect(load).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('says that it failed, and tries again only when it is asked to', async () => {
    const { load, open } = calls()
    const items = lines(0, 3)
    const { rerender } = render(list({ items, onEndReached: load }))
    open[0]?.reject(new Error('offline'))
    await settled()
    expect(screen.getByRole('status').textContent).toBe('Could not load more.')
    rerender(list({ items: [...items], onEndReached: load }))
    resized()
    expect(load).toHaveBeenCalledTimes(1)
    const again = screen.getByRole('button', { name: 'Try again' })
    again.focus()
    await userEvent.keyboard('{Enter}')
    expect(load).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('status').textContent).toBe('Loading more')
    expect(document.activeElement).toBe(view())
    open[1]?.resolve()
    await settled()
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('begins anew for another list, also one of the same length, and forgets the old one', async () => {
    const { load, open } = calls()
    const { rerender } = render(list({ items: lines(0, 8), onEndReached: load }))
    rerender(list({ items: lines(500, 8), onEndReached: load }))
    expect(load).toHaveBeenCalledTimes(2)
    open[0]?.reject(new Error('too late'))
    await settled()
    expect(screen.getByRole('status').textContent).toBe('Loading more')
    open[1]?.reject(new Error('offline'))
    await settled()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    rerender(list({ items: lines(500, 4), onEndReached: load }))
    expect(load).toHaveBeenCalledTimes(3)
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('is one list when old rows make room for new ones', () => {
    const { load } = calls()
    const { rerender } = render(list({ items: lines(0, 8), onEndReached: load }))
    for (let from = -1; from > -5; from--) {
      rerender(list({ items: lines(from, 8), onEndReached: load }))
    }
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('does not load while only the found rows are shown', async () => {
    const load = vi.fn()
    const items = lines(0, 100)
    const props = { searchBy: ({ text }: Line) => text, filterable: true, onEndReached: load }
    const { rerender } = render(list({ items, ...props }))
    await userEvent.click(screen.getByRole('button', { name: 'Only these' }))
    await userEvent.type(screen.getByRole('searchbox'), 'line 42')
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1))
    rerender(list({ items: lines(0, 120), ...props }))
    expect(load).not.toHaveBeenCalled()
    await userEvent.clear(screen.getByRole('searchbox'))
    end()
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1))
  })

  it('leaves a list alone that follows its own end', () => {
    const load = vi.fn()
    const { rerender } = render(list({ items: lines(0, 5), follow: true, onEndReached: load }))
    rerender(list({ items: lines(0, 6), follow: true, onEndReached: load }))
    expect(load).not.toHaveBeenCalled()
    rerender(list({ items: lines(0, 6), onEndReached: load }))
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('shows nothing once it is left out, also while it still works', async () => {
    const { load, open } = calls()
    const items = lines(0, 3)
    const { rerender } = render(list({ items, onEndReached: load }))
    rerender(list({ items }))
    expect(screen.queryByText('Loading more')).toBeNull()
    open[0]?.reject(new Error('offline'))
    await settled()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('keeps the words at the end in view, and then the row above them where it is', async () => {
    const MORE = 40
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.hasAttribute('data-now') ? MORE : 0
    })
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      const rows = Number.parseFloat(this.querySelector('ul')?.style.height ?? '') || 0
      return rows + (this.querySelector('[data-now]') ? MORE : 0)
    })
    const { load, open } = calls()
    const { rerender } = render(list({ items: lines(0, 100), onEndReached: load }))
    act(() => view().focus())
    fireEvent.keyDown(view(), { key: 'End' })
    end()
    rest()
    resized()
    expect(placeOf('line 99')).toBe(VIEW - MORE - 30)
    rerender(list({ items: lines(0, 200), onEndReached: load }))
    expect(placeOf('line 99')).toBe(VIEW - MORE - 30)
    open[0]?.resolve()
    await settled()
    expect(placeOf('line 99')).toBe(VIEW - MORE - 30)
  })
})
