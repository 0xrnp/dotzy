import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { descriptionOf } from '../test/description'
import { type KeyValue, KeyValueField, type KeyValueFieldProps } from '.'

const A = { name: 'A', value: '1' }
const B = { name: 'B', value: '2' }
const C = { name: 'C', value: '3' }

const names = () => screen.getAllByRole<HTMLInputElement>('textbox', { name: /^Name, row/ })
const nameAt = (row: number) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `Name, row ${row}` })
const valueIn = (name: string) =>
  screen.getByLabelText<HTMLInputElement | HTMLTextAreaElement>(`Value of ${name}`)
const button = (name: string) => screen.getByRole('button', { name })
const paste = (element: Element, text: string) =>
  fireEvent.paste(element, { clipboardData: { getData: () => text } })
const isWrong = (element: Element) => element.getAttribute('aria-invalid') === 'true'

function Kept({ start, ...props }: Partial<KeyValueFieldProps> & { start: KeyValue[] }) {
  const [value, setValue] = useState(start)
  return (
    <KeyValueField
      label="Settings"
      {...props}
      value={value}
      onValueChange={(next) => {
        props.onValueChange?.(next)
        setValue(next)
      }}
    />
  )
}

describe('KeyValueField', () => {
  it('has an empty row to type into, which is not a part of the value', async () => {
    const change = vi.fn()
    render(<KeyValueField label="Settings" onValueChange={change} />)
    expect(screen.getByRole('group', { name: 'Settings' })).toBeTruthy()
    await userEvent.type(nameAt(1), 'HOST')
    expect(names()).toHaveLength(2)
    expect(change).toHaveBeenLastCalledWith([{ name: 'HOST', value: '' }])
    await userEvent.keyboard('{Enter}boats{Enter}PORT')
    expect(change).toHaveBeenLastCalledWith([
      { name: 'HOST', value: 'boats' },
      { name: 'PORT', value: '' },
    ])
    expect(document.activeElement).toBe(nameAt(2))
  })

  it.each([false, true])(
    'lets a row be emptied and typed again (kept by the page: %s)',
    async (kept) => {
      const change = vi.fn()
      render(
        kept ? (
          <Kept start={[{ name: 'A', value: '' }, B]} onValueChange={change} />
        ) : (
          <KeyValueField
            label="Settings"
            defaultValue={[{ name: 'A', value: '' }, B]}
            onValueChange={change}
          />
        ),
      )
      const first = nameAt(1)
      await userEvent.clear(first)
      expect(change).toHaveBeenLastCalledWith([B])
      await userEvent.keyboard('Z')
      expect(document.activeElement).toBe(first)
      expect(change).toHaveBeenLastCalledWith([{ name: 'Z', value: '' }, B])
    },
  )

  it('removes a row, says so, and puts the focus on what takes its place', async () => {
    render(<Kept start={[A, B, C]} />)
    await userEvent.click(button('Remove B'))
    expect(screen.getByRole('status').textContent).toBe('B removed, 2 left')
    expect(document.activeElement).toBe(button('Remove C'))
    await userEvent.keyboard('{Enter}')
    expect(document.activeElement).toBe(button('Remove A'))
    await userEvent.keyboard('{Enter}')
    expect(names()).toHaveLength(1)
    expect(document.activeElement).toBe(nameAt(1))
  })

  it('makes rows of a pasted list, and says which lines it did not take', async () => {
    const change = vi.fn()
    render(<Kept start={[A]} onValueChange={change} />)
    nameAt(2).focus()
    paste(nameAt(2), 'B=2\nwhat is this\nexport C="3" # last')
    expect(change).toHaveBeenLastCalledWith([A, B, C])
    expect(screen.getByRole('status').textContent).toBe(
      'Rows added: 2. Lines that were not understood: 2',
    )
    expect(document.activeElement).toBe(nameAt(4))
    // Into the middle, after the row where it was pasted.
    paste(nameAt(1), 'D: 4')
    expect(names().map((one) => one.value)).toEqual(['A', 'D', 'B', 'C', ''])
    // A plain name is pasted by the browser.
    expect(paste(nameAt(5), 'REGION')).toBe(true)
  })

  it('points out a name that is there twice, once it is typed', async () => {
    render(<KeyValueField label="Settings" defaultValue={[A, B]} />)
    await userEvent.type(nameAt(3), 'A')
    expect(isWrong(nameAt(3))).toBe(false)
    await userEvent.tab()
    expect(isWrong(nameAt(3))).toBe(true)
    expect(isWrong(nameAt(1))).toBe(false)
    expect(descriptionOf(nameAt(3))).toBe('The same name as in row 1.')
    expect(screen.getByRole('status').textContent).toBe('The same name as in row 1.')
    await userEvent.type(nameAt(3), 'B')
    expect(isWrong(nameAt(3))).toBe(false)
  })

  it('takes names as the page asks', () => {
    const rows = [A, { name: 'a', value: '' }]
    const { rerender } = render(<KeyValueField label="Settings" value={rows} />)
    expect(isWrong(nameAt(2))).toBe(false)
    rerender(<KeyValueField label="Settings" value={rows} ignoreCase />)
    expect(isWrong(nameAt(2))).toBe(true)
    rerender(<KeyValueField label="Settings" value={rows} ignoreCase repeats />)
    expect(isWrong(nameAt(2))).toBe(false)
    const check = ({ value }: KeyValue) => (value ? undefined : 'Needs a value.')
    rerender(<KeyValueField label="Settings" value={rows} check={check} />)
    expect(descriptionOf(valueIn('a'))).toBe('Needs a value.')
  })

  it('hides secrets, shows one at a time, and none that the page puts in its place', async () => {
    const { rerender } = render(<KeyValueField label="Settings" secret value={[A, B]} />)
    const types = () => [valueIn('A'), valueIn('B')].map((one) => one.type)
    expect(types()).toEqual(['password', 'password'])
    await userEvent.click(button('Show the value of A'))
    expect(types()).toEqual(['text', 'password'])
    expect(button('Show the value of A').getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(button('Show the value of B'))
    expect(types()).toEqual(['password', 'text'])
    rerender(<KeyValueField label="Settings" secret value={[A, { name: 'B', value: 'new' }]} />)
    expect(types()).toEqual(['password', 'password'])
  })

  it('stays shown while it is typed, and is hidden when it is sent', async () => {
    render(
      <form onSubmit={(event) => event.preventDefault()}>
        <KeyValueField label="Settings" secret={(name) => name === 'A'} defaultValue={[A, B]} />
        <button type="submit">send</button>
      </form>,
    )
    expect(valueIn('B').type).toBe('text')
    await userEvent.click(button('Show the value of A'))
    await userEvent.type(valueIn('A'), '23')
    expect([valueIn('A').type, valueIn('A').value]).toEqual(['text', '123'])
    await userEvent.click(button('send'))
    expect(valueIn('A').type).toBe('password')
  })

  it('does not show a secret because its name is being changed', async () => {
    const isSecret = (name: string) => name.endsWith('KEY')
    render(<Kept secret={isSecret} start={[{ name: 'MAP_KEY', value: 'abc' }]} />)
    await userEvent.type(nameAt(1), '{Backspace}{Backspace}')
    expect(nameAt(1).value).toBe('MAP_K')
    expect(valueIn('MAP_K').type).toBe('password')
    await userEvent.click(button('Show the value of MAP_K'))
    expect(valueIn('MAP_K').type).toBe('text')
    // Nothing is left to hide.
    await userEvent.clear(valueIn('MAP_K'))
    await userEvent.type(valueIn('MAP_K'), 'x')
    expect(screen.queryByRole('button', { name: /^Show the value/ })).toBeNull()
  })

  it('keeps the lines of a value, and does not let them be changed unseen', async () => {
    const change = vi.fn()
    render(<Kept secret start={[{ name: 'KEY', value: '' }]} onValueChange={change} />)
    paste(valueIn('KEY'), 'one\r\ntwo\n')
    expect(change).toHaveBeenLastCalledWith([{ name: 'KEY', value: 'one\ntwo' }])
    expect(valueIn('KEY').readOnly).toBe(true)
    expect(descriptionOf(valueIn('KEY'))).toBe('Several lines. Show it to change it.')
    await userEvent.click(button('Show the value of KEY'))
    expect(valueIn('KEY').value).toBe('one\ntwo')
    await userEvent.type(valueIn('KEY'), '{Backspace}{Backspace}{Backspace}{Backspace}!')
    // One line now, and still the same box, or the cursor would be lost.
    expect(change).toHaveBeenLastCalledWith([{ name: 'KEY', value: 'one!' }])
    expect(document.activeElement).toBe(valueIn('KEY'))
  })

  it('goes to a form as JSON, stops it while a name is wrong, and resets', async () => {
    const send = vi.fn()
    render(
      <Form onSubmit={(values) => void send(values.get('settings'))}>
        <KeyValueField label="Settings" name="settings" defaultValue={[A]} required />
        <button type="reset">reset</button>
      </Form>,
    )
    await userEvent.type(nameAt(2), 'A{Enter}2')
    await userEvent.click(button('Send'))
    const summary = await screen.findByText(/1 thing to put right/)
    expect(summary).toBeTruthy()
    expect(send).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('link', { name: /Settings/ }))
    expect(document.activeElement).toBe(nameAt(2))
    await userEvent.type(nameAt(2), '{Backspace}B')
    await userEvent.click(button('Not sent, try again'))
    await waitFor(() => expect(send).toHaveBeenCalledWith(JSON.stringify([A, B])))
    await userEvent.click(button('reset'))
    expect(names().map((one) => one.value)).toEqual(['A', ''])
  })

  it('asks for a row when it is required', async () => {
    const send = vi.fn()
    render(
      <Form onSubmit={send}>
        <KeyValueField label="Settings" name="settings" required />
      </Form>,
    )
    await userEvent.click(button('Send'))
    await screen.findByText(/1 thing to put right/)
    expect(send).not.toHaveBeenCalled()
  })

  it('cannot be changed while it is only to be read or disabled', async () => {
    const { rerender } = render(<KeyValueField label="Settings" readOnly value={[A]} secret />)
    expect(names()).toHaveLength(1)
    expect(nameAt(1).readOnly).toBe(true)
    expect(screen.queryByRole('button', { name: 'Remove A' })).toBeNull()
    await userEvent.click(button('Show the value of A'))
    expect(valueIn('A').type).toBe('text')
    rerender(<KeyValueField label="Settings" disabled value={[]} />)
    expect(within(screen.getByRole('group')).getByText('Nothing here.')).toBeTruthy()
  })

  it('shows what the page says, and takes rows with holes in them', async () => {
    const change = vi.fn()
    const holes = [{ name: 'A' }, { value: '2' }, {}] as unknown as KeyValue[]
    render(<KeyValueField label="Settings" value={holes} onValueChange={change} />)
    expect(names().map((one) => one.value)).toEqual(['A', '', ''])
    expect(isWrong(nameAt(2))).toBe(true)
    await userEvent.type(nameAt(1), 'B')
    expect(change).toHaveBeenLastCalledWith([
      { name: 'AB', value: '' },
      { name: '', value: '2' },
    ])
    // The page did not take it.
    expect(nameAt(1).value).toBe('A')
  })
})
