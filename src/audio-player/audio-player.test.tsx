import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { Dotzy } from '../look/provider'
import { AudioPlayer, type AudioPlayerProps, peaksOf } from '.'
import { resample } from './peaks'
import { timesIn } from './times'

/** The test browser plays nothing, so each element gets a tape of its own. */
class Tape {
  paused = true
  ended = false
  readyState = 0
  currentTime = 0
  duration = Number.NaN
  error: MediaError | null = null
  loads = 0
}
const tapes = new WeakMap<HTMLMediaElement, Tape>()
const tapeOf = (audio: HTMLMediaElement) => {
  const tape = tapes.get(audio) ?? new Tape()
  tapes.set(audio, tape)
  return tape
}
const own = Object.getOwnPropertyDescriptors(HTMLMediaElement.prototype)

beforeEach(() => {
  for (const key of ['paused', 'ended', 'readyState', 'currentTime', 'duration', 'error'] as const)
    Object.defineProperty(HTMLMediaElement.prototype, key, {
      configurable: true,
      get(this: HTMLMediaElement) {
        return tapeOf(this)[key]
      },
      set(this: HTMLMediaElement, value: never) {
        tapeOf(this)[key] = value
      },
    })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (
    this: HTMLMediaElement,
  ) {
    tapeOf(this).paused = false
    this.dispatchEvent(new Event('play'))
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    tapeOf(this).paused = true
    this.dispatchEvent(new Event('pause'))
  })
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    Object.assign(tapeOf(this), new Tape(), { loads: tapeOf(this).loads + 1 })
  })
})
afterEach(() => {
  stop()
  Object.defineProperties(HTMLMediaElement.prototype, own)
})

const audioOf = (label = 'Tides') => {
  const audio = screen.getByRole('group', { name: label }).querySelector('audio')
  if (!audio) throw new Error('no audio')
  return audio
}
const tell = (event: string, change: Partial<Tape> = {}, label?: string) =>
  act(() => {
    const audio = audioOf(label)
    Object.assign(tapeOf(audio), change)
    audio.dispatchEvent(new Event(event))
  })
const arrive = (duration: number, label?: string) =>
  tell('loadedmetadata', { duration, readyState: 4 }, label)
const show = (props: Partial<AudioPlayerProps> = {}) =>
  render(
    <Dotzy locale="en-GB">
      <AudioPlayer label="Tides" src="/tides.mp3" {...props} />
    </Dotzy>,
  )
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const place = () => screen.getByRole('slider', { name: 'Place' })
const said = () => screen.getByRole('status').textContent

describe('playing', () => {
  it('plays and pauses from one button, which says what it does', async () => {
    show()
    await userEvent.click(button('Play'))
    expect(audioOf().paused).toBe(false)
    await userEvent.click(button('Pause'))
    expect(audioOf().paused).toBe(true)
    expect(button('Play')).toBeTruthy()
  })

  it('says the place in words, and the times in digits', () => {
    show()
    expect(screen.queryByRole('slider')).toBeNull()
    arrive(200)
    tell('timeupdate', { currentTime: 65.7 })
    expect(place().getAttribute('aria-valuetext')).toBe(
      '1 minute 5 seconds of 3 minutes 20 seconds',
    )
    expect(screen.getByText('1:05 / 3:20')).toBeTruthy()
  })

  it('goes with the arrow keys, ten seconds with the page keys and the buttons, and to the ends', async () => {
    show()
    arrive(200)
    tell('timeupdate', { currentTime: 30 })
    act(() => place().focus())
    await userEvent.keyboard('{ArrowRight}')
    expect(audioOf().currentTime).toBe(31)
    await userEvent.keyboard('{PageDown}')
    expect(audioOf().currentTime).toBe(21)
    await userEvent.click(button('Forward 10 seconds'))
    expect(audioOf().currentTime).toBe(31)
    act(() => place().focus())
    await userEvent.keyboard('{Home}')
    await userEvent.click(button('Back 10 seconds'))
    expect(audioOf().currentTime).toBe(0)
    act(() => place().focus())
    await userEvent.keyboard('{End}')
    // Not quite the end, where Firefox fails.
    expect(audioOf().currentTime).toBeCloseTo(199.99)
    expect(place().getAttribute('aria-valuetext')).toMatch(/^3 minutes 20 seconds of/)
    await userEvent.keyboard(' ')
    expect(audioOf().paused).toBe(false)
    expect(audioOf().currentTime).toBe(0)
  })

  it('has no jump of ten seconds in a note that is shorter', () => {
    show()
    arrive(6)
    expect(screen.queryByRole('button', { name: /10 seconds/ })).toBeNull()
  })

  it('names the button anew once it is over', () => {
    show()
    arrive(6)
    tell('ended', { ended: true, currentTime: 6 })
    expect(button('Play again')).toBeTruthy()
  })

  it('goes through the speeds, and keeps the speed for the next sound', async () => {
    show({ speed: 1.5 })
    tell('ratechange')
    await userEvent.click(button('Speed 1.5×'))
    expect(audioOf().playbackRate).toBe(2)
    expect(audioOf().defaultPlaybackRate).toBe(2)
  })

  it.each([Number.NaN, 0, -3, 900])('stands a speed of %s', (speed) => {
    show({ speed })
    expect(audioOf().playbackRate).toBeGreaterThan(0)
    expect(audioOf().playbackRate).toBeLessThanOrEqual(4)
  })

  it('turns the sound off and on', async () => {
    show()
    await userEvent.click(button('Mute'))
    tell('volumechange')
    expect(audioOf().muted).toBe(true)
    await userEvent.click(button('Sound on'))
    expect(audioOf().muted).toBe(false)
  })

  it('pauses only those that are alone too', async () => {
    render(
      <>
        <AudioPlayer label="One" src="/1.mp3" alone />
        <AudioPlayer label="Two" src="/2.mp3" alone />
        <AudioPlayer label="Three" src="/3.mp3" />
      </>,
    )
    const play = (label: string) => act(() => audioOf(label).play())
    await play('One')
    await play('Three')
    await play('Two')
    expect(['One', 'Two', 'Three'].map((label) => audioOf(label).paused)).toEqual([
      true,
      false,
      false,
    ])
  })
})

