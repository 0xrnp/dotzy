import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PromptInput } from '../prompt-input'
import {
  MentionField,
  type MentionFieldProps,
  type MentionOption,
  type MentionSource,
  type MentionValue,
  useMentions,
} from '.'

const people: MentionSource = {
  trigger: '@',
  label: 'People',
  options: [
    { id: 'u1', label: 'Ines Halloran' },
    { id: 'u2', label: 'Tomas Reyk', disabled: true },
    { id: 'u3', label: 'Asha Verma', keywords: ['counts'] },
  ],
}

function Note({ onValueChange, ...props }: Partial<MentionFieldProps>) {
  const [value, setValue] = useState<MentionValue>()
  return (
    <MentionField
      label="Note"
      sources={[people]}
      value={value}
      onValueChange={(next) => {
        setValue(next)
        onValueChange?.(next)
      }}
      {...props}
    />
  )
}
function Chat({
  sources,
  onSubmit,
}: {
  sources: MentionSource[]
  onSubmit: (value: MentionValue) => void
}) {
  const { props, list, value } = useMentions({ sources })
  return (
    <>
      <PromptInput {...props} label="Ask" onSubmit={() => onSubmit(value)} />
      {list}
    </>
  )
}
/** Writes as a browser does. The test browser cannot, and then the field has a way of its own. */
function browserWrites() {
  const write = (_: string, __: boolean, text: string) => {
    const area = field()
    area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end')
    // React compares with what it was told last.
    const tracker: unknown = Reflect.get(area, '_valueTracker')
    if (tracker instanceof Object && 'setValue' in tracker && tracker.setValue instanceof Function)
      tracker.setValue('\u0000')
    fireEvent.input(area)
    return true
  }
  Object.assign(document, { execCommand: write })
}
afterEach(() => {
  Reflect.deleteProperty(document, 'execCommand')
})
const field = () => screen.getByRole<HTMLTextAreaElement>('textbox')
const lit = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '')

