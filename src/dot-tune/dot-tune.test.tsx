import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Activity, StrictMode, useState } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  air,
  closeAudio,
  FakeAudio,
  fakeAudio,
  fakeMicrophone,
} from '../dot-beat/audio.test.helper'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { Dotzy } from '../look/provider'
import { DotTune, type DotTuneProps, type TuneNote } from '.'
import { hertzOf } from './pitch'
import { chordsFor } from './play'
import { put, readTune } from './tune'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  fakeAudio()
})
afterEach(async () => {
  closeAudio()
  stop()
})

const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
const three: TuneNote[] = [
  { step: 0, note: 60, length: 1 },
  { step: 2, note: 64, length: 2 },
  { step: 5, note: 67, length: 1 },
]
/** The page keeps the tune. */
function Page({
  first = three,
  seen,
  ...rest
}: DotTuneProps & { first?: TuneNote[]; seen?: (tune: TuneNote[]) => void }) {
  const [tune, setTune] = useState(first)
  return (
    <DotTune
      steps={8}
      value={tune}
      onValueChange={(next) => {
        setTune(next)
        seen?.(next)
      }}
      {...rest}
    />
  )
}
const cell = (name: string) => screen.getByRole('button', { name })
const sounding = () =>
  within(screen.getByRole('grid'))
    .getAllByRole('button', { pressed: true })
    .map((one) => one.getAttribute('aria-label'))
const tones = () => FakeAudio.all.flatMap((audio) => audio.tones)

describe('the notes', () => {
  it('have names, and are one stop for Tab', async () => {
    render(<Page />)
    expect(screen.getByRole('grid', { name: 'Tune' })).toBeTruthy()
    expect(sounding()).toEqual(['G 4, step 6', 'E 4, step 3', 'E 4, step 4, held', 'C 4, step 1'])
    const keys = user()
    await keys.tab()
    expect(document.activeElement).toBe(cell('C 4, step 1'))
    await keys.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Play' }))
  })

  it('are added, moved, made longer and removed with keys', async () => {
    const seen = vi.fn()
    render(<Page seen={seen} />)
    const keys = user()
    await keys.tab()
    await keys.keyboard('{ArrowRight}{Enter}')
    expect(seen).toHaveBeenLastCalledWith([
      { step: 0, note: 60, length: 1 },
      { step: 1, note: 60, length: 1 },
      ...three.slice(1),
    ])
    await keys.keyboard('{Shift>}{ArrowUp}{/Shift}')
    expect(document.activeElement).toBe(cell('D 4, step 2'))
    await keys.keyboard('+')
    expect(cell('D 4, step 3, held')).toBeTruthy()
    expect(screen.getByText('D 4, 2 steps long')).toBeTruthy()
    await keys.keyboard('-{Delete}')
    expect(seen).toHaveBeenLastCalledWith(three)
    expect(document.activeElement).toBe(cell('D 4, step 2'))
  })

  it('goes over others of the same pitch with keys, and none is lost', async () => {
    const one = (step: number, length = 1) => ({ step, note: 60, length })
    const seen = vi.fn()
    render(<Page first={[one(0), one(1, 2), one(5)]} seen={seen} />)
    const keys = user()
    act(() => cell('C 4, step 1').focus())
    await keys.keyboard('{Shift>}{ArrowRight}{/Shift}')
    expect(seen).toHaveBeenLastCalledWith([one(1, 2), one(3), one(5)])
    expect(document.activeElement).toBe(cell('C 4, step 4'))
    await keys.keyboard('+')
    expect(seen).toHaveBeenLastCalledWith([one(1, 2), one(3, 2), one(5)])
    seen.mockClear()
    // There is no room left before the next one.
    await keys.keyboard('+')
    expect(seen).not.toHaveBeenCalled()
  })

  it('that are not on the board are handed back as they were', () => {
    const many = Array.from({ length: 32 }, (_, step) => ({ step, note: 60, length: 1 }))
    const long = { step: 15, note: 62, length: 4 }
    const seen = vi.fn()
    render(<DotTune value={[...many, long]} onValueChange={seen} />)
    fireEvent.click(cell('C 4, step 1'))
    expect(seen.mock.lastCall?.[0]).toHaveLength(32)
    expect(seen.mock.lastCall?.[0]).toContainEqual(long)
    expect(seen.mock.lastCall?.[0]).toContainEqual(many[31])
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(seen.mock.lastCall?.[0]).toEqual(many.slice(16))
  })

  it('leaves keys with Alt, Ctrl and Cmd to the browser, and stays on the board', async () => {
    render(<Page />)
    act(() => cell('C 4, step 1').focus())
    for (const held of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }])
      expect(fireEvent.keyDown(cell('C 4, step 1'), { key: 'ArrowRight', ...held })).toBe(true)
    expect(document.activeElement).toBe(cell('C 4, step 1'))
    fireEvent.keyDown(cell('C 4, step 1'), { key: 'ArrowDown' })
    fireEvent.keyDown(cell('C 4, step 1'), { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(cell('C 4, step 1'))
    fireEvent.keyDown(cell('C 4, step 1'), { key: 'End' })
    expect(document.activeElement).toBe(cell('C 4, step 8'))
  })

  it('gives a note that is not in the scale a row, which stays when the note is gone', () => {
    render(<Page first={[{ step: 1, note: 61, length: 1 }]} />)
    fireEvent.click(cell('C sharp 4, step 2'))
    expect(cell('C sharp 4, step 2').getAttribute('aria-pressed')).toBe('false')
  })

  it('does without what is no tune', () => {
    const trap = Object.defineProperty({}, 'step', {
      get: () => {
        throw new Error('no')
      },
    })
    const odd = [
      null,
      {},
      trap,
      { step: Number.NaN, note: 60 },
      { step: 1, note: 1e9 },
      { step: 1n },
      { step: 1, note: 1e9, length: Symbol('long') },
    ]
    for (const value of [null, 7, 'abc', odd]) {
      const page = render(
        <DotTune value={value as unknown as TuneNote[]} steps={Number.NaN} tempo={-1} />,
      )
      expect(screen.queryAllByRole('button', { pressed: true })).toEqual([])
      expect(screen.getByRole('button', { name: 'Play' }).getAttribute('aria-disabled')).toBe(
        'true',
      )
      page.unmount()
    }
  })

  it('never overlap on one pitch', () => {
    const one = (step: number, length: number) => ({ step, note: 60, length })
    expect(readTune([one(2, 9), one(0, 5), one(2, 1)], 8)).toEqual([one(0, 2), one(2, 6)])
    const strange = { step: 0, note: 60, length: Symbol('long') }
    expect(readTune([strange], 8)).toEqual([one(0, 1)])
    expect(put([one(0, 4), one(5, 1)], null, one(2, 4))).toEqual([one(0, 2), one(2, 4)])
  })
})

