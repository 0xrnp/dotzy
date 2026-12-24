import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { TimeField, type TimeFieldProps } from '.'
import { inRange, nearest, offered, onStep } from './times'

// The test browser has no segmented time input: typing, arrows and 12 or 24 hours belong to the
// real one and are checked in the demo site.
const input = () => screen.getByLabelText<HTMLInputElement>('Opens', { selector: 'input' })
const enter = (value: string) => fireEvent.change(input(), { target: { value } })
const invalid = () => input().getAttribute('aria-invalid') === 'true'
const clock = (hour: number, minute: number) =>
  new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format((hour * 60 + minute) * 60_000)

describe('TimeField', () => {
  it('is a native time input that submits 24 hour text and resets', async () => {
    const submit = vi.fn()
    const change = vi.fn()
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit(new FormData(event.currentTarget).get('opens'))
        }}
      >
        <TimeField
          label="Opens"
          name="opens"
          defaultValue="09:30"
          step={15}
          onValueChange={change}
        />
        <button type="submit">send</button>
        <button type="reset">reset</button>
      </form>,
    )
    expect(input().type).toBe('time')
    expect(input().step).toBe('900')
    enter('21:45')
    expect(change).toHaveBeenCalledWith('21:45')
    await userEvent.click(screen.getByRole('button', { name: 'send' }))
    expect(submit).toHaveBeenCalledWith('21:45')
    await userEvent.click(screen.getByRole('button', { name: 'reset' }))
    expect(input().value).toBe('09:30')
  })

  // Controlled, because the test browser empties an input given a time out of range.
  it('says the range in the visitor’s own form, after the field has been left', async () => {
    const field = (value: string) => (
      <TimeField label="Opens" min="09:00" max="17:00" value={value} />
    )
    const { rerender } = render(field('20:00'))
    expect(invalid()).toBe(false)
    input().focus()
    await userEvent.tab()
    expect(invalid()).toBe(true)
    expect(screen.getByText(`Choose a time from ${clock(9, 0)} to ${clock(17, 0)}.`)).toBeTruthy()
    rerender(field('10:00'))
    expect(invalid()).toBe(false)
  })

  it('accepts a range over midnight, and counts steps from min', async () => {
    const field = (value: string) => (
      <TimeField label="Opens" min="22:10" max="06:00" step={20} value={value} />
    )
    const { rerender } = render(field('23:30'))
    input().focus()
    await userEvent.tab()
    expect(invalid()).toBe(false)
    rerender(field('23:35'))
    expect(screen.getByText('Use steps of 20 minutes.')).toBeTruthy()
    rerender(field('12:10'))
    expect(invalid()).toBe(true)
  })

  it('works controlled, with null for empty, and shows a given error', () => {
    const change = vi.fn()
    const { rerender } = render(<TimeField label="Opens" value="08:00" onValueChange={change} />)
    enter('08:30')
    expect(change).toHaveBeenLastCalledWith('08:30')
    expect(input().value).toBe('08:00')
    enter('')
    expect(change).toHaveBeenLastCalledWith(null)
    rerender(<TimeField label="Opens" value={null} error="Required by the job." />)
    expect(input().value).toBe('')
    expect(invalid()).toBe(true)
    rerender(<TimeField label="Opens" value={null} error="Required by the job." disabled />)
    expect(input().disabled).toBe(true)
    expect(screen.queryByText('Required by the job.')).toBeNull()
  })
})

const hourName = (hour: number) =>
  new Intl.DateTimeFormat(undefined, { hour: 'numeric', timeZone: 'UTC' }).format(hour * 3_600_000)
const hour = (at: number) => screen.getByRole<HTMLInputElement>('radio', { name: hourName(at) })
const minute = (at: number, past: number) =>
  screen.getByRole<HTMLInputElement>('radio', { name: clock(at, past) })
const opener = () => screen.getByRole('button', { name: 'Choose a time Opens' })

function Owned({ start = null, ...props }: Partial<TimeFieldProps> & { start?: string | null }) {
  const [value, setValue] = useState(start)
  return <TimeField label="Opens" {...props} value={value} onValueChange={setValue} />
}

