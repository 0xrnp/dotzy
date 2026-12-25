import { holdAudio, pageAudio } from '../dot-beat/audio'
import { findPitch, keyOf, windowFor } from './pitch'
import type { HeardAt } from './write-down'

/** Milliseconds from one look at the voice to the next. */
const EVERY = 20
/** Seconds of silence after which a tune is over. */
const OVER = 1.8

/** Follows one voice. It keeps the line of its pitch, and nothing of the sound itself. */
export class Listener {
  readonly line: HeardAt[] = []
  /** When the first tone came, and how many seconds there is room for from there. */
  begin: number | null = null
  readonly room: number
  readonly #stop: () => void
  #loud = 0

  /** Throws for a stream without sound. */
  constructor(stream: MediaStream, room: number, onOver: () => void) {
    this.room = room
    const context = pageAudio()
    if (!context) throw new Error('This browser has no sound.')
    const source = context.createMediaStreamSource(stream)
    const meter = context.createAnalyser()
    const release = holdAudio()
    meter.fftSize = windowFor(context.sampleRate)
    source.connect(meter)
    const wave = new Float32Array(meter.fftSize)
    let last = 0
    const timer = setInterval(() => {
      if (context.state !== 'running') return
      meter.getFloatTimeDomainData(wave)
      const { hertz, loud } = findPitch(wave, context.sampleRate)
      const time = context.currentTime
      this.#loud = loud
      if (hertz > 0) {
        this.begin ??= time
        last = time
      }
      if (this.begin === null) return
      this.line.push({ time, key: hertz > 0 ? keyOf(hertz) : null, loud })
      if (time - last > OVER || time - this.begin > room) onOver()
    }, EVERY)
    this.#stop = () => {
      clearInterval(timer)
      source.disconnect()
      release()
    }
  }

  /** From 0 to 1, for the eye. */
  level = (): number => Math.min(1, Math.sqrt(this.#loud) * 1.6)

  stop(): void {
    this.#stop()
  }
}
