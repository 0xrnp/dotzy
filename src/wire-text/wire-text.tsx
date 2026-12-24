import { type ComponentPropsWithoutRef, useEffect, useRef } from 'react'
import type { Signal } from '../engine/signal'
import { useLook } from '../look/provider'
import { TextStage } from './stage'
import './wire-text.css'

export interface WireTextProps extends Omit<ComponentPropsWithoutRef<'h1'>, 'children'> {
  /** A few words. A line break starts a new line; otherwise it shrinks to fit its box. */
  children: string
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span' | 'div' | undefined
  /** Letters are wires, so they can carry traffic, fray or break. */
  signal?: Signal | undefined
}

/** Large text drawn with wires. Set its size and weight with CSS, as for any text. */
export function WireText({
  children,
  as: Element = 'h1',
  signal = 'done',
  className,
  ...rest
}: WireTextProps) {
  const box = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<TextStage | null>(null)
  const { look, motion, revision } = useLook()
  const first = useRef({ look, motion, signal })

  useEffect(() => {
    if (!canvas.current) return
    const { look, motion, signal } = first.current
    stage.current = new TextStage(canvas.current, look.painter, motion, signal)
    return () => {
      stage.current?.destroy()
      stage.current = null
    }
  }, [])

  useEffect(() => {
    stage.current?.look(look.painter, motion)
  }, [look, motion])
  useEffect(() => {
    stage.current?.refresh(revision)
  }, [revision])
  useEffect(() => {
    stage.current?.signal(signal)
  }, [signal])

  // The look changes the font, so its name is a reason to write the text again.
  const { name } = look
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
    room.dataset.look = name
    void document.fonts?.ready.then(() => {
      if (current) write()
    })
    return () => {
      current = false
      observer.disconnect()
    }
  }, [children, name])

  return (
    <Element {...rest} className={className ? `ww-wire-text ${className}` : 'ww-wire-text'}>
      <span className="ww-hidden">{children}</span>
      <span ref={box} className="ww-wire-text-box" aria-hidden="true">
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
