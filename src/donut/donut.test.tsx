import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Donut, type DonutPart, type DonutProps } from '.'
import { readParts } from './parts'

const others = (count: number) => `${count} others`
const many = [40, 5, 20, 1, 10, 8, 2, 14].map(
  (value, i): DonutPart => ({ key: `p${i}`, label: `part ${i}`, value }),
)
const donut = (props: Partial<DonutProps> = {}) => (
  <Donut
    label="cost"
    parts={[
      { key: 'db', label: 'database', value: 30 },
      { key: 'web', label: 'web', value: 10 },
      { key: 'mail', label: 'mail', value: null },
    ]}
    {...props}
  />
)
const reading = () => screen.getByRole('slider', { name: 'cost' }).getAttribute('aria-valuetext')
const cells = () =>
  within(screen.getByRole('table', { name: 'cost' }))
    .getAllByRole('row')
    .map((row) => [...row.children].map((cell) => cell.textContent))

describe('readParts', () => {
  it('puts the smallest together, last, and keeps the order of the rest', () => {
    const { slices, total } = readParts(many, others)
    expect(total).toBe(100)
    expect(slices.map(({ label, value }) => [label, value])).toEqual([
      ['part 0', 40],
      ['part 1', 5],
      ['part 2', 20],
      ['part 4', 10],
      ['part 5', 8],
      ['part 7', 14],
      ['2 others', 3],
    ])
    expect(slices.at(-1)?.to).toBeCloseTo(1)
  })

  it('keeps two parts with one key apart', () => {
    const { slices } = readParts(
      [
        { key: 'a', label: 'one', value: 1 },
        { key: 'a', label: 'two', value: 3 },
      ],
      others,
    )
    expect(slices.map(({ label, share }) => [label, share])).toEqual([
      ['one', 0.25],
      ['two', 0.75],
    ])
    expect(new Set(slices.map(({ key }) => key)).size).toBe(2)
  })

  it('names a single small part itself', () => {
    expect(readParts(many.slice(0, 7), others).slices.at(-1)?.label).toBe('part 3')
  })

  it('leaves out what is not a share', () => {
    const { slices, total } = readParts(
      [Number.NaN, -4, Number.POSITIVE_INFINITY, 5].map((value) => ({
        key: String(value),
        label: 'x',
        value,
      })),
      others,
    )
    expect(slices).toHaveLength(1)
    expect(total).toBe(5)
  })
})

describe('Donut', () => {
  it('has every value and share in a table, also of the small parts', () => {
    render(donut())
    expect(screen.getByRole('figure', { name: 'cost' })).toBeTruthy()
    expect(cells()).toEqual([
      ['Part', 'Value', 'Share'],
      ['database', '30', '75%'],
      ['web', '10', '25%'],
      ['mail', 'no value', ''],
      ['in all', '40', ''],
    ])
  })

  it('reads the parts out one by one with the keyboard', async () => {
    render(donut({ format: (value) => `${value} rupees` }))
    await userEvent.tab()
    expect(reading()).toBe('database: 30 rupees, 75%')
    fireEvent.change(screen.getByRole('slider'), { target: { value: '1' } })
    expect(reading()).toBe('web: 10 rupees, 25%')
    // Seen in the middle of the ring as well.
    expect(screen.getByText('web, 25%')).toBeTruthy()
    await userEvent.tab()
    expect(screen.queryByText('web, 25%')).toBeNull()
  })

  it('shows a part when the pointer is on its name', async () => {
    const { container } = render(donut())
    const names = container.querySelectorAll('.dw-donut-list > li')
    await userEvent.hover(names[1] as Element)
    expect(screen.getByText('web, 25%')).toBeTruthy()
  })

  it('puts the state of a part in words', () => {
    render(
      donut({
        parts: [
          { key: 'ok', label: 'passed', value: 9, signal: 'done' },
          { key: 'bad', label: 'broken', value: 1, signal: 'failed' },
        ],
        signalLabels: { done: 'all fine' },
      }),
    )
    expect(cells().map(([name]) => name)).toEqual([
      'Part',
      'passed: all fine',
      'broken: failed',
      'in all',
    ])
  })

  it('never says 0% for something', () => {
    render(
      donut({
        parts: [
          { key: 'a', label: 'a', value: 1_000_000 },
          { key: 'b', label: 'b', value: 1 },
        ],
      }),
    )
    expect(cells()[2]).toEqual(['b', '1', '< 0.1%'])
  })

  it('tells empty from loading', () => {
    const { rerender } = render(donut({ parts: [], emptyText: 'no bills' }))
    expect(screen.getByText('no bills')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(donut({ parts: [], emptyText: 'no bills', loading: true }))
    expect(screen.queryByText('no bills')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
    expect(screen.getByRole('figure').getAttribute('aria-busy')).toBe('true')
  })
})
