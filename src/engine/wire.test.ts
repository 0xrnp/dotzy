import { describe, expect, it } from 'vitest'
import { curve, makeTrack, spotAt } from './geometry'
import { type Motion, Wire } from './wire'

const run = (wire: Wire, seconds: number, motion: Motion = 'calm') => {
  let moving = true
  for (let t = 0; t < seconds; t += 1 / 60) moving = wire.step(1 / 60, motion)
  return moving
}

describe('Wire', () => {
  it('stops asking for frames once a calm wire has settled', () => {
    const wire = new Wire()
    wire.show('live')
    expect(wire.step(1 / 60, 'calm')).toBe(true)
    expect(run(wire, 2)).toBe(false)
    expect(wire.value.flow).toBe(1)
  })

  it('keeps moving while loading, even in calm motion', () => {
    const wire = new Wire()
    wire.show('busy')
    expect(run(wire, 5)).toBe(true)
  })

  it('lets what works flow for as long as it works', () => {
    const wire = new Wire()
    wire.show('live')
    expect(run(wire, 5, 'lively')).toBe(true)
    const { phase } = wire
    wire.step(1 / 60, 'lively')
    expect(wire.phase).not.toBe(phase)
    wire.show('done')
    expect(run(wire, 5, 'lively')).toBe(false)
  })

  it('rests on trouble that is not work, such as an error under a field', () => {
    const field = new Wire({ still: true })
    field.show('strained')
    expect(run(field, 5, 'lively')).toBe(false)
    expect(field.value.weave).toBe(1)
    for (const signal of ['busy', 'live'] as const) {
      field.show(signal)
      expect(run(field, 5, 'lively')).toBe(true)
    }
  })

  it('keeps a colour of its own until something is wrong', () => {
    const wire = new Wire()
    const colors = (['idle', 'live', 'done', 'strained', 'failed', 'down'] as const).map(
      (signal) => {
        wire.show(signal)
        wire.jump()
        return wire.light
      },
    )
    expect(colors).toEqual(['accent', 'live', 'done', 'strain', 'hot', 'hot'])
    wire.color = '#3fb950'
    wire.show('live')
    wire.jump()
    expect([wire.light, wire.rest]).toEqual(['#3fb950', '#3fb950'])
    for (const [signal, light] of [
      ['failed', 'hot'],
      ['strained', 'strain'],
      ['open', '#3fb950'],
    ] as const) {
      wire.show(signal)
      wire.jump()
      // Half a green wire would say that half of it works.
      expect([wire.light, wire.rest]).toEqual([light, 'ink'])
    }
  })

  it('jumps to the result when motion is off', () => {
    const wire = new Wire()
    wire.show('failed', 0.6)
    expect(wire.step(1 / 60, 'off')).toBe(false)
    expect(wire.value).toMatchObject({ lit: 0.6, snap: 1 })
  })

  it('runs at a fixed rate without passing its target', () => {
    const wire = new Wire()
    wire.rate = 0.5
    wire.show('busy', 0.75)
    run(wire, 1)
    expect(wire.value.lit).toBeCloseTo(0.5, 1)
    run(wire, 3)
    expect(wire.value.lit).toBe(0.75)
  })

  it('tells a failure that stopped here from one that went through', () => {
    const broken = new Wire()
    broken.show('failed')
    broken.jump()
    expect(broken.value).toMatchObject({ lit: 0.5, snap: 1 })
    const passed = new Wire()
    passed.show('down')
    passed.jump()
    expect(passed.value).toMatchObject({ lit: 1, snap: 0 })
    expect([broken.tone, passed.tone]).toEqual(['hot', 'hot'])
  })

  it('dims in place when it returns to idle, then resets', () => {
    const wire = new Wire()
    wire.show('done')
    run(wire, 2)
    wire.show('idle')
    wire.step(1 / 60, 'calm')
    expect(wire.value.lit).toBe(1)
    expect(run(wire, 2)).toBe(false)
    expect(wire.value).toEqual({ lit: 0, flow: 0, snap: 0, weave: 0, bright: 1 })
  })

  it('dims the lit part when the new signal has no reading, instead of running it back', () => {
    const wire = new Wire()
    wire.show('failed')
    run(wire, 2)
    wire.show('live')
    wire.step(1 / 60, 'calm')
    expect(wire.value.lit).toBe(0.5)
    expect(wire.tone).toBe('hot')
    run(wire, 2)
    expect(wire.value).toEqual({ lit: 0, flow: 1, snap: 0, weave: 0, bright: 1 })
    expect(wire.tone).toBe('live')
  })

  it('goes straight to a value of 0 instead of dimming', () => {
    const wire = new Wire()
    wire.rate = 1e6
    wire.show('idle', 0.8)
    run(wire, 1)
    wire.show('idle', 0)
    wire.step(1 / 60, 'calm')
    expect(wire.value).toMatchObject({ lit: 0, bright: 1 })
  })

  it('lights again when work restarts while it is dimming', () => {
    const wire = new Wire()
    wire.show('done')
    run(wire, 2)
    wire.show('idle')
    run(wire, 0.1)
    wire.show('done')
    run(wire, 2)
    expect(wire.value).toMatchObject({ lit: 1, bright: 1 })
  })
})

describe('tracks', () => {
  it('spaces points evenly, so half the length is the middle', () => {
    const track = makeTrack(curve([0, 0], [100, 60]))
    const spot = spotAt(track, track.length / 2, { x: 0, y: 0, nx: 0, ny: 0 })
    expect(spot.x).toBeCloseTo(50, 0)
    expect(spot.y).toBeCloseTo(30, 0)
  })

  it('survives a path with no length', () => {
    const spot = spotAt(makeTrack([[4, 5]]), 10, { x: 0, y: 0, nx: 0, ny: 0 })
    expect(spot).toMatchObject({ x: 4, y: 5 })
  })
})
