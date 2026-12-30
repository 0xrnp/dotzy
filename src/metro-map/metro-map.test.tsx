import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { Stage } from '../picture/stage'
import { type MetroLine, MetroMap, type MetroMapProps, type MetroStation } from '.'

const stations: MetroStation[] = [
  { id: 'a', label: 'Mill', x: 0, y: 1 },
  { id: 'b', label: 'Park', x: 1, y: 1 },
  { id: 'c', label: 'Market', x: 2, y: 1 },
  { id: 'd', label: 'Harbour', x: 3, y: 1 },
  { id: 'e', label: 'Museum', x: 2, y: 0 },
  { id: 'f', label: 'Stadium', x: 2, y: 3 },
  { id: 'g', label: 'Island', x: 5, y: 3 },
]
const lines: MetroLine[] = [
  { id: 'blue', label: 'Blue line', stations: ['a', 'b', 'c', 'd'], signal: 'live' },
  {
    id: 'green',
    label: 'Green line',
    stations: ['e', 'c', 'f'],
    stretches: [{ from: 'c', to: 'f', signal: 'failed', note: 'until Monday' }],
  },
]
const map = (props: Partial<MetroMapProps> = {}) => (
  <Dotzy locale="en">
    <MetroMap label="Metro" stations={stations} lines={lines} {...props} />
  </Dotzy>
)
const focusedName = () => document.activeElement?.getAttribute('aria-label')
/** What the wires show, by the place of the hop in its line. */
function wires() {
  const seen = vi.spyOn(Stage.prototype, 'show')
  return () =>
    Object.fromEntries(
      (seen.mock.lastCall?.[0].links ?? []).map(({ key, look }) => [key, look.signal]),
    )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('MetroMap', () => {
  it('says every line, its stations and what is wrong, in text', () => {
    render(map())
    const [blue, green] = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(blue?.textContent).toBe('Blue line, stops at Mill, Park, Market, Harbour, running')
    expect(green?.textContent).toBe(
      'Green line, stops at Museum, Market, Stadium, closed from Market to Stadium, until Monday',
    )
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('draws a closed stretch as broken, and only that', () => {
    const signals = wires()
    render(map())
    expect(signals()).toEqual({
      '0 blue': 'live',
      '1 blue': 'live',
      '2 blue': 'live',
      '0 green': 'idle',
      '1 green': 'failed',
    })
  })

  it('lights a route and writes it out with its changes', () => {
    const signals = wires()
    render(map({ route: ['a', 'e'] }))
    expect(screen.getByRole('status').textContent).toBe(
      'Blue line from Mill to Market, change at Market to Green line, to Museum. 3 stops, 1 change.',
    )
    expect(signals()).toMatchObject({ '0 blue': 'lit', '1 blue': 'lit', '2 blue': 'live' })
    expect(signals()).toMatchObject({ '0 green': 'lit', '1 green': 'failed' })
  })

  it('says it when a route goes through what is closed, and when no line goes there', () => {
    const { rerender } = render(map({ route: ['c', 'f'] }))
    expect(screen.getByRole('status').textContent).toContain(
      'Green line from Market to Stadium (closed).',
    )
    rerender(map({ route: ['c', 'g'] }))
    expect(screen.getByRole('status').textContent).toContain('no line from Market to Island.')
    rerender(map())
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('makes every station a button that says its lines, and its name can be pressed too', async () => {
    const press = vi.fn()
    render(map({ onStationPress: press, selected: 'b', route: ['a', 'b'] }))
    expect(screen.getAllByRole('button')).toHaveLength(stations.length)
    expect(screen.getByRole('button', { current: true })).toBe(
      screen.getByRole('button', { name: 'Park, Blue line, on the route' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Market, Blue line, Green line' }))
    await userEvent.click(screen.getByText('Museum', { selector: 'label' }))
    expect(press.mock.calls).toEqual([['c'], ['e']])
  })

  it('is one stop for Tab, and the arrow keys follow the lines', async () => {
    const press = vi.fn()
    render(map({ onStationPress: press }))
    await userEvent.tab()
    expect(focusedName()).toBe('Mill, Blue line')
    await userEvent.keyboard('{ArrowLeft}')
    expect(focusedName()).toBe('Mill, Blue line')
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowUp}')
    expect(focusedName()).toBe('Museum, Green line')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(press.mock.calls).toEqual([['f']])
    // No line goes there.
    await userEvent.keyboard('{ArrowRight}')
    expect(focusedName()).toBe('Island')
    await userEvent.keyboard('{Home}')
    expect(focusedName()).toBe('Mill, Blue line')
    await userEvent.tab()
    expect(document.activeElement).toBe(document.body)
  })

  it('stands without stations, and without lines', () => {
    const { rerender } = render(map({ stations: [], lines: [] }))
    expect(screen.getByText('No stations yet')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
    rerender(map({ lines: [], onStationPress: () => {} }))
    expect(screen.getAllByRole('button')).toHaveLength(stations.length)
  })

  it('tells a developer what is wrong with the data, and draws the rest', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(map({ lines: [{ id: 'x', label: 'X', stations: ['a', 'gone', 'b'] }] }))
    expect(warn.mock.calls.flat()).toEqual([
      'MetroMap: line "x" stops at "gone", which is not there.',
    ])
    expect(screen.getByRole('listitem').textContent).toContain('stops at Mill, Park')
  })
})

it('says which station is selected and which are on no line, also without buttons', () => {
  const { rerender } = render(map({ selected: 'c' }))
  expect(screen.getByText('selected: Market')).toBeTruthy()
  expect(screen.getByText('on no line: Island')).toBeTruthy()
  // The buttons say both themselves.
  rerender(map({ selected: 'c', onStationPress: () => {} }))
  expect(screen.queryByText('selected: Market')).toBeNull()
})
