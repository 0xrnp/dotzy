import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { JsonView, type JsonViewProps } from '.'
import { findNodes, pathOf, previewOf, textOf, visibleNodes, writePath, writeValue } from './nodes'

const boat = {
  name: 'Heron',
  crew: ['Ada', 'Bo'],
  berth: { row: 'A', 'spot no': 7 },
  dog: null,
}
const view = (props: Partial<JsonViewProps> = {}) => (
  <JsonView label="boat" value={boat} {...props} />
)
const rows = () => screen.getAllByRole('treeitem').map((row) => row.textContent)
const row = (text: string) => {
  const found = screen.getAllByRole('treeitem').find((one) => one.textContent?.startsWith(text))
  if (!found) throw new Error(`${text} is not shown`)
  return found
}
const path = () => document.querySelector('.dz-json-path')?.textContent
const focusFirst = () => act(() => row('4 keys').focus())

afterEach(() => vi.restoreAllMocks())

describe('nodes', () => {
  const all = (value: unknown) => visibleNodes(value, () => true)

  it('cuts long lists into ranges, and ranges into ranges', () => {
    const list = Array.from({ length: 25_000 }, (_, i) => i)
    const top = visibleNodes(list, ({ level }) => level === 1)
    expect(top.map(({ kind, start, size }) => [kind, start, size])).toEqual([
      ['array', 0, 25_000],
      ['range', 0, 10_000],
      ['range', 10_000, 10_000],
      ['range', 20_000, 5000],
    ])
    const nodes = all(list)
    expect(nodes.filter(({ kind }) => kind === 'number').map(({ value }) => value)).toEqual(list)
    expect(new Set(nodes.map(({ id }) => id)).size).toBe(nodes.length)
    expect(visibleNodes(list.slice(0, 100), () => true)[1]?.kind).toBe('number')
  })

  it('keeps the id of something when the list around it gets long enough to be cut', () => {
    const idOf = (length: number) =>
      all(Array.from({ length }, (_, i) => i)).find(({ value }) => value === 7)?.id
    expect(idOf(101)).toBe(idOf(100))
  })

  it('tells keys apart that would look the same in a path', () => {
    const ids = all({ 'a/b': 1, a: { b: 2 }, '~1': 3, '/': 4 }).map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('stops where an object contains itself, and shows one that is there twice', () => {
    const loop: Record<string, unknown> = { name: 'loop' }
    loop.self = loop
    expect(all(loop).map(({ kind }) => kind)).toEqual(['object', 'string', 'circle'])
    const shared = { a: 1 }
    expect(all([shared, shared]).map(({ kind }) => kind)).toEqual([
      'array',
      'object',
      'number',
      'object',
      'number',
    ])
  })

  it('goes as deep as a value goes', () => {
    let deep: unknown = 'bottom'
    for (let i = 0; i < 20_000; i++) deep = [deep]
    expect(findNodes(deep, 'bottom')).toHaveLength(1)
  })

  it('writes paths that work in code', () => {
    const [found] = findNodes({ boats: [{ 'spot no': { näme: 5 } }] }, '5')
    expect(found && writePath(pathOf(found))).toBe('$.boats[0]["spot no"].näme')
    // A range is not a part of the path.
    const [last] = findNodes({ list: Array.from({ length: 300 }, (_, i) => i) }, '299')
    expect(last && writePath(pathOf(last))).toBe('$.list[299]')
  })

  it('copies a text without quotes, a part of a list, and other things as JSON', () => {
    const [text] = all('two\nlines')
    expect(text && writeValue(text)).toBe('two\nlines')
    const [whole, range] = all(Array.from({ length: 101 }, (_, i) => i))
    expect(range && JSON.parse(writeValue(range))).toHaveLength(100)
    expect(whole && JSON.parse(writeValue(whole))).toHaveLength(101)
    expect(all(undefined).map(writeValue)).toEqual(['undefined'])
    expect(all(new Date(0)).map(writeValue)).toEqual(['1970-01-01T00:00:00.000Z'])
  })

  it('shows a Map as its entries, a Set as a list and an error by its message', () => {
    const shown = (value: unknown) =>
      all(value).map(({ kind, name, value: own }) => [name, kind === 'array' ? kind : own])
    expect(shown(new Map([['a', 1]]))).toEqual([
      [null, 'array'],
      [0, 'array'],
      [0, 'a'],
      [1, 1],
    ])
    expect(shown(new Set(['x', 'y']))).toEqual([
      [null, 'array'],
      [0, 'x'],
      [1, 'y'],
    ])
    expect(all(new Error('boom')).map(textOf)).toEqual(['Error: boom'])
    const lost = Object.assign(new Error('no file'), { code: 'ENOENT' })
    expect(all(lost).map(textOf).slice(1)).toEqual(['"no file"', '"ENOENT"'])
    const inside = new Map<string, unknown>()
    inside.set('self', inside)
    expect(all(inside).map(({ kind }) => kind)).toEqual(['array', 'array', 'string', 'circle'])
  })

  it('shows the error of what cannot be read as its value', () => {
    const value = {
      get broken() {
        throw new Error('not yet')
      },
      toJson: 1,
      nested: {
        toJSON() {
          throw new TypeError('nor this')
        },
      },
    }
    expect(all(value).slice(1).map(textOf)).toEqual(['Error: not yet', '1', 'TypeError: nor this'])
  })

  it('copies a large whole number, a Map, a Set and an error', () => {
    const copied = (value: unknown) => all(value).slice(0, 1).map(writeValue)[0] ?? ''
    expect(copied(9007199254740993n)).toBe('9007199254740993')
    expect(JSON.parse(copied({ id: 9007199254740993n }))).toEqual({ id: '9007199254740993' })
    expect(JSON.parse(copied({ map: new Map([['a', 1]]), set: new Set([2]) }))).toEqual({
      map: [['a', 1]],
      set: [2],
    })
    expect(copied(new Error('boom'))).toBe('Error: boom')
    expect(JSON.parse(copied([new Error('boom')]))).toEqual(['Error: boom'])
  })

  it('shows the start of what is closed', () => {
    const preview = (value: unknown) => all(value).slice(0, 1).map(previewOf)[0]
    expect(preview(boat)).toBe('name: "Heron", crew: […], berth: {…}, dog: null')
    expect(preview(Array.from({ length: 5000 }, (_, i) => i))).toBe('0, 1, 2, 3, 4, 5, 6, 7, …')
    expect(preview(['x'.repeat(500)])).toHaveLength(25)
  })
})

describe('JsonView', () => {
  it('is a tree with one level open', () => {
    render(view())
    expect(rows()).toEqual([
      '4 keys',
      'name: "Heron"',
      'crew: [ "Ada", "Bo" ] 2 items',
      'berth: { row: "A", spot no: 7 } 2 keys',
      'dog: null',
    ])
    expect(row('crew').getAttribute('aria-level')).toBe('2')
    expect(row('crew').getAttribute('aria-expanded')).toBe('false')
    expect(row('name').getAttribute('aria-expanded')).toBeNull()
    expect(row('dog').getAttribute('aria-posinset')).toBe('4')
  })

  it('opens and closes with a press', async () => {
    render(view())
    await userEvent.click(row('crew'))
    expect(rows().slice(2, 5)).toEqual(['crew: 2 items', '0: "Ada"', '1: "Bo"'])
    expect(path()).toBe('$.crew')
    await userEvent.click(row('4 keys'))
    expect(rows()).toHaveLength(1)
  })

  it('is walked through with the arrow keys', async () => {
    render(view())
    focusFirst()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}{ArrowRight}')
    expect(document.activeElement).toBe(row('0: "Ada"'))
    expect(path()).toBe('$.crew[0]')
    await userEvent.keyboard('{ArrowLeft}')
    expect(document.activeElement).toBe(row('crew'))
    await userEvent.keyboard('{ArrowLeft}')
    expect(row('crew').getAttribute('aria-expanded')).toBe('false')
    await userEvent.keyboard('{End}')
    expect(document.activeElement).toBe(row('dog'))
    await userEvent.keyboard('{Home}{Enter}')
    expect(rows()).toHaveLength(1)
    expect(screen.getAllByRole('treeitem').filter((one) => one.tabIndex === 0)).toHaveLength(1)
    // This belongs to the browser.
    expect(fireEvent.keyDown(row('{ name'), { key: 'ArrowRight', altKey: true })).toBe(true)
    expect(rows()).toHaveLength(1)
  })

  it('can be reached with Tab after it was scrolled', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200)
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(91 * 28)
    const value = Object.fromEntries(Array.from({ length: 90 }, (_, i) => [`k${i}`, i]))
    render(view({ value, searchable: false }))
    const stops = () =>
      screen.getAllByRole('treeitem').flatMap((one) => (one.tabIndex === 0 ? one.textContent : []))
    expect(stops()).toEqual(['90 keys'])
    const area = screen.getByRole('region', { name: 'boat' })
    act(() => {
      area.scrollTop = 28 * 60
      fireEvent.scroll(area)
    })
    expect(stops()).toEqual(['k59: 59'])
    // What was read last is still what the path and the buttons are about.
    expect(path()).toBe('$')
    act(() => row('k59').focus())
    await userEvent.keyboard('{ArrowDown}')
    expect(stops()).toEqual(['k60: 60'])
    expect(path()).toBe('$.k60')
  })

  it('finds names and values in what is closed, and leaves the rest closed', async () => {
    render(view())
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find' }), 'BO')
    await waitFor(() => expect(screen.getByText('1 of 1')).toBeTruthy())
    expect(row('1: "Bo"').getAttribute('data-found')).toBe('true')
    await userEvent.clear(screen.getByRole('searchbox'))
    await userEvent.type(screen.getByRole('searchbox'), 'spot')
    await waitFor(() => expect(row('spot no').getAttribute('data-found')).toBe('true'))
    expect(row('crew').getAttribute('aria-expanded')).toBe('false')
    expect(path()).toBe('$.berth["spot no"]')
    await userEvent.type(screen.getByRole('searchbox'), 'zz')
    await waitFor(() => expect(screen.getByText('Not found')).toBeTruthy())
  })

  it('goes round through what was found', async () => {
    render(view({ value: { a: 'fish', b: { c: 'fish' }, d: 'fish' } }))
    await userEvent.type(screen.getByRole('searchbox'), 'fish')
    await waitFor(() => expect(path()).toBe('$.a'))
    await userEvent.keyboard('{Enter}')
    expect(path()).toBe('$.b.c')
    await userEvent.keyboard('{Enter}{Enter}')
    expect(path()).toBe('$.a')
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(path()).toBe('$.d')
  })

  it('cuts a long text, and opens it when it is searched for further on', async () => {
    const text = `${'word '.repeat(60)}needle`
    render(view({ value: { text } }))
    expect(row('text').textContent).toContain('… 126 more characters')
    await userEvent.click(row('text'))
    expect(row('text').textContent).toContain('needle')
    await userEvent.click(row('text'))
    expect(row('text').textContent).not.toContain('needle')
    await userEvent.type(screen.getByRole('searchbox'), 'needle')
    await waitFor(() => expect(row('text').textContent).toContain('needle'))
  })

  it('opens and closes everything, but not the parts of a long list', async () => {
    render(view({ value: { list: Array.from({ length: 250 }, (_, i) => [i]) } }))
    await userEvent.click(screen.getByRole('button', { name: 'Unfold all' }))
    expect(rows()).toEqual(['1 key', 'list: 250 items', '0 … 99', '100 … 199', '200 … 249'])
    await userEvent.click(row('200'))
    expect(rows()).toContain('200: 1 item')
    await userEvent.click(screen.getByRole('button', { name: 'Fold all' }))
    expect(rows()).toHaveLength(2)
  })

  it('copies the path and the value', async () => {
    const user = userEvent.setup()
    render(view())
    await user.click(row('berth'))
    await user.click(screen.getByRole('button', { name: 'Copy path' }))
    expect(await navigator.clipboard.readText()).toBe('$.berth')
    await user.click(screen.getByRole('button', { name: 'Copy value' }))
    expect(await navigator.clipboard.readText()).toBe(JSON.stringify(boat.berth, null, 2))
  })

  it('copies the value of the row with the focus, unless a text is marked', () => {
    render(view())
    act(() => row('name').focus())
    const copy = () => {
      const setData = vi.fn()
      const event = createEvent.copy(row('name'), { clipboardData: { setData } })
      fireEvent(row('name'), event)
      return { setData, prevented: event.defaultPrevented }
    }
    const { setData, prevented } = copy()
    expect(setData).toHaveBeenCalledExactlyOnceWith('text/plain', 'Heron')
    expect(prevented).toBe(true)
    expect(document.querySelector('.dz-json > [role="status"]')?.textContent).toBe('Copied')
    document.getSelection()?.selectAllChildren(row('name'))
    expect(copy().prevented).toBe(false)
    document.getSelection()?.removeAllRanges()
  })

  it('stays open and in its place when the value changes', async () => {
    const { rerender } = render(view())
    await userEvent.click(row('crew'))
    rerender(view({ value: { ...boat, crew: ['Ada', 'Bo', 'Cyr'] } }))
    expect(rows()).toContain('2: "Cyr"')
    act(() => row('2: "Cyr"').focus())
    rerender(view({ value: { ...boat, crew: [] } }))
    expect(path()).toBe('$.crew')
    expect(row('crew').getAttribute('aria-expanded')).toBeNull()
  })

  it('shows any value, and 100,000 of them without a wait', () => {
    const { rerender } = render(view({ value: undefined }))
    expect(rows()).toEqual(['undefined'])
    rerender(view({ value: [] }))
    expect(rows()).toEqual(['0 items'])
    const start = performance.now()
    rerender(
      view({ depth: 9, value: Array.from({ length: 100 }, () => Array(100).fill([1, 2, 3])) }),
    )
    expect(performance.now() - start).toBeLessThan(1500)
    expect(rows().length).toBeLessThan(60)
  })
})
