import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { Dotwork } from '../look/provider'
import { VoiceInput } from '.'
import { loudness } from './listen'

afterEach(stop)

const button = () => screen.getByRole('button')
const said = () => screen.getByRole('status').textContent
const COLUMNS = 40
/** Dots drawn in each column, from the oldest sound to the newest. */
const heights = (read: ReturnType<typeof fakeCanvases>) => {
  const dots = read(document.querySelector('canvas'), COLUMNS)
  return Array.from(
    { length: COLUMNS },
    (_, column) => dots.filter((dot, i) => i % COLUMNS === column && dot.ink > 0).length,
  )
}

describe('VoiceInput', () => {
  it('says what it does in each state, in words', () => {
    const { rerender } = render(<VoiceInput />)
    expect([button().textContent, said()]).toEqual(['Speak', ''])
    rerender(<VoiceInput state="asking" />)
    expect([button().textContent, said()]).toEqual([
      'Cancel',
      'Allow the microphone in your browser',
    ])
    rerender(<VoiceInput state="listening" />)
    expect(button().getAttribute('aria-label')).toBeNull()
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
    expect(said()).toBe('Listening')
    rerender(<VoiceInput state="thinking" />)
    expect(button().getAttribute('aria-busy')).toBe('true')
    expect(said()).toBe('Writing it down')
    rerender(<VoiceInput state="refused" />)
    expect([button().textContent, said()]).toEqual([
      'Speak',
      'No microphone. Allow it for this site, then try again',
    ])
  })

  it('starts, stops, and does nothing while it thinks', async () => {
    const onStart = vi.fn()
    const onStop = vi.fn()
    const props = { onStart, onStop }
    const { rerender } = render(<VoiceInput {...props} />)
    await userEvent.click(button())
    expect([onStart.mock.calls.length, onStop.mock.calls.length]).toEqual([1, 0])
    rerender(<VoiceInput {...props} state="listening" />)
    await userEvent.click(button())
    expect([onStart.mock.calls.length, onStop.mock.calls.length]).toEqual([1, 1])
    rerender(<VoiceInput {...props} state="thinking" />)
    await userEvent.click(button())
    expect([onStart.mock.calls.length, onStop.mock.calls.length]).toEqual([1, 1])
    // It keeps the focus, which a disabled button would lose.
    expect(document.activeElement).toBe(button())
  })

  it('waits for the microphone, and says when it is refused', async () => {
    let refuse = (_: Error) => {}
    const onStart = vi.fn(
      () =>
        new Promise((_, reject) => {
          refuse = reject
        }),
    )
    const onStartError = vi.fn()
    render(<VoiceInput onStart={onStart} onStartError={onStartError} />)
    await userEvent.click(button())
    expect(button().textContent).toBe('Cancel')
    await act(async () => refuse(new Error('denied')))
    expect(said()).toMatch(/^No microphone/)
    expect(onStartError).toHaveBeenCalledTimes(1)
    await userEvent.click(button())
    expect(onStart).toHaveBeenCalledTimes(2)
    expect(said()).toMatch(/^Allow/)
  })

  it('tells the page to drop a microphone that comes after a cancel', async () => {
    let settle = () => {}
    let signal: AbortSignal | undefined
    const onStop = vi.fn()
    render(
      <VoiceInput
        onStart={(task) => {
          signal = task.signal
          return new Promise<void>((resolve) => {
            settle = resolve
          })
        }}
        onStop={onStop}
      />,
    )
    await userEvent.click(button())
    await userEvent.click(button())
    expect(signal?.aborted).toBe(true)
    expect(onStop).toHaveBeenCalledTimes(1)
    await act(async () => settle())
    expect([button().textContent, said()]).toEqual(['Speak', ''])
  })

  it('bends the wire with the voice, and the newest sound is at the end', async () => {
    vi.useFakeTimers()
    sizeOf(COLUMNS * 4)
    const read = fakeCanvases()
    let level = 0
    render(<VoiceInput state="listening" level={() => level} />)
    await pass(1)
    expect(new Set(heights(read))).toEqual(new Set([2]))
    level = 1
    await pass(0.5)
    const loud = heights(read)
    expect(loud.at(-1)).toBeGreaterThan(6)
    expect(loud[0]).toBe(2)
    level = 0
    await pass(0.5)
    expect(heights(read).at(-1)).toBe(2)
    expect(Math.max(...heights(read))).toBeGreaterThan(6)
  })

  it('is a gauge without motion', async () => {
    vi.useFakeTimers()
    sizeOf(COLUMNS * 4)
    const read = fakeCanvases()
    render(
      <Dotwork motion="off">
        <VoiceInput state="listening" level={0.5} />
      </Dotwork>,
    )
    await pass(1)
    expect(new Set(heights(read))).toEqual(new Set([2]))
    const ink = read(document.querySelector('canvas'), COLUMNS).slice(4 * COLUMNS, 5 * COLUMNS)
    const lit = ink.filter((dot) => dot.ink > (ink.at(-1)?.ink ?? 0) * 1.3)
    expect(lit.length).toBeGreaterThan(15)
    expect(lit.length).toBeLessThan(25)
  })

  it('takes any level that a page measures', async () => {
    vi.useFakeTimers()
    sizeOf(COLUMNS * 4)
    const read = fakeCanvases()
    const { rerender } = render(<VoiceInput state="listening" level={Number.NaN} />)
    await pass(0.4)
    expect(heights(read).at(-1)).toBe(2)
    rerender(<VoiceInput state="listening" level={-3} />)
    await pass(0.4)
    expect(heights(read).at(-1)).toBe(2)
    rerender(<VoiceInput state="listening" level={Number.POSITIVE_INFINITY} />)
    await pass(0.4)
    expect(heights(read).at(-1)).toBe(10)
  })

  it('says when nothing is heard, until something is', async () => {
    vi.useFakeTimers()
    let level = 0
    render(<VoiceInput state="listening" level={() => level} />)
    await pass(4)
    expect(said()).toBe('Listening')
    await pass(2)
    expect(said()).toMatch(/^Nothing heard yet/)
    level = 0.5
    await pass(1.1)
    expect(said()).toBe('Listening')
    level = 0
    await pass(20)
    expect(said()).toBe('Listening')
  })

  it('says nothing about silence when nobody measures', async () => {
    vi.useFakeTimers()
    render(<VoiceInput state="listening" />)
    await pass(10)
    expect(said()).toBe('Listening')
  })

  it('measures a stream while it listens, and closes only what it opened', () => {
    const close = vi.fn(async () => {})
    const stopTrack = vi.fn()
    vi.stubGlobal(
      'AudioContext',
      class {
        createAnalyser = () => ({ fftSize: 0, getFloatTimeDomainData: () => {} })
        createMediaStreamSource = () => ({ connect: () => {} })
        resume = async () => {}
        close = close
      },
    )
    const stream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream
    const { rerender } = render(<VoiceInput state="listening" stream={stream} />)
    expect(close).not.toHaveBeenCalled()
    rerender(<VoiceInput state="thinking" stream={stream} />)
    expect(close).toHaveBeenCalledTimes(1)
    expect(stopTrack).not.toHaveBeenCalled()
  })

  it('goes on without a wire that moves when a stream cannot be measured', () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        createAnalyser = () => {
          throw new Error('no sound')
        }
        close = async () => {}
      },
    )
    render(<VoiceInput state="listening" stream={{} as MediaStream} />)
    expect(said()).toBe('Listening')
  })

  it('hears as an ear does', () => {
    const wave = (loud: number) => Float32Array.from({ length: 512 }, (_, i) => loud * Math.sin(i))
    expect(loudness(wave(0))).toBe(0)
    expect(loudness(new Float32Array())).toBe(0)
    expect(loudness(wave(0.001))).toBe(0)
    expect(loudness(wave(0.03))).toBeGreaterThan(0.3)
    expect(loudness(wave(1))).toBe(1)
  })

  it.each([
    ['asleep', 'suspended', /^Listening/],
    ['awake', 'running', /^Nothing heard yet/],
  ])('says that a stream is silent only if it can tell: %s', async (_, state, words) => {
    vi.useFakeTimers()
    // As a browser measures a stream. The state says whether it does.
    vi.stubGlobal(
      'AudioContext',
      class {
        state = state
        createAnalyser = () => ({ fftSize: 0, getFloatTimeDomainData: () => {} })
        createMediaStreamSource = () => ({ connect: () => {} })
        resume = async () => {}
        close = async () => {}
      },
    )
    render(<VoiceInput state="listening" stream={{} as MediaStream} />)
    await pass(8)
    expect(said()).toMatch(words)
  })

  it('says nothing about silence when the stream cannot be measured', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('AudioContext', undefined)
    render(<VoiceInput state="listening" stream={{} as MediaStream} />)
    await pass(8)
    expect(said()).toBe('Listening')
  })

  it('starts again after the page went on without an answer to the first start', async () => {
    const signals: AbortSignal[] = []
    const onStart = vi.fn((task: { signal: AbortSignal }) => {
      signals.push(task.signal)
      return new Promise(() => {})
    })
    const { rerender, unmount } = render(<VoiceInput onStart={onStart} />)
    await userEvent.click(button())
    rerender(<VoiceInput onStart={onStart} state="listening" />)
    expect(signals[0]?.aborted).toBe(false)
    rerender(<VoiceInput onStart={onStart} />)
    await userEvent.click(button())
    expect(onStart).toHaveBeenCalledTimes(2)
    expect(button().textContent).toBe('Cancel')
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, false])
    unmount()
    expect(signals[1]?.aborted).toBe(true)
  })

  it('takes no answer and no error of a start that was cancelled', async () => {
    const answers: { settle: () => void; fail: (error: Error) => void }[] = []
    const onStartError = vi.fn()
    const onStart = () =>
      new Promise<void>((settle, fail) => {
        answers.push({ settle, fail })
      })
    render(<VoiceInput onStart={onStart} onStartError={onStartError} />)
    await userEvent.click(button())
    await userEvent.click(button())
    await act(async () => answers[0]?.fail(new Error('aborted')))
    expect([button().textContent, said()]).toEqual(['Speak', ''])
    expect(onStartError).not.toHaveBeenCalled()
    await userEvent.click(button())
    await userEvent.click(button())
    await userEvent.click(button())
    // The second one answers while the third one asks.
    await act(async () => answers[1]?.settle())
    expect(button().textContent).toBe('Cancel')
  })
})
