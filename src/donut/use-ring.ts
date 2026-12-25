import { type RefObject, useEffect, useRef } from 'react'
import { useDotwork } from '../look/provider'
import { type Arc, Ring } from './ring'

/** Keeps a canvas showing `arcs` with the colours around it. */
export function useRing(
  canvas: RefObject<HTMLCanvasElement | null>,
  arcs: readonly Arc[],
  picked: string | null = null,
  straight = false,
): void {
  const { motion, revision } = useDotwork()
  const ring = useRef<Ring | null>(null)
  const latest = useRef({ arcs, motion })
  latest.current = { arcs, motion }

  useEffect(() => {
    if (!canvas.current) return
    const made = new Ring(canvas.current, latest.current.motion, straight)
    ring.current = made
    return () => {
      made.destroy()
      ring.current = null
    }
  }, [canvas, straight])

  useEffect(() => ring.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => ring.current?.update(arcs), [arcs])
  useEffect(() => ring.current?.pick(picked), [picked])
}
