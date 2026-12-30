import { expect, it, vi } from 'vitest'
import { Board } from '../engine/board'
import type { Wire } from '../engine/wire'
import { Stage } from './stage'

it('keeps every wire on its own path when a link comes between others', () => {
  const canvas = document.createElement('canvas')
  Object.defineProperties(canvas, { clientWidth: { value: 100 }, clientHeight: { value: 100 } })
  const tell = vi.spyOn(Board.prototype, 'update')
  const [view, sheet] = [document.createElement('div'), document.createElement('div')]
  const stage = new Stage({ view, sheet, canvas }, 'off')
  const levels = { a: 10, b: 20, c: 30 }
  const show = (keys: readonly (keyof typeof levels)[]) =>
    stage.show({
      nodes: new Map(),
      labels: new Map(),
      heads: new Map(),
      focus: [],
      links: keys.map((key) => ({
        key,
        from: key,
        to: `${key}2`,
        look: { signal: 'idle', strands: 3 },
      })),
      place: () => ({
        width: 100,
        height: 100,
        nodes: new Map(),
        paths: new Map(
          keys.map((key) => [
            key,
            [
              [0, levels[key]],
              [100, levels[key]],
            ],
          ]),
        ),
      }),
    })
  const wires = () => tell.mock.calls.findLast(([{ wires }]) => wires)?.[0].wires ?? []
  const level = (wire: Wire | undefined) => wire?.track?.points[0]?.[1]

  show(['a', 'c'])
  const [a, c] = wires()
  show(['a', 'b', 'c'])
  const b = wires().find((wire) => wire !== a && wire !== c)
  show(['a', 'b', 'c'])
  // Any new layout, such as after a zoom.
  stage.setMotion('off')
  expect([a, b, c].map(level)).toEqual([10, 20, 30])
  stage.destroy()
})