describe('undo', () => {
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const isOff = () =>
    screen.getByRole('button', { name: 'Undo' }).getAttribute('aria-disabled') === 'true'

  it('takes back every change, one after another, with the button and with keys', async () => {
    const seen = vi.fn()
    render(<Page seen={seen} />)
    expect(isOff()).toBe(true)
    fireEvent.click(cell('C 4, step 1'))
    press('Clear')
    expect(screen.queryAllByRole('button', { pressed: true })).toEqual([])
    press('Undo')
    expect(seen).toHaveBeenLastCalledWith(three.slice(1))
    expect(screen.getByText('Taken back. 2 notes on the board')).toBeTruthy()
    act(() => cell('E 4, step 3').focus())
    fireEvent.keyDown(cell('E 4, step 3'), { key: 'z', metaKey: true })
    expect(seen).toHaveBeenLastCalledWith(three)
    expect(isOff()).toBe(true)
    // Nothing is left, so the key is one for the page again.
    expect(fireEvent.keyDown(cell('E 4, step 3'), { key: 'z', ctrlKey: true })).toBe(true)
  })

  it('forgets when the page brings another tune', () => {
    const seen = vi.fn()
    const page = render(<DotTune steps={8} value={three} onValueChange={seen} />)
    press('Clear')
    page.rerender(<DotTune steps={8} value={[]} onValueChange={seen} />)
    expect(isOff()).toBe(false)
    page.rerender(<DotTune steps={8} value={three.slice(2)} onValueChange={seen} />)
    expect(isOff()).toBe(true)
  })
})

