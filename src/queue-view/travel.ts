import { type RefCallback, useLayoutEffect, useRef } from 'react'
import { makeTrack, type Point, spotAt } from '../engine/geometry'
import { useDotwork } from '../look/provider'
import { between } from '../picture/geometry'
import type { Plan } from '../picture/stage'
import type { Route } from './spots'

/** The time and the curve with which a `Diagram` brings a node to its new place. */
const GLIDE = 600
const ease = (t: number) => 1 - (1 - t) ** 3
const PIECES = 24

/**
 * How far something on its way along `path` is from its node, which a `Diagram` moves in a straight
 * line from `from` to `to`.
 */
export function detour(from: Point, path: readonly Point[], to: Point): Point[] {
  const track = makeTrack([...path, to])
  const spot = { x: 0, y: 0, nx: 0, ny: 0 }
  return Array.from({ length: PIECES + 1 }, (_, i): Point => {
    const t = ease(i / PIECES)
    spotAt(track, track.length * t, spot)
    const [x, y] = between(from, to, t)
    return [spot.x - x, spot.y - y]
  })
}

export interface Travel {
  /** Keeps the plan of a `Diagram`, and hands it on. */
  keep: (plan: Plan) => Plan
  /** For what is inside a node that travels. */
  ref: (name: string) => RefCallback<HTMLElement>
}

/**
 * Lets items follow the wires to their new places, instead of the straight way that a `Diagram`
 * takes. `routes` belongs to the frame, and a new frame sends the items off.
 */
export function useTravel(frame: unknown, routes: ReadonlyMap<string, Route>): Travel {
  const { motion } = useDotwork()
  const plan = useRef<Plan | null>(null)
  const elements = useRef(new Map<string, HTMLElement>())
  const shown = useRef(frame)

  // The diagram inside has run its own effect by now, and its nodes are still where they were.
  useLayoutEffect(() => {
    if (shown.current === frame) return
    shown.current = frame
    if (motion === 'off') return
    for (const [item, route] of routes) {
      const element = elements.current.get(item)
      const node = element?.closest<HTMLElement>('[data-node]')
      const to = plan.current?.nodes.get(node?.dataset.node ?? '')
      const [x, y] = (node?.style.transform.match(/-?[\d.]+/g) ?? []).map(Number)
      if (!element || !to || x === undefined || y === undefined) continue
      const path = route.wires.flatMap((wire) => plan.current?.paths.get(wire) ?? [])
      const start =
        route.from === undefined ? [[x, y] as const] : [plan.current?.nodes.get(route.from)]
      const way = detour(
        [x, y],
        [...start, ...(route.reversed ? path.toReversed() : path)].filter(
          (point) => point !== undefined,
        ),
        to,
      )
      element.animate?.(
        way.map(([dx, dy]) => ({ translate: `${dx}px ${dy}px` })),
        { duration: GLIDE },
      )
    }
  })

  return {
    keep: (next) => {
      plan.current = next
      return next
    },
    ref: (name) => (element) => {
      if (element) elements.current.set(name, element)
      return () => {
        elements.current.delete(name)
      }
    },
  }
}
