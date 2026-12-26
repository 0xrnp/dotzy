import { type ComponentPropsWithoutRef, type MouseEvent, useEffect, useRef } from 'react'
import type { Tone } from '../engine/wire'
import { followFinger } from '../look/finger'
import { useDotzy } from '../look/provider'
import type { DotFieldPattern } from './pattern'
import { FieldStage } from './stage'
import './dot-field.css'

export interface DotFieldProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  /** What moves by itself, in `lively` motion only. */
  pattern?: DotFieldPattern | undefined
  /** Pixels from one dot to the next, 4 at the least. */
  gap?: number | undefined
  /** One of the theme, such as `accent`, or any CSS colour. */
  color?: Tone | undefined
}

/**
 * A quiet field of dots behind its children. It swells around the pointer, sends a ring out from a
 * press, and steps back behind words. Everything in it works as without it.
 */
export function DotField({
  pattern = 'still',
  gap = 16,
  color = 'ink',
  className,
  children,
  onPointerMove,
  onPointerLeave,
  onClick,
  onPointerCancel,
  ...rest
}: DotFieldProps) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<FieldStage | null>(null)
  const { motion, revision } = useDotzy()
  const first = useRef({ look: { pattern, gap, color }, motion })

  useEffect(() => {
    if (!box.current || !canvas.current) return
    const { look, motion } = first.current
    stage.current = new FieldStage(box.current, canvas.current, look, motion)
    return () => {
      stage.current?.destroy()
      stage.current = null
    }
  }, [])

  useEffect(() => stage.current?.setLook({ pattern, gap, color }), [pattern, gap, color])
  useEffect(() => stage.current?.setMotion(motion), [motion])
  useEffect(() => stage.current?.refresh(revision), [revision])

  // It answers a click with dots and does nothing more, so the keyboard has nothing to miss here.
  const byHand = {
    onClick: (event: MouseEvent<HTMLDivElement>) => {
      onClick?.(event)
      // Not the keyboard on what is in it, and not the end of selecting words.
      if (event.detail === 0 || getSelection()?.isCollapsed === false) return
      stage.current?.press({ x: event.clientX, y: event.clientY })
    },
  }
  return (
    <div
      {...rest}
      ref={box}
      className={className ? `dz-dot-field ${className}` : 'dz-dot-field'}
      onPointerMove={(event) => {
        onPointerMove?.(event)
        // A finger is followed by its touch events.
        if (event.pointerType !== 'touch')
          stage.current?.point({ x: event.clientX, y: event.clientY })
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event)
        stage.current?.point(null)
      }}
      onPointerCancel={(event) => {
        onPointerCancel?.(event)
        stage.current?.point(null)
      }}
      {...followFinger((at) => stage.current?.point(at && { x: at.clientX, y: at.clientY }), rest)}
      {...byHand}
    >
      <span className="dz-dot-field-dots" aria-hidden="true">
        <canvas ref={canvas} />
      </span>
      {children}
    </div>
  )
}
