import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Scatter, type ScatterProps } from '.'
import { beyond, closest, reachOf, readPoints } from './points'

interface Town {
  town: string
  pay: number
  rent: number | null
  people: number | null
  area: string
}
const towns: Town[] = [
  { town: 'Corrin', pay: 58, rent: 29, people: 150, area: 'coast' },
  { town: 'Fennick', pay: 39, rent: 14, people: 38, area: 'hills' },
  { town: 'Oxley', pay: 48, rent: 17, people: null, area: 'plain' },
  { town: 'Nowhere', pay: 50, rent: null, people: 4, area: 'plain' },
]
const scatter = (props: Partial<ScatterProps<Town>> = {}) => (
  <Scatter
    label="rent and pay"
    data={towns}
    x="pay"
    y="rent"
    size="people"
    group="area"
    name="town"
    {...props}
  />
)
const slider = () => screen.getByRole('slider', { name: 'rent and pay' })
const reading = () => slider().getAttribute('aria-valuetext')
const fields = { x: 'pay', y: 'rent', size: 'people', group: 'area', name: 'town' }

describe('readPoints', () => {
  it('goes from left to right, and leaves out rows without a place', () => {
    const { points, groups } = readPoints(towns, fields, ['hills'])
    expect(points.map(({ name }) => name)).toEqual(['Fennick', 'Oxley', 'Corrin'])
    expect(groups).toEqual(['hills', 'coast', 'plain'])
    for (const { at } of points) {
      expect(Math.min(...at)).toBeGreaterThanOrEqual(0)
      expect(Math.max(...at)).toBeLessThanOrEqual(1)
    }
  })

  it('has a place for every mark when some sizes are negative', () => {
    const { points } = readPoints(
      towns.map((town) => ({ ...town, people: town.town === 'Fennick' ? -4 : town.people })),
      fields,
      [],
    )
    expect(points.map(({ reach }) => reach)).toEqual([1, 1, 5])
  })

  it('keeps two points with one name apart', () => {
    const twice = readPoints([towns[0], towns[0]].filter(Boolean) as Town[], fields, [])
    expect(new Set(twice.points.map(({ key }) => key)).size).toBe(2)
  })

  it('gives four times the value about twice the width', () => {
    expect(reachOf(100, 100)).toBe(5)
    expect(reachOf(25, 100)).toBe(2)
    expect(reachOf(0, 100)).toBe(1)
    expect(reachOf(0, 0)).toBe(1)
  })

  it('reads 5,000 points and finds the closest without a wait', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ x: i % 97, y: (i * 7) % 89 }))
    const plain = { x: 'x', y: 'y', size: undefined, group: undefined, name: undefined }
    const { points } = readPoints(many, plain, [])
    expect(points).toHaveLength(5000)
    const found = closest(points, [300, 100], [600, 200], 30, null)
    expect(points[found ?? -1]?.at[0]).toBeCloseTo(0.5, 1)
    expect(closest(points, [9000, 100], [600, 200], 30, null)).toBeNull()
  })

  it('finds the next point above and below', () => {
    const { points } = readPoints(towns, fields, [])
    expect(points[beyond(points, 1, -1, null) ?? -1]?.name).toBe('Corrin')
    expect(points[beyond(points, 1, 1, null) ?? -1]?.name).toBe('Fennick')
    expect(beyond(points, 2, -1, null)).toBeNull()
  })
})