describe('a pointer', () => {
  /** Eight steps of 40 pixels, and eleven rows of 20. */
  const at = (step: number, row: number, part = 0.3) => ({
    clientX: (step + part) * 40,
    clientY: (row + 0.5) * 20,
    pointerId: 1,
    isPrimary: true,
  })
  const board = () => screen.getByRole('grid')
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 320, 220),
    )
  })
  const send = (
    kind: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel',
    where: object,
  ) => fireEvent[kind](board(), { button: 0, buttons: kind === 'pointerUp' ? 0 : 1, ...where })

  it('draws a note as long as it is pulled', () => {
    const seen = vi.fn()
    render(<Page first={[]} seen={seen} />)
    send('pointerDown', at(1, 10))
    send('pointerMove', at(3, 10))
    send('pointerUp', at(3, 10))
    fireEvent.click(board(), at(3, 10))
    expect(seen).toHaveBeenLastCalledWith([{ step: 1, note: 60, length: 3 }])
  })

  it('moves a note over others without a loss, and removes it with a press', () => {
    const seen = vi.fn()
    render(<Page seen={seen} />)
    send('pointerDown', at(0, 10))
    // Over the E of two steps, and then on.
    send('pointerMove', at(3, 8))
    expect(seen).toHaveBeenLastCalledWith([
      { step: 2, note: 64, length: 1 },
      { step: 3, note: 64, length: 1 },
      three[2],
    ])
    send('pointerMove', at(3, 7))
    send('pointerUp', at(3, 7))
    fireEvent.click(board(), at(3, 7))
    expect(seen).toHaveBeenLastCalledWith([three[1], { step: 3, note: 67, length: 1 }, three[2]])
    send('pointerDown', at(3, 7))
    send('pointerUp', at(3, 7))
    fireEvent.click(board(), at(3, 7))
    expect(seen).toHaveBeenLastCalledWith([three[1], three[2]])
    // The whole way of a note is one change.
    const undo = screen.getByRole('button', { name: 'Undo' })
    fireEvent.click(undo)
    fireEvent.click(undo)
    expect(seen).toHaveBeenLastCalledWith(three)
    expect(undo.getAttribute('aria-disabled')).toBe('true')
  })

  it('puts everything back when the browser takes the finger', () => {
    const seen = vi.fn()
    render(<Page seen={seen} />)
    send('pointerDown', at(0, 10))
    send('pointerMove', at(4, 3))
    send('pointerCancel', at(4, 3))
    expect(seen).toHaveBeenLastCalledWith(three)
    expect(screen.getByRole('button', { name: 'Undo' }).getAttribute('aria-disabled')).toBe('true')
  })

  it('scrolls with a finger beside the notes, and adds with a tap', () => {
    const seen = vi.fn()
    render(<Page seen={seen} />)
    send('pointerDown', { ...at(6, 2), pointerType: 'touch' })
    send('pointerMove', { ...at(4, 2), pointerType: 'touch' })
    send('pointerCancel', { ...at(4, 2), pointerType: 'touch' })
    expect(seen).not.toHaveBeenCalled()
    send('pointerDown', { ...at(6, 2), pointerType: 'touch' })
    fireEvent.click(board(), at(6, 2))
    expect(seen).toHaveBeenLastCalledWith([...three, { step: 6, note: 79, length: 1 }])
  })

  it('lets go when the button was let go outside, or the page brings another tune', () => {
    const seen = vi.fn()
    const page = render(<DotTune steps={8} value={three} onValueChange={seen} />)
    send('pointerDown', at(0, 10))
    send('pointerMove', { ...at(1, 10), buttons: 0 })
    send('pointerMove', at(2, 10))
    expect(seen).not.toHaveBeenCalled()
    send('pointerDown', at(0, 10))
    page.rerender(<DotTune steps={8} value={three.slice(1)} onValueChange={seen} />)
    send('pointerMove', at(2, 10))
    expect(seen).not.toHaveBeenCalled()
  })
})

