import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChordDiagram, type ChordDiagramFlow, type ChordDiagramProps } from '.'
import { hitRing, NAME, onRing, placeNames, readFlows, readRing, strand } from './ring'

const table = {
  names: ['Ash', 'Elm', 'Oak'],
  values: [
    [5, 30, 10],
    [20, 0, null],
    [15, Number.NaN, -4],
  ],
}
const chart = (props: Partial<ChordDiagramProps> = {}) => (
  <ChordDiagram label="seeds" data={table} {...props} />
)
const slider = () => screen.getByRole('slider', { name: 'seeds' })
const reading = () => slider().getAttribute('aria-valuetext')
const ringOf = (data: ChordDiagramProps['data']) =>
  readRing(readFlows(data), (count) => `${count} others`)
const many = (count: number, value: (from: number, to: number) => number) =>
  Array.from({ length: count * count }, (_, i): ChordDiagramFlow => {
    const [from, to] = [Math.floor(i / count), i % count]
    return { from: `n${from}`, to: `n${to}`, value: value(from, to) }
  })

afterEach(() => vi.restoreAllMocks())

describe('readFlows', () => {
  it('leaves out what is no amount, and copes with rows that are too short or too long', () => {
    expect(readFlows(table).flows).toEqual([
      [0, 0, 5],
      [0, 1, 30],
      [0, 2, 10],
      [1, 0, 20],
      [2, 0, 15],
    ])
    expect(readFlows({ names: ['a', 'b'], values: [[1, 2, 3]] }).flows).toHaveLength(2)
  })

  it('adds up what is there twice in a list', () => {
    const list = [
      { from: 'a', to: 'b', value: 2 },
      { from: 'b', to: 'a', value: 1 },
      { from: 'a', to: 'b', value: 3 },
      { from: 'a', to: 'c', value: undefined },
    ]
    expect(readFlows(list)).toEqual({
      names: ['a', 'b'],
      flows: [
        [0, 1, 5],
        [1, 0, 1],
      ],
    })
  })
})

describe('readRing', () => {
  const wide = ([from, to]: readonly [number, number]) => to - from

  it('makes arcs as long as what leaves, and both ends of a bundle as wide as that', () => {
    const { arcs, pairs } = ringOf(table)
    const unit = wide([arcs[0]?.start ?? 0, arcs[0]?.end ?? 0]) / 45
    expect(arcs.map(({ out, in: into, self }) => [out, into, self])).toEqual([
      [40, 35, 5],
      [20, 30, 0],
      [15, 10, 0],
    ])
    for (const { start, end, out, self } of arcs)
      expect((end - start) / unit).toBeCloseTo(out + self)
    expect(pairs.map(({ a, b }) => [a, b])).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
    ])
    for (const { a, b, there, back, atA, atB } of pairs) {
      // What stays leaves and arrives in the two halves of one part.
      expect(wide(atA) / unit).toBeCloseTo(a === b ? there / 2 : there)
      expect(wide(atB) / unit).toBeCloseTo(a === b ? there / 2 : back)
    }
  })

  it('goes once around, also with one that nothing leaves', () => {
    const { arcs, pairs } = ringOf([
      { from: 'a', to: 'b', value: 1e9 },
      { from: 'c', to: 'b', value: 1 },
    ])
    expect(arcs.map(({ start, end }) => end - start).every((length) => length > 0.05)).toBe(true)
    expect(arcs.at(-1)?.end).toBeLessThan(2 * Math.PI)
    // Everything that comes to `b` meets in one place.
    expect(pairs[0]?.atB[0]).toBe(pairs[0]?.atB[1])
  })

  it('puts the smallest of more than 12 together, and loses nothing', () => {
    const flows = many(300, (from, to) => (from === to ? 0 : 1000 - from))
    const start = performance.now()
    const { arcs, pairs, others } = ringOf(flows)
    expect(performance.now() - start).toBeLessThan(1500)
    expect([arcs.length, others, arcs.at(-1)?.label]).toEqual([12, 289, '289 others'])
    const all = flows.reduce((sum, { value }) => sum + (value ?? 0), 0)
    expect(arcs.reduce((sum, { out, self }) => sum + out + self, 0)).toBe(all)
    expect(pairs.length).toBeLessThanOrEqual(78)
  })
})

