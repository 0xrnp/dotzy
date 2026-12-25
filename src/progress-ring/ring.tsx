import { useEffect, useRef } from 'react'
import { Board } from '../engine/board'
import { makeTrack, type Point, type Track } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import { type Tone, Wire, type WireOptions } from '../engine/wire'
import { useDotwork } from '../look/provider'

/** Room outside the ring for its light and for a wire that frays. The style sheet knows it too. */
const ROOM = 14
/** From one dot to the next along a wire. */
const STEP = 3.7

const LARGE: Partial<WireOptions> = { strands: 3, swell: 0, sag: 9, gap: 7, every: 84 }
const SMALL: Partial<WireOptions> = {
  strands: 2,
  weight: 1.5,
  swell: 0,
  sag: 5,
  gap: 5,
  every: 46,
  glow: 9,
  sparks: 0.3,
}

/** Once around from the top, up to one dot before it, so that the two ends are not on each other. */
export function circle(size: number, room = 0): Track {
  const middle = size / 2
  const radius = Math.max(1, middle - room)
  const turn = 2 * Math.PI - STEP / radius
  const steps = 90
  return makeTrack(
    Array.from({ length: steps + 1 }, (_, i): Point => {
      const angle = (i / steps) * turn
      return [middle + radius * Math.sin(angle), middle - radius * Math.cos(angle)]
    }),
  )
}

interface RingProps {
  size: number
  signal: Signal
  value: number | undefined
  color: Tone | undefined
}

/** The wire of `Progress`, bent into a ring. For the eye only. */
export function Ring({ size, signal, value, color }: RingProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const held = useRef<{ wire: Wire; board: Board } | null>(null)
  const { motion, revision } = useDotwork()
  const small = size < 72
  const latest = useRef({ motion, signal, value, color })
  latest.current = { motion, signal, value, color }

  useEffect(() => {
    if (!canvas.current) return
    const now = latest.current
    const wire = new Wire(small ? SMALL : LARGE)
    wire.color = now.color
    wire.show(now.signal, now.value)
    wire.jump()
    const board = new Board(canvas.current, {
      wires: [wire],
      motion: now.motion,
      tracks: (width) => [circle(width, ROOM + (small ? 3 : 5))],
    })
    held.current = { wire, board }
    return () => {
      board.destroy()
      held.current = null
    }
  }, [small])

  useEffect(() => held.current?.board.update({ motion }), [motion])
  useEffect(() => held.current?.board.refresh(revision), [revision])
  useEffect(() => {
    if (!held.current) return
    held.current.wire.color = color
    held.current.wire.show(signal, value)
    held.current.board.wake()
  }, [signal, value, color])

  return (
    <span className="dw-ring-wire" aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}
