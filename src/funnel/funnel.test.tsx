import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { Funnel, type FunnelProps } from '.'
import { BETWEEN, fallsOf, halfAt, STEP } from './rain'
import { readSteps } from './steps'

const steps = [
  { key: 'a', label: 'came', value: 200 },
  { key: 'b', label: 'looked', value: 100 },
  { key: 'c', label: 'paid', value: 25 },
]
const funnel = (props: Partial<FunnelProps> = {}) => (
  <Funnel label="visitors" steps={steps} {...props} />
)
const said = () => screen.getByRole('slider').getAttribute('aria-valuetext')

describe('Funnel', () => {
  it('reads every step with its shares', () => {
    render(funnel())
    const slider = screen.getByRole('slider', { name: 'visitors' })
    act(() => slider.focus())
    expect(said()).toBe('came: 200')
    fireEvent.change(slider, { target: { value: '1' } })
    expect(said()).toBe('looked: 100, 50% of the first step')
    fireEvent.change(slider, { target: { value: '2' } })
    expect(said()).toBe('paid: 25, 12.5% of the first step, 25% of the step before')
  })

  it('writes what goes on, what is lost, and what is more', () => {
    render(funnel({ steps: [...steps, { key: 'd', label: 'came back', value: 50 }] }))
    for (const text of ['50% go on', '50% lost', '25% go on', '75% lost', '100% more'])
      expect(screen.getByText(text)).toBeTruthy()
  })

  it('writes shares that are 100% together', () => {
    render(
      funnel({
        steps: [
          { key: 'a', label: 'came', value: 16 },
          { key: 'b', label: 'looked', value: 1 },
          { key: 'c', label: 'paid', value: 0.0001 },
        ],
      }),
    )
    for (const text of ['6.3% go on', '93.7% lost', '< 0.1% go on', '99.9% lost'])
      expect(screen.getByText(text)).toBeTruthy()
  })

  it('writes a huge share in a few letters, and leaves out rows that are none', () => {
    const odd = [null, steps[0], { key: 'x', label: 'all', value: 1e300 }, 5] as never
    const { container } = render(funnel({ steps: odd }))
    expect(screen.getByText('5E299% more')).toBeTruthy()
    expect(container.textContent).not.toMatch(/\d{9}/)
  })

  it('goes down the steps with the arrow down', async () => {
    render(funnel())
    await userEvent.tab()
    await userEvent.keyboard('{ArrowDown}')
    expect(said()).toMatch(/^looked/)
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(said()).toMatch(/^came/)
  })

  it('has the same in a table', () => {
    render(funnel({ steps: [...steps, { key: 'd', label: 'came back', value: null }] }))
    const rows = within(screen.getByRole('table', { name: 'visitors' })).getAllByRole('row')
    expect(rows.slice(1).map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
      ['came', '200', '', ''],
      ['looked', '100', '50%', '50%'],
      ['paid', '25', '12.5%', '25%'],
      ['came back', 'no value', '', ''],
    ])
  })

  it('can be stopped while it is live, and only then', async () => {
    const { rerender } = render(funnel({ live: true }))
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    rerender(funnel())
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<Dotzy motion="calm">{funnel({ live: true })}</Dotzy>)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('takes whatever a page gives', () => {
    const problems = vi.spyOn(console, 'error')
    const strange = [0, Number.NaN, -4, 1e308, Number.POSITIVE_INFINITY, 0, 7]
    const { container, rerender } = render(
      funnel({
        live: true,
        steps: strange.map((value) => ({ key: 'same', label: 'same', value })),
      }),
    )
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
    rerender(funnel({ steps: [{ key: 'a', label: 'came', value: 0 }] }))
    expect(said()).toBe('came: 0')
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
    expect(problems).not.toHaveBeenCalled()
    problems.mockRestore()
  })

  it('tells empty from loading', () => {
    const { rerender } = render(funnel({ steps: [] }))
    expect(screen.getByText('Nothing to show')).toBeTruthy()
    rerender(funnel({ steps: [], loading: true }))
    expect(screen.queryByText('Nothing to show')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})

describe('the numbers of a funnel', () => {
  it('compares with the last known step when one is missing', () => {
    const { steps: all } = readSteps([
      { key: 'a', label: 'a', value: 100 },
      { key: 'b', label: 'b', value: null },
      { key: 'c', label: 'c', value: 40 },
    ])
    expect(all.map(({ wide }) => wide)).toEqual([1, 1, 0.4])
    expect(all[2]).toMatchObject({ ofFirst: 0.4, ofBefore: 0.4 })
  })

  it('lets a dot fall until the funnel is narrower than its place', () => {
    const wide = [1, 0.5, 0.75]
    const end = 3 * STEP + 2 * BETWEEN
    expect(fallsOf(0.2, wide)).toEqual([{ from: 0, to: end }])
    const [first, second] = fallsOf(-0.6, wide)
    expect(first?.from).toBe(0)
    expect(halfAt(first?.to ?? 0, wide)).toBeCloseTo(0.6)
    // It is wide enough again further down, so somebody joins there.
    expect(halfAt(second?.from ?? 0, wide)).toBeCloseTo(0.6)
    expect(second?.to).toBe(end)
    expect(fallsOf(0.9, [0.5, 0.2])).toEqual([])
  })
})
