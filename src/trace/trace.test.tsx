import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dotwork } from '../look/provider'
import { Trace, type TraceProps, type TraceSpan } from '.'
import { clipRows, criticalPath, openRows, pathOver, readSpans } from './spans'

const spans: TraceSpan[] = [
  { id: 'late', parent: 'root', label: 'send mail', start: 90, end: 180 },
  { id: 'root', label: 'GET /cart', service: 'web', start: 0, end: 100 },
  { id: 'load', parent: 'root', label: 'load cart', service: 'orders', start: 10, end: 80 },
  { id: 'read', parent: 'load', label: 'select', start: 20, end: 50 },
  { id: 'side', parent: 'load', label: 'ask cache', start: 22, end: 40 },
  { id: 'write', parent: 'load', label: 'update', start: 55, end: 78, signal: 'failed' },
]
const path = (list: TraceSpan[]) =>
  criticalPath(readSpans(list)).map(({ id, from, to }) => `${id} ${from}-${to}`)
const names = () =>
  screen.getAllByRole('treeitem').map((row) => row.querySelector('.dw-trace-label')?.textContent)
const active = () => {
  const id = screen.getByRole('tree').getAttribute('aria-activedescendant')
  return document.getElementById(id ?? '')?.querySelector('.dw-trace-label')?.textContent
}
const row = (label: string) => {
  const found = screen
    .getAllByRole('treeitem')
    .find((one) => one.querySelector('.dw-trace-label')?.textContent === label)
  if (!found) throw new Error(`no row "${label}"`)
  return found
}
/** One request of 2,000 spans. */
const many = Array.from(
  { length: 2000 },
  (_, i): TraceSpan => ({
    id: `s${i}`,
    parent: i ? 's0' : undefined,
    label: `span ${i}`,
    start: i,
    end: i ? i + 1 : 2000,
  }),
)
const toggle = (label: string) => {
  const found = row(label).querySelector('.dw-trace-toggle')
  if (!found) throw new Error(`no toggle in "${label}"`)
  return found
}

afterEach(() => vi.restoreAllMocks())

describe('criticalPath', () => {
  it('follows what the request waited for, from start to end', () => {
    expect(path(spans)).toEqual([
      'root 0-10',
      'load 10-20',
      'read 20-50',
      'load 50-55',
      'write 55-78',
      'load 78-80',
      'root 80-100',
    ])
  })

  it('covers the time of a request without a hole, whatever ran beside it', () => {
    const many = Array.from({ length: 60 }, (_, i): TraceSpan => {
      const start = (i * 37) % 90
      const parent = i === 0 ? undefined : `s${Math.floor((i - 1) / 3)}`
      return { id: `s${i}`, parent, label: '', start: i && start, end: i ? start + 9 : 100 }
    })
    const pieces = criticalPath(readSpans(many))
    expect(pieces[0]?.from).toBe(0)
    expect(pieces.at(-1)?.to).toBe(100)
    pieces.slice(1).forEach((piece, i) => {
      expect(piece.from).toBe(pieces[i]?.to)
    })
  })

  it('goes through several roots, and leaves the time between them out', () => {
    const two = [
      { id: 'a', label: '', start: 0, end: 10 },
      { id: 'b', label: '', start: 30, end: 40 },
    ]
    expect(path(two)).toEqual(['a 0-10', 'b 30-40'])
    const lines = pathOver(criticalPath(readSpans(two)), { start: 0, end: 40 }, (id) =>
      id === 'a' ? 0 : 1,
    )
    expect(lines).toHaveLength(2)
  })

  it('keeps a child inside its parent when their clocks differ', () => {
    const early = [
      { id: 'a', label: '', start: 10, end: 30 },
      { id: 'b', parent: 'a', label: '', start: 5, end: 20 },
    ]
    expect(path(early)).toEqual(['b 10-20', 'a 20-30'])
  })

  it('takes a child that ends a moment after its parent for one that it waited for', () => {
    const calls = (end: number) => [
      { id: 'client', label: '', start: 0, end: 100 },
      { id: 'server', parent: 'client', label: '', start: 1, end },
      { id: 'db', parent: 'server', label: '', start: 2, end: 98 },
    ]
    const blamed = ['client 0-1', 'server 1-2', 'db 2-98']
    expect(path(calls(99.5))).toEqual([...blamed, 'server 98-99.5', 'client 99.5-100'])
    expect(path(calls(100.5))).toEqual([...blamed, 'server 98-100'])
    // What really went on after the answer was sent.
    expect(path(calls(150))).toEqual(['client 0-100'])
  })

  it('does the same for a span that ends a moment after the next one began', () => {
    const after = [
      { id: 'root', label: '', start: 0, end: 100 },
      { id: 'a', parent: 'root', label: '', start: 0, end: 50.4 },
      { id: 'b', parent: 'root', label: '', start: 50, end: 100 },
    ]
    expect(path(after)).toEqual(['a 0-50', 'b 50-100'])
  })
})