describe('loading', () => {
  it('loads nothing when the length is known, and remembers a place that was chosen before', async () => {
    show({ duration: 742 })
    expect(audioOf().preload).toBe('none')
    act(() => place().focus())
    await userEvent.keyboard('{PageUp}')
    expect(audioOf().currentTime).toBe(0)
    expect(place().getAttribute('aria-valuenow')).toBe('10')
    arrive(742)
    expect(audioOf().currentTime).toBe(10)
  })

  it('says that it is loading only when that takes a while, and can be stopped', async () => {
    vi.useFakeTimers()
    show()
    fireEvent.click(button('Play'))
    expect(said()).toBe('')
    await pass(0.3)
    expect(said()).toBe('Loading')
    expect(button('Pause').getAttribute('aria-busy')).toBe('true')
    arrive(100)
    expect(said()).toBe('')
    expect(button('Pause').hasAttribute('aria-busy')).toBe(false)
  })

  it('waits with the button for an address', () => {
    show({ src: undefined })
    expect(button('Play').getAttribute('aria-disabled')).toBe('true')
  })
})

describe('trouble', () => {
  const broken = { code: 4 } as MediaError

  it('says so, tries again from the same place, and keeps the focus', async () => {
    show()
    arrive(200)
    tell('timeupdate', { currentTime: 90 })
    tell('error', { error: broken })
    expect(said()).toBe('This sound cannot be played.')
    await userEvent.click(button('Try again'))
    expect(tapeOf(audioOf()).loads).toBe(1)
    expect(said()).toBe('')
    expect(document.activeElement).toBe(button('Pause'))
    arrive(200)
    expect(audioOf().currentTime).toBe(90)
  })

  it('says what went wrong before scripts ran', async () => {
    const page = (
      <Dotzy>
        <AudioPlayer label="Tides" src="/tides.mp3" />
      </Dotzy>
    )
    const box = document.body.appendChild(document.createElement('div'))
    box.innerHTML = renderToString(page)
    const audio = box.querySelector('audio')
    if (!audio) throw new Error('no audio')
    expect(audio.controls).toBe(true)
    expect(box.querySelector('button')).toBeNull()
    tapeOf(audio).error = broken
    const root = await act(async () => hydrateRoot(box, page))
    expect(audio.controls).toBe(false)
    expect(said()).toBe('This sound cannot be played.')
    act(() => root.unmount())
    box.remove()
  })

  it('stops the old sound when its address is taken away', async () => {
    const { rerender } = render(<AudioPlayer label="Tides" src="/tides.mp3" />)
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    rerender(<AudioPlayer label="Tides" />)
    expect(tapeOf(audioOf()).loads).toBe(1)
    expect(tapeOf(audioOf()).paused).toBe(true)
    rerender(<AudioPlayer label="Tides" src="/winds.mp3" />)
    expect(tapeOf(audioOf()).loads).toBe(1)
  })

  it('begins the next sound at its start', () => {
    const page = (src: string) => <AudioPlayer label="Tides" src={src} duration={99} />
    const { rerender } = render(page('/a.mp3'))
    act(() => place().focus())
    fireEvent.keyDown(place(), { key: 'PageUp' })
    expect(place().getAttribute('aria-valuenow')).toBe('10')
    rerender(page('/b.mp3'))
    expect(place().getAttribute('aria-valuenow')).toBe('0')
  })
})

