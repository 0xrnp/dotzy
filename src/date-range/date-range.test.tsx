import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { Dotwork } from '../look/provider'
import { descriptionOf } from '../test/description'
import { DateRangeField, type DateRangeFieldProps } from '.'

const day = (date: number, month = 2) => new Date(2027, month, date)
const trigger = () => screen.getByRole('button', { name: /^Visits/ })
const button = (name: RegExp | string) => screen.getByRole<HTMLButtonElement>('button', { name })
const View = (props: Partial<DateRangeFieldProps>) => (
  <Dotwork locale="en-GB">
    <DateRangeField {...props} label="Visits" />
  </Dotwork>
)
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: day(15) })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('DateRangeField', () => {
  it('opens at its first day, takes two presses, and gives the focus back', async () => {
    const change = vi.fn()
    render(<View defaultValue={[day(10), day(12)]} onValueChange={change} />)
    expect(trigger().textContent).toMatch(/^10\W+12 Mar 2027$/)
    act(() => trigger().focus())
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(document.activeElement).toBe(button(/ 10 March/)))
    screen.getByText('Choose the first day.')
    await userEvent.keyboard('{ArrowDown}{Enter}')
    screen.getByText('Now choose the last day.')
    expect(change).not.toHaveBeenCalled()
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(change.mock.calls).toEqual([[[day(17), day(24)]]])
    await closed()
    await waitFor(() => expect(document.activeElement).toBe(trigger()))
    expect(trigger().textContent).toMatch(/^17\W+24 Mar 2027$/)
  })

  it('keeps what it had when it is closed between the two presses', async () => {
    const change = vi.fn()
    render(<View defaultValue={[day(10), day(12)]} onValueChange={change} />)
    await userEvent.click(trigger())
    await userEvent.click(button(/ 20 March/))
    await userEvent.keyboard('{Escape}')
    await closed()
    expect(change).not.toHaveBeenCalled()
    await userEvent.click(trigger())
    button(/ 10 March 2027, first day/)
    screen.getByText('Choose the first day.')
  })

  it('has shortcuts that count from today, and shows which one is chosen', async () => {
    const change = vi.fn()
    const shortcuts = [
      { label: 'last 7 days', from: -6 },
      { label: 'last 90 days', from: -89 },
      { label: 'next week', from: 1, to: 7 },
      { label: 'the fair', from: day(3), to: day(5) },
    ]
    render(
      <View shortcuts={shortcuts} min={day(1)} max={day(15)} onValueChange={change} clearable />,
    )
    await userEvent.click(trigger())
    expect(screen.getByRole('group', { name: 'Shortcuts' })).toBeTruthy()
    expect(button('next week').disabled).toBe(true)
    await userEvent.click(button('last 7 days'))
    expect(change).toHaveBeenLastCalledWith([day(9), day(15)])
    await closed()
    await userEvent.click(trigger())
    expect(button('last 7 days').getAttribute('aria-pressed')).toBe('true')
    expect(button('last 90 days').getAttribute('aria-pressed')).toBe('false')
    // As far as there are days.
    await userEvent.click(button('last 90 days'))
    expect(change).toHaveBeenLastCalledWith([day(1), day(15)])
    await closed()
    await userEvent.click(trigger())
    await userEvent.click(button('the fair'))
    expect(change).toHaveBeenLastCalledWith([day(3), day(5)])
  })

  it('stays where the page keeps it, and can be cleared', async () => {
    const change = vi.fn()
    const props = { onValueChange: change, clearable: true }
    const { rerender } = render(<View {...props} value={[day(10), day(12)]} />)
    await userEvent.click(button('Clear Visits'))
    expect(change).toHaveBeenLastCalledWith(null)
    expect(document.activeElement).toBe(trigger())
    expect(trigger().textContent).toMatch(/^10/)
    rerender(<View {...props} value={null} />)
    expect(trigger().textContent).toBe('Pick two days')
    expect(screen.queryByRole('button', { name: 'Clear Visits' })).toBeNull()
  })

  it('gives a form both days, tells it once, and goes back on reset', async () => {
    const heard = vi.fn()
    const { container } = render(
      <form onInput={heard}>
        <View name="visits" defaultValue={[day(10), day(12)]} clearable />
      </form>,
    )
    const form = container.querySelector('form') as HTMLFormElement
    const sent = () => new FormData(form).getAll('visits')
    expect(sent()).toEqual(['2027-03-10', '2027-03-12'])
    await userEvent.click(button('Clear Visits'))
    expect(sent()).toEqual(['', ''])
    expect(heard).toHaveBeenCalledTimes(1)
    act(() => form.reset())
    expect(sent()).toEqual(['2027-03-10', '2027-03-12'])
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('is listed by a form while it is empty', async () => {
    const send = vi.fn()
    render(
      <Form onSubmit={send}>
        <View name="visits" required description="By day." />
      </Form>,
    )
    expect(descriptionOf(trigger())).toBe('required By day.')
    await userEvent.click(button('Send'))
    await userEvent.click(screen.getByRole('link', { name: /^Visits: / }))
    expect(document.activeElement).toBe(trigger())
    expect(send).not.toHaveBeenCalled()
    // Where the browser goes by itself, in a form that is not ours.
    act(() => trigger().blur())
    act(() => document.querySelector<HTMLInputElement>('input[name]')?.focus())
    expect(document.activeElement).toBe(trigger())
  })

  it('keeps the handlers and the id of the page', async () => {
    const press = vi.fn()
    const own = createRef<HTMLButtonElement>()
    render(<View ref={own} id="mine" onClick={press} aria-describedby="note" error="Too long." />)
    expect(trigger().id).toBe('mine')
    expect(own.current).toBe(trigger())
    await userEvent.click(screen.getByText('Visits'))
    expect(press).toHaveBeenCalledTimes(1)
    expect(trigger().getAttribute('aria-describedby')).toMatch(/^note /)
    expect(descriptionOf(trigger())).toBe('Too long.')
  })

  it('makes sense of dates that make none, and sends nothing while disabled', async () => {
    const never = new Date(Number.NaN)
    const shortcuts = [{ label: 'never', from: never }]
    const { rerender } = render(<View value={[never, day(3)]} shortcuts={shortcuts} />)
    expect(trigger().textContent).toBe('Pick two days')
    await userEvent.click(trigger())
    expect(button('never').disabled).toBe(true)
    await userEvent.keyboard('{Escape}')
    rerender(<View value={[day(12), day(10)]} name="visits" disabled />)
    expect(trigger().textContent).toMatch(/^10\W+12/)
    expect(document.querySelector<HTMLInputElement>('input[name]')?.disabled).toBe(true)
  })

  it('has no shortcut across a day that cannot be chosen', async () => {
    const shortcuts = [
      { label: 'to it', from: day(8), to: day(12) },
      { label: 'over it', from: day(8), to: day(14) },
      { label: 'before it', from: day(8), to: day(11) },
    ]
    render(<View shortcuts={shortcuts} disabledDates={[day(12)]} />)
    await userEvent.click(trigger())
    expect(shortcuts.map(({ label }) => button(label).disabled)).toEqual([true, true, false])
  })
})
