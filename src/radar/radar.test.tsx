import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Radar, type RadarProps } from '.'
import { axisAt, outline, placeOn, readRadar } from './shapes'

const axes = [
  { key: 'code', label: 'code' },
  { key: 'design', label: 'design' },
  { key: 'data', label: 'data', max: 50 },
]
const radar = (props: Partial<RadarProps> = {}) => (
  <Radar
    label="skills"
    axes={axes}
    series={[
      { key: 'a', label: 'Harbour', values: [5, 8, 40] },
      { key: 'b', label: 'Lantern', values: [9, null, 10] },
    ]}
    {...props}
  />
)
const said = () => screen.getByRole('slider').getAttribute('aria-valuetext')

describe('Radar', () => {
  it('reads all shapes at one axis, and shows them beside it', () => {
    render(radar({ format: (value, axis) => `${value} ${axis === 'data' ? 'sets' : 'points'}` }))
    const slider = screen.getByRole('slider', { name: 'skills' })
    act(() => slider.focus())
    expect(said()).toBe('code: Harbour 5 points, Lantern 9 points')
    fireEvent.change(slider, { target: { value: '1' } })
    expect(said()).toBe('design: Harbour 8 points, Lantern no value')
    expect(document.querySelector('.dz-radar-hint')?.textContent).toBe('design')
    expect(document.querySelector('.dz-radar-list')?.textContent).toContain('8 points')
    act(() => slider.blur())
    expect(document.querySelector('.dz-radar-hint')?.textContent).toBe('Choose an axis to read it')
  })

  it('has the same in a table', () => {
    render(radar())
    const rows = within(screen.getByRole('table', { name: 'skills' })).getAllByRole('row')
    expect(rows.map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
      ['Axis', 'Harbour', 'Lantern'],
      ['code', '5', '9'],
      ['design', '8', 'no value'],
      ['data', '40', '10'],
    ])
  })

  it('reads only the fields that it knows', () => {
    const loop: Record<string, unknown> = { key: 'loop', label: 'loop' }
    loop.self = loop
    const odd = [axes[0], null, { ...axes[1], size: 3n }, loop] as never
    const series = [null, { key: 'a', label: 'Harbour', values: [1, 2, 3, 4] }] as never
    render(radar({ axes: odd, series }))
    fireEvent.change(screen.getByRole('slider'), { target: { value: '1' } })
    // The value of an axis that is none goes with it.
    expect(said()).toBe('design: Harbour 3')
  })

  it('has one scale for all axes until one of them has its own', () => {
    const plain = [
      { key: 'a', label: 'a' },
      { key: 'b', label: 'b' },
      { key: 'c', label: 'c' },
    ]
    const series = [{ key: 's', label: 's', values: [1, 5, 10] }]
    const far = (all: typeof plain) => readRadar(all, series, undefined).shapes[0]?.far
    expect(far(plain)).toEqual([0.1, 0.5, 1])
    expect(readRadar(plain, series, undefined).shared).toBe(true)
    const own = plain.map((axis, i) => (i === 2 ? { ...axis, max: 100 } : axis))
    expect(far(own)).toEqual([1, 5 / 6, 0.1])
  })

  it('stays on its axis when there are fewer', () => {
    const { rerender } = render(radar())
    act(() => screen.getByRole('slider').focus())
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2' } })
    rerender(radar({ axes: axes.slice(0, 2) }))
    expect(said()).toContain('design')
  })

  it('takes whatever a page gives', () => {
    const problems = vi.spyOn(console, 'error')
    const strange = [[Number.NaN, Number.POSITIVE_INFINITY, 3], [1e308, -1e308, 0], [0, 0, 0], [-5]]
    for (const count of [1, 2, 3]) {
      const { container, unmount } = render(
        radar({
          axes: [{ key: 'x', label: 'x', min: 4, max: 4 }, ...axes, ...axes].slice(0, count),
          series: strange.map((values) => ({ key: 'same', label: 'same', values })),
        }),
      )
      expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
      unmount()
    }
    expect(problems).not.toHaveBeenCalled()
    problems.mockRestore()
  })

  it('tells empty from loading', () => {
    const { rerender } = render(radar({ axes: [] }))
    expect(screen.getByText('Nothing to show')).toBeTruthy()
    rerender(radar({ axes: [], loading: true }))
    expect(screen.queryByText('Nothing to show')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})

describe('the shapes', () => {
  it('gives every axis a scale of its own, or all of them the same', () => {
    const series = [{ key: 'a', label: 'a', values: [5, 80, 40] }]
    const own = readRadar(axes, series, undefined)
    expect(own.shared).toBe(false)
    expect(own.axes.map(({ max }) => max)).toEqual([6, 80, 50])
    const plain = axes.map(({ key, label }) => ({ key, label }))
    expect(readRadar(plain, series, 100)).toMatchObject({ shared: true })
    expect(readRadar(plain, series, 100).shapes[0]?.far).toEqual([0.05, 0.8, 0.4])
  })

  it('finds the axis in a direction', () => {
    for (const count of [1, 2, 3, 5, 12]) {
      for (let i = 0; i < count; i++) {
        const [x, y] = placeOn(i, count)
        expect(axisAt(x, y, count)).toBe(i)
      }
    }
  })

  it('closes a whole shape, and leaves a gap for a missing value', () => {
    const [a, b, c, d] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const
    expect(outline([a, b, c])).toEqual([[a, b, c, a]])
    // Over the first axis the line stays whole.
    expect(outline([a, null, c, d])).toEqual([[c, d, a]])
    expect(outline([a, null, c, null])).toEqual([[c], [a]])
    expect(outline([null, null])).toEqual([])
    expect(outline([])).toEqual([])
  })
})
