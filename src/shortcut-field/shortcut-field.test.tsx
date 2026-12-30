import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dialog } from '../dialog'
import { Form } from '../form'
import { Dotzy } from '../look/provider'
import { descriptionOf } from '../test/description'
import { matchesShortcut, ShortcutField, type ShortcutFieldProps } from '.'

const View = (props: Partial<ShortcutFieldProps>) => (
  <Dotzy>
    <ShortcutField label="Search" {...props} />
  </Dotzy>
)
function Settings() {
  const [open, setOpen] = useState(true)
  return (
    <Dotzy>
      <Dialog title="Settings" open={open} onOpenChange={setOpen}>
        <ShortcutField label="Search" />
      </Dialog>
    </Dotzy>
  )
}
const field = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Search/ })
const on = (device: 'Macintosh' | 'Windows') =>
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(device)
const press = (key: string, keyCode = 0, more: KeyboardEventInit = {}) =>
  fireEvent.keyDown(field(), { key, keyCode, ...more })
const sent = () => new FormData(document.querySelector('form') as HTMLFormElement).get('keys')
afterEach(() => {
  vi.restoreAllMocks()
})

it('takes the keys that are pressed after it, and says so', async () => {
  on('Windows')
  const onValueChange = vi.fn()
  render(<View onValueChange={onValueChange} description="Opens the search." />)
  expect(field().textContent).toBe('Choose keys')
  expect(descriptionOf(field())).toBe('Opens the search.')
  await userEvent.click(field())
  expect(field().textContent).toBe('Press the keys')
  expect(screen.getByRole('status').textContent).toMatch(/Escape goes back, Backspace clears/)
  press('Control', 17, { ctrlKey: true })
  press('Shift', 16, { ctrlKey: true, shiftKey: true })
  expect(onValueChange).not.toHaveBeenCalled()
  expect(field().textContent).toMatch(/^Control Shift/)
  press('K', 75, { ctrlKey: true, shiftKey: true })
  expect(onValueChange.mock.calls).toEqual([['Mod+Shift+K']])
  expect(screen.getByRole('status').textContent).toMatch(/^Control Shift K/)
  // It listens no longer.
  press('j', 74, { ctrlKey: true })
  expect(onValueChange).toHaveBeenCalledTimes(1)
})

it.each([
  ['Escape', null, 'Mod+K'],
  ['Tab', null, 'Mod+K'],
  ['Backspace', [null], ''],
])('ends with %s', async (key, called, left) => {
  const onValueChange = vi.fn()
  render(
    <form>
      <View name="keys" defaultValue="Mod+K" onValueChange={onValueChange} />
      <button type="button">After</button>
    </form>,
  )
  await userEvent.click(field())
  await userEvent.keyboard(`{${key}}`)
  expect(field().textContent).not.toBe('Press the keys')
  expect(onValueChange.mock.calls).toEqual(called ? [called] : [])
  expect(sent()).toBe(left)
  const goesOn = key === 'Tab' ? screen.getByRole('button', { name: 'After' }) : field()
  expect(document.activeElement).toBe(goesOn)
})

it('stops when the focus goes elsewhere, when it is pressed again and when it is disabled', async () => {
  const { rerender } = render(<View />)
  await userEvent.click(field())
  act(() => field().blur())
  expect(field().textContent).toBe('Choose keys')
  await userEvent.dblClick(field())
  expect(field().textContent).toBe('Choose keys')
  await userEvent.click(field())
  rerender(<View disabled />)
  rerender(<View />)
  expect(field().textContent).toBe('Choose keys')
})

it('starts with Enter, and does not take that Enter for the shortcut', async () => {
  const onValueChange = vi.fn()
  render(<View onValueChange={onValueChange} />)
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  press('Enter', 13, { repeat: true })
  expect(field().textContent).toBe('Press the keys')
  await userEvent.keyboard(' ')
  expect(onValueChange.mock.calls).toEqual([['Space']])
  expect(field().textContent).not.toBe('Press the keys')
})

it('does not take what is used elsewhere, and says by what', async () => {
  on('Windows')
  const onValueChange = vi.fn()
  render(<View taken={{ 'Ctrl+Shift+K': 'New note' }} onValueChange={onValueChange} />)
  await userEvent.click(field())
  press('K', 75, { ctrlKey: true, shiftKey: true })
  expect(screen.getByText('Used by New note.')).toBeTruthy()
  expect(onValueChange).not.toHaveBeenCalled()
  press('k', 75, { ctrlKey: true })
  expect(onValueChange.mock.calls).toEqual([['Mod+K']])
  expect(screen.queryByText('Used by New note.')).toBeNull()
})

it('says so when its own keys are used elsewhere, and stops the form', async () => {
  const onSubmit = vi.fn()
  render(
    <Form onSubmit={onSubmit}>
      <View name="keys" value="Mod+K" taken={{ 'mod+k': 'New note' }} />
    </Form>,
  )
  expect(descriptionOf(field())).toBe('Used by New note.')
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
  expect(await screen.findByText('1 thing to put right')).toBeTruthy()
  expect(onSubmit).not.toHaveBeenCalled()
})

it('keeps its keys from the rest of the page while it listens', async () => {
  const onKeyDown = vi.fn()
  document.addEventListener('keydown', onKeyDown)
  render(<Settings />)
  await userEvent.click(field())
  onKeyDown.mockClear()
  await userEvent.keyboard('{Escape}')
  expect(onKeyDown).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  document.removeEventListener('keydown', onKeyDown)
})

