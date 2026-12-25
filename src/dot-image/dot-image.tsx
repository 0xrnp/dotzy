import { Toggle } from '@base-ui/react/toggle'
import { type ComponentPropsWithoutRef, useCallback, useEffect, useRef, useState } from 'react'
import type { Tone } from '../engine/wire'
import { useDotwork } from '../look/provider'
import { useLive } from '../look/use-live'
import { ImageStage } from './stage'
import './dot-image.css'

export interface DotImageProps
  extends Omit<ComponentPropsWithoutRef<'img'>, 'children' | 'color' | 'src' | 'alt'> {
  /**
   * From your own address, or from one that allows others to read it (then add `crossOrigin`).
   * Any other picture is shown as it is.
   */
  src: string
  /** What the picture shows. Empty for a picture that says nothing. */
  alt: string
  /** About how many dots from left to right. Fewer on a narrow page, where they would be too small. */
  columns?: number | undefined
  /** One colour for all dots, or `own` for the colours of the picture. */
  color?: Tone | 'own' | undefined
  /** `point` lets the picture through around the pointer. `press` also shows all of it on a press. */
  reveal?: 'point' | 'press' | undefined
  /** Names the button of `press`. */
  revealLabel?: string | undefined
}

/** A picture made of dots, larger where there is more light, or more ink on a light page. */
export function DotImage({
  src,
  alt,
  columns = 72,
  color = 'accent',
  reveal = 'point',
  revealLabel = 'Show the picture without dots',
  className,
  onLoad,
  onError,
  ...rest
}: DotImageProps) {
  const live = useLive()
  // In the HTML of a server the picture was already there, and turns into dots. Otherwise it waits.
  const [wasThere] = useState(!live)
  const image = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ImageStage | null>(null)
  const [shown, setShown] = useState<'waiting' | 'dots' | 'plain'>('waiting')
  const [whole, setWhole] = useState(false)
  const press = useRef<{ x: number; y: number } | null>(null)
  const { motion, revision } = useDotwork()
  const latest = useRef({ look: { columns, color }, whole, motion })
  latest.current = { look: { columns, color }, whole, motion }

  const draw = useCallback((look = latest.current.look) => {
    const { whole } = latest.current
    if (!stage.current || !image.current?.complete) return
    if (image.current.naturalWidth === 0) setShown('plain')
    else setShown(stage.current.draw(look, whole) ? 'dots' : 'plain')
  }, [])

  useEffect(() => {
    if (!live || !canvas.current || !image.current) return
    const { look, motion } = latest.current
    stage.current = new ImageStage(canvas.current, image.current, { look, motion, wasThere })
    const observer = new ResizeObserver(() => draw())
    observer.observe(image.current)
    // A picture that does not fill its box can move with it.
    if (image.current.parentElement) observer.observe(image.current.parentElement)
    return () => {
      observer.disconnect()
      stage.current?.destroy()
      stage.current = null
    }
  }, [live, wasThere, draw])

  useEffect(() => stage.current?.setMotion(motion), [motion])
  useEffect(() => {
    stage.current?.refresh(revision)
    draw({ columns, color })
  }, [revision, columns, color, draw])
  useEffect(() => stage.current?.turn(whole, press.current), [whole])

  return (
    <span
      className={className ? `dw-dot-image ${className}` : 'dw-dot-image'}
      data-shown={live && !(wasThere && shown === 'waiting') ? shown : undefined}
      onPointerMove={({ clientX, clientY }) => stage.current?.point({ x: clientX, y: clientY })}
      onPointerLeave={() => stage.current?.point(null)}
      onPointerCancel={() => stage.current?.point(null)}
    >
      <img
        {...rest}
        ref={image}
        src={src}
        alt={alt}
        onLoad={(event) => {
          onLoad?.(event)
          draw()
        }}
        onError={(event) => {
          onError?.(event)
          setShown('plain')
        }}
      />
      {live ? (
        <span className="dw-dot-image-dots" aria-hidden="true">
          <canvas ref={canvas} />
        </span>
      ) : null}
      {reveal === 'press' && shown === 'dots' ? (
        <Toggle
          className="dw-dot-image-press"
          aria-label={revealLabel}
          pressed={whole}
          onPressedChange={setWhole}
          onClick={({ clientX, clientY, detail }) => {
            // A key has no place, so the picture opens from its middle.
            press.current = detail === 0 ? null : { x: clientX, y: clientY }
          }}
        />
      ) : null}
    </span>
  )
}