describe('the path over the rows', () => {
  const rowsOf = (list: TraceSpan[], folded: string[] = []) => {
    const request = readSpans(list)
    const rows = openRows(request.roots, new Set(folded)).map(({ one }) => one.id)
    const rowOf = (id: string) => (rows.includes(id) ? rows.indexOf(id) : rows.indexOf('load'))
    return pathOver(criticalPath(request), { start: 0, end: 100 }, rowOf)
  }

  it('turns from row to row at the moment one waits for the next', () => {
    // root, load, read, side, write, late
    expect(rowsOf(spans)).toEqual([
      [
        [0, 0],
        [0.1, 0],
        [0.1, 1],
        [0.2, 1],
        [0.2, 2],
        [0.5, 2],
        [0.5, 1],
        [0.55, 1],
        [0.55, 4],
        [0.78, 4],
        [0.78, 1],
        [0.8, 1],
        [0.8, 0],
        [1, 0],
      ],
    ])
  })

  it('does not go up and down for a moment, and stays in a row that is folded', () => {
    const quick = [
      { id: 'root', label: '', start: 0, end: 100 },
      { id: 'a', parent: 'root', label: '', start: 0, end: 50 },
      { id: 'b', parent: 'root', label: '', start: 50.5, end: 100 },
    ]
    const [line] = rowsOf(quick)
    expect(line?.map(([, at]) => at)).toEqual([1, 1, 2, 2])
    const [folded] = rowsOf(spans, ['load'])
    expect(folded?.map(([, at]) => at)).toEqual([0, 0, 1, 1, 0, 0])
  })

  it('is cut where the rows that are drawn end', () => {
    const line = [
      [0, 0],
      [0.5, 0],
      [0.5, 9],
      [0.7, 9],
      [0.7, 2],
      [1, 2],
    ] as const
    expect(clipRows(line, 1, 4)).toEqual([
      [
        [0.5, 1],
        [0.5, 4],
      ],
      [
        [0.7, 4],
        [0.7, 2],
        [1, 2],
      ],
    ])
    expect(clipRows(line, 20, 30)).toEqual([])
  })
})

describe('what a page can get wrong', () => {
  it('survives spans without a time, with a wrong one, twice, or in a circle', () => {
    const { roots, start, end, problems } = readSpans([
      { id: 'a', label: '', start: 100, end: 200 },
      { id: 'b', parent: 'a', label: '', start: Number.NaN, end: Number.NaN },
      { id: 'c', parent: 'a', label: '', start: 150, end: 120 },
      { id: 'a', label: 'again', start: 0, end: 900 },
      { id: 'x', parent: 'y', label: '', start: 110, end: 120 },
      { id: 'y', parent: 'x', label: '', start: 110, end: 120 },
      { id: 'z', parent: 'gone', label: '', start: 130, end: 140 },
    ])
    expect([start, end]).toEqual([100, 200])
    expect(roots.map(({ id }) => id).toSorted()).toEqual(['a', 'x', 'z'])
    expect(problems).toEqual([
      'span "b" has no time',
      'span "c" does not end after it starts',
      'span "a" is listed more than once',
      'span "x" is inside itself',
    ])
    expect(path([{ id: 'n', label: '', start: Number.NaN, end: Number.NaN }])).toEqual([])
  })

  it('takes a chain of 50,000 spans without a full call stack or a long wait', () => {
    const chain = Array.from(
      { length: 50_000 },
      (_, i): TraceSpan => ({
        id: `${i}`,
        parent: i ? `${i - 1}` : undefined,
        label: '',
        start: i,
        end: 100_000 - i,
      }),
    )
    const began = performance.now()
    const request = readSpans(chain)
    expect(openRows(request.roots, new Set())).toHaveLength(50_000)
    expect(criticalPath(request).length).toBeGreaterThan(50_000)
    expect(performance.now() - began).toBeLessThan(2000)
  })

  it('warns once, and says when there is nothing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const wrong = [{ id: 'a', label: 'a', start: Number.NaN, end: Number.NaN }]
    const { rerender } = render(<Trace label="Request" spans={wrong} />)
    rerender(<Trace label="Request" spans={wrong} />)
    expect(warn.mock.calls).toEqual([['Trace: span "a" has no time.']])
    expect(screen.getByRole('treeitem').textContent).not.toMatch(/NaN|0ms/)
    rerender(<Trace label="Request" spans={[]} />)
    expect(screen.getByText('Nothing was recorded')).toBeTruthy()
    expect(screen.queryByRole('tree')).toBeNull()
  })
})

