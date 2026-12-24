import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PasswordField } from '.'

const input = () => screen.getByLabelText('Password') as HTMLInputElement
const toggle = () => screen.getByRole('button', { name: 'Show password' })
const strength = (value: string) => value.length / 8

describe('PasswordField', () => {
  it('shows and hides by keyboard, and hides again on submit', async () => {
    const submit = vi.fn()
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit(new FormData(event.currentTarget).get('pw'))
        }}
      >
        <PasswordField label="Password" name="pw" />
        <button type="submit">send</button>
      </form>,
    )
    expect(input().type).toBe('password')
    expect(input().getAttribute('autocomplete')).toBe('current-password')
    await userEvent.type(input(), 'hunter22')
    await userEvent.tab()
    expect(document.activeElement).toBe(toggle())
    await userEvent.keyboard('{Enter}')
    expect(input().type).toBe('text')
    expect(toggle().getAttribute('aria-pressed')).toBe('true')
    expect(submit).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'send' }))
    expect(submit).toHaveBeenCalledWith('hunter22')
    expect(input().type).toBe('password')
  })

  it('says the strength in words and never writes the password into the page', async () => {
    const log = vi.spyOn(console, 'log')
    render(
      <form>
        <PasswordField label="Password" autoComplete="new-password" strength={strength} />
        <button type="reset">reset</button>
      </form>,
    )
    expect(input().getAttribute('autocomplete')).toBe('new-password')
    expect(screen.queryByText(/Strength/)).toBeNull()
    await userEvent.type(input(), 'ab')
    expect(screen.getByText('Strength: fair')).toBeTruthy()
    await userEvent.type(input(), 'cdefgh')
    expect(screen.getByText('Strength: strong')).toBeTruthy()
    expect(document.body.innerHTML).not.toContain('abcdefgh')
    expect(log).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'reset' }))
    expect(screen.queryByText(/Strength/)).toBeNull()
    log.mockRestore()
  })

  it('works controlled, shows its error, and is inert while disabled', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <PasswordField label="Password" value="abc" strength={strength} onValueChange={change} />,
    )
    expect(screen.getByText('Strength: fair')).toBeTruthy()
    await userEvent.type(input(), 'd')
    expect(change.mock.lastCall?.[0]).toBe('abcd')
    expect(input().value).toBe('abc')
    rerender(<PasswordField label="Password" error="Too common." />)
    expect(input().getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Too common.')).toBeTruthy()
    rerender(<PasswordField label="Password" disabled />)
    expect(input().disabled).toBe(true)
    await userEvent.click(toggle())
    expect(input().type).toBe('password')
  })
})
