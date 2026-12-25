import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToolCall } from '.'
import { start, written } from './written'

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
    await userEvent.dblClick(approve)
    await userEvent.click(screen.getByRole('button', { name: 'Refuse' }))
    expect(onDecision.mock.calls).toEqual([['approve']])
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
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(onDecisionError).toHaveBeenCalledTimes(1))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onDecision).toHaveBeenCalledTimes(2)
    await userEvent.click(screen.getByRole('button', { name: 'Refuse' }))
    expect(onDecision).toHaveBeenLastCalledWith('refuse')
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
    expect(written('{"id":12345678901234567890}').text).toBe('{"id":12345678901234567890}')
    expect(written('{"a":')).toEqual({ text: '{"a":', json: false })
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
