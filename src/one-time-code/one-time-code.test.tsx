import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { OneTimeCode } from '.'

const boxes = () => screen.getAllByRole('textbox') as HTMLInputElement[]
const first = () => screen.getByRole('textbox', { name: 'Code' }) as HTMLInputElement
const typed = () =>
  boxes()
    .map((box) => box.value)
    .join('')
const signal = () => document.querySelector('[data-signal]')?.getAttribute('data-signal')

describe('OneTimeCode', () => {
  it('names every box and offers the code from a message', () => {
    render(<OneTimeCode label="Code" />)
    expect(boxes()).toHaveLength(6)
    expect(first().getAttribute('autocomplete')).toBe('one-time-code')
    expect(screen.getByRole('textbox', { name: 'Character 6 of 6' })).toBeTruthy()
  })

  it('takes a whole code pasted, completes, submits and resets', async () => {
    const onComplete = vi.fn()
    const submit = vi.fn()
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit(new FormData(event.currentTarget).get('code'))
        }}
      >
        <OneTimeCode label="Code" name="code" onComplete={onComplete} />
        <button type="submit">send</button>
        <button type="reset">reset</button>
      </form>,
    )
    await userEvent.click(first())
    await userEvent.paste('123 456')
    expect(typed()).toBe('123456')
    expect(onComplete).toHaveBeenCalledWith('123456')
    await userEvent.click(screen.getByRole('button', { name: 'send' }))
    expect(submit).toHaveBeenCalledWith('123456')
    await userEvent.click(screen.getByRole('button', { name: 'reset' }))
    expect(typed()).toBe('')
  })

  it('moves on as you type, back on Backspace, and skips letters', async () => {
    const onComplete = vi.fn()
    render(<OneTimeCode label="Code" length={4} onComplete={onComplete} />)
    await userEvent.tab()
    await userEvent.keyboard('1a23')
    expect(typed()).toBe('123')
    expect(document.activeElement).toBe(boxes()[3])
    await userEvent.keyboard('{Backspace}')
    expect(typed()).toBe('12')
    expect(onComplete).not.toHaveBeenCalled()
    await userEvent.keyboard('34')
    expect(onComplete).toHaveBeenCalledWith('1234')
  })

  it('shows the value it is given, strains on error, and is inert when disabled', async () => {
    const change = vi.fn()
    const { rerender } = render(<OneTimeCode label="Code" value="12" onValueChange={change} />)
    expect(typed()).toBe('12')
    rerender(<OneTimeCode label="Code" value="12" error="Wrong code." />)
    expect(signal()).toBe('strained')
    expect(first().getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Wrong code.')).toBeTruthy()
    rerender(<OneTimeCode label="Code" value="12" error="Wrong code." disabled />)
    expect(signal()).toBe('idle')
    expect(boxes().every((box) => box.disabled)).toBe(true)
  })
})
