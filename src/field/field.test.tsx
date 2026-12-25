import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Field } from '.'

const short = (value: string) => (value.length < 3 ? 'At least 3 characters.' : undefined)
const input = () => screen.getByRole('textbox', { name: 'name' }) as HTMLInputElement
const described = () =>
  (input().getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join('')
const invalid = () => input().getAttribute('aria-invalid') === 'true'
const signal = () => document.querySelector('[data-signal]')?.getAttribute('data-signal')

describe('Field', () => {
  it('checks on blur, then on every change once it has failed', async () => {
    const check = vi.fn(short)
    render(<Field label="name" description="Public." check={check} />)
    await userEvent.tab()
    expect(document.activeElement).toBe(input())
    await userEvent.keyboard('ab')
    expect(check).not.toHaveBeenCalled()
    expect(invalid()).toBe(false)
    expect(described()).toBe('Public.')

    await userEvent.tab()
    expect(invalid()).toBe(true)
    expect(described()).toBe('At least 3 characters.')
    expect(signal()).toBe('strained')
    const message = screen.getByText('At least 3 characters.')
    expect(message.closest('[aria-live="polite"]')).not.toBeNull()

    await userEvent.type(input(), 'c')
    expect(invalid()).toBe(false)
    expect(described()).toBe('Public.')
    await userEvent.type(input(), '{Backspace}')
    expect(described()).toBe('At least 3 characters.')
  })

  it('stays quiet while typing after a blur that passed', async () => {
    render(<Field label="name" check={short} />)
    await userEvent.type(input(), 'abc')
    await userEvent.tab()
    await userEvent.type(input(), '{Backspace}')
    expect(invalid()).toBe(false)
  })

  it('shows a server error at once, over the check', async () => {
    const { rerender } = render(<Field label="name" check={short} error="Name is taken." />)
    expect(described()).toBe('Name is taken.')
    expect(invalid()).toBe(true)
    await userEvent.type(input(), 'a')
    await userEvent.tab()
    expect(described()).toBe('Name is taken.')
    rerender(<Field label="name" check={short} />)
    expect(described()).toBe('At least 3 characters.')
  })

  it('works controlled, and checks the value it is given', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <Field label="name" value="a" onValueChange={change} check={short} />,
    )
    await userEvent.type(input(), 'b')
    expect(change.mock.lastCall?.[0]).toBe('ab')
    expect(input().value).toBe('a')
    await userEvent.tab()
    expect(invalid()).toBe(true)
    rerender(<Field label="name" value="abc" onValueChange={change} check={short} />)
    expect(invalid()).toBe(false)
  })

  it('is skipped and not flagged when disabled', async () => {
    render(<Field label="name" disabled error="Name is taken." />)
    await userEvent.tab()
    expect(document.activeElement).not.toBe(input())
    expect(input().disabled).toBe(true)
    expect(invalid()).toBe(false)
  })

  it('submits with a normal form and clears its error on reset', async () => {
    const submit = vi.fn()
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit(new FormData(event.currentTarget).get('who'))
        }}
      >
        <Field label="name" name="who" check={short} />
        <button type="reset">reset</button>
      </form>,
    )
    await userEvent.type(input(), 'ab{Enter}')
    expect(submit).toHaveBeenCalledWith('ab')
    await userEvent.tab()
    expect(invalid()).toBe(true)
    await userEvent.click(screen.getByRole('button'))
    expect(input().value).toBe('')
    expect(invalid()).toBe(false)
  })

  it('forgets its error with the form it is tied to, unless the page prevents it', async () => {
    let stays = true
    render(
      <>
        <form id="there" onReset={(event) => stays && event.preventDefault()} />
        <Field label="name" form="there" check={short} />
      </>,
    )
    const form = document.querySelector('form')
    await userEvent.type(input(), 'ab')
    await userEvent.tab()
    act(() => form?.reset())
    expect(invalid()).toBe(true)
    stays = false
    act(() => form?.reset())
    expect(invalid()).toBe(false)
  })

  it('can be several lines', async () => {
    render(<Field label="name" multiline defaultValue="one" />)
    expect(input().tagName).toBe('TEXTAREA')
    await userEvent.type(input(), '{Enter}two')
    expect(input().value).toBe('one\ntwo')
  })
})
