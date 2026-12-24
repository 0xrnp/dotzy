import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Activity, type ActivityDay } from '.'
import { readYear } from './year'

const END = '2026-12-20'
const data: ActivityDay[] = [
  { date: '2026-12-20', count: 1 },
  { date: '2026-12-19', count: 2 },
  { date: '2026-12-18', count: 1 },
  { date: '2026-03-02', count: 3 },
  { date: '2026-03-02', count: 5 },
  // Outside the year, broken, and nothing.
  { date: '2025-12-20', count: 50 },
  { date: 'yesterday', count: 50 },
  { date: '2026-05-05', count: -4 },
]
const day = () => screen.getByRole('slider', { name: 'Notes' })
const reading = () => day().getAttribute('aria-valuetext')

describe('readYear', () => {
  it('counts one year, without days outside it', () => {
    const { cells, totals, months } = readYear(data, END, 'en-GB')
    expect(cells).toHaveLength(365)
    expect(cells[0]?.date).toBe('2025-12-21')
    expect(cells.at(-1)?.date).toBe(END)
    expect(totals).toMatchObject({ count: 12, active: 4, longest: 3 })
    expect(totals.busiest).toMatchObject({ date: '2026-03-02', count: 8 })
    expect(months).toHaveLength(13)
  })

  it('has 366 days when a 29 February is in it', () => {
    expect(readYear([], '2028-12-31', 'en-GB').cells).toHaveLength(366)
  })

  it('starts the week where the language does', () => {
    // 21 December 2025 is a Sunday.
    expect(readYear([], END, 'en-US').lead).toBe(0)
    expect(readYear([], END, 'en-GB').lead).toBe(6)
  })

  it('does not let one wild day flatten the rest', () => {
    const steady = Array.from({ length: 40 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 5, 1 + i)).toISOString().slice(0, 10),
      count: i === 0 ? 900 : 4,
    }))
    const { cells } = readYear(steady, END, 'en-GB')
    expect(cells.find((cell) => cell.date === '2026-06-10')?.level).toBe(4)
  })
})

describe('Activity', () => {
  it('says the totals in words and has a table by month', () => {
    render(
      <Activity
        label="Notes"
        data={data}
        end={END}
        locale="en-GB"
        countText={(count) => `${count} notes`}
      />,
    )
    expect(screen.getByRole('figure', { name: 'Notes' })).toBeTruthy()
    expect(
      screen.getByText('12 notes on 4 days in the last year. The longest run was 3 days.'),
    ).toBeTruthy()
    const table = screen.getByRole('table', { name: 'Notes' })
    const march = within(table).getByRole('row', { name: /March 2026/ })
    expect(
      within(march)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['8 notes', '1', 'Mon, 2 March 2026: 8 notes'])
    expect(screen.getByText('Busiest: Mon, 2 March 2026, 8 notes')).toBeTruthy()
  })

  it('reads one day at a time: up and down by a day, left and right by a week', async () => {
    render(<Activity label="Notes" data={data} end={END} locale="en-GB" />)
    await userEvent.tab()
    expect(document.activeElement).toBe(day())
    expect(reading()).toBe('Sun, 20 December 2026: 1 time')
    await userEvent.keyboard('{ArrowUp}')
    expect(reading()).toBe('Sat, 19 December 2026: 2 times')
    await userEvent.keyboard('{ArrowLeft}')
    expect(reading()).toBe('Sat, 12 December 2026: 0 times')
    await userEvent.keyboard('{ArrowRight}{ArrowDown}')
    expect(reading()).toBe('Sun, 20 December 2026: 1 time')
    // There is no day after the last one.
    await userEvent.keyboard('{ArrowDown}{ArrowRight}')
    expect(reading()).toBe('Sun, 20 December 2026: 1 time')
  })

  it('names days and months in the language it is given', () => {
    render(<Activity label="Notes" data={[]} end={END} locale="de-DE" />)
    expect(screen.getByText('Mär')).toBeTruthy()
    expect(screen.getByText('Mi')).toBeTruthy()
    expect(screen.getByText('Nothing in the last year.')).toBeTruthy()
  })

  it('does not guess the day on a server', () => {
    const html = renderToStaticMarkup(<Activity label="Notes" data={data} />)
    expect(html).toContain('Sun, 20 December 2026')
  })
})
