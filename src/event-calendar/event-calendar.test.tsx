import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type CalendarEvent, EventCalendar, type EventCalendarProps } from '.'
import { blocks, dayAt, dayNumber, lanes, period, readSpans, trim, turn } from './days'

const at = (day: number, hour = 0, minute = 0, month = 9) =>
  new Date(2026, month, day, hour, minute)
const event = (id: string, start: Date, end?: Date, rest: Partial<CalendarEvent> = {}) =>
  ({ id, title: id, start, end, ...rest }) satisfies CalendarEvent
const days = (id: string, from: number, to: number) => event(id, at(from), at(to), { allDay: true })
const monday = dayNumber(at(12))

const calendar = (props: Partial<EventCalendarProps> = {}) => (
  <EventCalendar
    label="village"
    locale="en-GB"
    now={at(14, 10)}
    events={[
      event('row', at(13, 7), at(13, 8, 30), { description: 'Bring socks' }),
      days('fair', 8, 12),
      event('late', at(16, 21), at(17, 2)),
    ]}
    {...props}
  />
)
/** Commas and thin spaces in dates differ between versions of the same language data. */
const plain = (text: string | null | undefined) =>
  (text ?? '').replaceAll(',', '').replace(/\s+/g, ' ')
const title = () => plain(screen.getByRole('heading').textContent)
const findDay = (name: string) =>
  screen.getAllByRole('listitem').find((item) => plain(item.textContent).includes(name))
const dayOf = (name: string) => {
  const day = findDay(name)
  if (!day) throw new Error(`${name} is not shown`)
  return day
}
/** Titles of the events that start on a day. */
const eventsOn = (name: string) =>
  within(dayOf(name))
    .queryAllByRole('button')
    .map((button) => button.getAttribute('aria-label')?.split(',')[0])

afterEach(() => vi.restoreAllMocks())

describe('days', () => {
  it('counts days over a clock change and the end of a year', () => {
    for (const [a, b] of [
      [new Date(2026, 2, 28), new Date(2026, 3, 1)],
      [new Date(2026, 9, 24), new Date(2026, 9, 28)],
      [new Date(2026, 11, 30), new Date(2027, 0, 3)],
    ] as const) {
      expect(dayNumber(b) - dayNumber(a)).toBe(4)
      expect(dayAt(dayNumber(a)).getTime()).toBe(a.getTime())
    }
  })

  it('knows which days an event takes', () => {
    const read = (one: CalendarEvent) => {
      const [span] = readSpans([one])
      return span && [span.from - monday, span.to - monday, span.whole]
    }
    expect(read(event('evening', at(12, 20), at(13)))).toEqual([0, 0, false])
    expect(read(event('night', at(12, 20), at(13, 2)))).toEqual([0, 1, false])
    expect(read(event('trip', at(12, 20), at(14, 9)))).toEqual([0, 2, true])
    expect(read(days('fair', 12, 14))).toEqual([0, 2, true])
    expect(read(event('moment', at(12, 9)))).toEqual([0, 0, false])
    // Ends before it starts, or has no date.
    expect(read(event('odd', at(13), at(12)))).toEqual([1, 1, false])
    expect(read(event('never', new Date(Number.NaN)))).toBeUndefined()
    expect(read(event('open', at(12), new Date(Number.NaN)))).toEqual([0, 0, false])
  })

  it('puts events over several days under each other', () => {
    const rows = lanes(
      readSpans([days('a', 10, 13), days('b', 13, 25), days('c', 14, 15), event('d', at(12, 9))]),
      monday,
      7,
    )
    expect(rows.map(({ span, from, to, lane }) => [span.key, from, to, lane])).toEqual([
      ['a', 0, 1, 0],
      ['d', 0, 0, 1],
      ['b', 1, 6, 1],
      ['c', 2, 3, 0],
    ])
    expect(rows.map(({ before, after }) => [before, after])).toEqual([
      [true, false],
      [false, false],
      [false, true],
      [false, false],
    ])
  })

  it('leaves out what does not fit and counts it on each day', () => {
    const pieces = lanes(
      readSpans([days('a', 12, 13), days('b', 12, 13), days('c', 12, 13), event('d', at(12, 9))]),
      monday,
      7,
    )
    const { shown, more } = trim(pieces, 3, 7)
    expect(shown.map(({ span }) => span.key)).toEqual(['a', 'b'])
    expect(more).toEqual([2, 1, 0, 0, 0, 0, 0])
    expect(trim(pieces, 4, 7).shown).toHaveLength(4)
  })

  it('puts events at the same time beside each other, and lets them take free room', () => {
    const parts = blocks(
      readSpans([
        event('a', at(12, 9), at(12, 12)),
        event('b', at(12, 9), at(12, 10)),
        event('c', at(12, 9, 30), at(12, 10)),
        event('d', at(12, 10), at(12, 11)),
        event('e', at(12, 12), at(12, 13)),
      ]),
      monday,
    )
    const third = 1 / 3
    expect(parts.map(({ span, left, width }) => [span.key, left, width])).toEqual([
      ['a', 0, third],
      ['b', third, third],
      ['c', 2 * third, third],
      ['d', third, 2 * third],
      ['e', 0, 1],
    ])
  })

  it('cuts a night in two, and makes a moment long enough to read', () => {
    const night = readSpans([event('night', at(12, 23), at(13, 2))])
    expect(blocks(night, monday)[0]).toMatchObject({ top: 1380, bottom: 1440 })
    expect(blocks(night, monday + 1)[0]).toMatchObject({ top: 0, bottom: 120 })
    const [moment] = blocks(readSpans([event('bell', at(12, 23, 50))]), monday)
    expect(moment).toMatchObject({ top: 1410, bottom: 1440 })
  })

  it('shows a month in whole weeks, from the first day of the week', () => {
    expect(period('month', at(14), 1)).toEqual({ first: dayNumber(at(28, 0, 0, 8)), days: 35 })
    expect(period('month', at(14), 0)).toEqual({ first: dayNumber(at(27, 0, 0, 8)), days: 35 })
    expect(period('month', new Date(2027, 1, 9), 1).days).toBe(28)
    expect(period('week', at(18), 1).first).toBe(monday)
    expect(period('week', at(18), 0).first).toBe(dayNumber(at(18)))
  })

  it('turns to a shorter month without skipping it', () => {
    expect(turn('month', new Date(2026, 0, 31), 1)).toEqual(new Date(2026, 1, 28))
    expect(turn('month', new Date(2026, 0, 31), -1)).toEqual(new Date(2025, 11, 31))
    expect(turn('week', new Date(2026, 11, 30), 1)).toEqual(new Date(2027, 0, 6))
  })
})

