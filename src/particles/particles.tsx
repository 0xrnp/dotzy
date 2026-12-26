import { type ComponentPropsWithoutRef, type MouseEvent, useEffect, useRef } from 'react'
import type { Tone } from '../engine/wire'
import { followFinger } from '../look/finger'
import { useDotzy } from '../look/provider'
import { type ParticlePattern, ParticleStage } from './stage'
import './particles.css'

export interface ParticlesProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  /**
   * `net` joins dots that come near each other, and lights run through it. `stars` drift and form
   * a figure around the pointer. `snow` falls and lies on the ground. `flow` is a stream.
   */
  pattern?: ParticlePattern | undefined
  /** How many dots, 400 at the most. As many as suit the size when left out. */
  count?: number | undefined
  /** How fast it moves by itself: 2 is twice as fast, and 0 only answers the pointer. */
  speed?: number | undefined
  /** Pixels between two dots that a `net` still joins. Suits the number of dots when left out. */
  reach?: number | undefined
  /**
   * Colour of the dots and their light: one of the theme, such as `accent`, or any CSS colour. When
   * left out, the dots are as the text and the light is the accent.
   */
  color?: Tone | undefined
}

/**
 * Moving dots behind its children. They answer the pointer and a press, and step back behind words.
 * Everything in it works as without it.
 */
export function Particles({
  pattern = 'net',
  count,
  speed = 1,
  reach,
  color,
  className,
  children,
  onPointerMove,
  onPointerLeave,
  onClick,
  onPointerCancel,
  ...rest
}: ParticlesProps) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ParticleStage | null>(null)
  const { motion, revision } = useDotzy()
  const first = useRef({ look: { pattern, count, speed, reach, color }, motion })

  useEffect(() => {
    if (!box.current || !canvas.current) return
    const { look, motion } = first.current
    const made = new ParticleStage(box.current, canvas.current, look, motion)
    stage.current = made
    return () => {
      made.destroy()
      stage.current = null
    }
  }, [])

  useEffect(
    () => stage.current?.setLook({ pattern, count, speed, reach, color }),
    [pattern, count, speed, reach, color],
  )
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
      className={className ? `dz-particles ${className}` : 'dz-particles'}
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
      <span className="dz-particles-dots" aria-hidden="true">
        <canvas ref={canvas} />
      </span>
      {children}
    </div>
  )
}