describe('MentionField', () => {
  it('writes the one that is picked, and says where it stands', async () => {
    const onValueChange = vi.fn()
    render(<Note onValueChange={onValueChange} />)
    await userEvent.type(field(), 'ask @')
    expect(screen.getByRole('listbox', { name: 'People' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('3 matches')
    expect(lit()?.textContent).toBe('Ines Halloran')
    // The one that cannot be chosen is passed over.
    await userEvent.keyboard('{ArrowDown}')
    expect(lit()?.textContent).toBe('Asha Verma')
    await userEvent.keyboard('{Enter}')
    expect(field().value).toBe('ask @Asha Verma ')
    expect(onValueChange).toHaveBeenLastCalledWith({
      text: 'ask @Asha Verma ',
      mentions: [{ trigger: '@', id: 'u3', label: 'Asha Verma', start: 4, end: 15 }],
    })
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    expect(document.activeElement).toBe(field())
  })

  it('finds by a part of the name and by other words, and can be pressed', async () => {
    render(<Note />)
    await userEvent.type(field(), '@COUNTS')
    await userEvent.click(screen.getByRole('option', { name: 'Asha Verma' }))
    expect(field().value).toBe('@Asha Verma ')
  })

  it('deletes a mention as a whole', async () => {
    browserWrites()
    const onValueChange = vi.fn()
    render(<Note onValueChange={onValueChange} />)
    await userEvent.type(field(), 'ask @in{Enter}{Backspace}{Backspace}')
    expect(onValueChange).toHaveBeenLastCalledWith({ text: 'ask ', mentions: [] })
  })

  it('replaces the chosen letters of a mention by new ones', async () => {
    const mentions = [{ trigger: '@', id: 'u9', label: 'Ines', start: 0, end: 5 }]
    render(<MentionField label="Note" sources={[]} defaultValue={{ text: '@Ines', mentions }} />)
    await userEvent.type(field(), 'Ida', { initialSelectionStart: 1, initialSelectionEnd: 5 })
    expect(field().value).toBe('@Ida')
  })

  it('brings back the same one of two people with undo', async () => {
    browserWrites()
    const two = { ...people, options: ['u1', 'u2'].map((id) => ({ id, label: 'Ines' })) }
    const onValueChange = vi.fn()
    render(<Note sources={[two]} onValueChange={onValueChange} />)
    await userEvent.type(field(), '@in{Enter}@in{ArrowDown}{Enter}')
    const before = onValueChange.mock.lastCall?.[0]
    expect(before.mentions.map(({ id }: { id: string }) => id)).toEqual(['u1', 'u2'])
    await userEvent.keyboard('{Backspace}{Backspace}')
    expect(field().value).toBe('@Ines ')
    fireEvent(field(), new InputEvent('beforeinput', { inputType: 'historyUndo' }))
    fireEvent.change(field(), { target: { value: before.text } })
    expect(onValueChange).toHaveBeenLastCalledWith(before)
  })

  it.each(['readOnly', 'disabled'])('has no list while it is %s', async (how) => {
    const { rerender } = render(<Note />)
    await userEvent.type(field(), 'ask @in')
    expect(screen.getByRole('listbox')).toBeTruthy()
    rerender(<Note {...{ [how]: true }} />)
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect(field().value).toBe('ask @in')
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
  })

  it('closes with Escape until another sign, and keeps the key from what is around', async () => {
    const outside = vi.fn()
    document.addEventListener('keydown', outside)
    render(<Note />)
    await userEvent.type(field(), '@i')
    outside.mockClear()
    await userEvent.keyboard('{Escape}')
    expect(outside).not.toHaveBeenCalled()
    await userEvent.keyboard('n')
    expect(field().getAttribute('aria-activedescendant')).toBeNull()
    await userEvent.keyboard(' or @i')
    expect(lit()?.textContent).toBe('Ines Halloran')
    document.removeEventListener('keydown', outside)
  })

  it('leaves the keys to an input method', async () => {
    render(<Note />)
    await userEvent.type(field(), '@i')
    fireEvent.keyDown(field(), { key: 'Enter', keyCode: 229 })
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true })
    expect(field().value).toBe('@i')
  })

  it('shows only the answer to the last question', async () => {
    const answers = new Map<string, (found: MentionOption[]) => void>()
    const signals: AbortSignal[] = []
    const options = (query: string, signal: AbortSignal) => {
      signals.push(signal)
      return new Promise<MentionOption[]>((resolve) => answers.set(query, resolve))
    }
    render(<Note sources={[{ ...people, options }]} />)
    await userEvent.type(field(), '@i')
    expect(screen.getByRole('status').textContent).toBe('Searching')
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, false])
    await act(async () => answers.get('i')?.([{ id: 'b', label: 'Iris' }]))
    await act(async () => answers.get('')?.([{ id: 'a', label: 'Everybody' }]))
    expect(screen.getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Iris'])
  })

  it('picks nothing from the last answer while the next one is on its way', async () => {
    const found = new Map<string, (options: MentionOption[]) => void>()
    const options = (query: string) =>
      new Promise<MentionOption[]>((resolve) => found.set(query, resolve))
    render(<Note sources={[{ ...people, options }]} />)
    await userEvent.type(field(), '@a')
    await act(async () => found.get('a')?.([{ id: 'a', label: 'Asha' }]))
    await userEvent.keyboard('b{Enter}')
    expect(field().value).toBe('@ab')
    await act(async () => found.get('ab')?.([{ id: 'b', label: 'Abel' }]))
    await userEvent.keyboard('{Enter}')
    expect(field().value).toBe('@Abel ')
  })

  it('says that a search failed, and tries again with the next letter', async () => {
    const options = vi.fn().mockRejectedValueOnce(new Error('no')).mockReturnValue([])
    render(<Note sources={[{ ...people, options }]} />)
    await userEvent.type(field(), '@')
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Could not'))
    await userEvent.keyboard('x')
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('No matches'))
  })

  it('keeps its value by itself and gives it back on reset', async () => {
    render(
      <form aria-label="letter">
        <MentionField
          name="note"
          label="Note"
          sources={[people]}
          defaultValue={{ text: 'Hello ', mentions: [] }}
        />
      </form>,
    )
    await userEvent.type(field(), '@in{Enter}')
    const form = screen.getByRole<HTMLFormElement>('form')
    expect(new FormData(form).get('note')).toBe('Hello @Ines Halloran ')
    act(() => form.reset())
    expect(field().value).toBe('Hello ')
    expect(document.querySelector('.dz-mention-mark')).toBeNull()
  })

  it('has its name, its description and its error like every field', () => {
    render(<Note description="Say it" error="Too short" required aria-describedby="more" />)
    expect(screen.getByRole('textbox', { name: 'Note' }).getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Too short')).toBeTruthy()
  })
})

describe('useMentions in a PromptInput', () => {
  it('runs a command, sends the text with its mentions, and Enter picks before it sends', async () => {
    browserWrites()
    const [onPick, onSubmit] = [vi.fn(), vi.fn()]
    const commands: MentionSource = {
      trigger: '/',
      label: 'Commands',
      options: [{ id: 'short', label: 'short' }],
      onPick,
    }
    render(<Chat sources={[people, commands]} onSubmit={onSubmit} />)
    await userEvent.type(field(), '/sh{Enter}')
    expect(onPick.mock.calls[0]?.[0].id).toBe('short')
    expect(field().value).toBe('')
    await userEvent.type(field(), '@in{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
    await userEvent.keyboard('{Enter}')
    expect(onSubmit.mock.calls[0]?.[0].mentions[0].id).toBe('u1')
    await waitFor(() => expect(field().value).toBe(''))
    expect(document.querySelector('.dz-mention-mark')).toBeNull()
  })
})
