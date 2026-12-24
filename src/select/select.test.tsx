import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Wirework } from '../look/provider'
import { descriptionOf } from '../test/description'
import { Select, type SelectProps } from '.'

const options = [
  { value: 'mumbai', label: 'Mumbai' },
  { value: 'singapore', label: 'Singapore', disabled: true },
  { value: 'frankfurt', label: 'Frankfurt' },
]

const gone = () => waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
const field = () => screen.getByRole('combobox', { name: 'Region' })
const focused = (name: string) =>
  waitFor(() => expect(screen.getByRole('option', { name })).toBe(document.activeElement))

function setup(props: Partial<SelectProps> = {}) {
  render(
    <Wirework>
      <Select label="Region" options={options} {...props} />
    </Wirework>,
  )
}

async function openByKeyboard() {
  field().focus()
  await userEvent.keyboard('{Enter}')
  await screen.findByRole('listbox')
}

function Controlled() {
  const [value, setValue] = useState('mumbai')
  return (
    <Wirework>
      <button type="button" onClick={() => setValue('frankfurt')}>
        move
      </button>
      <Select label="Region" options={options} value={value} onValueChange={setValue} />
    </Wirework>
  )
}

describe('Select', () => {
  it('opens and chooses by keyboard, then returns focus to the field', async () => {
    const onValueChange = vi.fn()
    setup({ onValueChange, defaultValue: 'mumbai', name: 'region' })
    expect(field().textContent).toContain('Mumbai')
    await openByKeyboard()
    expect(screen.getByRole('listbox').closest('[data-ww-portal]')).not.toBeNull()
    await focused('Mumbai')
    await userEvent.keyboard('{End}')
    await focused('Frankfurt')
    await userEvent.keyboard('{Enter}')
    expect(onValueChange).toHaveBeenCalledWith('frankfurt')
    await gone()
    expect(field().textContent).toContain('Frankfurt')
    expect(document.querySelector<HTMLInputElement>('input[name="region"]')?.value).toBe(
      'frankfurt',
    )
    await waitFor(() => expect(document.activeElement).toBe(field()))
  })

  it('jumps to an option as you type, and Escape closes without choosing', async () => {
    const onValueChange = vi.fn()
    setup({ onValueChange })
    expect(field().textContent).toContain('Choose one')
    await openByKeyboard()
    await userEvent.keyboard('f')
    await focused('Frankfurt')
    await userEvent.keyboard('{Escape}')
    await gone()
    expect(onValueChange).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(field()))
  })

  it('will not choose a disabled option', async () => {
    const onValueChange = vi.fn()
    setup({ onValueChange })
    await openByKeyboard()
    const disabled = screen.getByRole('option', { name: 'Singapore' })
    expect(disabled.getAttribute('aria-disabled')).toBe('true')
    await userEvent.click(disabled)
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('shows the value it is given', async () => {
    render(<Controlled />)
    await userEvent.click(screen.getByRole('button', { name: 'move' }))
    expect(field().textContent).toContain('Frankfurt')
  })

  it('cannot open while disabled', async () => {
    setup({ disabled: true })
    await userEvent.click(field())
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('shows its empty text', async () => {
    setup({ options: [], emptyText: 'No regions' })
    await openByKeyboard()
    expect(screen.getByText('No regions')).toBeTruthy()
  })

  it('is described by its help text, or by the error in its place', () => {
    const { rerender } = render(
      <Select label="Region" options={options} description="Copies stay here." required />,
    )
    const said = () => descriptionOf(field())
    expect(said()).toBe('Copies stay here.')
    expect(field().getAttribute('aria-required')).toBe('true')

    const failing = { label: 'Region', options, description: 'Copies stay here.', error: 'Full.' }
    rerender(<Select {...failing} />)
    expect(said()).toBe('Full.')
    expect(field().getAttribute('aria-invalid')).toBe('true')

    rerender(<Select {...failing} disabled />)
    expect(screen.queryByText('Full.')).toBeNull()
  })
})
