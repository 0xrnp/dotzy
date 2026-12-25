import { expect, it } from 'vitest'
import { Changes, meet } from './changes'
import { makeTrack } from './geometry'
import { Wire } from './wire'

const drawing = (count = 40) =>
  Array.from({ length: count }, (_, i) => {
    const wire = new Wire()
    wire.track = makeTrack([
      [0, i * 200],
      [100, i * 200],
    ])
    return wire
  })

it('draws everything first, then only what changed', () => {
  const wires = drawing()
  const changes = new Changes()
  expect(changes.take(wires)).toBeNull()
  expect(changes.take(wires)).toEqual([])

  const busy = wires[3]
  busy?.jump({ flow: 1 })
  const [area, ...more] = changes.take(wires) ?? []
  expect(more).toEqual([])
  expect(area?.[1]).toBeLessThan(600)
  expect(area?.[3]).toBeGreaterThan(600)
  expect(area?.[3]).toBeLessThan(800)
  if (busy) busy.phase = 0.5
  expect(changes.take(wires)).toHaveLength(1)
  expect(changes.take(wires)).toEqual([])
})

it('clears the place that a wire has left', () => {
  const wires = drawing()
  const changes = new Changes()
  changes.take(wires)
  const moved = wires[0]
  if (moved)
    moved.track = makeTrack([
      [500, 3100],
      [600, 3100],
    ])
  const areas = changes.take(wires) ?? []
  expect(areas).toHaveLength(2)
  expect(areas.some((area) => meet(area, [0, 0, 100, 0]))).toBe(true)
  expect(areas.some((area) => meet(area, [500, 3100, 600, 3100]))).toBe(true)
})

it('gives areas that are apart, so nothing is drawn twice', () => {
  const wires = drawing()
  const changes = new Changes()
  changes.take(wires)
  for (const i of [4, 6, 5, 20]) {
    const wire = wires[i]
    if (wire)
      wire.track = makeTrack([
        [0, i * 60],
        [100, i * 60],
      ])
  }
  const areas = changes.take(wires) ?? []
  areas.forEach((a, i) => {
    for (const b of areas.slice(i + 1)) expect(meet(a, b)).toBe(false)
  })
  expect(areas.length).toBeGreaterThan(1)
})

it('draws everything when that is simpler', () => {
  const few = drawing(5)
  const changes = new Changes()
  changes.take(few)
  expect(changes.take(few)).toBeNull()

  const wires = drawing()
  changes.take(wires)
  // Sparks fly further than the wire.
  wires[1]?.jump({ snap: 1 })
  expect(changes.take(wires)).toBeNull()
  for (const wire of wires) wire.jump({ lit: 1 })
  expect(changes.take(wires)).toBeNull()
  // One is gone, and nothing says where it was.
  expect(changes.take(wires.slice(1))).toBeNull()
  expect(changes.take(wires.slice(1))).toEqual([])
  changes.forget()
  expect(changes.take(wires.slice(1))).toBeNull()
})
