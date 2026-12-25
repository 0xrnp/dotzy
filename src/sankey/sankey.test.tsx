import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { Sankey, type SankeyLink, type SankeyProps } from '.'
import { hit, readLinks, readSankey } from './layout'

const links: SankeyLink[] = [
  { from: 'search', to: 'shop', value: 60 },
  { from: 'letter', to: 'shop', value: 20 },
  { from: 'shop', to: 'paid', value: 30, signal: 'strained' },
  { from: 'search', to: 'paid', value: 10 },
]
const sankey = (props: Partial<SankeyProps> = {}) => (
  <Sankey
    label="visitors"
    nodes={[{ id: 'letter', label: 'our letter' }]}
    links={links}
    {...props}
  />
)
const slider = () => screen.getByRole('slider', { name: 'visitors' })
const said = () => slider().getAttribute('aria-valuetext')
const lay = (all: readonly SankeyLink[], height = 400) => readSankey([], readLinks(all), height)

describe('Sankey', () => {
  it('reads every node, and what goes out of it', () => {
    render(sankey())
    act(() => slider().focus())
    const all = Array.from({ length: 8 }, (_, i) => {
      fireEvent.change(slider(), { target: { value: String(i) } })
      return said()
    })
    expect(all.toSorted()).toEqual([
      'our letter to shop: 20, 100% of our letter',
      'our letter: 20 out',
      'paid: 40 in',
      'search to paid: 10, 14.3% of search',
      'search to shop: 60, 85.7% of search',
      'search: 70 out',
      'shop to paid: 30, 100% of shop, strained',
      'shop: 80 in, 30 out',
    ])
  })

  it('goes from node to node with up and down', async () => {
    render(sankey())
    act(() => slider().focus())
    const seen = [said()]
    for (let i = 0; i < 3; i++) {
      await userEvent.keyboard('{ArrowDown}')
      seen.push(said())
    }
    expect(seen.map((text) => text?.split(':')[0]).toSorted()).toEqual([
      'our letter',
      'paid',
      'search',
      'shop',
    ])
    await userEvent.keyboard('{ArrowUp}')
    expect(said()).toBe(seen[2])
  })

  it('has the same in a table', () => {
    render(sankey())
    const rows = within(screen.getByRole('table', { name: 'visitors' })).getAllByRole('row')
    expect(rows.map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
      ['From', 'To', 'Value'],
      ['search', 'shop', '60'],
      ['our letter', 'shop', '20'],
      ['shop', 'paid', '30, strained'],
      ['search', 'paid', '10'],
    ])
  })

  it('can be stopped while it is live', async () => {
    render(sankey({ live: true }))
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('takes whatever a page gives', () => {
    const problems = vi.spyOn(console, 'error')
    const strange = [
      { from: 'a', to: 'b', value: 1e308 },
      { from: 'b', to: 'c', value: 1e308 },
      { from: 'c', to: 'a', value: 5 },
      { from: 'a', to: 'a', value: 5 },
      { from: 'a', to: 'b', value: 3 },
      { from: 'x', to: 'y', value: Number.NaN },
      { from: 'x', to: 'y', value: -4 },
      { from: 'constructor', to: '__proto__', value: 2 },
      { from: 'b', to: 'a', value: 7 },
    ]
    const { container, rerender } = render(sankey({ links: strange }))
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
    // Only what flows into itself: nothing to draw a line for, but it is told.
    rerender(sankey({ links: [{ from: 'a', to: 'a', value: 5 }] }))
    expect(said()).toBe('a: 5 to itself')
    expect(problems).not.toHaveBeenCalled()
    problems.mockRestore()
  })

  it('reads only the fields that it knows', () => {
    const itself: { id: string; loop?: unknown } = { id: 'shop' }
    itself.loop = itself
    const odd = [null, { from: 'a', to: 'b', value: 1, size: 3n }, 7] as unknown as SankeyLink[]
    render(sankey({ links: odd, nodes: [itself, null, { id: 'a', label: 'A', n: 1n }] as never }))
    act(() => slider().focus())
    expect(said()).toBe('A: 1 out')
  })

  it('tells what flows into itself under the picture, and not in the sums', () => {
    render(sankey({ links: [...links, { from: 'shop', to: 'shop', value: 7 }] }))
    expect(screen.getByText('shop: 7 to itself')).toBeTruthy()
    act(() => slider().focus())
    const all = Array.from({ length: 8 }, (_, i) => {
      fireEvent.change(slider(), { target: { value: String(i) } })
      return said()
    })
    expect(all).toContain('shop: 80 in, 30 out, 7 to itself')
    expect(all).toContain('shop to paid: 30, 100% of shop, strained')
  })

  it('writes in and out beside a name where they differ', () => {
    render(sankey())
    expect(screen.getByTitle('shop').textContent).toBe('shop80 in, 30 out')
    expect(screen.getByTitle('paid').textContent).toBe('paid40')
  })

  it('has a table of the 200 largest at most', () => {
    const many = Array.from({ length: 900 }, (_, i) => ({ from: 'a', to: `b${i}`, value: i + 1 }))
    render(sankey({ links: many }))
    expect(screen.getAllByRole('row')).toHaveLength(201)
    expect(screen.getByRole('cell', { name: '900' })).toBeTruthy()
  })

  it('can be stopped while a flow is busy, also in calm motion', async () => {
    const busy = [{ from: 'a', to: 'b', value: 1, signal: 'busy' as const }]
    const { rerender } = render(<Dotzy motion="lively">{sankey({ links: busy })}</Dotzy>)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    rerender(<Dotzy motion="calm">{sankey({ links: busy })}</Dotzy>)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    rerender(<Dotzy motion="calm">{sankey({ live: true })}</Dotzy>)
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull()
  })

  it('tells empty from loading', () => {
    const { rerender } = render(sankey({ links: [{ from: 'a', to: 'b', value: 0 }] }))
    expect(screen.getByText('Nothing to show')).toBeTruthy()
    rerender(sankey({ links: [], loading: true }))
    expect(screen.queryByText('Nothing to show')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})

describe('the layout', () => {
  it('makes flows as thick as they are large, and nodes as high as their flows', () => {
    const { flows, nodes } = lay(links)
    const unit = (flows[0]?.thick ?? 0) / 60
    for (const { thick, value } of flows) expect(thick / value).toBeCloseTo(unit)
    const heights = new Map(nodes.map(({ id, height }) => [id, height / unit]))
    expect(heights.get('shop')).toBeCloseTo(80)
    expect(heights.get('paid')).toBeCloseTo(40)
  })

  it('keeps every node inside, and apart from the next one', () => {
    const many = Array.from({ length: 60 }, (_, i) => ({
      from: `a${i % 9}`,
      to: `b${(i * 7) % 13}`,
      value: 1 + ((i * 31) % 17),
    }))
    const { nodes, height } = lay([...many, { from: 'b1', to: 'c', value: 9 }])
    for (const node of nodes) {
      expect(node.top).toBeGreaterThanOrEqual(-0.01)
      expect(node.top + node.height).toBeLessThanOrEqual(height + 0.01)
      for (const other of nodes)
        if (other.column === node.column && other.top > node.top)
          expect(other.top).toBeGreaterThanOrEqual(node.top + node.height - 0.01)
    }
  })

  it('lets a thin flow cross rather than a thick one', () => {
    // Either both flows of `a` or the thin one of `b` have to cross something.
    const { flows } = lay([
      { from: 'a', to: 'x', value: 50 },
      { from: 'b', to: 'y', value: 50 },
      { from: 'a', to: 'y', value: 1 },
    ])
    const of = (key: string) => flows.find(({ from, to }) => from + to === key)?.stops ?? []
    const side = (i: number) => Math.sign((of('ax')[i]?.y ?? 0) - (of('by')[i]?.y ?? 0))
    expect(side(0)).toBe(side(1))
  })

  it('draws a circle with the last flow running back', () => {
    const { flows, columns } = lay([
      { from: 'a', to: 'b', value: 2 },
      { from: 'b', to: 'c', value: 2 },
      { from: 'c', to: 'a', value: 1 },
    ])
    expect(columns).toBe(3)
    expect(flows.filter(({ back }) => back).map(({ from, to }) => from + to)).toEqual(['ca'])
  })

  it('finds what is under the pointer', () => {
    const model = lay(links)
    const shop = model.nodes.find(({ id }) => id === 'shop')
    const [flow] = model.flows
    if (!shop || !flow) throw new Error('nothing was laid out')
    expect(hit(model, 600, 300, shop.top + 5)).toEqual({ kind: 'node', key: 'shop' })
    const start = flow.stops[0]?.y ?? 0
    expect(hit(model, 600, 20, start)).toEqual({ kind: 'flow', key: flow.key })
    expect(hit(model, 600, 20, -50)).toBeNull()
  })

  it('leaves out only the smallest of very many', () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({
      from: `a${i % 40}`,
      to: `b${i}`,
      value: i + 1,
    }))
    const { flows, hidden } = lay(many)
    expect(flows).toHaveLength(300)
    expect(hidden).toBe(700)
    expect(Math.min(...flows.map(({ value }) => value))).toBe(701)
  })
})
