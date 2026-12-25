import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { Dotwork } from '../look/provider'
import { descriptionOf } from '../test/description'
import { Calendar, type CalendarProps, type DayRange } from '.'

const day = (date: number, month = 2) => new Date(2027, month, date)
const button = (name: RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })
const group = () => screen.getByRole('group', { name: 'Stay' })
const chosen = () =>
  screen.queryAllByRole('gridcell', { selected: true }).map((cell) => cell.getAttribute('data-day'))
const stay = [day(10), day(12)] as const
const View = (props: Partial<CalendarProps>) => (
  <Dotwork locale="en-GB">
    <Calendar {...(props as CalendarProps)} label="Stay" />
  </Dotwork>
)

describe('Calendar', () => {
  it('chooses a day with the keyboard, and takes it back unless it is required', async () => {
    const change = vi.fn()
    const { rerender } = render(<View defaultValue={day(10)} onValueChange={change} />)
    await userEvent.tab()
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement).toBe(button(/10 March 2027, selected/))
    await userEvent.keyboard('{ArrowRight}{ArrowDown}{Enter}')
    expect(change).toHaveBeenLastCalledWith(day(18))
    expect(chosen()).toEqual(['2027-03-18'])
    await userEvent.keyboard('{Enter}')
    expect(change).toHaveBeenLastCalledWith(null)
    expect(chosen()).toEqual([])
    await userEvent.keyboard('{Enter}')
    rerender(<View defaultValue={day(10)} onValueChange={change} required />)
    change.mockClear()
    await userEvent.keyboard('{Enter}')
    expect(change).not.toHaveBeenCalled()
    expect(chosen()).toEqual(['2027-03-18'])
  })

  it('chooses a range in two presses, in any order, and shows it on the way', async () => {
    const change = vi.fn()
    render(<View range defaultValue={stay} onValueChange={change} />)
    expect(chosen()).toEqual(['2027-03-10', '2027-03-11', '2027-03-12'])
    button(/10 March 2027, first day/)
    button(/11 March 2027, selected/)
    button(/12 March 2027, last day/)

    await userEvent.click(button(/ 20 March/))
    expect(screen.getByText('Now choose the last day.').getAttribute('role')).toBe('status')
    await userEvent.hover(button(/ 17 March/))
    expect(chosen()).toEqual(['2027-03-17', '2027-03-18', '2027-03-19', '2027-03-20'])
    expect(change).not.toHaveBeenCalled()
    await userEvent.click(button(/ 18 March/))
    expect(change.mock.calls).toEqual([[[day(18), day(20)]]])
    expect(chosen()).toEqual(['2027-03-18', '2027-03-19', '2027-03-20'])
    expect(screen.queryByText('Now choose the last day.')).toBeNull()
  })

  it('keeps the range it had after Escape, and when the focus goes elsewhere', async () => {
    const change = vi.fn()
    const outer = vi.fn()
    render(
      <form onKeyDown={outer}>
        <View range defaultValue={stay} onValueChange={change} />
        <button type="button">after</button>
      </form>,
    )
    await userEvent.click(button(/ 20 March/))
    expect(chosen()).toEqual(['2027-03-20'])
    outer.mockClear()
    await userEvent.keyboard('{Escape}')
    expect(chosen()).toHaveLength(3)
    expect(outer).not.toHaveBeenCalled()
    // Now it belongs to whatever is around it.
    await userEvent.keyboard('{Escape}')
    expect(outer).toHaveBeenCalledTimes(1)

    await userEvent.click(button(/ 20 March/))
    act(() => screen.getByRole('button', { name: 'after' }).focus())
    expect(chosen()).toHaveLength(3)
    expect(change).not.toHaveBeenCalled()
  })

  it('stays where the page keeps it, and turns to a day that the page chooses', async () => {
    const change = vi.fn()
    const { rerender } = render(<View value={day(10)} onValueChange={change} />)
    await userEvent.click(button(/ 11 March/))
    expect(change).toHaveBeenCalledWith(day(11))
    expect(chosen()).toEqual(['2027-03-10'])
    rerender(<View value={day(4, 6)} onValueChange={change} />)
    screen.getByRole('grid', { name: 'July 2027' })
    expect(chosen()).toEqual(['2027-07-04'])
    rerender(<View value={null} onValueChange={change} />)
    expect(chosen()).toEqual([])
  })

  it('refuses what is out of reach, and turns no further', async () => {
    const change = vi.fn()
    const turn = vi.fn()
    render(
      <View
        min={day(5)}
        max={day(3, 3)}
        disabledDates={[day(12)]}
        onValueChange={change}
        onMonthChange={turn}
      />,
    )
    for (const [name, off] of [
      [/ 4 March/, true],
      [/ 5 March/, false],
      [/ 12 March/, true],
    ] as const)
      expect(button(name).disabled).toBe(off)
    await userEvent.click(button(/ 12 March/))
    expect(change).not.toHaveBeenCalled()
    await userEvent.click(button(/Next month/))
    expect(turn.mock.calls).toEqual([[day(1, 3)]])
    expect(button(/Next month/).getAttribute('aria-disabled')).toBe('true')
  })

  it('says what is on a day, each once, and lists the words', () => {
    const marks = [
      { date: day(3), label: 'Choir' },
      { date: day(3), label: 'Choir' },
      { date: day(3), label: 'Rent', color: 'good' },
      { date: day(8), label: 'Choir' },
      { date: new Date(Number.NaN), label: 'Never' },
    ]
    const { container } = render(<View defaultMonth={day(1)} marks={marks} />)
    expect(button(/ 3 March/).getAttribute('aria-label')).toBe(
      'Wednesday, 3 March 2027, Choir, Rent',
    )
    expect(button(/ 3 March/).querySelectorAll('i')).toHaveLength(2)
    const words = [...container.querySelectorAll('.dw-calendar-marks li')]
    expect(words.map((word) => word.textContent)).toEqual(['Choir', 'Rent', 'Never'])
  })

  it('gives a form both days, tells it of a change once, and goes back on reset', async () => {
    const heard = vi.fn()
    const { container } = render(
      <form onInput={heard}>
        <View range name="stay" defaultValue={stay} />
      </form>,
    )
    const form = container.querySelector('form') as HTMLFormElement
    const sent = () => new FormData(form).getAll('stay')
    expect(sent()).toEqual(['2027-03-10', '2027-03-12'])
    await userEvent.click(button(/ 20 March/))
    expect(heard).not.toHaveBeenCalled()
    await userEvent.click(button(/ 21 March/))
    expect(heard).toHaveBeenCalledTimes(1)
    expect(sent()).toEqual(['2027-03-20', '2027-03-21'])
    act(() => form.reset())
    expect(sent()).toEqual(['2027-03-10', '2027-03-12'])
    expect(chosen()).toHaveLength(3)
  })

  it('is listed by a form when a day is missing, and the link goes to a day', async () => {
    const send = vi.fn()
    render(
      <Form onSubmit={send}>
        <View name="stay" defaultMonth={day(1)} required />
      </Form>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(send).not.toHaveBeenCalled()
    const link = screen.getByRole('link', { name: /^Stay: / })
    await userEvent.click(link)
    expect(group().contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.tagName).toBe('BUTTON')
    await userEvent.click(button(/ 3 March/))
    await userEvent.click(screen.getByRole('button', { name: /sent/ }))
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('leaves arrows with Alt, Ctrl or Cmd to the browser', () => {
    render(<View defaultValue={day(10)} />)
    const ten = button(/ 10 March/)
    act(() => ten.focus())
    for (const held of ['altKey', 'ctrlKey', 'metaKey']) {
      expect(fireEvent.keyDown(ten, { key: 'ArrowLeft', [held]: true })).toBe(true)
      expect(document.activeElement).toBe(ten)
    }
    expect(fireEvent.keyDown(ten, { key: 'ArrowLeft' })).toBe(false)
  })

  it('makes sense of dates that make none', () => {
    const never = new Date(Number.NaN)
    const { rerender } = render(<View value={never} defaultMonth={day(1)} />)
    expect(chosen()).toEqual([])
    rerender(<View key="b" range value={[day(12), day(10)]} />)
    expect(chosen()).toHaveLength(3)
    rerender(<View key="c" range value={[day(12), never] as DayRange} min={never} />)
    expect(chosen()).toEqual([])
    rerender(<View key="d" min={day(20)} max={day(10)} />)
    expect(group()).toBeTruthy()
  })

  it('waits for the visitor to say which day it is', () => {
    const html = renderToString(<View />)
    expect(html).not.toContain('role="grid"')
    expect(renderToString(<View value={day(10)} />)).toContain('March 2027')
    render(<View />)
    const now = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
    screen.getByRole('grid', { name: now.format(new Date()) })
    button(/^Today, /)
  })

  it('is described by its help or its error, and is still while disabled', async () => {
    const change = vi.fn()
    const all = { description: 'At most a week.', defaultMonth: day(1), onValueChange: change }
    const { rerender } = render(<View {...all} aria-describedby="none" />)
    expect(descriptionOf(group())).toBe('At most a week.')
    rerender(<View {...all} error="Too long." />)
    expect(descriptionOf(group())).toBe('Too long.')
    rerender(<View {...all} error="Too long." name="stay" disabled />)
    expect(screen.queryByText('Too long.')).toBeNull()
    await userEvent.click(button(/ 3 March/))
    expect(change).not.toHaveBeenCalled()
    expect(document.querySelector<HTMLInputElement>('input[name]')?.disabled).toBe(true)
  })

  it('is sent with a form elsewhere on the page', () => {
    render(
      <>
        <form id="there" />
        <View form="there" name="stay" defaultValue={day(10)} />
      </>,
    )
    const form = document.querySelector('form') as HTMLFormElement
    expect(new FormData(form).getAll('stay')).toEqual(['2027-03-10'])
  })

  it('opens at today, or at the nearest day that can be chosen', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: day(15) })
    const { rerender } = render(<View min={new Date(1950, 0, 1)} max={day(1, 11)} />)
    screen.getByRole('grid', { name: 'March 2027' })
    rerender(<View key="past" min={new Date(1950, 0, 1)} max={new Date(2009, 4, 1)} />)
    screen.getByRole('grid', { name: 'May 2009' })
    rerender(<View key="ahead" min={day(1, 6)} />)
    screen.getByRole('grid', { name: 'July 2027' })
    vi.useRealTimers()
  })

  it.each([
    ['a list', [day(12)]],
    ['a function', (date: Date) => date.getTime() === day(12).getTime()],
  ])('begins a new range behind a day that cannot be chosen, as %s', async (_, disabledDates) => {
    const change = vi.fn()
    render(
      <View range defaultMonth={day(1)} disabledDates={disabledDates} onValueChange={change} />,
    )
    await userEvent.click(button(/ 10 March/))
    await userEvent.hover(button(/ 14 March/))
    expect(chosen()).toEqual(['2027-03-10'])
    await userEvent.click(button(/ 14 March/))
    expect(change).not.toHaveBeenCalled()
    expect(chosen()).toEqual(['2027-03-14'])
    screen.getByText('Now choose the last day.')
    await userEvent.click(button(/ 13 March/))
    expect(change.mock.calls).toEqual([[[day(13), day(14)]]])
  })
})
