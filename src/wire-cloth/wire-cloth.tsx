import { type ComponentPropsWithoutRef, useEffect, useRef, useState } from 'react'
import { within } from '../dot-morph/scene'
import { type DotMorphShape, gapFor, labelOf, readShape } from '../dot-morph/shape'
import { paperOf } from '../dot-morph/sheet'
import { StillPicture } from '../dot-morph/still'
import { Turn } from '../dot-morph/turn'
import { useScene } from '../dot-morph/use-scene'
import { readPalette } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import type { WireClothHang } from './cloth'
import { Net, type NetLook } from './net'
import './wire-cloth.css'

export interface WireClothProps
  extends Omit<ComponentPropsWithoutRef<'figure'>, 'children' | 'color'> {
  /** Says what it is. That of the shape when left out. */
  label?: string | undefined
  /** What is on it: large words, a picture or a path, as in a `DotMorph`. A bare net when left out. */
  shape?: DotMorphShape | undefined
  /** How it hangs: on a rail, as a flag on a pole, or by two corners. */
  hang?: WireClothHang | undefined
  /** How strong the wind is: 0 is none, 1 a light one, and 2 the most. It blows in `lively` motion only. */
  wind?: number | undefined
  /** Colour of the hooks, of the light that runs from a pull, and of a shape without its own. */
  color?: Tone | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

/**
 * A cloth of dotted wires that hangs and moves in the wind. It can be pulled and let go, and carry
 * words or a picture.
 */
export function WireCloth({
  label,
  shape,
  hang = 'top',
  wind = 1,
  color = 'accent',
  pauseLabel = 'Stop the wind',
  playLabel = 'Let the wind blow',
  className,
  ...rest
}: WireClothProps) {
  const { motion } = useDotzy()
  const live = useLive()
  const [paused, setPaused] = useState(false)
  const strong = within(wind, 0, 2, 1)
  const look: NetLook = { hang, wind: strong, color, flat: shape !== undefined }
  const { box, canvas, held } = useScene(
    () => new Net(),
    (scene) => scene.show(look),
    paused,
  )
  const name = label ?? (shape ? labelOf(shape) : '')

  const latest = useRef({ shape, color })
  latest.current = { shape, color }
  const src = shape && 'src' in shape ? shape.src : null
  const crossOrigin = shape && 'src' in shape ? shape.crossOrigin : undefined
  // Functions are new in every render, so points are read again only with a new label.
  const key = shape
    ? 'text' in shape
      ? `text ${shape.text}`
      : 'path' in shape
        ? `path ${shape.stroke} ${shape.viewBox} ${shape.path}`
        : `${src} ${labelOf(shape)}`
    : ''
  const tone = shape?.color ?? color
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key stands for the shape
  useEffect(() => {
    const [view, { scene, stage } = {}] = [box.current, held.current ?? {}]
    if (!scene || !stage || !view) return
    let image: HTMLImageElement | null = null
    let gone = false
    scene.read = (width, height) => {
      const { shape, color } = latest.current
      if (!shape || ('src' in shape && !(image?.complete && image.naturalWidth > 0))) return null
      try {
        const paper = { ...paperOf(view, readPalette(view)), width, height }
        const gap = gapFor(width, Math.max(5, width / 120), paper.density)
        const cloud = readShape(shape, shape.color ?? color, { ...paper, gap }, image)
        return cloud === 'words' ? null : cloud
      } catch (error) {
        if (inDevelopment()) console.warn('WireCloth: the shape could not be drawn.', error)
        return null
      }
    }
    const again = () => {
      if (gone) return
      scene.redraw()
      stage.wake()
    }
    if (src !== null) {
      image = new Image()
      if (crossOrigin) image.crossOrigin = crossOrigin
      image.onload = again
      image.src = src
    }
    again()
    // Letters have another shape once their font is there.
    document.fonts?.addEventListener('loadingdone', again)
    return () => {
      gone = true
      scene.read = null
      document.fonts?.removeEventListener('loadingdone', again)
    }
  }, [box, held, key, tone, src, crossOrigin])

  useEffect(() => {
    const view = box.current
    if (!view) return
    let pointer: number | null = null
    let [x, y] = [0, 0]
    const inside = (event: PointerEvent) => held.current?.stage.inside(event.clientX, event.clientY)
    const down = (event: PointerEvent) => {
      const at = inside(event)
      if (event.button !== 0 || motionNow.current === 'off' || !at) return
      if (event.target instanceof Element && event.target.closest('button')) return
      if (!held.current?.scene.grab(at)) return
      pointer = event.pointerId
      view.setPointerCapture(pointer)
      view.dataset.held = ''
      held.current.stage.wake()
    }
    const move = (event: PointerEvent) => {
      const at = inside(event)
      const { scene, stage } = held.current ?? {}
      if (!at || !scene || !stage || motionNow.current === 'off') return
      if (event.pointerId === pointer) {
        if (event.buttons === 0) end(event)
        else scene.pull(at)
      } else if (event.pointerType !== 'touch') {
        const [byX, byY] = [at.x - x, at.y - y]
        // The first move after it came in is not a stroke over the whole cloth.
        if (Math.hypot(byX, byY) < 120) scene.stroke(at, byX, byY)
      }
      ;[x, y] = [at.x, at.y]
      stage.wake()
    }
    const end = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return
      pointer = null
      delete view.dataset.held
      held.current?.scene.letGo()
      held.current?.stage.wake()
    }
    view.addEventListener('pointerdown', down)
    view.addEventListener('pointermove', move)
    view.addEventListener('pointerup', end)
    view.addEventListener('pointercancel', end)
    return () => {
      view.removeEventListener('pointerdown', down)
      view.removeEventListener('pointermove', move)
      view.removeEventListener('pointerup', end)
      view.removeEventListener('pointercancel', end)
    }
  }, [box, held])
  const motionNow = useRef(motion)
  motionNow.current = motion

  return (
    <figure
      {...rest}
      aria-label={name || undefined}
      className={className ? `dz-wire-cloth ${className}` : 'dz-wire-cloth'}
    >
      <div ref={box} className="dz-wire-cloth-view">
        <span className="dz-wire-cloth-dots" aria-hidden="true">
          <canvas ref={canvas} />
          {live ? null : (
            <StillPicture
              make={() => {
                const net = new Net()
                net.show(look)
                return net
              }}
              width={560}
              height={315}
            />
          )}
        </span>
        {live && motion === 'lively' && strong > 0 ? (
          <Turn
            paused={paused}
            label={paused ? playLabel : pauseLabel}
            onPress={() => setPaused(!paused)}
          />
        ) : null}
      </div>
    </figure>
  )
}
