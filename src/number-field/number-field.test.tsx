import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { NumberField } from '.'

const input = () => screen.getByRole('textbox', { name: 'Seats' }) as HTMLInputElement
const button = (name: string) => screen.getByRole('button', { name })

describe('NumberField', () => {
  it('steps with arrows and buttons within its limits, submits and resets', async () => {
    const submit = vi.fn()
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit(new FormData(event.currentTarget).get('seats'))
        }}
      >
        <NumberField label="Seats" name="seats" defaultValue={2} min={1} max={4} />
        <button type="submit">send</button>
        <button type="reset">reset</button>
      </form>,
    )
    input().focus()
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}')
    expect(input().value).toBe('4')
    expect(button('Increase').hasAttribute('disabled')).toBe(true)
    await userEvent.click(button('Decrease'))
    await userEvent.click(button('Decrease'))
    expect(input().value).toBe('2')
    await userEvent.click(button('Decrease'))
    expect(input().value).toBe('1')
    await userEvent.click(button('send'))
    expect(submit).toHaveBeenCalledWith('1')
    await userEvent.click(button('reset'))
    expect(input().value).toBe('2')
  })

  it.each([
    ['en-US', '1,234.5'],
    ['de-DE', '1.234,5'],
    ['en-IN', '1,234.5'],
  ])('reads what is typed the way %s writes it', async (locale, typed) => {
    const change = vi.fn()
    render(<NumberField label="Seats" locale={locale} onValueChange={change} />)
    await userEvent.type(input(), typed)
    await userEvent.tab()
    expect(change.mock.lastCall?.[0]).toBe(1234.5)
    expect(input().value).toBe(typed)
  })

  it('writes the value in the given locale and format', () => {
    render(
      <NumberField
        label="Seats"
        locale="en-IN"
        defaultValue={1250000}
        format={{ style: 'currency', currency: 'INR', maximumFractionDigits: 0 }}
      />,
    )
    expect(input().value).toBe('₹12,50,000')
  })

  it('shows the value it is given', async () => {
    const change = vi.fn()
    const { rerender } = render(<NumberField label="Seats" value={5} onValueChange={change} />)
    await userEvent.click(button('Increase'))
    expect(change.mock.lastCall?.[0]).toBe(6)
    expect(input().value).toBe('5')
    rerender(<NumberField label="Seats" value={null} />)
    expect(input().value).toBe('')
  })

  it('wires up its error, and is inert while disabled', async () => {
    const { rerender } = render(<NumberField label="Seats" error="Too many." />)
    expect(input().getAttribute('aria-invalid')).toBe('true')
    const described = input().getAttribute('aria-describedby') ?? ''
    expect(document.getElementById(described)?.textContent).toBe('Too many.')
    const change = vi.fn()
    rerender(<NumberField label="Seats" error="Too many." disabled onValueChange={change} />)
    expect(screen.queryByText('Too many.')).toBeNull()
    await userEvent.click(button('Increase'))
    expect(change).not.toHaveBeenCalled()
    expect(input().disabled).toBe(true)
  })
})
