import { describe, expect, it } from 'vitest'
import { BeatFinder } from './beat'
import { click, drum, every, mix, noise, RATE, silence, spectrumAt } from './sound.test.helper'

/** Seconds of every beat, and the tempo at the end, at this many frames in a second. */
function listen(sound: Float32Array, frames = 60) {
  const finder = new BeatFinder()
  const beats: number[] = []
  for (let time = 0; time < sound.length / RATE; time += 1 / frames) {
    const spectrum = spectrumAt(sound, Math.round(time * RATE))
    if (finder.hear(spectrum, RATE / 2048, time) > 0) beats.push(time)
  }
  return { beats, tempo: finder.tempo }
}

/** How many of the beats that were made were found in time, and how many were found beside them. */
function compare(beats: readonly number[], period: number, after: number, seconds: number) {
  const made = Array.from(
    { length: Math.floor((seconds - after - 0.1) / period) + 1 },
    (_, i) => after + i * period,
  )
  const found = made.filter((at) => beats.some((beat) => beat > at - 0.02 && beat < at + 0.09))
  return {
    made: made.length,
    missed: made.length - found.length,
    extra: beats.length - found.length,
  }
}

describe('finding the beat', () => {
  it.each([90, 120, 150])('hears clicks at %i a minute, loud, quiet and in noise', (tempo) => {
    const period = 60 / tempo
    const clean = every(period, 7, click(0.8), 0.5)
    for (const sound of [clean.map((at) => at / 80), mix(clean, noise(7, 0.05))]) {
      const heard = listen(sound, 45)
      const { missed, extra } = compare(heard.beats, period, 0.5, 7)
      expect(missed).toBeLessThanOrEqual(1)
      expect(extra).toBeLessThanOrEqual(1)
      expect(heard.tempo).toBeGreaterThan(tempo - 1.5)
      expect(heard.tempo).toBeLessThan(tempo + 1.5)
    }
  })

  it.each([58, 200])('hears a drum as slow or as fast as %i a minute', (tempo) => {
    const heard = listen(every(60 / tempo, 7, drum(0.6)), 45)
    expect(Math.abs((heard.tempo ?? 0) - tempo)).toBeLessThan(2)
    expect(compare(heard.beats, 60 / tempo, 0, 7).missed).toBeLessThanOrEqual(1)
  })

  it('hears a drum under chords and between hats, also at 30 frames a second', () => {
    const period = 60 / 128
    const chord = silence(7).map((_, i) => 0.1 * Math.sin((i / RATE) * 2 * Math.PI * 220))
    const hat = every(period, 7, (at) => (at < 0.03 ? 0.05 * Math.sin(at * 47_000) : 0), period / 2)
    const song = mix(every(period, 7, drum(0.6)), hat, chord)
    for (const frames of [30, 60]) {
      const { beats, tempo } = listen(song, frames)
      const { missed, extra } = compare(beats, period, 0, 7)
      expect(missed).toBeLessThanOrEqual(1)
      expect(extra).toBeLessThanOrEqual(1)
      expect(Math.abs((tempo ?? 0) - 128)).toBeLessThan(2)
    }
  })

  it('finds none in silence, in even noise, and in a tone that is held', () => {
    expect(listen(silence(3)).beats).toEqual([])
    const tone = silence(3).map((_, i) => 0.3 * Math.sin((i / RATE) * 2 * Math.PI * 220))
    for (const sound of [noise(5, 0.3), noise(5, 0.01), tone]) {
      const { beats, tempo } = listen(sound)
      // Where it begins is a rise as well.
      expect(beats.filter((at) => at > 0.2)).toEqual([])
      expect(tempo).toBeNull()
    }
  })
})
