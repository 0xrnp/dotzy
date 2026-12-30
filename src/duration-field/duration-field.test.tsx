import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { Dotzy } from '../look/provider'
import { DurationField, type DurationFieldProps } from '.'

const Estimate = (props: Partial<DurationFieldProps>) => (
  <Dotzy locale="en-GB">
    <DurationField label="Estimate" {...props} />
  </Dotzy>
)
/** A page that allows an hour at most. */
function Capped() {
  const [value, setValue] = useState<number | null>(60)
  return (
    <Estimate
      value={value}
      onValueChange={(next) => setValue(next === null ? null : Math.min(next, 3600))}
    />
  )
}
const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Estimate' })
const wrong = () => field().getAttribute('aria-invalid') === 'true'
const selected = () =>
  field().value.slice(field().selectionStart ?? 0, field().selectionEnd ?? undefined)

describe('DurationField', () => {
  it('understands what is typed, and writes it in one way once it is left', async () => {
    const change = vi.fn()
    render(<Estimate onValueChange={change} />)
    await userEvent.type(field(), '1.5h')
    expect(field().value).toBe('1.5h')
    expect(change).toHaveBeenLastCalledWith(5400)
    await userEvent.tab()
    expect(field().value).toBe('1h 30m')
    await userEvent.clear(field())
    expect(change).toHaveBeenLastCalledWith(null)
  })

  it('keeps what it does not understand, and says how to write it', async () => {
    const change = vi.fn()
    render(<Estimate defaultValue={60} onValueChange={change} />)
    await userEvent.clear(field())
    await userEvent.type(field(), 'soon')
    expect(change).toHaveBeenLastCalledWith(null)
    expect(wrong()).toBe(false)
    await userEvent.tab()
    expect(field().value).toBe('soon')
    expect(wrong()).toBe(true)
    expect(screen.getByText('Write it like 1h 30m.')).toBeTruthy()
    // It cannot be stepped, and is not thrown away.
    field().focus()
    await userEvent.keyboard('{ArrowUp}')
    expect(field().value).toBe('soon')
    await userEvent.clear(field())
    await userEvent.type(field(), '20')
    expect(wrong()).toBe(false)
  })

  it('changes the unit at the cursor with the arrows, selects it and says the whole', async () => {
    render(<Estimate defaultValue={5400} max={9000} />)
    field().focus()
    field().setSelectionRange(0, 0)
    await userEvent.keyboard('{ArrowUp}')
    expect([field().value, selected()]).toEqual(['2h 30m', '2h'])
    expect(screen.getByRole('status').textContent).toBe('2 hours, 30 minutes')
    await userEvent.keyboard('{ArrowUp}')
    expect(field().value).toBe('2h 30m')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    // The unit stays there, so that the same key goes on with it.
    expect([field().value, selected()]).toEqual(['0h 30m', '0h'])
    await userEvent.keyboard('{ArrowUp}')
    expect(field().value).toBe('1h 30m')
    field().setSelectionRange(6, 6)
    await userEvent.keyboard('{ArrowDown}')
    expect([field().value, selected()]).toEqual(['1h 29m', '29m'])
    await userEvent.tab()
    expect(field().value).toBe('1h 29m')
  })

  it('says what is wrong with the length only after it was left', async () => {
    render(<Estimate min={900} max={28_800} step={900} />)
    await userEvent.type(field(), '9h')
    expect(wrong()).toBe(false)
    await userEvent.tab()
    expect(screen.getByText('Choose from 15m to 8h.')).toBeTruthy()
    await userEvent.clear(field())
    await userEvent.type(field(), '50')
    expect(screen.getByText('Use steps of 15m.')).toBeTruthy()
    await userEvent.clear(field())
    expect(wrong()).toBe(false)
  })

  it('shows what the page says, also when the page changes it while it is typed', async () => {
    const { rerender } = render(<Capped />)
    await userEvent.clear(field())
    await userEvent.type(field(), '5h')
    expect(field().value).toBe('1h')
    rerender(<Estimate value={Number.NaN} />)
    expect(field().value).toBe('')
  })

  it('sends seconds, resets, and stops a form while it is not understood', async () => {
    const send = vi.fn()
    render(
      <Dotzy locale="en-GB">
        <Form onSubmit={(values) => void send(values.get('time'))}>
          <DurationField label="Estimate" name="time" defaultValue={5400} required />
          <button type="reset">reset</button>
        </Form>
      </Dotzy>,
    )
    await userEvent.clear(field())
    await userEvent.type(field(), 'soon{Enter}')
    await waitFor(() => expect(screen.getByText(/1 thing to put right/)).toBeTruthy())
    expect(send).not.toHaveBeenCalled()
    await userEvent.clear(field())
    await userEvent.type(field(), '45{Enter}')
    await waitFor(() => expect(send).toHaveBeenCalledWith('2700'))
    await userEvent.click(screen.getByRole('button', { name: 'reset' }))
    expect(field().value).toBe('1h 30m')
  })

  it('shows a given error, and is inert while disabled or only to be read', async () => {
    const change = vi.fn()
    const props = { defaultValue: 60, error: 'Too short.', onValueChange: change }
    const { rerender } = render(<Estimate {...props} readOnly />)
    expect(wrong()).toBe(true)
    field().focus()
    await userEvent.keyboard('{ArrowUp}5')
    expect(change).not.toHaveBeenCalled()
    rerender(<Estimate {...props} disabled />)
    expect(field().disabled).toBe(true)
    expect(screen.queryByText('Too short.')).toBeNull()
  })
})

it('stops at nothing, also when the page allows less', async () => {
  render(<Estimate defaultValue={60} min={-3600} />)
  field().focus()
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
  expect(field().value).toBe('0m')
  await userEvent.keyboard('{ArrowUp}')
  expect(field().value).toBe('1m')
})
