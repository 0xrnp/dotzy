import { type ComponentPropsWithoutRef, useEffect, useRef } from 'react'
import { Board } from '../engine/board'
import type { Signal } from '../engine/signal'
import { Wire as EngineWire, type Tone, type WireOptions } from '../engine/wire'
import { useDotwork } from '../look/provider'
import './wire.css'

export interface WireProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  signal?: Signal | undefined
  /** Lit share from 0 to 1, when the length is known. */
  value?: number | undefined
  /** Lit share per second. Eases when left out. */
  rate?: number | undefined
  /**
   * Its own colour: one of the theme, such as `good`, or any CSS colour. A wire that is strained or
   * broken keeps the colour of that.
   */
  color?: Tone | undefined
  options?: Partial<WireOptions> | undefined
}

/**
 * A straight wire that fills its box. It is decoration for assistive
 * technology, so the component around it must say the same thing in text.
 */
export function Wire({
  signal = 'idle',
  value,
  rate = 0,
  color,
  options,
  className,
  ...rest
}: WireProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const held = useRef<{ wire: EngineWire; board: Board } | null>(null)
  const { motion, revision } = useDotwork()
  const optionsKey = JSON.stringify(options ?? {})
  const latest = useRef({ motion, signal, value, color })
  latest.current = { motion, signal, value, color }

  useEffect(() => {
    if (!canvas.current) return
    const wire = new EngineWire(JSON.parse(optionsKey) as Partial<WireOptions>)
    const now = latest.current
    wire.color = now.color
    wire.show(now.signal, now.value)
    wire.jump()
    const board = new Board(canvas.current, { wires: [wire], motion: now.motion })
    held.current = { wire, board }
    return () => {
      board.destroy()
      held.current = null
    }
  }, [optionsKey])

  useEffect(() => {
    held.current?.board.update({ motion })
  }, [motion])

  useEffect(() => {
    held.current?.board.refresh(revision)
  }, [revision])

  useEffect(() => {
    if (!held.current) return
    held.current.wire.color = color
    held.current.wire.rate = rate
    held.current.wire.show(signal, value)
    held.current.board.wake()
  }, [signal, value, rate, color])

  return (
    <span
      {...rest}
      aria-hidden="true"
      data-signal={signal}
      className={className ? `dw-wire ${className}` : 'dw-wire'}
    >
      <canvas ref={canvas} />
    </span>
  )
}