describe('Scatter', () => {
  it('walks from point to point with the arrow keys', async () => {
    render(scatter({ formatY: (value) => `${value}k` }))
    slider().focus()
    fireEvent.focus(slider())
    expect(reading()).toBe('Fennick: area hills, pay 39, rent 14k, people 38')
    await userEvent.keyboard('{ArrowRight}')
    expect(reading()).toBe('Oxley: area plain, pay 48, rent 17k, people no value')
    await userEvent.keyboard('{ArrowUp}')
    expect(reading()).toContain('Corrin')
    await userEvent.keyboard('{ArrowUp}')
    expect(reading()).toContain('Corrin')
    await userEvent.keyboard('{ArrowDown}')
    expect(reading()).toContain('Oxley')
  })

  it('goes on reading the same point when another one comes before it', async () => {
    const { rerender } = render(scatter())
    act(() => slider().focus())
    await userEvent.keyboard('{ArrowRight}')
    expect(reading()).toContain('Oxley')
    const first = { town: 'Aldmoor', pay: 20, rent: 9, people: 12, area: 'hills' }
    rerender(scatter({ data: [first, ...towns] }))
    expect(reading()).toContain('Oxley')
    expect(slider()).toHaveProperty('value', '2')
    rerender(scatter({ data: towns.filter(({ town }) => town !== 'Oxley') }))
    expect(reading()).toContain('Fennick')
  })

  it('stays inside a group that is kept in front', async () => {
    render(scatter({ groups: [{ key: 'plain', label: 'the plain' }] }))
    const button = screen.getByRole('button', { name: 'the plain 1' })
    await userEvent.click(button)
    expect(button.getAttribute('aria-pressed')).toBe('true')
    fireEvent.focus(slider())
    expect(reading()).toContain('Oxley')
    await userEvent.type(slider(), '{ArrowRight}{ArrowRight}', { skipClick: true })
    expect(reading()).toContain('Oxley')
    await userEvent.click(button)
    expect(button.getAttribute('aria-pressed')).toBe('false')
  })

  it('names points without a group, and takes a group that is listed twice', () => {
    const loose = [{ town: 'Lone', pay: 1, rent: 2, people: 3 } as Town, ...towns]
    render(scatter({ data: loose, groups: [{ key: 'coast' }, { key: 'coast' }] }))
    expect(screen.getAllByRole('button').map(({ textContent }) => textContent)).toEqual([
      'coast 1',
      'no value 1',
      'hills 1',
      'plain 1',
    ])
  })

  it('leaves keys with Ctrl, Alt or Cmd to the browser', async () => {
    render(scatter())
    fireEvent.focus(slider())
    const before = reading()
    // Not prevented, so the browser still gets it.
    expect(fireEvent.keyDown(slider(), { key: 'ArrowRight', altKey: true })).toBe(true)
    expect(reading()).toBe(before)
  })

  it('has its values in a table', async () => {
    render(scatter())
    const table = await screen.findByRole('table', { name: 'rent and pay' })
    const rows = within(table)
      .getAllByRole('row')
      .map((row) => [...row.children].map((cell) => cell.textContent))
    expect(rows).toEqual([
      ['Name', 'area', 'pay', 'rent', 'people'],
      ['Fennick', 'hills', '39', '14', '38'],
      ['Oxley', 'plain', '48', '17', 'no value'],
      ['Corrin', 'coast', '58', '29', '150'],
    ])
  })

  it('sums up a group when there are too many points to read', async () => {
    const many = Array.from({ length: 301 }, (_, i) => ({ x: i, y: i * 2, kind: 'all' }))
    render(<Scatter label="many" data={many} x="x" y="y" group="kind" />)
    const table = await screen.findByRole('table', { name: 'many' })
    const [, row] = within(table).getAllByRole('row')
    expect([...(row?.children ?? [])].map((cell) => cell.textContent)).toEqual([
      'all',
      '301',
      '0',
      '150',
      '300',
      '0',
      '300',
      '600',
    ])
  })

  it('takes dates along x', () => {
    render(
      <Scatter
        label="answers"
        data={[{ at: new Date(2026, 10, 2, 9, 30), ms: 40 }]}
        x="at"
        y="ms"
        formatX={(value) => (value instanceof Date ? `at ${value.getHours()}` : '')}
      />,
    )
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('at at 9, ms 40')
  })

  it('tells empty from loading', () => {
    const { rerender } = render(scatter({ data: [], emptyText: 'no towns' }))
    expect(screen.getByText('no towns')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(scatter({ data: [], emptyText: 'no towns', loading: true }))
    expect(screen.queryByText('no towns')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})
