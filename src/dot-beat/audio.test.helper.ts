import { vi } from 'vitest'

/** What the test browser has no idea of. Everything is kept, so that a test can look at it. */
class FakeNode {
  readonly context: FakeAudio
  readonly to: unknown[] = []

  constructor(context: FakeAudio) {
    this.context = context
  }
  connect(node: unknown) {
    this.to.push(node)
    return node
  }
  disconnect(node?: unknown) {
    if (node === undefined) this.to.length = 0
    else this.to.splice(this.to.indexOf(node), 1)
  }
}

const param = () => {
  const own = {
    value: 0,
    setValueAtTime: (value: number) => {
      own.value = value
      return own
    },
    linearRampToValueAtTime: () => own,
    exponentialRampToValueAtTime: () => own,
    setTargetAtTime: (value: number) => {
      own.value = value
      return own
    },
    cancelScheduledValues: () => own,
  }
  return own
}

/** The sound that everything hears: a wave and its spectrum, changed by the test. */
export const air = {
  wave: (_time: number, _at: number): number => 0,
  /** In decibels, for a frequency. */
  spectrum: (_time: number, _hertz: number): number => Number.NEGATIVE_INFINITY,
}

class FakeMeter extends FakeNode {
  fftSize = 2048
  smoothingTimeConstant = 0.8
  get frequencyBinCount() {
    return this.fftSize / 2
  }
  getFloatTimeDomainData(into: Float32Array) {
    const { currentTime, sampleRate } = this.context
    for (let i = 0; i < into.length; i++)
      into[i] = air.wave(currentTime, currentTime - (into.length - i) / sampleRate)
  }
  getFloatFrequencyData(into: Float32Array) {
    const { currentTime, sampleRate } = this.context
    for (let i = 0; i < into.length; i++)
      into[i] = air.spectrum(currentTime, (i * sampleRate) / this.fftSize)
  }
}

class FakeTone extends FakeNode {
  type = 'sine'
  readonly frequency = param()
  readonly detune = param()
  readonly startedAt: number[] = []
  stopped = false
  onended: (() => void) | null = null
  start(at = 0) {
    this.startedAt.push(at)
  }
  stop() {
    this.stopped = true
  }
}

const taken = new WeakSet<object>()

export class FakeAudio extends EventTarget {
  static all: FakeAudio[] = []
  /** Whether the browser lets it sound without a press. */
  static allowed = true
  state = 'suspended'
  readonly sampleRate = 48_000
  readonly destination = new FakeNode(this)
  readonly tones: FakeTone[] = []
  readonly gains: (FakeNode & { gain: ReturnType<typeof param> })[] = []
  readonly #start = performance.now()

  constructor() {
    super()
    FakeAudio.all.push(this)
  }
  get currentTime() {
    return (performance.now() - this.#start) / 1000
  }
  #turn(state: string) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
  async resume() {
    if (!FakeAudio.allowed) return new Promise<void>(() => {})
    await null
    if (this.state !== 'running') this.#turn('running')
  }
  async suspend() {
    this.#turn('suspended')
  }
  async close() {
    this.#turn('closed')
  }
  createAnalyser() {
    return new FakeMeter(this)
  }
  createMediaElementSource(element: object) {
    if (taken.has(element)) throw new DOMException('twice', 'InvalidStateError')
    taken.add(element)
    return new FakeNode(this)
  }
  createMediaStreamSource() {
    return new FakeNode(this)
  }
  createGain() {
    const made = Object.assign(new FakeNode(this), { gain: param() })
    this.gains.push(made)
    return made
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(this), { type: '', frequency: param(), Q: param() })
  }
  createDynamicsCompressor() {
    return new FakeNode(this)
  }
  createOscillator() {
    const tone = new FakeTone(this)
    this.tones.push(tone)
    return tone
  }
}

/** Gives the test browser sound. Call it with fake timers on. */
export function fakeAudio() {
  FakeAudio.all = []
  FakeAudio.allowed = true
  air.wave = () => 0
  air.spectrum = () => Number.NEGATIVE_INFINITY
  vi.stubGlobal('AudioContext', FakeAudio)
}

/** For `afterEach`, before the clock is real again. The next test gets a page without any sound. */
export function closeAudio() {
  for (const context of FakeAudio.all) context.state = 'closed'
}

/** An element that says that it plays. The test browser plays nothing. */
export function player(src = '/song.mp3'): HTMLAudioElement {
  const element = document.createElement('audio')
  element.src = src
  let paused = true
  Object.defineProperty(element, 'paused', { get: () => paused })
  element.play = async () => {
    paused = false
    element.dispatchEvent(new Event('play'))
    element.dispatchEvent(new Event('playing'))
  }
  element.pause = () => {
    paused = true
    element.dispatchEvent(new Event('pause'))
  }
  return element
}

/** A microphone that answers when the test says so. */
export function fakeMicrophone() {
  const tracks: (EventTarget & { stop: () => void; stopped: boolean })[] = []
  const makeStream = () => {
    const track = Object.assign(new EventTarget(), {
      stopped: false,
      stop() {
        track.stopped = true
      },
    })
    tracks.push(track)
    const stream = { getTracks: () => [track], getAudioTracks: () => [track] }
    Object.defineProperty(stream, 'active', { get: () => !track.stopped })
    return stream
  }
  let answer = { yes: () => {}, no: (_: string) => {} }
  const ask = vi.fn(
    () =>
      new Promise((resolve, reject) => {
        answer = {
          yes: () => resolve(makeStream()),
          no: (name) => reject(new DOMException('no', name)),
        }
      }),
  )
  vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: ask } })
  return { ask, tracks, yes: () => answer.yes(), no: (name: string) => answer.no(name) }
}
