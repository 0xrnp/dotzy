import { type ComponentPropsWithoutRef, useEffect, useRef } from 'react'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { useDotwork } from '../look/provider'
import { TextStage } from './stage'
import './wire-text.css'

export interface WireTextProps extends Omit<ComponentPropsWithoutRef<'h1'>, 'children'> {
  /** A few words. A line break starts a new line; otherwise it shrinks to fit its box. */
  children: string
  /** The element. A heading by default. */
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span' | 'div' | undefined
  /** Letters are wires, so they can carry traffic, fray or break. */
  signal?: Signal | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

/** Large text drawn with wires. Set its size and weight with CSS, as for any text. */
export function WireText({
  children,
  as: Element = 'h1',
  signal = 'lit',
  color,
  className,
  ...rest
}: WireTextProps) {
  const box = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<TextStage | null>(null)
  const { motion, revision } = useDotwork()
  const first = useRef({ motion, signal, color })

  useEffect(() => {
    if (!canvas.current) return
    const { motion, signal, color } = first.current
    stage.current = new TextStage(canvas.current, motion, signal, color)
    return () => {
      stage.current?.destroy()
      stage.current = null
    }
  }, [])

  useEffect(() => {
    stage.current?.setMotion(motion)
  }, [motion])
  useEffect(() => {
    stage.current?.refresh(revision)
  }, [revision])
  useEffect(() => {
    stage.current?.signal(signal, color)
  }, [signal, color])

  useEffect(() => {
    const room = box.current
    if (!room) return
    let width = 0
    let current = true
    const write = () => stage.current?.write(children.split('\n'), room.clientWidth)
    const observer = new ResizeObserver(() => {
      if (room.clientWidth === width) return
      width = room.clientWidth
      write()
    })
    observer.observe(room)
    void document.fonts?.ready.then(() => {
      if (current) write()
    })
    return () => {
      current = false
      observer.disconnect()
    }
  }, [children])

  return (
    <Element {...rest} className={className ? `dw-wire-text ${className}` : 'dw-wire-text'}>
      <span className="dw-hidden">{children}</span>
      <span ref={box} className="dw-wire-text-box" aria-hidden="true">
        <canvas
          ref={canvas}
          onPointerMove={(event) => {
            const edge = event.currentTarget.getBoundingClientRect()
            stage.current?.point([event.clientX - edge.left, event.clientY - edge.top])
          }}
          onPointerLeave={() => stage.current?.point(null)}
        />
      </span>
    </Element>
  )
}