describe('Trace', () => {
  it('is a tree in the order things began, with their times in words', () => {
    render(
      <Dotwork locale="en">
        <Trace label="Request" spans={spans} />
      </Dotwork>,
    )
    screen.getByRole('tree', { name: 'Request' })
    expect(names()).toEqual([
      'GET /cart',
      'load cart',
      'select',
      'ask cache',
      'update',
      'send mail',
    ])
    expect(row('load cart').textContent).toBe('load cart, orders, 70ms, critical path 17ms')
    expect(row('ask cache').textContent).toBe('ask cache, 18ms')
    expect(row('update').textContent).toContain('update, failed, 23ms')
    expect(row('select').getAttribute('aria-level')).toBe('3')
    expect(row('update').getAttribute('aria-posinset')).toBe('3')
  })

  it('walks and folds with the keys of a tree', async () => {
    const select = vi.fn()
    render(<Trace label="Request" spans={spans} onSelect={select} />)
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('tree'))
    expect(active()).toBe('GET /cart')
    await userEvent.keyboard('{ArrowDown}{ArrowRight}')
    expect(active()).toBe('select')
    await userEvent.keyboard('{ArrowLeft}')
    expect(active()).toBe('load cart')
    await userEvent.keyboard('{ArrowLeft}')
    expect(names()).toEqual(['GET /cart', 'load cart', 'send mail'])
    expect(row('load cart').getAttribute('aria-expanded')).toBe('false')
    expect(row('load cart').textContent).toContain('3 inside')
    await userEvent.keyboard('{End}')
    expect(active()).toBe('send mail')
    await userEvent.keyboard('{ArrowDown}{Home}{ArrowUp}{Enter}')
    expect(active()).toBe('GET /cart')
    expect(select.mock.calls).toEqual([['root', spans[1]]])
    expect(row('GET /cart').getAttribute('aria-selected')).toBe('true')
    await userEvent.keyboard('{ArrowDown}*')
    expect(names()).toHaveLength(6)
  })

  it('leaves keys with Alt, Ctrl or Cmd to the browser, and those the page has used', () => {
    const { rerender } = render(<Trace label="Request" spans={spans} />)
    const tree = screen.getByRole('tree')
    for (const key of ['altKey', 'ctrlKey', 'metaKey'])
      expect(fireEvent.keyDown(tree, { key: 'ArrowDown', [key]: true })).toBe(true)
    expect(active()).toBe('GET /cart')
    rerender(<Trace label="Request" spans={spans} onKeyDown={(e) => e.preventDefault()} />)
    fireEvent.keyDown(tree, { key: 'ArrowDown' })
    expect(active()).toBe('GET /cart')
  })

  it('folds with its arrow and selects with the rest of the row', async () => {
    const select = vi.fn()
    const press = vi.fn()
    render(<Trace label="Request" spans={spans} onSelect={select} onClick={press} />)
    await userEvent.click(toggle('load cart'))
    expect(names()).toHaveLength(3)
    expect(select).not.toHaveBeenCalled()
    await userEvent.click(row('send mail'))
    expect(select).toHaveBeenCalledTimes(1)
    expect(press).toHaveBeenCalledTimes(2)
  })

  it('counts what is folded, however much it is', () => {
    const crowd = Array.from({ length: 300_000 }, (_, i): TraceSpan => {
      const time = { start: 0, end: 1 }
      return { id: `${i}`, parent: i ? '0' : undefined, label: 'root', ...time }
    })
    render(<Trace label="Request" spans={crowd} folded={['0']} />)
    expect(row('root').textContent).toContain('299999 inside')
  })

  it('stays as the page says when the page decides', async () => {
    const change = vi.fn()
    const select = vi.fn()
    render(
      <Trace
        label="Request"
        spans={spans}
        folded={['load']}
        onFoldedChange={change}
        selected="root"
        onSelect={select}
      />,
    )
    await userEvent.click(toggle('load cart'))
    await userEvent.click(row('send mail'))
    expect(change.mock.calls).toEqual([[[]]])
    expect(select).toHaveBeenCalledTimes(1)
    expect(names()).toHaveLength(3)
    expect(row('GET /cart').getAttribute('aria-selected')).toBe('true')
    expect(row('send mail').getAttribute('aria-selected')).toBe('false')
  })

  it('keeps the place of the keyboard when the span it was on is folded away', async () => {
    const page = (folded: string[]) => <Trace label="Request" spans={spans} folded={folded} />
    const { rerender } = render(page([]))
    await userEvent.tab()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(active()).toBe('ask cache')
    rerender(page(['load']))
    expect(active()).toBe('load cart')
  })

  it('puts only some of thousands on the page, and always the one with the keyboard', async () => {
    render(<Trace label="Request" spans={many} />)
    expect(screen.getAllByRole('treeitem').length).toBeLessThan(80)
    await userEvent.tab()
    await userEvent.keyboard('{End}')
    expect(active()).toBe('span 1999')
    expect(row('span 1999').getAttribute('aria-setsize')).toBe('1999')
    expect(screen.getAllByRole('treeitem').length).toBeLessThan(80)
  })

  it('has the keyboard on the tree after a click, also far from the row that was clicked', async () => {
    const focus = vi.fn()
    render(<Trace label="Request" spans={many} onFocus={focus} />)
    const tree = screen.getByRole('tree')
    await userEvent.click(row('span 5'))
    expect(document.activeElement).toBe(tree)
    // The frame around the row comes with the first key.
    expect(tree.hasAttribute('data-mouse')).toBe(true)
    await userEvent.keyboard('{ArrowDown}')
    expect(tree.hasAttribute('data-mouse')).toBe(false)
    expect(active()).toBe('span 6')
    await userEvent.keyboard('{End}{ArrowUp}')
    expect(active()).toBe('span 1998')
    expect(document.activeElement).toBe(tree)
    expect(focus).toHaveBeenCalledTimes(1)
    // A screen reader clicks without a mouse.
    act(() => row('span 1998').focus())
    fireEvent.click(row('span 1998'))
    expect(document.activeElement).toBe(tree)
    // Back with the Tab key after a click elsewhere.
    await userEvent.click(row('span 1998'))
    act(() => tree.blur())
    await userEvent.tab()
    expect(tree.hasAttribute('data-mouse')).toBe(false)
  })

  describe('with a height', () => {
    const page = (props: Partial<TraceProps> = {}) => (
      <>
        <style>{'.dw-trace-view { --dw-trace-row: 20px }'}</style>
        <Trace label="Request" spans={many} {...props} />
      </>
    )
    const box = () => screen.getByRole('tree')
    /** The top of a row, seen from the top of the box. */
    const topOf = (index: number) => index * 20 - box().scrollTop

    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)
    })

    it('draws the rows that someone scrolls to', () => {
      const scroll = vi.fn()
      render(page({ onScroll: scroll }))
      expect(names()).not.toContain('span 1000')
      box().scrollTop = 20_000
      fireEvent.scroll(box())
      expect(names()).toEqual(expect.arrayContaining(['span 1000', 'span 1019']))
      expect(names().length).toBeLessThan(80)
      expect(scroll).toHaveBeenCalledTimes(1)
    })

    it('shows the span that the page selects, and the keyboard goes on from there', async () => {
      const { rerender } = render(page({ selected: null }))
      await userEvent.click(row('span 5'))
      expect(box().scrollTop).toBe(0)
      rerender(page({ selected: 's1500' }))
      expect(topOf(1500)).toBeGreaterThanOrEqual(0)
      expect(topOf(1500)).toBeLessThan(400)
      expect(active()).toBe('span 1500')
      await userEvent.keyboard('{ArrowDown}')
      expect(active()).toBe('span 1501')
      // A new render with the same choice leaves the reader where they are.
      box().scrollTop = 0
      rerender(page({ selected: 's1500', spans: [...many] }))
      expect(box().scrollTop).toBe(0)
      expect(active()).toBe('span 1501')
    })

    it('shows it also when the spans come later', () => {
      const { rerender } = render(page({ selected: 's1500', spans: [] }))
      rerender(page({ selected: 's1500' }))
      expect(active()).toBe('span 1500')
      expect(topOf(1500)).toBeLessThan(400)
    })
  })
})
