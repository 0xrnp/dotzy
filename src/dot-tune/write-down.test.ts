import { describe, expect, it } from 'vitest'
import { dice } from '../dot-beat/sound.test.helper'
import { findPitch, hertzOf, keyOf, windowFor } from './pitch'
import { scaleNotes, type TuneScale } from './tune'
import { findTones, type HeardAt, writeDown } from './write-down'

const RATE = 48_000
/** Seconds between two readings, as in the component. */
const HOP = 0.02

type Voice = (phase: number) => number
const whistle: Voice = Math.sin
const hum: Voice = (at) => Math.sin(at) + 0.6 * Math.sin(2 * at + 1) + 0.4 * Math.sin(3 * at + 2)

/** A voice that follows `keyAt`, which says `null` where it is silent. */
function sing(seconds: number, keyAt: (time: number) => number | null, voice: Voice, hiss = 0.003) {
  const roll = dice(3)
  let phase = 0
  let loud = 0
  return Float32Array.from({ length: seconds * RATE }, (_, i) => {
    const key = keyAt(i / RATE)
    if (key !== null) phase += (2 * Math.PI * hertzOf(key)) / RATE
    loud += ((key === null ? 0 : 0.2) - loud) * 0.004
    return loud * voice(phase) + (roll() * 2 - 1) * hiss
  })
}

function hear(sound: Float32Array): HeardAt[] {
  const size = windowFor(RATE)
  const heard: HeardAt[] = []
  for (let end = size; end <= sound.length; end += HOP * RATE) {
    const { hertz, loud } = findPitch(sound.subarray(end - size, end), RATE)
    heard.push({ time: end / RATE, key: hertz > 0 ? keyOf(hertz) : null, loud })
  }
  return heard
}

const board = (steps = 16, scale: TuneScale = 'major') => ({
  steps,
  usual: 0.3,
  scale,
  home: 60,
  rows: scaleNotes(scale, 60),
})
/** Each key for so many seconds. */
const melody =
  (keys: readonly (number | null)[], each: number, after = 0.3) =>
  (time: number) => {
    const at = Math.floor((time - after) / each)
    return time < after ? null : (keys[at] ?? null)
  }

describe('the pitch', () => {
  it.each([
    ['a whistle', whistle],
    ['a hum', hum],
  ])('of %s is right from 110 to 880 hertz, to a hundredth of a key', (_, voice) => {
    for (let key = 45; key <= 81; key += 1.7) {
      const found = findPitch(sing(0.1, () => key, voice, 0).subarray(-2048), RATE)
      expect(Math.abs(keyOf(found.hertz) - key)).toBeLessThan(0.01)
    }
  })

  it('stays within a fifth of a key in a noisy room, and up to a high whistle', () => {
    for (let key = 45; key <= 100; key += 2.3) {
      const found = findPitch(sing(0.1, () => key, hum, 0.05).subarray(-2048), RATE)
      expect(Math.abs(keyOf(found.hertz) - key)).toBeLessThan(0.2)
    }
  })

  it('is none in noise and in silence', () => {
    expect(hear(sing(0.6, () => null, hum, 0.3)).every(({ key }) => key === null)).toBe(true)
    expect(hear(sing(0.6, () => null, hum, 0)).every(({ key }) => key === null)).toBe(true)
  })
})

describe('writing it down', () => {
  it('writes a hummed tune in its steps and lengths', () => {
    const heard = hear(sing(3.4, melody([60, 62, 64, 67, 67, 64, 60], 0.4), hum))
    const { notes, step } = writeDown(findTones(heard), board())
    expect(notes.map(({ note }) => note)).toEqual([60, 62, 64, 67, 64, 60])
    expect(notes.map(({ step }) => step)).toEqual([0, 1, 2, 3, 5, 6])
    expect(notes.map(({ length }) => length)).toEqual([1, 1, 1, 2, 1, 1])
    expect(Math.abs(step - 0.4)).toBeLessThan(0.02)
  })

  it('keeps the shape of one that is sung in another key, too high and out of tune', () => {
    const keys = [60, 62, 64, 67, 64, 60].map((key) => key + 12 + 6 + 0.5)
    const heard = hear(sing(2.9, melody(keys, 0.4), whistle))
    const { notes } = writeDown(findTones(heard), board())
    const first = notes[0]?.note ?? 0
    expect(notes.map(({ note }) => note - first)).toEqual([0, 2, 4, 7, 4, 0])
    expect(notes.every(({ note }) => note >= 60 && note <= 84)).toBe(true)
  })

  it('hears a voice between two keys as in tune with itself', () => {
    const tones = [60.45, 62.55, 64.45, 67.55].map((key, i) => ({
      from: i * 0.4,
      to: i * 0.4 + 0.35,
      key,
    }))
    const { notes } = writeDown(tones, board())
    const first = notes[0]?.note ?? 0
    expect(notes.map(({ note }) => note - first)).toEqual([0, 2, 4, 7])
  })

  it.each([5, 6])('hears one tone where a voice trembles %i times a second', (times) => {
    const keys = [60, 62, 64, 67, 64, 60]
    const plain = melody(keys, 0.4)
    const trembles = (time: number) => {
      const key = plain(time)
      return key === null ? null : key + 0.6 * Math.sin(2 * Math.PI * times * time)
    }
    const { notes } = writeDown(findTones(hear(sing(2.9, trembles, hum))), board())
    expect(notes.map(({ note }) => note)).toEqual(keys)
  })

  it('tells two of the same apart when the voice stops between them', () => {
    const twice = (time: number) => (time % 0.4 > 0.28 ? null : 64)
    const { notes } = writeDown(findTones(hear(sing(1.6, twice, hum))), board())
    expect(notes).toHaveLength(4)
  })

  it('writes the ends of a slide and not its way', () => {
    const slide = (time: number) => 60 + 7 * Math.max(0, Math.min(1, (time - 0.5) / 0.25))
    const tones = findTones(hear(sing(1.4, slide, hum)))
    expect(tones.map(({ key }) => Math.round(key))).toEqual([60, 67])
  })

  it('writes nothing in silence, and nothing beside the board', () => {
    expect(writeDown(findTones(hear(sing(0.5, () => null, hum))), board()).notes).toEqual([])
    const long = Array.from({ length: 40 }, (_, i) => ({ from: i, to: i + 0.9, key: 60 + (i % 3) }))
    const { notes } = writeDown(long, board(8))
    expect(notes.length).toBeGreaterThan(0)
    expect(notes.every(({ step, length }) => step + length <= 8)).toBe(true)
  })
})
