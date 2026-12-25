import { act, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Timeline, type TimelineItem } from '.'

const at = (hour: number) => new Date(2026, 10, 2, hour)
const items: TimelineItem[] = [
  { id: 'a', title: 'Cut', time: at(9) },
  { id: 'b', title: 'Tested', signal: 'failed' },
  { id: 'c', title: 'Sent', time: at(13) },
]
const ahead = () =>
  screen
    .getAllByRole('listitem')
    .filter((item) => item.hasAttribute('data-ahead'))
    .map((item) => item.querySelector('.dz-timeline-title')?.textContent)

afterEach(() => vi.useRealTimers())

describe('Timeline', () => {
  it('is a named list of real times', () => {
    render(<Timeline label="release" items={items} now={at(10)} />)
    expect(screen.getByRole('list', { name: 'release' })).toBeTruthy()
    const [first] = document.querySelectorAll('time')
    expect(first?.dateTime).toBe(at(9).toISOString())
    expect(first?.textContent).toBe(
      new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(at(9)),
    )
  })

  it('keeps a whole day on its day in every zone', () => {
    render(
      <Timeline
        label="days"
        items={[{ id: 'a', title: 'Paid', time: '2026-11-02' }]}
        formatTime={(time, wholeDay) => `${time.getDate()} ${wholeDay}`}
      />,
    )
    const time = document.querySelector('time')
    expect(time?.dateTime).toBe('2026-11-02')
    expect(time?.textContent).toBe('2 true')
  })

  it('says what is still to come and how things went', () => {
    render(<Timeline label="release" items={items} now={at(10)} />)
    expect(ahead()).toEqual(['Sent'])
    expect(screen.getByText('upcoming')).toBeTruthy()
    expect(screen.getByText('failed')).toBeTruthy()
  })

  it('understands a list with the newest first', () => {
    render(<Timeline label="release" items={[...items].reverse()} now={at(10)} />)
    expect(ahead()).toEqual(['Sent'])
  })

  it('moves on when the next moment comes', () => {
    vi.useFakeTimers({ now: at(10) })
    render(<Timeline label="release" items={items} />)
    expect(ahead()).toEqual(['Sent'])
    act(() => vi.advanceTimersByTime(2 * 60 * 60 * 1000))
    expect(ahead()).toEqual(['Sent'])
    act(() => vi.advanceTimersByTime(60 * 60 * 1000 + 10))
    expect(ahead()).toEqual([])
  })

  it('waits for a moment further off than a timer can hold', () => {
    vi.useFakeTimers({ now: at(10) })
    const day = 24 * 60 * 60 * 1000
    render(
      <Timeline
        label="far"
        items={[{ id: 'a', title: 'Far', time: at(10).getTime() + 40 * day }]}
      />,
    )
    act(() => vi.advanceTimersByTime(39 * day))
    expect(ahead()).toEqual(['Far'])
    act(() => vi.advanceTimersByTime(day))
    expect(ahead()).toEqual([])
  })

  it('sends the same page from a server at any time', () => {
    vi.useFakeTimers()
    const page = () =>
      renderToString(<Timeline label="plan" items={[{ id: 'a', title: 'a', time: 5000 }]} />)
    vi.setSystemTime(1000)
    const before = page()
    vi.setSystemTime(9000)
    expect(page()).toBe(before)
    vi.useRealTimers()
  })

  it('does not guess the zone of the visitor on a server', () => {
    const html = renderToString(
      <Timeline
        label="release"
        items={[{ id: 'a', title: 'Cut', time: Date.UTC(2026, 10, 2, 9) }]}
      />,
    )
    expect(html).toContain('2 Nov 2026')
    expect(html).toContain('09:00')
  })

  it('says when there is nothing', () => {
    render(<Timeline label="release" items={[]} emptyText="no events" />)
    expect(screen.getByText('no events')).toBeTruthy()
  })

  it('gives one moment a colour of its own', () => {
    render(
      <Timeline
        label="release"
        items={[
          { id: 'a', title: 'Cut' },
          { id: 'b', title: 'Sent', signal: 'done', color: 'good' },
        ]}
      />,
    )
    const colors = screen
      .getAllByRole('listitem')
      .map((item) => item.querySelector('span')?.style.getPropertyValue('--dz-timeline-color'))
    expect(colors).toEqual(['', 'var(--dz-good)'])
  })
})