describe('EventCalendar', () => {
  it('reads as a list of days, each with what starts on it', () => {
    render(calendar())
    expect(title()).toBe('October 2026')
    expect(eventsOn('Tuesday 13 October')).toEqual(['row'])
    expect(eventsOn('Thursday 8 October')).toEqual(['fair'])
    // It goes on in the next week.
    expect(eventsOn('Monday 12 October')).toEqual(['fair'])
    expect(eventsOn('Friday 9 October')).toEqual([])
    expect(dayOf('Wednesday 14 October').textContent).toContain('Today')
    const name = screen.getByRole('button', { name: /^row/ }).getAttribute('aria-label')
    expect(plain(name)).toMatch(/^row Tue 13 Oct 07:00.*08:30$/)
  })

  it('starts the week as the language does, unless told otherwise', () => {
    const first = () => plain(screen.getAllByRole('listitem')[0]?.textContent)
    const { rerender } = render(calendar({ locale: 'en-US' }))
    expect(first()).toContain('Sunday September 27')
    rerender(calendar({ locale: 'en-GB' }))
    expect(first()).toContain('Monday 28 September')
    rerender(calendar({ locale: 'en-GB', weekStartsOn: 6 }))
    expect(first()).toContain('Saturday 26 September')
  })

  it('turns pages and goes back to today', async () => {
    const onDateChange = vi.fn()
    render(calendar({ defaultDate: at(31), onDateChange }))
    await userEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(title()).toBe('November 2026')
    expect(onDateChange).toHaveBeenLastCalledWith(new Date(2026, 10, 30))
    await userEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(title()).toBe('October 2026')
    expect(onDateChange).toHaveBeenLastCalledWith(at(14))
  })

  it('shows a week, with a night on both of its days', async () => {
    const onViewChange = vi.fn()
    render(calendar({ onViewChange }))
    await userEvent.click(screen.getByRole('radio', { name: 'Week' }))
    expect(onViewChange).toHaveBeenCalledExactlyOnceWith('week')
    expect(title()).toMatch(/^12.+18 October 2026$/)
    expect(screen.getAllByRole('button', { name: /^late/ })).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Previous week' }))
    expect(title()).toMatch(/^5.+11 October 2026$/)
  })

  it('marks the time now with a line that rests, because nothing is at work', () => {
    render(calendar({ defaultView: 'week' }))
    expect(document.querySelector('.dw-cal-now')?.getAttribute('data-signal')).toBe('lit')
  })

  it('stays where the page keeps it', async () => {
    render(calendar({ view: 'month', date: at(14), onDateChange: () => {} }))
    await userEvent.click(screen.getByRole('button', { name: 'Next month' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Week' }))
    expect(title()).toBe('October 2026')
  })

  it('tells more about an event, and gives the focus back', async () => {
    render(calendar())
    const button = screen.getByRole('button', { name: /^row/ })
    await userEvent.click(button)
    const more = await screen.findByRole('dialog', { name: 'row' })
    expect(more.textContent).toMatch(/^row.*07:00.*08:30Bring socks$/)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(button))
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })

  it('leaves the press to the page when it wants it', async () => {
    const onEventPress = vi.fn()
    const own = { ...event('row', at(13, 7)), boat: 'red' }
    render(<EventCalendar label="v" now={at(14)} events={[own]} onEventPress={onEventPress} />)
    await userEvent.click(screen.getByRole('button', { name: /^row/ }))
    expect(onEventPress).toHaveBeenCalledExactlyOnceWith(own)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('leads to events that did not fit', async () => {
    const many = Array.from({ length: 6 }, (_, i) => event(`e${i}`, at(14, 9 + i)))
    render(calendar({ events: many }))
    expect(eventsOn('Wednesday 14 October')).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: /^4 more, Wednesday/ }))
    const more = await screen.findByRole('dialog', { name: /^Wednesday,? 14 October 2026$/ })
    expect(within(more).getAllByRole('listitem')).toHaveLength(6)
  })

  it('is a list of days where there is no room', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(340)
    const { rerender } = render(calendar())
    expect(dayOf('Friday 9 October').textContent).toContain('All day fair')
    expect(findDay('Wednesday 14 October')).toBeUndefined()
    rerender(calendar({ events: [] }))
    expect(screen.getByText('Nothing planned')).toBeTruthy()
  })

  it('lists a night that began before the first day that is shown', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(340)
    const night = event('watch', at(11, 22), at(12, 6))
    const { rerender } = render(calendar({ events: [night], defaultView: 'week' }))
    expect(eventsOn('Monday 12 October')).toEqual(['watch'])
    // Once, where it begins, when that day is there as well.
    rerender(calendar({ events: [night], view: 'month' }))
    expect(eventsOn('Sunday 11 October')).toEqual(['watch'])
    expect(findDay('Monday 12 October')).toBeUndefined()
    rerender(calendar({ events: [event('watch', at(30, 22, 0, 8), at(1, 6))], view: 'month' }))
    expect(eventsOn('Thursday 1 October')).toEqual(['watch'])
    expect(findDay('Wednesday 30 September')).toBeUndefined()
  })

  it('shows such a night in the wide month as well, and in its first row only', () => {
    const month = { defaultView: 'month' } as const
    const early = event('early', at(27, 22, 0, 8), at(28, 6, 0, 8))
    const later = event('later', at(11, 22), at(12, 6))
    render(calendar({ events: [early, later], ...month }))
    expect(eventsOn('Monday 28 September')).toEqual(['early'])
    expect(eventsOn('Sunday 11 October')).toEqual(['later'])
    expect(eventsOn('Monday 12 October')).toEqual([])
  })

  it('takes events without a title at the same time', () => {
    const untitled = ['a', 'b'].map((id) => ({ id, start: at(14, 9) }) as CalendarEvent)
    render(calendar({ events: untitled }))
    expect(within(dayOf('Wednesday 14 October')).getAllByRole('button')).toHaveLength(2)
  })

  it('has as many lanes as it needs when every event of a day is wanted', () => {
    const many = Array.from({ length: 5 }, (_, i) => event(`e${i}`, at(14, 9 + i)))
    render(calendar({ events: many, maxPerDay: Number.POSITIVE_INFINITY }))
    expect(eventsOn('Wednesday 14 October')).toHaveLength(5)
    const row = dayOf('Wednesday 14 October').closest<HTMLElement>('.dw-cal-row')
    expect(row?.style.gridTemplateRows).toContain('repeat(5,')
  })

  it('goes on telling about an event when the page draws again', async () => {
    const talk = (description: string) => [event('talk', at(14, 9), undefined, { description })]
    const { rerender } = render(calendar({ events: talk('first'), date: at(14) }))
    const button = () => screen.getByRole('button', { name: /^talk/ })
    await userEvent.click(button())
    expect((await screen.findByRole('dialog', { name: 'talk' })).textContent).toContain('first')
    rerender(calendar({ events: talk('second'), date: at(14) }))
    expect(button().getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('dialog', { name: 'talk' }).textContent).toContain('second')
    // The page turns it to another month, and the button is gone.
    rerender(calendar({ events: talk('second'), date: at(14, 0, 0, 10) }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    rerender(calendar({ events: talk('second'), date: at(14) }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('stops telling about an event that is taken away', async () => {
    const { rerender } = render(calendar({ events: [event('talk', at(14, 9))] }))
    await userEvent.click(screen.getByRole('button', { name: /^talk/ }))
    await screen.findByRole('dialog', { name: 'talk' })
    rerender(calendar({ events: [] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('follows the clock', () => {
    vi.useFakeTimers({ now: at(14, 23, 59) })
    render(calendar({ now: undefined }))
    expect(dayOf('Wednesday 14 October').textContent).toContain('Today')
    act(() => vi.advanceTimersByTime(90_000))
    expect(dayOf('Thursday 15 October').textContent).toContain('Today')
    vi.useRealTimers()
  })

  it('shows every event on a server, but puts none on a day there', () => {
    const html = renderToString(calendar({ defaultDate: at(14) }))
    expect(html).toContain('late')
    expect(html).not.toContain('dw-cal-page')
  })

  it('takes two events with one id, and a date that is none', () => {
    render(
      calendar({
        defaultDate: new Date(Number.NaN),
        events: [days('a', 14, 14), days('a', 14, 14)],
      }),
    )
    expect(eventsOn('Wednesday 14 October')).toHaveLength(2)
    fireEvent.click(screen.getByRole('radio', { name: 'Week' }))
    expect(screen.getAllByRole('button', { name: /^a,/ })).toHaveLength(2)
  })
})