describe('placeNames', () => {
  it('never lets two names touch, however they are spread', () => {
    const shapes = [
      many(12, () => 1),
      // One takes almost the whole ring, and all others are close together.
      many(12, (from, to) => (from === to ? 0 : from === 0 ? 1000 : 1)),
      many(12, (from, to) => (from === to ? 0 : from > 9 ? 500 : 1)),
    ]
    for (const flows of shapes) {
      const { arcs } = ringOf(flows)
      const { places, height } = placeNames(arcs, 40)
      places.forEach((one, i) => {
        expect(Math.abs(one.y) + NAME / 2).toBeLessThanOrEqual(height / 2 + 0.001)
        for (const other of places.slice(i + 1))
          if (one.left === other.left)
            expect(Math.abs(one.y - other.y)).toBeGreaterThanOrEqual(NAME - 0.001)
      })
    }
  })
})

describe('hitRing', () => {
  it('finds arcs, names and the bundles between them', () => {
    const model = ringOf(table)
    const names = placeNames(model.arcs, 100)
    const { start = 0, end = 0 } = model.arcs[1] ?? {}
    const at = (x: number, y: number) => hitRing(model, names, 100, x, y)
    expect(at(...onRing((start + end) / 2, 106))).toEqual({ kind: 'arc', at: 1 })
    const { x = 0, y = 0, left = false } = names.places[2] ?? {}
    expect(at(left ? -x - 10 : x + 10, y)).toEqual({ kind: 'arc', at: 2 })
    model.pairs.forEach((pair, i) => {
      const [px, py] = strand(pair, 0.5, 100)[12] ?? [0, 0]
      expect(at(px, py)).toEqual({ kind: 'pair', at: i })
    })
    expect(at(400, 0)).toBeNull()
  })
})

describe('ChordDiagram', () => {
  it('reads both directions of every flow, by name and one by one', async () => {
    render(chart())
    await userEvent.tab()
    expect(document.activeElement).toBe(slider())
    expect(reading()).toBe('Ash: out 40; in 35; to itself 5; Elm 30 out, 20 in; Oak 10 out, 15 in')
    fireEvent.change(slider(), { target: { value: '1' } })
    expect(reading()).toBe('Ash: to itself 5')
    fireEvent.change(slider(), { target: { value: '2' } })
    expect(reading()).toBe('Ash and Elm: Ash to Elm 30; Elm to Ash 20')
  })

  it('goes from name to name with the arrows up and down', async () => {
    render(chart())
    await userEvent.tab()
    await userEvent.keyboard('{ArrowDown}')
    expect(reading()).toMatch(/^Elm: out 20/)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(reading()).toMatch(/^Oak: out 15/)
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}')
    expect(reading()).toMatch(/^Ash: out/)
  })

  it('has every flow in a table, the largest first', () => {
    render(chart({ format: (value) => `${value} kg` }))
    const rows = within(screen.getByRole('table', { name: 'seeds' })).getAllByRole('row')
    expect(rows.map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
      ['From', 'To', 'Value'],
      ['Ash', 'Elm', '30 kg'],
      ['Elm', 'Ash', '20 kg'],
      ['Oak', 'Ash', '15 kg'],
      ['Ash', 'Oak', '10 kg'],
      ['Ash', 'Ash', '5 kg'],
    ])
  })

  it('shows the largest neighbours of a name, and reads out all', async () => {
    render(chart({ data: many(12, (from, to) => (from === to ? 0 : 1 + to)) }))
    await userEvent.tab()
    expect(screen.getByText('and 5 more')).toBeTruthy()
    expect(reading()?.split(';')).toHaveLength(13)
  })

  it('tells empty from loading', () => {
    const none = [{ from: 'a', to: 'b', value: 0 }]
    const { rerender } = render(chart({ data: none, emptyText: 'none' }))
    expect(screen.getByText('none')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(chart({ data: [], emptyText: 'none', loading: true }))
    expect(screen.queryByText('none')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})
