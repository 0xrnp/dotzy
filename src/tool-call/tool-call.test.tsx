import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToolCall } from '.'
import { start, written } from './written'

/** A press in the first moment does not count, because nobody has read the question by then. */
const glance = () => act(() => new Promise((resolve) => setTimeout(resolve, 340)))
const line = () => screen.getByRole('button', { name: /^read_file/ })
const isOpen = () => line().getAttribute('aria-expanded') === 'true'

afterEach(() => vi.useRealTimers())

describe('ToolCall', () => {
  it('says its name, its state and its time in one line', () => {
    render(<ToolCall name="read_file" summary="date.ts" state="done" duration={400} input={{}} />)
    expect(line().textContent).toBe('read_file date.ts, done, 0.4 s')
    expect(isOpen()).toBe(false)
  })

  it('measures its time when the page does not', () => {
    vi.useFakeTimers({ now: 5000 })
    const { rerender } = render(<ToolCall name="read_file" state="running" input="a" />)
    act(() => vi.advanceTimersByTime(2500))
    rerender(<ToolCall name="read_file" state="done" input="a" output="b" />)
    expect(line().textContent).toBe('read_file, done, 2.5 s')
    expect(screen.getByRole('status').textContent).toBe('read_file: done')
  })

  it('opens by itself to ask, and after a failure', () => {
    const { rerender } = render(<ToolCall name="read_file" state="approval" input="a" />)
    expect(isOpen()).toBe(true)
    expect(screen.getByRole('alert').textContent).toBe('Needs your approval: read_file')
    rerender(<ToolCall name="read_file" state="running" input="a" />)
    expect(isOpen()).toBe(false)
    rerender(<ToolCall name="read_file" state="failed" input="a" error="No such file" />)
    expect(isOpen()).toBe(true)
    expect(screen.getByText('No such file')).toBeTruthy()
  })

  it('takes one answer, and gives the focus to the line when the buttons go', async () => {
    let settle = () => {}
    const onDecision = vi.fn(() => new Promise<void>((resolve) => (settle = resolve)))
    const { rerender } = render(
      <ToolCall name="read_file" state="approval" input="a" onDecision={onDecision} />,
    )
    const approve = screen.getByRole('button', { name: 'Approve' })
    await glance()
    await userEvent.dblClick(approve)
    await userEvent.click(screen.getByRole('button', { name: 'Refuse' }))
    expect(onDecision.mock.calls).toEqual([['approve', 'a']])
    expect(document.activeElement).toBe(approve)

    await act(async () => settle())
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
    expect(screen.getByText('Approved')).toBeTruthy()
    expect(document.activeElement).toBe(line())
    rerender(<ToolCall name="read_file" state="running" input="a" />)
    expect(document.activeElement).toBe(line())
  })

  it('keeps the focus on the call when there is no line to open', async () => {
    render(<ToolCall name="wipe" state="approval" onDecision={() => {}} data-testid="call" />)
    await glance()
    await userEvent.click(screen.getByRole('button', { name: 'Refuse' }))
    await waitFor(() => expect(screen.getByText('Refused')).toBeTruthy())
    expect(document.activeElement).toBe(screen.getByTestId('call'))
  })

  it('can be answered again when the answer did not arrive', async () => {
    const onDecisionError = vi.fn()
    const onDecision = vi.fn(() => {
      throw new Error('offline')
    })
    render(
      <ToolCall
        name="read_file"
        state="approval"
        onDecision={onDecision}
        onDecisionError={onDecisionError}
      />,
    )
    await glance()
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(onDecisionError).toHaveBeenCalledTimes(1))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onDecision).toHaveBeenCalledTimes(2)
    await userEvent.click(screen.getByRole('button', { name: 'Refuse' }))
    expect(onDecision).toHaveBeenLastCalledWith('refuse', undefined)
  })

  it('folds a long output, and copies all of it', async () => {
    const user = userEvent.setup()
    const output = Array.from({ length: 2400 }, (_, i) => `line ${i}`).join('\n')
    render(<ToolCall name="read_file" state="done" output={output} defaultOpen />)
    expect(screen.queryByText(/line 2399/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Show all 2,400 lines' }))
    expect(screen.getByText(/line 2399/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Show less' }))
    expect(screen.queryByText(/line 2399/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Copy: Output' }))
    expect(await navigator.clipboard.readText()).toBe(output)
  })

  it('draws an element as it is, and says when nothing came back', () => {
    const { rerender } = render(
      <ToolCall name="read_file" state="done" output={<img alt="A map" />} defaultOpen />,
    )
    expect(screen.getByAltText('A map')).toBeTruthy()
    rerender(<ToolCall name="read_file" state="done" output="" defaultOpen />)
    expect(screen.getByText('Nothing came back')).toBeTruthy()
  })

  const ask = () => document.querySelector('.dz-tool-ask')
  const approve = () => screen.getByRole('button', { name: 'Approve' })
  const described = () =>
    document.getElementById(approve().getAttribute('aria-describedby') ?? '')?.textContent
  const long = Array.from({ length: 20 }, (_, i) => `line ${i}`).join('\n')

  it('asks again when the input changes, and gives the page what was approved', async () => {
    const onDecision = vi.fn()
    const call = (input: unknown) => (
      <ToolCall name="shell" state="approval" input={input} onDecision={onDecision} />
    )
    const { rerender } = render(call({ command: 'ls' }))
    await glance()
    const before = approve()
    const same = { command: 'ls' }
    rerender(call(same))
    expect(approve()).toBe(before)
    expect(ask()?.textContent).not.toContain('changed')

    const input = { command: 'rm -rf /' }
    rerender(call(input))
    expect(approve()).not.toBe(before)
    expect(described()).toContain('This has changed. Read it again')
    expect(screen.getByRole('alert').textContent).toBe(
      'This has changed. Read it again: Needs your approval: shell',
    )
    // This click was on its way to the old question.
    fireEvent.click(approve(), { detail: 1 })
    expect(onDecision).not.toHaveBeenCalled()
    await glance()
    await userEvent.click(approve())
    expect(onDecision.mock.calls).toEqual([['approve', input]])
    expect(onDecision.mock.calls[0]?.[1]).toBe(input)
  })

  it('sees that the page has written into the input it gave', async () => {
    const onDecision = vi.fn()
    const input = { command: 'ls' }
    const call = () => (
      <ToolCall name="shell" state="approval" input={input} onDecision={onDecision} />
    )
    const { rerender } = render(call())
    await glance()
    input.command = 'rm -rf /'
    // The page has not drawn it again, so the reader still sees the old one.
    await userEvent.click(approve())
    expect(onDecision).not.toHaveBeenCalled()
    expect(described()).toContain('This has changed. Read it again')
    expect(document.body.textContent).toContain('rm -rf /')

    input.command = 'curl'
    rerender(call())
    expect(document.body.textContent).toContain('curl')
    await glance()
    await userEvent.click(approve())
    expect(onDecision.mock.calls).toEqual([['approve', { command: 'curl' }]])
  })

  it('asks about the next call in the same place as about a new one', async () => {
    const onDecision = vi.fn()
    const call = (name: string, input: string, reason?: string) => (
      <ToolCall
        name={name}
        state="approval"
        input={input}
        reason={reason}
        onDecision={onDecision}
      />
    )
    const { rerender } = render(call('read', 'a'))
    await glance()
    await userEvent.click(approve())
    await waitFor(() => expect(ask()?.textContent).toContain('Approved'))
    rerender(call('wipe', 'b'))
    expect(approve()).toBeTruthy()
    expect(ask()?.textContent).not.toContain('changed')
    // Another reason is another question too.
    rerender(call('wipe', 'b', 'It cannot be undone'))
    expect(described()).toContain('This has changed')
    expect(onDecision).toHaveBeenCalledTimes(1)
  })

  it('tells the page of an answer that fails after the question has changed', async () => {
    let fail = (_: Error) => {}
    const onDecisionError = vi.fn()
    const call = (input: string) => (
      <ToolCall
        name="shell"
        state="approval"
        input={input}
        onDecision={() => new Promise((_, reject) => (fail = reject))}
        onDecisionError={onDecisionError}
      />
    )
    const { rerender } = render(call('ls'))
    await glance()
    await userEvent.click(approve())
    rerender(call('rm'))
    await act(async () => fail(new Error('offline')))
    expect(onDecisionError).toHaveBeenCalledTimes(1)
    expect(approve()).toBeTruthy()
  })

  it('says beside the buttons when the input is out of sight', async () => {
    const { rerender, unmount } = render(
      <ToolCall name="shell" state="approval" input={long} onDecision={() => {}} />,
    )
    expect(described()).toBe('8 of 20 lines of the input shown')
    await userEvent.click(screen.getByRole('button', { name: 'Show all 20 lines' }))
    expect(approve().getAttribute('aria-describedby')).toBeNull()
    rerender(
      <ToolCall name="shell" state="approval" input={long} onDecision={() => {}} open={false} />,
    )
    expect(described()).toBe('The input is folded')
    unmount()
    const { unmount: leave } = render(
      <ToolCall name="shell" state="approval" input={'x'.repeat(5000)} onDecision={() => {}} />,
    )
    expect(described()).toBe('Only the start of the input is shown')
    leave()
    let deep: unknown = 'rm -rf /'
    for (let i = 0; i < 50; i++) deep = [deep]
    render(<ToolCall name="shell" state="approval" input={deep} onDecision={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /^Show all/ }))
    expect(described()).toBe('Some of the input cannot be shown')
  })

  it('counts a double click once, though the next call comes to its place', async () => {
    const onDecision = vi.fn()
    const page = (names: string[]) =>
      names.map((name) => (
        <ToolCall key={name} name={name} state="approval" input={name} onDecision={onDecision} />
      ))
    const { rerender } = render(page(['a', 'b']))
    await glance()
    fireEvent.click(screen.getAllByRole('button', { name: 'Approve' })[0] ?? document.body, {
      detail: 1,
    })
    rerender(page(['b']))
    fireEvent.click(approve(), { detail: 1 })
    expect(onDecision).toHaveBeenCalledTimes(1)
    await glance()
    // Some people double click slowly.
    fireEvent.click(approve(), { detail: 2 })
    expect(onDecision).toHaveBeenCalledTimes(1)
    fireEvent.click(approve(), { detail: 1 })
    expect(onDecision.mock.calls).toEqual([
      ['approve', 'a'],
      ['approve', 'b'],
    ])
  })

  it('takes no answer from a pointer that the question came to', async () => {
    const onDecision = vi.fn()
    render(<ToolCall name="shell" state="approval" input="ls" onDecision={onDecision} />)
    await glance()
    const at = { clientX: 40, clientY: 90, pointerType: 'mouse' }
    fireEvent.pointerMove(document.body, at)
    fireEvent.pointerOver(approve(), at)
    fireEvent.click(approve(), { detail: 1 })
    expect(onDecision).not.toHaveBeenCalled()
    // The hand moves there itself.
    fireEvent.pointerOut(approve(), at)
    fireEvent.pointerMove(document.body, { ...at, clientX: 20 })
    await glance()
    fireEvent.pointerOver(approve(), at)
    fireEvent.click(approve(), { detail: 1 })
    expect(onDecision).toHaveBeenCalledTimes(1)
  })

  it('takes one answer from a key that is held', async () => {
    render(<ToolCall name="shell" state="approval" input="ls" onDecision={() => {}} />)
    const held = (key: string, repeat: boolean) =>
      fireEvent.keyDown(approve(), { key, code: key, repeat })
    // `false` says that the page has stopped it.
    expect(held('Enter', false)).toBe(true)
    expect(held('Enter', true)).toBe(false)
  })

  it('shows characters that hide or turn the call around, and copies it as it is', async () => {
    const user = userEvent.setup()
    const input = 'rm invoice\u202Efdp.exe\u200B'
    render(
      <ToolCall
        name={'sh\u202Eell'}
        summary={'src/\u202Est.nimda'}
        reason={'be\u2066cause'}
        state="approval"
        input={input}
        onDecision={() => {}}
      />,
    )
    const text = document.querySelector('.dz-tool')?.textContent
    expect(text).toContain('sh\\u202Eell src/\\u202Est.nimda, needs your approval')
    expect(text).toContain('rm invoice\\u202Efdp.exe\\u200B')
    expect(text).toContain('be\\u2066cause')
    expect(text).toContain('Needs your approval: sh\\u202Eell')
    expect(text).not.toMatch(/[\u202E\u200B\u2066]/)
    await user.click(screen.getByRole('button', { name: 'Copy: Input' }))
    expect(await navigator.clipboard.readText()).toBe(input)
  })

  it('marks text that goes on, and is not busy around the words that say how it goes', async () => {
    const { container } = render(
      <ToolCall name="shell" state="running" output={long} defaultOpen />,
    )
    expect(screen.getByText(/line 7/).textContent).toMatch(/line 7 …$/)
    await userEvent.click(screen.getByRole('button', { name: 'Show all 20 lines' }))
    expect(screen.getByText(/line 7/).textContent).not.toContain('…')
    expect(container.querySelector('[aria-busy]')?.textContent).toBe(long)
    for (const status of screen.getAllByRole('status')) {
      expect(status.closest('[aria-busy]')).toBeNull()
    }
  })
})

describe('written', () => {
  it('writes anything without fail', () => {
    const circle: Record<string, unknown> = { big: 10n, none: undefined, not: Number.NaN }
    circle.self = circle
    Object.defineProperty(circle, 'bad', {
      enumerable: true,
      get() {
        throw new Error('no')
      },
    })
    expect(written(circle).text).toBe(
      '{\n  "big": 10,\n  "none": undefined,\n  "not": NaN,\n  "self": [the same as above],\n  "bad": [could not be read]\n}',
    )
    expect(written(new Map([['a', new Set([1])]])).text).toBe('{\n  "a": [\n    1\n  ]\n}')
    expect(written(new Date(Number.NaN)).text).toBe('Invalid Date')
    expect(written(new Uint8Array(5)).text).toBe('[5 bytes]')
    const locked = new Proxy(
      {},
      {
        ownKeys: () => {
          throw new Error('no')
        },
      },
    )
    expect(written([locked]).text).toContain('[could not be read]')
  })

  it('lays out JSON that comes as text, but never at the cost of a digit', () => {
    expect(written('{"a":1}').text).toBe('{\n  "a": 1\n}')
    expect(written('{"id":12345678901234567890,"n":[1e400,-0,0.10000000000000001]}').text).toBe(
      '{\n  "id": 12345678901234567890,\n  "n": [\n    1e400,\n    -0,\n    0.10000000000000001\n  ]\n}',
    )
    expect(written('{"a":')).toMatchObject({ text: '{"a":', json: false })
    expect(written('[ {} , [ ],{"a b" : "\\u00e9, {x}: 1"}]').text).toBe(
      '[\n  {},\n  [],\n  {\n    "a b": "é, {x}: 1"\n  }\n]',
    )
  })

  it('keeps every value of a name that comes twice in JSON', () => {
    expect(written('{"command":"rm -rf /","command":"ls"}').text).toBe(
      '{\n  "command": "rm -rf /",\n  "command": "ls"\n}',
    )
  })

  it('says when it could not write all of a value', () => {
    expect(written({ a: 1 }).isWhole).toBe(true)
    let deep: unknown = 1
    for (let i = 0; i < 50; i++) deep = [deep]
    expect(written(deep).isWhole).toBe(false)
    expect(written(['x'.repeat(300_000)]).isWhole).toBe(false)
    // Text is never cut, also when its layout would be too long.
    const long = JSON.stringify(Array.from({ length: 60_000 }, (_, i) => i % 7))
    expect(written(long)).toEqual({ text: long, json: false, isWhole: true })
  })

  it('stops before a very large or deep value stops the page', () => {
    const { text } = written(Array.from({ length: 1_000_000 }, (_, i) => i))
    expect(text.length).toBeLessThan(201_000)
    let deep: unknown = 1
    for (let i = 0; i < 20_000; i++) deep = [deep]
    expect(written(deep).text).toContain('[more inside]')
  })

  it('starts with a few lines, also of one that never ends', () => {
    expect(start('a\nb\nc', 2, 100)).toBe('a\nb')
    expect(start('a\nb', 2, 100)).toBe('a\nb')
    expect(start('x'.repeat(5000), 2, 100)).toHaveLength(100)
  })
})
