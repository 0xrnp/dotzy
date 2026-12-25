import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type LogLine, LogView, type LogViewProps } from '.'

const lines: LogLine[] = [
  {
    id: 1,
    level: 'info',
    text: 'left the quay',
    time: Date.UTC(2026, 0, 1, 12),
    fields: { boat: 'Heron' },
  },
  { id: 2, level: 'debug', text: 'tide read' },
  { id: 3, level: 'warn', text: 'fuel low', fields: { litres: 38, by: { name: 'Ines' } } },
  { id: 4, level: 'error', text: 'no bell' },
  { id: 5, text: 'a line of its own', fields: { left: undefined } },
]
const many = (count: number): LogLine[] =>
  Array.from({ length: count }, (_, id) => ({
    id,
    level: 'info',
    text: `line ${id}`,
    fields: { id },
  }))
const log = (props: Partial<LogViewProps> = {}) => <LogView label="log" lines={lines} {...props} />
const texts = () =>
  [...document.querySelectorAll('.dz-log-text')].map((one) => one.firstChild?.textContent)
const line = (text: string) => {
  const found = screen.getAllByRole('listitem').find((one) => one.textContent?.includes(text))
  if (!found) throw new Error(`${text} is not shown`)
  return found
}
const fold = (text: string) => within(line(text)).getByRole('button')
const level = (name: RegExp) => screen.getByRole('button', { name })
const view = () => screen.getByRole('region', { name: 'log' })

const ROW = 30
const OPEN = 90
beforeEach(() => {
  // The test browser lays nothing out: lines are 30 high, and 90 when they are open.
  const heightOf = (element: Element) =>
    element.hasAttribute('data-key') ? (element.querySelector('dl') ? OPEN : ROW) : 10 * ROW
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return new DOMRect(0, 0, 400, heightOf(this))
  })
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(10 * ROW)
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return Number.parseFloat(this.querySelector('ul')?.style.height ?? '') || 0
  })
})
afterEach(() => vi.restoreAllMocks())