it('is required, cleared by a button, and goes back on reset', async () => {
  const onInput = vi.fn()
  render(
    <Form onInput={onInput}>
      <View name="keys" defaultValue="Mod+K" clearable required />
      <button type="reset">Reset</button>
    </Form>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Clear Search' }))
  expect(onInput).toHaveBeenCalled()
  expect(document.activeElement).toBe(field())
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
  await userEvent.click(await screen.findByRole('link', { name: /Search/ }))
  await waitFor(() => expect(document.activeElement).toBe(field()))
  await userEvent.click(screen.getByRole('button', { name: 'Reset' }))
  expect(sent()).toBe('Mod+K')
})

describe('keyboards', () => {
  const [cmd, ctrl, alt, shift] = [
    { metaKey: true },
    { ctrlKey: true },
    { altKey: true },
    { shiftKey: true },
  ]
  it.each([
    ['Macintosh', 'k', 75, cmd, 'Mod+K'],
    ['Macintosh', 'k', 75, ctrl, 'Ctrl+K'],
    ['Windows', 'k', 75, cmd, 'Meta+K'],
    ['Macintosh', '˚', 75, alt, 'Alt+K'],
    ['Macintosh', 'Dead', 69, alt, 'Alt+E'],
    ['Macintosh', '\u00a0', 32, alt, 'Alt+Space'],
    // Cyrillic, and the row of digits in French.
    ['Windows', 'л', 75, ctrl, 'Mod+K'],
    ['Windows', '&', 49, ctrl, 'Mod+1'],
    ['Windows', '!', 49, { ...ctrl, ...shift }, 'Mod+Shift+1'],
    ['Windows', 'ö', 192, ctrl, 'Mod+Ö'],
    // Where the question mark is differs, and so does whether it needs Shift.
    ['Windows', '?', 191, shift, '?'],
    ['Windows', '+', 187, ctrl, 'Mod++'],
    ['Windows', 'F5', 116, {}, 'F5'],
    ['Windows', 'ArrowUp', 38, alt, 'Alt+ArrowUp'],
  ] as const)('%s: %s with code %i and %o is %s', async (device, key, code, more, text) => {
    on(device)
    const onValueChange = vi.fn()
    render(<View onValueChange={onValueChange} />)
    await userEvent.click(field())
    press(key, code, more)
    expect(onValueChange.mock.calls).toEqual([[text]])
    const event = new KeyboardEvent('keydown', { key, keyCode: code, ...more })
    expect(matchesShortcut(event, text)).toBe(true)
    expect(matchesShortcut(event, text.toLowerCase())).toBe(true)
    expect(matchesShortcut(event, `Alt+Shift+${text}`)).toBe(false)
  })

  it.each([
    ['Macintosh', 'Dead', 220, {}],
    ['Macintosh', '÷', 191, alt],
    ['Windows', 'Process', 229, {}],
    ['Windows', 'Enter', 13, { isComposing: true }],
    ['Windows', 'Unidentified', 0, {}],
    ['Windows', 'AudioVolumeUp', 175, {}],
  ] as const)('%s: takes nothing for %s with code %i', async (device, key, code, more) => {
    on(device)
    const onValueChange = vi.fn()
    render(<View onValueChange={onValueChange} />)
    await userEvent.click(field())
    press(key, code, more)
    expect(onValueChange).not.toHaveBeenCalled()
    expect(screen.getByText('This key cannot be used.')).toBeTruthy()
  })

  it('takes a sign of the third row for writing, not for Ctrl and Alt', () => {
    on('Windows')
    const event = new KeyboardEvent('keydown', { key: '@', keyCode: 81, ...ctrl, ...alt })
    const third = vi.spyOn(event, 'getModifierState').mockReturnValue(false)
    expect(matchesShortcut(event, 'Mod+Alt+Q')).toBe(true)
    third.mockReturnValue(true)
    expect(matchesShortcut(event, 'Mod+Alt+Q')).toBe(false)
  })

  it('matches nothing without a shortcut', () => {
    const event = new KeyboardEvent('keydown', { key: 'k', keyCode: 75 })
    for (const none of [null, undefined, '', 'Mod', 'Mod+']) {
      expect(matchesShortcut(event, none)).toBe(false)
    }
  })
})

it('never takes a name that it does not know for the bare key', () => {
  on('Macintosh')
  const bare = new KeyboardEvent('keydown', { key: 'k', keyCode: 75 })
  for (const shortcut of ['Cmd+K', 'Control+K', 'Option+K', '+K'])
    expect(matchesShortcut(bare, shortcut)).toBe(false)
  expect(matchesShortcut(bare, 'K')).toBe(true)
  render(<View taken={{ 'Cmd+K': 'Find' }} defaultValue="K" />)
  expect(descriptionOf(field())).not.toContain('Used by')
})

it('finds a sign also where Shift is needed to write it', () => {
  on('Windows')
  const plus = { key: '+', keyCode: 187, ctrlKey: true }
  const event = (more: KeyboardEventInit = {}) => new KeyboardEvent('keydown', { ...plus, ...more })
  expect(matchesShortcut(event({ shiftKey: true }), 'Mod++')).toBe(true)
  expect(matchesShortcut(event(), 'Mod++')).toBe(true)
  expect(matchesShortcut(event(), 'Mod+Shift++')).toBe(false)
  const letter = { key: 'K', keyCode: 75, ctrlKey: true, shiftKey: true }
  expect(matchesShortcut(new KeyboardEvent('keydown', letter), 'Mod+K')).toBe(false)
  render(<View taken={{ 'Mod++': 'Zoom' }} defaultValue="Mod+Shift++" />)
  expect(descriptionOf(field())).toContain('Used by Zoom')
})
