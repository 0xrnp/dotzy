import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CodeField, type CodeFieldProps, type CodePiece } from '.'

const words = (text: string): CodePiece[] =>
  text.split(/(needs)/).map((piece) => ({
    text: piece,
    kind: piece === 'needs' ? 'quiet' : 'plain',
  }))
const setup = (props: Partial<CodeFieldProps> = {}) => {
  const view = render(<CodeField label="System" {...props} />)
  const pieces = () => [...view.container.querySelectorAll<HTMLElement>('[data-kind]')]
  return {
    ...view,
    field: screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'System' }),
    copy: () => pieces().map((piece) => piece.textContent),
    kinds: () => pieces().map((piece) => piece.dataset.kind),
  }
}

describe('CodeField', () => {
  it('draws the text in the pieces it is given', async () => {
    const onValueChange = vi.fn()
    const { field, copy, kinds } = setup({ highlight: words, onValueChange })
    await userEvent.type(field, 'a needs b')
    expect(field.value).toBe('a needs b')
    expect(copy()).toEqual(['a ', 'needs', ' b'])
    expect(kinds()).toEqual(['plain', 'quiet', 'plain'])
    expect(onValueChange.mock.lastCall?.[0]).toBe('a needs b')
  })

  it('shows the plain text when the pieces do not add up to it', () => {
    const { copy, kinds } = setup({
      defaultValue: 'a needs b',
      highlight: () => [{ text: 'a needs', kind: 'strong' }],
    })
    expect(copy()).toEqual(['a needs b'])
    expect(kinds()).toEqual(['plain'])
  })

  it('shows the value of its owner, also when that refuses a change', async () => {
    const { field, copy, rerender } = setup({ value: 'fixed' })
    await userEvent.type(field, 'x')
    expect([field.value, copy()]).toEqual(['fixed', ['fixed']])
    rerender(<CodeField label="System" value="new" />)
    expect([field.value, copy()]).toEqual(['new', ['new']])
  })

  it('links, announces and removes an error', () => {
    const { field, rerender, container } = setup({
      defaultValue: 'a\nb',
      description: 'One a line',
    })
    expect(field.getAttribute('aria-invalid')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('')

    const error = { message: 'write "a needs b"', line: 2 }
    rerender(<CodeField label="System" description="One a line" error={error} />)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('status').textContent).toBe('Line 2: write "a needs b"')
    expect(
      screen.getByRole('textbox', { description: 'One a line Line 2: write "a needs b"' }),
    ).toBe(field)
    expect(container.querySelector('.dw-code-mark')).toBeTruthy()

    rerender(<CodeField label="System" description="One a line" />)
    expect(field.getAttribute('aria-invalid')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('')
    expect(container.querySelector('.dw-code-mark')).toBeNull()
  })

  it('keeps its label and messages when it is given an id and a description', () => {
    render(<p id="hint">Ask Ada</p>)
    const { field } = setup({
      id: 'system',
      'aria-describedby': 'hint',
      error: { message: 'Too long' },
    })
    expect(field.id).toBe('system')
    const description = field.getAttribute('aria-describedby')?.split(' ') ?? []
    expect(description.map((id) => document.getElementById(id)?.textContent).toSorted()).toEqual([
      'Ask Ada',
      'Too long',
    ])
  })

  it('leaves a message without a line as it is', () => {
    setup({ error: { message: 'Too long' } })
    expect(screen.getByRole('status').textContent).toBe('Too long')
  })

  it('lets Tab leave, and turns spelling help off', async () => {
    const { field } = setup()
    render(<button type="button">next</button>)
    expect(field.getAttribute('spellcheck')).toBe('false')
    await userEvent.click(field)
    await userEvent.tab()
    expect(document.activeElement?.textContent).toBe('next')
    expect(field.value).toBe('')
  })

  it('follows a form that resets', async () => {
    const { container } = render(
      <form>
        <CodeField label="System" name="system" defaultValue="start" />
      </form>,
    )
    const field = screen.getByRole<HTMLTextAreaElement>('textbox')
    await userEvent.type(field, ' more')
    const copy = () => container.querySelector('[data-kind]')?.textContent
    expect(copy()).toBe('start more')
    container.querySelector('form')?.reset()
    await waitFor(() => expect(copy()).toBe('start'))
  })

  it('passes focus events and a ref to the text area', async () => {
    const onFocus = vi.fn()
    const ref = vi.fn()
    const { field } = setup({ onFocus, ref })
    await userEvent.click(field)
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(ref).toHaveBeenCalledWith(field)
  })
})