describe('LogView', () => {
  it('says the level of a line in words, and shows its fields on demand', async () => {
    render(log())
    expect(line('fuel low').textContent).toBe('warnfuel lowlitres=38 by={"name":"Ines"}')
    expect(within(line('no bell')).queryByRole('button')).toBeNull()
    await userEvent.click(fold('fuel low'))
    expect(fold('fuel low').getAttribute('aria-expanded')).toBe('true')
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(['litres', 'by'])
    expect(screen.getAllByRole('definition').map(({ textContent }) => textContent)).toEqual([
      '38',
      '{\n  "name": "Ines"\n}',
    ])
    await userEvent.click(fold('fuel low'))
    expect(screen.queryAllByRole('term')).toHaveLength(0)
  })

  it('writes the time as asked, and leaves out one that is none', () => {
    render(
      log({
        lines: [...lines.slice(0, 1), { id: 9, text: 'when?', time: Number.NaN }],
        formatTime: (time) => time.toISOString().slice(11, 16),
      }),
    )
    expect(line('left the quay').textContent).toContain('12:00')
    expect(line('when?').querySelector('time')).toBeNull()
  })

  it('switches levels off and on, and always shows a line without one', async () => {
    const onLevelsChange = vi.fn()
    render(log({ onLevelsChange }))
    expect(screen.getByRole('group', { name: 'Levels' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^fatal/ })).toBeNull()
    await userEvent.click(level(/^info 1/))
    await userEvent.click(level(/^debug 1/))
    expect(texts()).toEqual(['fuel low', 'no bell', 'a line of its own'])
    expect(onLevelsChange).toHaveBeenLastCalledWith(['trace', 'warn', 'error', 'fatal'])
    await userEvent.click(level(/^info 1/))
    expect(texts()).toContain('left the quay')
  })

  it('shows the levels that the page keeps', async () => {
    const { rerender } = render(log({ levels: ['error'] }))
    expect(texts()).toEqual(['no bell', 'a line of its own'])
    await userEvent.click(level(/^info/))
    expect(texts()).toEqual(['no bell', 'a line of its own'])
    rerender(log({ levels: [], lines: lines.slice(0, 4), noneText: 'none of these' }))
    expect(screen.getByText('none of these')).toBeTruthy()
    rerender(log({ lines: [], emptyText: 'quiet' }))
    expect(screen.getByText('quiet')).toBeTruthy()
  })

  it('finds a word in folded fields and opens them', async () => {
    render(log())
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find' }), 'ines')
    await waitFor(() => expect(fold('fuel low').getAttribute('aria-expanded')).toBe('true'))
    await userEvent.clear(screen.getByRole('searchbox'))
    await userEvent.type(screen.getByRole('searchbox'), 'quay')
    await waitFor(() => expect(screen.getByText('1 of 1')).toBeTruthy())
    expect(fold('left the quay').getAttribute('aria-expanded')).toBe('false')
  })

  it('brings a line that opens into the middle, and stops following', async () => {
    const some = many(100).map((one) => (one.id === 95 ? { ...one, fields: { by: 'Ines' } } : one))
    render(log({ lines: some }))
    await userEvent.type(screen.getByRole('searchbox'), 'ines')
    await waitFor(() => expect(fold('line 95').getAttribute('aria-expanded')).toBe('true'))
    const top = Number.parseFloat(line('line 95').style.top) - view().scrollTop
    expect(top).toBeGreaterThan(0)
    expect(top + OPEN).toBeLessThanOrEqual(10 * ROW)
  })

  it('can show only what was found', async () => {
    render(log())
    await userEvent.click(screen.getByRole('button', { name: 'Only these' }))
    expect(texts()).toHaveLength(5)
    await userEvent.type(screen.getByRole('searchbox'), 'l')
    await userEvent.type(screen.getByRole('searchbox'), 'ow')
    await waitFor(() => expect(texts()).toEqual(['fuel low']))
    expect(line('fuel low').getAttribute('aria-setsize')).toBe('1')
    await userEvent.clear(screen.getByRole('searchbox'))
    await waitFor(() => expect(texts()).toHaveLength(5))
  })

  it('stays at the newest line, and holds still once a line is opened', () => {
    const { rerender } = render(log({ lines: many(100) }))
    const toEnd = () => view().scrollHeight - view().clientHeight - view().scrollTop
    expect(toEnd()).toBe(0)
    rerender(log({ lines: many(102) }))
    expect(toEnd()).toBe(0)
    const before = view().scrollTop
    expect(before).toBeGreaterThan(80 * ROW)
    act(() => fold('line 95').click())
    expect(view().scrollTop).toBe(before)
    rerender(log({ lines: many(110) }))
    expect(view().scrollTop).toBe(before)
  })

  it('starts at the oldest line when it does not follow', () => {
    render(log({ lines: many(100), follow: false }))
    expect(view().scrollTop).toBe(0)
  })

  it('goes from line to line with the arrow keys, and out of the log with Tab', async () => {
    const some = many(200).map((one) => (one.id === 1 ? { ...one, fields: undefined } : one))
    render(
      <>
        {log({ lines: some, follow: false })}
        <button type="button">after</button>
      </>,
    )
    act(() => fold('line 0').focus())
    await userEvent.keyboard('{ArrowDown}')
    // Line 1 has nothing to open.
    expect(document.activeElement).toBe(fold('line 2'))
    await userEvent.keyboard('{ArrowRight}')
    expect(fold('line 2').getAttribute('aria-expanded')).toBe('true')
    await userEvent.keyboard('{ArrowLeft}')
    expect(fold('line 2').getAttribute('aria-expanded')).toBe('false')
    await userEvent.keyboard('{End}')
    expect(document.activeElement).toBe(fold('line 199'))
    expect(fireEvent.keyDown(fold('line 199'), { key: 'Home', metaKey: true })).toBe(true)
    await userEvent.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(fold('line 198'))
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByText('after'))
  })

  it('writes any value in its fields', async () => {
    const loop: Record<string, unknown> = {}
    loop.self = loop
    render(log({ lines: [{ id: 1, text: 'odd', fields: { loop, big: 5n, nothing: undefined } }] }))
    await userEvent.click(fold('odd'))
    expect(screen.getAllByRole('definition').map(({ textContent }) => textContent)).toEqual([
      '[object Object]',
      '5',
      'undefined',
    ])
  })

  it('writes large whole numbers, and what cannot be written at all', async () => {
    const bare = Object.assign(Object.create(null), { id: 7n })
    const loop = Object.create(null)
    loop.self = loop
    render(log({ lines: [{ id: 1, text: 'odd', fields: { order: { id: 5n }, bare, loop } }] }))
    expect(fold('odd').textContent).toBe('order={"id":"5"} bare={"id":"7"} loop=[object Object]')
  })

  it('is there without scripts', () => {
    expect(renderToString(log())).toContain('fuel low')
  })
})
