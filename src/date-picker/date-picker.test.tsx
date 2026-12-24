import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { descriptionOf } from '../test/description'
import { DatePicker } from '.'
import { toIsoDay, weekStart } from './dates'

const zone = process.env.TZ
afterEach(() => {
  cleanup()
  if (zone === undefined) delete process.env.TZ
  else process.env.TZ = zone
})

const day = (date: number) => new Date(2026, 2, date)
const trigger = () => screen.getByRole('button', { name: /^Start/ })
const dayButton = (name: RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })
const submitted = () => document.querySelector<HTMLInputElement>('input[type="hidden"]')?.value

describe('DatePicker', () => {
  it('is chosen and cleared by keyboard', async () => {
    const onValueChange = vi.fn()
    render(
      <DatePicker
        label="Start"
        locale="en-GB"
        defaultValue={day(10)}
        onValueChange={onValueChange}
        clearable
        name="start"
      />,
    )
    expect(trigger().textContent).toBe('10 Mar 2026')
    trigger().focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(document.activeElement).toBe(dayButton(/10 March 2026, selected/)))
    await userEvent.keyboard('{ArrowRight}{ArrowDown}')
    await waitFor(() => expect(document.activeElement).toBe(dayButton(/18 March 2026/)))
    await userEvent.keyboard('{Enter}')
    expect(onValueChange).toHaveBeenLastCalledWith(day(18))
    expect(submitted()).toBe('2026-03-18')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(trigger()))

    await userEvent.click(screen.getByRole('button', { name: 'Clear Start' }))
    expect(onValueChange).toHaveBeenLastCalledWith(null)
    expect(trigger().textContent).toBe('Pick a date')
    expect(submitted()).toBe('')
    expect(document.activeElement).toBe(trigger())
  })

  it('refuses days outside min and max, and disabled dates', async () => {
    const onValueChange = vi.fn()
    render(
      <DatePicker
        label="Start"
        locale="en-GB"
        defaultValue={day(10)}
        min={new Date(2026, 2, 5, 23)}
        max={day(20)}
        disabledDates={[day(12)]}
        onValueChange={onValueChange}
      />,
    )
    await userEvent.click(trigger())
    expect(dayButton(/ 4 March 2026/).disabled).toBe(true)
    expect(dayButton(/ 5 March 2026/).disabled).toBe(false)
    expect(dayButton(/ 20 March 2026/).disabled).toBe(false)
    expect(dayButton(/ 21 March 2026/).disabled).toBe(true)
    expect(dayButton(/ 12 March 2026/).disabled).toBe(true)
    await userEvent.click(dayButton(/ 21 March 2026/))
    expect(onValueChange).not.toHaveBeenCalled()
    const next = screen.getByRole('button', { name: 'Next month' })
    expect(next.getAttribute('aria-disabled')).toBe('true')
  })

  it.each(['America/Los_Angeles', 'Asia/Kolkata', 'Pacific/Kiritimati'])(
    'keeps the calendar day in %s',
    async (timeZone) => {
      process.env.TZ = timeZone
      const onValueChange = vi.fn()
      render(
        <DatePicker
          label="Start"
          locale="en-US"
          name="start"
          defaultValue={new Date(2026, 2, 1)}
          onValueChange={onValueChange}
        />,
      )
      expect(submitted()).toBe('2026-03-01')
      await userEvent.click(trigger())
      await userEvent.click(dayButton(/March 31, 2026/))
      expect(submitted()).toBe('2026-03-31')
      expect(trigger().textContent).toBe('Mar 31, 2026')
      expect(toIsoDay(onValueChange.mock.calls[0]?.[0])).toBe('2026-03-31')
    },
  )

  it('starts the week where the locale does, and names months in it', async () => {
    expect([weekStart('en-US'), weekStart('en-GB'), weekStart('ar-EG')]).toEqual([0, 1, 6])
    render(<DatePicker label="Start" locale="fr-FR" defaultValue={day(10)} />)
    await userEvent.click(trigger())
    expect(screen.getByRole('grid', { name: 'mars 2026' })).toBeTruthy()
    expect(document.querySelector('thead th')?.getAttribute('aria-label')).toBe('lundi')
  })

  it('cannot be opened when disabled, and submits nothing', async () => {
    render(<DatePicker label="Start" name="start" disabled />)
    await userEvent.click(trigger())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelector<HTMLInputElement>('input[type="hidden"]')?.disabled).toBe(true)
  })

  it('is described by its help text, or by the error in its place', () => {
    const shared = { label: 'Start', description: 'A weekday.', 'aria-describedby': 'policy' }
    const { rerender } = render(
      <>
        <p id="policy">Policy 4.</p>
        <DatePicker {...shared} />
      </>,
    )
    expect(descriptionOf(trigger())).toBe('Policy 4. A weekday.')
    rerender(
      <>
        <p id="policy">Policy 4.</p>
        <DatePicker {...shared} error="This day has passed." />
      </>,
    )
    expect(descriptionOf(trigger())).toBe('Policy 4. This day has passed.')
    rerender(<DatePicker label="Start" error="This day has passed." disabled />)
    expect(screen.queryByText('This day has passed.')).toBeNull()
    expect(trigger().hasAttribute('aria-describedby')).toBe(false)
  })
})
