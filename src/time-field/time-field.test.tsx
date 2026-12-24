import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TimeField } from '.'

// The test browser has no segmented time input: typing, arrows and 12 or 24 hours belong to the
// real one and are checked in the demo site.
const input = () => screen.getByLabelText('Opens') as HTMLInputElement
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
