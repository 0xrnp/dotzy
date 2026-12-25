import { act, fireEvent, render, screen } from '@testing-library/react'
import { createRef, StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { Dotzy } from '../look/provider'
import { DotBeat } from '.'
import { air, closeAudio, FakeAudio, fakeAudio, fakeMicrophone, player } from './audio.test.helper'
import { BeatFinder } from './beat'
import { Ear } from './ear'

beforeEach(() => {
  vi.useFakeTimers()
  fakeAudio()
})
afterEach(() => {
  closeAudio()
  stop()
})

/** A drum in all tones at once, this many times a second. */
function drumming(times: number) {
  const loud = (time: number) => Math.exp(-((time * times) % 1) * 7)
  air.wave = (time) => 0.4 * loud(time)
  air.spectrum = (time) => -45 + 20 * Math.log10(loud(time) + 0.001)
}
const status = () => screen.getByRole('status').textContent
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('a player of the page', () => {
  it('is taken once, by two at a time and in strict mode, and sounds on when they are gone', async () => {
    const song = player()
    const page = render(
      <StrictMode>
        <DotBeat source={song} />
        <DotBeat source={song} view="bars" />
      </StrictMode>,
    )
    await pass(0.1)
    expect(FakeAudio.all).toHaveLength(0)
    await act(() => song.play())
    await pass(0.1)
    expect(FakeAudio.all).toHaveLength(1)
    const [audio] = FakeAudio.all
    if (!audio) throw new Error('no audio')
    const made = vi.spyOn(audio, 'createMediaElementSource')
    page.unmount()
    await pass(3)
    expect(audio.state).toBe('running')
    render(<DotBeat source={song} />)
    await pass(0.1)
    expect(made).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')?.textContent ?? '').toBe('')
  })

  it('stays joined to the speakers', async () => {
    const take = vi.spyOn(FakeAudio.prototype, 'createMediaElementSource')
    const song = player()
    const page = render(<DotBeat source={song} />)
    await act(() => song.play())
    await pass(0.1)
    const node = take.mock.results[0]?.value
    expect(node.to).toHaveLength(2)
    page.unmount()
    expect(node.to).toEqual([FakeAudio.all[0]?.destination])
  })

  it('is left alone until the browser lets it sound, and says what to do', async () => {
    FakeAudio.allowed = false
    const take = vi.spyOn(FakeAudio.prototype, 'createMediaElementSource')
    const song = player()
    render(<DotBeat source={song} />)
    await act(() => song.play())
    expect(status()).toBe('Press anywhere to begin')
    expect(take).not.toHaveBeenCalled()
    FakeAudio.allowed = true
    fireEvent.keyDown(document.body, { key: 'a' })
    await pass(0.1)
    expect(take).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('is not silenced when it comes from another site without leave', async () => {
    const take = vi.spyOn(FakeAudio.prototype, 'createMediaElementSource')
    const song = player('https://songs.example/a.mp3')
    render(<DotBeat source={song} />)
    await act(() => song.play())
    expect(take).not.toHaveBeenCalled()
    expect(status()).toMatch(/comes from another site/)
  })

  it('can come from a ref, and says when nothing is heard', async () => {
    const song = createRef<HTMLAudioElement>()
    render(<DotBeat source={song} />)
    expect(FakeAudio.all).toHaveLength(0)
    song.current = player()
    render(<DotBeat source={song} />)
    await act(() => song.current?.play())
    await pass(6)
    expect(screen.getAllByRole('status').at(-1)?.textContent).toBe('Nothing heard yet')
  })
})

it.each([{}, 'song.mp3', 7, { getTracks: () => [] }])(
  'stands a source that is none: %s',
  (source) => {
    vi.spyOn(FakeAudio.prototype, 'createMediaStreamSource').mockImplementation(() => {
      throw new DOMException('no sound', 'InvalidStateError')
    })
    render(<DotBeat source={source as unknown as MediaStream} />)
    expect(screen.getByRole('img')).toBeTruthy()
  },
)

describe('the microphone', () => {
  it('is asked for only by a press, and let go by the next', async () => {
    const { ask, tracks, yes } = fakeMicrophone()
    render(<DotBeat />)
    await pass(0.5)
    expect(ask).not.toHaveBeenCalled()
    press('Use the microphone')
    expect(status()).toBe('Allow the microphone in your browser')
    await act(async () => yes())
    expect(status()).toBe('Listening')
    expect(tracks[0]?.stopped).toBe(false)
    press('Stop listening')
    expect(tracks[0]?.stopped).toBe(true)
    expect(status()).toBe('')
    await pass(2)
    expect(FakeAudio.all[0]?.state).toBe('suspended')
  })

  it('is let go when the page leaves, also when the answer comes after that', async () => {
    const { tracks, yes } = fakeMicrophone()
    const page = render(<DotBeat />)
    press('Use the microphone')
    await act(async () => yes())
    press('Stop listening')
    press('Use the microphone')
    page.unmount()
    await act(async () => yes())
    expect(tracks.map(({ stopped }) => stopped)).toEqual([true, true])
  })

  it.each([
    ['NotAllowedError', /Allow it for this site/],
    ['NotFoundError', /no microphone here/],
    ['NotReadableError', /Another program/],
  ])('says what is wrong: %s', async (name, words) => {
    const { no } = fakeMicrophone()
    render(<DotBeat />)
    press('Use the microphone')
    await act(async () => no(name))
    expect(status()).toMatch(words)
    expect(screen.getByRole('button', { name: 'Use the microphone' })).toBeTruthy()
  })

  it('says when it is taken away', async () => {
    const { tracks, yes } = fakeMicrophone()
    render(<DotBeat />)
    press('Use the microphone')
    await act(async () => yes())
    act(() => void tracks[0]?.dispatchEvent(new Event('ended')))
    expect(status()).toBe('The microphone is off')
  })
})

describe('the picture', () => {
  const heard = async (props: Partial<Parameters<typeof DotBeat>[0]> = {}) => {
    const audio = new FakeAudio()
    await audio.resume()
    const node = audio.createAnalyser() as unknown as AudioNode
    return <DotBeat source={node} {...props} />
  }

  it('calls at each beat, with the tempo, which is there in words as well', async () => {
    drumming(2)
    const onBeat = vi.fn()
    render(await heard({ onBeat }))
    await pass(6)
    expect(onBeat.mock.calls.length).toBeGreaterThanOrEqual(10)
    expect(onBeat.mock.calls.length).toBeLessThanOrEqual(13)
    expect(Math.abs(onBeat.mock.lastCall?.[0].tempo - 120)).toBeLessThan(2)
    expect(screen.getByText(/^about 1(19|20|21) beats a minute$/)).toBeTruthy()
  })

  it('flashes three times a second at the most, however fast the beat', () => {
    let last = Number.NEGATIVE_INFINITY
    vi.spyOn(BeatFinder.prototype, 'hear').mockImplementation((_, _width, time) => {
      if (time - last < 0.2) return 0
      last = time
      return 1
    })
    const audio = new FakeAudio()
    audio.state = 'running'
    const ear = new Ear(audio.createAnalyser() as unknown as AudioNode)
    let [flashes, beats, before] = [0, 0, 0]
    for (let i = 0; i < 300; i++) {
      vi.advanceTimersByTime(1000 / 60)
      if (ear.hear(1 / 60)) beats++
      if (ear.sound.flash > before) flashes++
      before = ear.sound.flash
    }
    expect(beats).toBeGreaterThan(20)
    expect(flashes).toBeLessThanOrEqual(15)
  })

  it.each(['rings', 'bars', 'sky'] as const)('%s asks for no frames in silence', async (view) => {
    sizeOf(120, 60)
    drumming(2)
    render(await heard({ view }))
    await pass(0.6)
    const frames = vi.spyOn(window, 'requestAnimationFrame')
    await pass(0.5)
    expect(frames.mock.calls.length).toBeGreaterThan(20)
    air.wave = () => 0
    await pass(4)
    frames.mockClear()
    await pass(0.5)
    expect(frames).not.toHaveBeenCalled()
    drumming(2)
    await pass(0.5)
    expect(frames).toHaveBeenCalled()
  })

  it('is there and moves after hydration', async () => {
    drumming(2)
    const drawn = fakeCanvases()
    sizeOf(300, 150)
    const page = <Dotzy>{await heard({ label: 'My song' })}</Dotzy>
    const box = document.body.appendChild(document.createElement('div'))
    box.innerHTML = renderToString(page)
    const root = await act(async () => hydrateRoot(box, page))
    await pass(0.3)
    const picture = () => JSON.stringify(drawn(screen.getByRole('img', { name: 'My song' }), 30))
    const before = picture()
    await pass(0.2)
    expect(before).not.toBe('[]')
    expect(picture()).not.toBe(before)
    act(() => root.unmount())
    box.remove()
  })

  it('keeps still in calm motion and shows how loud it is', async () => {
    const drawn = fakeCanvases()
    sizeOf(300, 150)
    const page = await heard()
    render(<Dotzy motion="calm">{page}</Dotzy>)
    await pass(0.3)
    const ink = () => drawn(screen.getByRole('img'), 30).reduce((sum, { ink }) => sum + ink, 0)
    const silent = ink()
    drumming(2)
    await pass(2)
    expect(ink()).toBeGreaterThan(silent * 1.05)
    expect(screen.queryByRole('button', { name: /moving dots/ })).toBeNull()
  })

  it('has a button that stops the movement', async () => {
    drumming(2)
    render(await heard())
    await pass(0.2)
    press('Stop the moving dots')
    expect(screen.getByRole('button', { name: 'Let the dots move' })).toBeTruthy()
  })
})