describe('playing', () => {
  it('plays every note once, in time, and says stop until the end', async () => {
    render(<DotTune value={three} steps={8} tempo={120} chords={false} />)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })))
    await pass(0.1)
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
    await pass(3)
    // Two waves for each soft note.
    expect(tones()).toHaveLength(6)
    const [first = 0, , second = 0] = tones().map(({ startedAt }) => startedAt[0] ?? 0)
    expect(second - first).toBeCloseTo(0.5, 2)
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    await pass(3)
    expect(FakeAudio.all[0]?.state).toBe('suspended')
  })

  it('gets louder and quieter while it plays', async () => {
    const page = render(<DotTune value={three} loop chords={false} volume={1} />)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })))
    await pass(0.2)
    const [out] = FakeAudio.all[0]?.gains ?? []
    const loud = out?.gain.value ?? 0
    page.rerender(<DotTune value={three} loop chords={false} volume={0.5} />)
    await pass(0.2)
    expect(out?.gain.value).toBeCloseTo(loud / 2)
  })

  it('brings what plays into view, until somebody scrolls', async () => {
    sizeOf(300, 220)
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(1200)
    const page = render(<DotTune steps={32} tempo={240} loop chords={false} />)
    const box = page.container.querySelector('.dz-dot-tune-scroll')
    if (!(box instanceof HTMLElement)) throw new Error('no board')
    const to = vi.spyOn(box, 'scrollTo').mockImplementation(((where: ScrollToOptions) => {
      // A browser that glides there tells of the last pixel as well.
      for (const beside of [1, 0]) {
        box.scrollLeft = (where.left ?? 0) - beside
        box.dispatchEvent(new Event('scroll'))
      }
    }) as typeof box.scrollTo)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })))
    await pass(1.6)
    expect(to).toHaveBeenCalled()
    expect(box.scrollLeft).toBeGreaterThan(100)
    to.mockClear()
    await pass(1.6)
    expect(to).toHaveBeenCalled()
    box.scrollLeft = 0
    box.dispatchEvent(new Event('scroll'))
    to.mockClear()
    await pass(3)
    expect(to).not.toHaveBeenCalled()
  })

  it('goes round when asked, until it is stopped or gone', async () => {
    const page = render(<DotTune value={three} steps={8} tempo={240} chords={false} loop />)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })))
    await pass(3)
    const played = tones().length
    expect(played).toBeGreaterThan(12)
    page.unmount()
    await pass(2)
    expect(tones()).toHaveLength(played)
  })

  it('is one at a time on a page', async () => {
    render(
      <StrictMode>
        <DotTune label="One" value={three} loop />
        <DotTune label="Two" value={three} loop />
      </StrictMode>,
    )
    await act(async () =>
      fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[0] ?? document.body),
    )
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })))
    await pass(0.2)
    expect(screen.getAllByRole('button', { name: 'Stop' })).toHaveLength(1)
    expect(FakeAudio.all).toHaveLength(1)
  })

  it('finds chords that have the tune in them', () => {
    const held = (note: number, step: number) => ({ step, note, length: 4 })
    const chords = chordsFor([held(60, 0), held(65, 4), held(67, 8), held(60, 12)], 16, 'major', 60)
    expect(chords.map(([root = 0]) => root % 12)).toEqual([0, 5, 7, 0])
  })
})