describe('a stream without an end', () => {
  it('has no place to go to, and says that it is live', () => {
    show()
    arrive(Number.POSITIVE_INFINITY)
    expect(screen.getByText('Live')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    expect(screen.queryByRole('button', { name: /Speed|seconds/ })).toBeNull()
  })

  it('believes the page about a recording that says it is endless', () => {
    show({ duration: 7 })
    arrive(Number.POSITIVE_INFINITY)
    expect(place()).toBeTruthy()
    expect(screen.queryByText('Live')).toBeNull()
  })
})

it('gives its element away, with the props that are for it', () => {
  const ref = createRef<HTMLAudioElement>()
  show({ ref, id: 'song', crossOrigin: 'anonymous', className: 'mine' })
  expect(ref.current).toBe(audioOf())
  expect(ref.current?.id).toBe('song')
  expect(ref.current?.crossOrigin).toBe('anonymous')
  expect(screen.getByRole('group', { name: 'Tides' }).className).toBe('dz-audio mine')
})

describe('the picture', () => {
  it('lights what was played, and hides from those who hear the place', async () => {
    vi.useFakeTimers()
    const drawn = fakeCanvases()
    sizeOf(400, 48)
    show({ peaks: [0, 1, 0, 1] })
    arrive(100)
    await pass(0.5)
    const canvas = screen
      .getByRole('group', { name: 'Tides' })
      .querySelector('.dz-audio-wave canvas')
    expect(canvas?.closest('[aria-hidden]')).toBeTruthy()
    const inks = () => {
      const dots = drawn(canvas, 100)
      const middle = dots.slice(500, 600)
      return [middle[10], middle[90]].map((dot) => dot?.ink ?? 0)
    }
    const [before = 0] = inks()
    tell('timeupdate', { currentTime: 50 })
    await pass(1)
    const [played = 0, ahead = 0] = inks()
    expect(played).toBeGreaterThan(before * 1.2)
    expect(ahead).toBeCloseTo(before)
  })

  it('takes the loudest of many peaks, stretches few, and stands wrong ones', () => {
    expect(resample([0, 0.2, 0.9, 0, 0.1, 0.3], 2)).toEqual([0.9, 0.3])
    expect(resample([0.2, 0.8], 4)).toEqual([0.2, 0.2, 0.8, 0.8])
    expect(resample([Number.NaN, -4, 7], 3)).toEqual([0, 0, 1])
  })
})

describe('peaksOf', () => {
  const given: ArrayBuffer[] = []
  const decode = (channels: number[][]) =>
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        async decodeAudioData(bytes: ArrayBuffer) {
          given.push(bytes)
          return {
            numberOfChannels: channels.length,
            getChannelData: (at: number) => Float32Array.from(channels[at] ?? []),
          }
        }
      },
    )

  it('finds the loudest of each part over all channels, and leaves the file to the page', async () => {
    decode([
      [0, 0.1, -0.5, 0],
      [0.25, 0, 0, 0],
    ])
    const file = new ArrayBuffer(8)
    expect(await peaksOf(file, 2)).toEqual([0.5, 1])
    expect(given.at(-1)).not.toBe(file)
    expect(await peaksOf(new Blob(['x']), 4)).toEqual([0.5, 0.2, 1, 0])
  })

  it('stands silence, an empty file and a strange count', async () => {
    decode([[0, 0, 0]])
    expect(await peaksOf(new ArrayBuffer(1), 3)).toEqual([0, 0, 0])
    decode([[]])
    expect(await peaksOf(new ArrayBuffer(1), Number.NaN)).toEqual([0])
  })
})

it('writes times as a language does', () => {
  const english = timesIn('en-GB')
  expect(english.clock(3725)).toBe('1:02:05')
  expect(english.clock(5, 3725)).toBe('0:00:05')
  expect(english.words(0)).toBe('0 seconds')
  expect(english.words(3661)).toBe('1 hour 1 minute 1 second')
  expect(timesIn('ar-EG').clock(65)).toBe('١:٠٥')
})
