import { curve, type Point } from '../engine/geometry'
import { curveDown } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'

export const APP = 'app'
export const WISH = 'wish'
export const CACHE = 'cache'
export const HEAD = 'head'
export const STORE = 'store'
export const FRONT = 'front'
export const BACK = 'back'
export const keyOf = (key: string) => `key ${key}`

export interface CacheShape {
  /** Places that are drawn. */
  places: number
  /** The place of every key. One that has just left has the last place and one more. */
  keys: ReadonlyMap<string, number>
  /** The place that the answer comes from, when it is in the cache. */
  hit: number | undefined
  /** The wire in front runs towards the one who asks. */
  answers: boolean
  /** The wire behind runs towards the cache. */
  loads: boolean
}

/** Space between two places, and around them. The CSS has them too. */
export const GAP = 6
const PAD = 7
const EDGE = 8
const AWAY = 8
const BESIDE = 8
const NEAR = { least: 72, most: 150 }
/** The way to the slow store is the long one. */
const FAR = { least: 120, most: 400 }
const DROP = { near: 52, far: 84 }

/** Who asks, the cache and the slow store from left to right, or from top to bottom. */
export function arrangeCache(shape: CacheShape, sizes: Sizes, room: number): Plan {
  const { places, keys, hit, answers, loads } = shape
  const [app, wish, cache, head, store] = [APP, WISH, CACHE, HEAD, STORE].map(sizes.node)
  const none = { width: 0, height: 0 }
  const [a, w, c, h, s] = [app ?? none, wish ?? none, cache ?? none, head ?? none, store ?? none]
  const row = (c.height - 2 * PAD + GAP) / Math.max(1, places)
  const nodes = new Map<string, Point>()
  const paths = new Map<string, readonly Point[]>()
  const wire = (key: string, path: readonly Point[], back: boolean) =>
    paths.set(key, back ? path.toReversed() : path)
  const spare = room - 2 * EDGE - a.width - BESIDE - w.width - c.width - s.width - 4 * AWAY

  let [width, height] = [room, 0]
  let middle: Point
  const placeOf = (at: number) => (at + 0.5) * row - (c.height + GAP) / 2 + PAD
  if (spare >= NEAR.least + FAR.least) {
    const near = Math.min(NEAR.most, NEAR.least + (spare - NEAR.least - FAR.least) * 0.3)
    const far = Math.min(FAR.most, spare - near)
    const left = EDGE + a.width + BESIDE + w.width + 2 * AWAY + near
    width = left + c.width + 2 * AWAY + far + s.width + EDGE
    const top = h.height + 6
    // What leaves falls out of the cache below.
    height = top + c.height + row
    middle = [left + c.width / 2, top + c.height / 2]
    const [, y] = middle
    nodes.set(APP, [EDGE + a.width / 2, y])
    nodes.set(WISH, [EDGE + a.width + BESIDE + w.width / 2, y])
    nodes.set(STORE, [width - EDGE - s.width / 2, y])
    const start: Point = [left - near - AWAY, y]
    const reached = y + (hit === undefined ? 0 : placeOf(hit))
    wire(FRONT, curve(start, [left - AWAY, reached]), answers)
    const end = left + c.width + AWAY
    wire(BACK, curve([end, y], [end + far, y]), loads)
  } else {
    width = Math.max(room, c.width + 2 * EDGE, a.width + BESIDE + w.width + 2 * EDGE)
    const x = width / 2
    const [ask, line] = [a.width + BESIDE + w.width, Math.max(a.height, w.height)]
    nodes.set(APP, [x - ask / 2 + a.width / 2, line / 2])
    nodes.set(WISH, [x + ask / 2 - w.width / 2, line / 2])
    const top = line + AWAY + DROP.near + AWAY + h.height + 6
    middle = [x, top + c.height / 2]
    const end = x + c.width / 2 - 14
    wire(FRONT, curveDown([x + ask / 2 - w.width / 2, line + AWAY], [end, top - AWAY]), answers)
    const under = top + c.height + AWAY
    wire(BACK, curveDown([x, under], [x, under + DROP.far]), loads)
    nodes.set(STORE, [x, under + DROP.far + AWAY + s.height / 2])
    height = under + DROP.far + AWAY + s.height + EDGE
  }

  const [x, y] = middle
  nodes.set(CACHE, middle)
  nodes.set(HEAD, [x - (c.width - h.width) / 2, y - (c.height + h.height) / 2 - 6])
  for (const [key, at] of keys) {
    const { width } = sizes.node(keyOf(key))
    nodes.set(keyOf(key), [x - c.width / 2 + PAD + width / 2, y + placeOf(at)])
  }
  return { width, height, nodes, paths }
}