describe('humming', () => {
  const press = (name: string) =>
    act(async () => void fireEvent.click(screen.getByRole('button', { name })))

  it('writes the tune down, brings its tempo and plays it', async () => {
    const { ask, tracks, yes } = fakeMicrophone()
    const seen = vi.fn()
    const tempo = vi.fn()
    render(<DotTune scale="major" onValueChange={seen} onTempoChange={tempo} chords={false} />)
    await pass(0.2)
    expect(ask).not.toHaveBeenCalled()
    await press('Hum a tune')
    const keys = [64, 65, 67, 60]
    let start = 0
    air.wave = (now, at) => {
      start ||= now
      const key = keys[Math.floor((at - start) / 0.4)]
      return key && at > start ? 0.3 * Math.sin(2 * Math.PI * hertzOf(key) * at) : 0
    }
    await act(async () => yes())
    // It ends by itself after a silence.
    await pass(4)
    expect(tracks[0]?.stopped).toBe(true)
    expect(seen).toHaveBeenCalledTimes(1)
    expect(seen.mock.lastCall?.[0].map(({ note }: TuneNote) => note)).toEqual(keys)
    expect(Math.abs(tempo.mock.lastCall?.[0] - 75)).toBeLessThan(5)
    expect(screen.getByText('4 notes written down')).toBeTruthy()
    await pass(1)
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
    // One press brings back the tune and its tempo.
    await press('Undo')
    expect(tempo).toHaveBeenLastCalledWith(100)
    expect(seen.mock.lastCall?.[0]).toHaveLength(11)
  })

  it('stops another one that plays, because it would hear it', async () => {
    fakeMicrophone()
    render(<DotTune value={three} loop />)
    await press('Play')
    render(<DotTune label="Second" />)
    await act(async () =>
      fireEvent.click(screen.getAllByRole('button', { name: 'Hum a tune' })[1] ?? document.body),
    )
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  })

  it('ends when its button is gone, or the page hides it', async () => {
    const { tracks, yes } = fakeMicrophone()
    const inside = (mode: 'visible' | 'hidden', microphone = true) => (
      <Activity mode={mode}>
        <DotTune value={three} loop microphone={microphone} />
      </Activity>
    )
    const page = render(inside('visible'))
    await press('Hum a tune')
    await act(async () => yes())
    page.rerender(inside('visible', false))
    expect(tracks[0]?.stopped).toBe(true)
    page.rerender(inside('visible'))
    await press('Hum a tune')
    await act(async () => yes())
    page.rerender(inside('hidden'))
    expect(tracks[1]?.stopped).toBe(true)
    page.rerender(inside('visible'))
    expect(screen.getByRole('button', { name: 'Hum a tune' })).toBeTruthy()
    await press('Play')
    page.rerender(inside('hidden'))
    page.rerender(inside('visible'))
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('keeps the old tune when nothing was heard, and says so', async () => {
    const { tracks, yes } = fakeMicrophone()
    const seen = vi.fn()
    render(<DotTune onValueChange={seen} />)
    await press('Hum a tune')
    await act(async () => yes())
    await pass(0.5)
    await press('That is my tune')
    expect(tracks[0]?.stopped).toBe(true)
    expect(seen).not.toHaveBeenCalled()
    expect(screen.getByText(/^No tune heard/)).toBeTruthy()
  })

  it('lets the microphone go when it plays, and when there is no sound in it', async () => {
    const { tracks, yes } = fakeMicrophone()
    render(<DotTune />)
    await press('Hum a tune')
    await act(async () => yes())
    await press('Play')
    expect(tracks[0]?.stopped).toBe(true)
    await press('Stop')
    vi.spyOn(FakeAudio.prototype, 'createMediaStreamSource').mockImplementation(() => {
      throw new DOMException('no sound', 'InvalidStateError')
    })
    await press('Hum a tune')
    await act(async () => yes())
    expect(tracks[1]?.stopped).toBe(true)
    expect(screen.getByText(/^No tune heard/)).toBeTruthy()
  })

  it('says what is wrong with the microphone, and works without one', async () => {
    const { no } = fakeMicrophone()
    const page = render(<DotTune />)
    await press('Hum a tune')
    await act(async () => no('NotFoundError'))
    expect(screen.getByText('There is no microphone here')).toBeTruthy()
    page.rerender(<DotTune microphone={false} />)
    expect(screen.queryByRole('button', { name: 'Hum a tune' })).toBeNull()
  })
})

describe('the board', () => {
  it('is drawn after hydration, and rests', async () => {
    const drawn = fakeCanvases()
    sizeOf(320, 220)
    const page = (
      <Dotzy>
        <DotTune microphone={false} />
      </Dotzy>
    )
    const box = document.body.appendChild(document.createElement('div'))
    box.innerHTML = renderToString(page)
    const root = await act(async () => hydrateRoot(box, page))
    await pass(1)
    const canvas = box.querySelector('.dz-dot-tune-dots canvas')
    expect(drawn(canvas, 16).some(({ ink }) => ink > 0.1)).toBe(true)
    const frames = vi.spyOn(window, 'requestAnimationFrame')
    await pass(0.5)
    expect(frames).not.toHaveBeenCalled()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })))
    await pass(0.5)
    expect(frames.mock.calls.length).toBeGreaterThan(20)
    act(() => root.unmount())
    box.remove()
  })
})
