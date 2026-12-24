import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Wirework } from '../look/provider'
import { Combobox, type ComboboxOption } from '.'

const options = [
  { value: 'bom', label: 'Mumbai' },
  { value: 'sin', label: 'Singapore', disabled: true },
  { value: 'fra', label: 'Frankfurt' },
]
const input = () => screen.getByRole('combobox', { name: 'Region' }) as HTMLInputElement
const names = () => screen.queryAllByRole('option').map((option) => option.textContent)
const gone = () => waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())

function setup(children: React.ReactNode) {
  const submit = vi.fn()
  render(
    <Wirework>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit([...new FormData(event.currentTarget)])
        }}
      >
        {children}
        <button type="submit">send</button>
        <button type="reset">reset</button>
      </form>
    </Wirework>,
  )
  return {
    send: async () => {
      await userEvent.click(screen.getByRole('button', { name: 'send' }))
      return submit.mock.lastCall?.[0]
    },
    reset: () => userEvent.click(screen.getByRole('button', { name: 'reset' })),
  }
}

function Async({ onQuery }: { onQuery: (query: string) => void }) {
  const [found, setFound] = useState<ComboboxOption[]>([])
  const [loading, setLoading] = useState(false)
  return (
    <Wirework>
      <Combobox
        label="Region"
        multiple
        options={found}
        loading={loading}
        onQueryChange={(query) => {
          onQuery(query)
          // "bom" finds Mumbai by its code, which a filter on the label would drop.
          setFound(options.filter((option) => query !== '' && option.value.startsWith(query)))
          setLoading(query === 'x')
        }}
      />
    </Wirework>
  )
}

function Owner() {
  const [value, setValue] = useState<string | null>('bom')
  return <Combobox label="Region" options={options} value={value} onValueChange={setValue} />
}

describe('Combobox', () => {
  it('filters as you type, chooses with Enter, submits and resets', async () => {
    const onValueChange = vi.fn()
    const { send, reset } = setup(
      <Combobox label="Region" name="region" options={options} onValueChange={onValueChange} />,
    )
    await userEvent.type(input(), 'fra')
    expect(names()).toEqual(['Frankfurt'])
    expect(screen.getByRole('listbox').closest('[data-ww-portal]')).not.toBeNull()
    await userEvent.keyboard('{Enter}')
    await gone()
    expect(onValueChange).toHaveBeenCalledWith('fra')
    expect(input().value).toBe('Frankfurt')
    expect(await send()).toEqual([['region', 'fra']])
    await reset()
    expect(input().value).toBe('')
  })

  it('says when nothing matches, and will not choose a disabled option', async () => {
    const onValueChange = vi.fn()
    setup(<Combobox label="Region" options={options} onValueChange={onValueChange} />)
    await userEvent.type(input(), 'zz')
    expect(screen.getByText('No matches')).toBeTruthy()
    await userEvent.clear(input())
    await userEvent.type(input(), 'sing')
    await userEvent.click(screen.getByRole('option'))
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('keeps several as chips that can be removed', async () => {
    const onValueChange = vi.fn()
    const { send } = setup(
      <Combobox
        label="Region"
        name="region"
        multiple
        options={options}
        onValueChange={onValueChange}
      />,
    )
    await userEvent.type(input(), 'mum{Enter}')
    await userEvent.type(input(), 'fra{Enter}')
    await gone()
    expect(await send()).toEqual([
      ['region', 'bom'],
      ['region', 'fra'],
    ])
    await userEvent.click(screen.getByRole('button', { name: 'Remove Mumbai' }))
    expect(onValueChange).toHaveBeenLastCalledWith(['fra'])
    await userEvent.click(input())
    await userEvent.keyboard('{Backspace}')
    expect(onValueChange).toHaveBeenLastCalledWith([])
  })

  it('adds what was typed when allowed, once', async () => {
    const onValueChange = vi.fn()
    setup(
      <Combobox label="Region" multiple allowNew options={options} onValueChange={onValueChange} />,
    )
    await userEvent.type(input(), 'mumbai')
    expect(names()).toEqual(['Mumbai'])
    await userEvent.clear(input())
    await userEvent.type(input(), 'Delhi ')
    expect(names()).toEqual(['Add “Delhi”'])
    await userEvent.keyboard('{Enter}')
    expect(onValueChange).toHaveBeenLastCalledWith(['Delhi'])
    expect(screen.getByRole('button', { name: 'Remove Delhi' })).toBeTruthy()
    await userEvent.type(input(), 'delhi')
    expect(names()).toEqual(['Delhi✓'])
  })

  it('shows async results, loading, and keeps chosen names across searches', async () => {
    const onQueryChange = vi.fn()
    render(<Async onQuery={onQueryChange} />)
    await userEvent.type(input(), 'bom')
    expect(onQueryChange).toHaveBeenLastCalledWith('bom')
    expect(names()).toEqual(['Mumbai'])
    await userEvent.keyboard('{Enter}')
    await userEvent.clear(input())
    await userEvent.type(input(), 'f')
    expect(names()).toEqual(['Frankfurt'])
    // The chips are hidden from role queries while the list is open.
    expect(screen.getByLabelText('Remove Mumbai')).toBeTruthy()
    await userEvent.clear(input())
    await userEvent.type(input(), 'x')
    expect(screen.getByText('Loading')).toBeTruthy()
    expect(screen.queryByText('No matches')).toBeNull()
  })

  it('empties its text when the owner agrees to clear it', async () => {
    render(<Owner />)
    expect(input().value).toBe('Mumbai')
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(input().value).toBe('')
  })

  it('works controlled, shows its error, and cannot open while disabled', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <Combobox label="Region" options={options} value="bom" onValueChange={change} />,
    )
    expect(input().value).toBe('Mumbai')
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(change).toHaveBeenCalledWith(null)
    expect(input().value).toBe('Mumbai')
    rerender(<Combobox label="Region" options={options} value="fra" error="Region is full." />)
    expect(input().value).toBe('Frankfurt')
    expect(input().getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Region is full.')).toBeTruthy()
    rerender(<Combobox label="Region" options={options} disabled />)
    await userEvent.click(input())
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})