describe('the list of times', () => {
  it('sets the hour and the minute with one press each, and offers only what is allowed', async () => {
    render(<Owned start="09:30" min="09:00" max="17:00" step={15} />)
    await userEvent.click(opener())
    await waitFor(() => expect(document.activeElement).toBe(hour(9)))
    expect(hour(9).checked).toBe(true)
    expect([8, 18, 23].map((at) => hour(at).disabled)).toEqual([true, true, true])
    await userEvent.click(hour(14))
    expect(input().value).toBe('14:30')
    await userEvent.click(minute(14, 45))
    expect(input().value).toBe('14:45')
    // 17:45 is too late, so it goes to the last time that is allowed.
    await userEvent.click(hour(17))
    expect(input().value).toBe('17:00')
    expect(minute(17, 15).disabled).toBe(true)
  })

  it('moves with the arrows along a row and between rows, past what is not allowed', async () => {
    render(<Owned start="09:00" min="09:00" max="17:00" />)
    await userEvent.click(opener())
    await waitFor(() => expect(document.activeElement).toBe(hour(9)))
    await userEvent.keyboard('{ArrowDown}')
    expect(input().value).toBe('15:00')
    expect(document.activeElement).toBe(hour(15))
    await userEvent.keyboard('{ArrowDown}{ArrowRight}')
    expect(input().value).toBe('16:00')
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}')
    expect(input().value).toBe('09:00')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(screen.queryByRole('radio')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(opener()))
  })

  it('asks for the hour first when there is no time yet', async () => {
    render(<Owned min="09:20" step={20} />)
    await userEvent.click(opener())
    await waitFor(() => expect(document.activeElement).toBe(hour(9)))
    expect(screen.getAllByRole<HTMLInputElement>('radio').filter((one) => one.checked)).toEqual([])
    expect(minute(9, 40).disabled).toBe(true)
    await userEvent.click(hour(9))
    expect(input().value).toBe('09:20')
    expect(minute(9, 40).disabled).toBe(false)
  })

  it('opens from the field with the keys that would open the one of the browser', async () => {
    const { rerender } = render(<TimeField label="Opens" defaultValue="08:00" />)
    input().focus()
    await userEvent.keyboard(' ')
    await waitFor(() => expect(document.activeElement).toBe(hour(8)))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('radio')).toBeNull())
    rerender(<TimeField label="Opens" defaultValue="08:00" readOnly />)
    input().focus()
    await userEvent.keyboard(' ')
    expect(screen.queryByRole('radio')).toBeNull()
    expect((opener() as HTMLButtonElement).disabled).toBe(true)
  })

  it('takes the time under the cursor with Enter, also when none was chosen before', async () => {
    render(<Owned min="09:00" />)
    input().focus()
    await userEvent.keyboard(' ')
    await waitFor(() => expect(document.activeElement).toBe(hour(9)))
    expect(input().value).toBe('')
    await userEvent.keyboard('{Enter}')
    expect(input().value).toBe('09:00')
    await waitFor(() => expect(screen.queryByRole('radio')).toBeNull())
  })

  it('tells a form as if the time was typed, and does not call the field left for its own list', async () => {
    const heard = vi.fn()
    const blur = vi.fn()
    render(
      <form onChange={() => heard(input().value)}>
        <TimeField label="Opens" defaultValue="08:00" onBlur={blur} />
      </form>,
    )
    input().focus()
    await userEvent.keyboard(' ')
    await waitFor(() => expect(document.activeElement).toBe(hour(8)))
    await userEvent.click(hour(10))
    expect(heard).toHaveBeenCalledWith('10:00')
    expect(blur).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(input()))
    await userEvent.tab()
    expect(blur).toHaveBeenCalledTimes(1)
  })

  it('works without an owner, and still resets with its form', async () => {
    render(
      <form>
        <TimeField label="Opens" name="opens" defaultValue="08:00" />
        <button type="reset">reset</button>
      </form>,
    )
    await userEvent.click(opener())
    await userEvent.click(await screen.findByRole('radio', { name: hourName(21) }))
    expect(input().value).toBe('21:00')
    expect([...new FormData(document.querySelector('form') ?? undefined)]).toEqual([
      ['opens', '21:00'],
    ])
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'reset' }))
    expect(input().value).toBe('08:00')
  })
})

describe('times', () => {
  const text = (at: number | undefined) =>
    at === undefined ? 'none' : `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`

  it('offers every step, or every fifth minute when that would be too many', () => {
    expect(offered(9, { step: 15 }).map(text)).toEqual(['9:00', '9:15', '9:30', '9:45'])
    expect(offered(9, {})).toHaveLength(12)
    // Counted from `min`, so the minutes differ from hour to hour.
    expect(offered(9, { min: '08:10', step: 40 }).map(text)).toEqual(['9:30'])
    expect(offered(10, { min: '08:10', step: 40 }).map(text)).toEqual(['10:10', '10:50'])
  })

  it('goes to the nearest minute that is allowed, also one that is not offered', () => {
    expect(text(nearest(9, 0, { min: '09:58' }))).toBe('9:58')
    expect(text(nearest(17, 45, { max: '17:20', step: 10 }))).toBe('17:20')
    expect(text(nearest(8, 0, { min: '09:00' }))).toBe('none')
  })

  it('reads a range over midnight, and steps from its start', () => {
    const night = { min: '22:10', max: '06:00', step: 20 }
    expect([22 * 60 + 10, 0, 6 * 60].map((at) => inRange(at, night))).toEqual([true, true, true])
    expect([22 * 60, 6 * 60 + 1, 12 * 60].some((at) => inRange(at, night))).toBe(false)
    expect(onStep(23 * 60 + 30, night)).toBe(true)
    expect(onStep(10, night)).toBe(true)
    expect(onStep(0, night)).toBe(false)
  })
})
