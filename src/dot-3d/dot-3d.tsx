import { type ComponentPropsWithoutRef, type PointerEvent, useEffect, useId, useState } from 'react'
import { turnByHand, turnByKey } from '../dot-globe/turn'
import { within } from '../dot-morph/scene'
import { StillPicture } from '../dot-morph/still'
import { Turn } from '../dot-morph/turn'
import { useScene } from '../dot-morph/use-scene'
import type { Tone } from '../engine/wire'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { Body, type BodyLook } from './body'
import type { Dot3DShape } from './solid'
import './dot-3d.css'

export type Dot3DPoint = readonly [x: number, y: number, z: number]

export interface Dot3DProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children' | 'color'> {
  /** Says what it is. The name of the shape when left out. */
  label?: string | undefined
  /** One goes over into another when it changes. */
  shape?: Dot3DShape | undefined
  /**
   * Points of your own instead of a shape, in any size: x to the right, y up and z to the front.
   * At most 6,000 are drawn. Keep the list outside of the component, because a new one is a new shape.
   */
  points?: readonly Dot3DPoint[] | undefined
  /** How fast it turns: 2 is twice as fast, and 0 stands. It turns by itself in `lively` motion only. */
  speed?: number | undefined
  /** Colour of what shines, and of the light that runs from a press. */
  color?: Tone | undefined
  /** Tells screen readers how it is turned. */
  turnLabel?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

const NAMES: Readonly<Record<Dot3DShape, string>> = {
  cube: 'Cube',
  sphere: 'Sphere',
  torus: 'Ring',
  knot: 'Knot',
}

/** A body of dots that turns in the light. The light follows the pointer, and a hand can turn it. */
export function Dot3D({
  shape = 'knot',
  points,
  label = points ? 'A cloud of dots' : Object.hasOwn(NAMES, shape) ? NAMES[shape] : '',
  speed = 1,
  color = 'accent',
  turnLabel = 'Turn it with the arrow keys',
  pauseLabel = 'Stop turning',
  playLabel = 'Let it turn',
  className,
  ...rest
}: Dot3DProps) {
  const { motion } = useDotzy()
  const live = useLive()
  const hint = useId()
  const [paused, setPaused] = useState(false)
  const pace = within(speed, 0, 5, 1)
  const look: BodyLook = { shape: Array.isArray(points) ? points : shape, speed: pace, color }
  const { box, canvas, held } = useScene(
    () => new Body(),
    (scene) => scene.show(look),
    paused,
  )

  useEffect(() => {
    const view = box.current
    const { scene, stage } = held.current ?? {}
    if (!view || !scene || !stage) return
    return turnByHand(view, scene.turn, {
      radius: () => scene.radius,
      changed: () => stage.wake(),
      mine: (target) => !(target instanceof Element && target.closest('button')),
    })
  }, [box, held])

  const point = (at: { clientX: number; clientY: number } | null) => {
    const { scene, stage } = held.current ?? {}
    scene?.pointer.to(at && stage ? stage.inside(at.clientX, at.clientY) : null)
    stage?.wake()
  }
  const byHand = live
    ? {
        role: 'group',
        tabIndex: 0,
        'aria-label': label || undefined,
        'aria-describedby': hint,
        onPointerMove: (event: PointerEvent) => {
          // A finger that scrolls is not pointing at anything.
          if (event.pointerType !== 'touch') point(event)
        },
        onPointerLeave: () => point(null),
        onClick: ({ target, clientX, clientY, detail }: React.MouseEvent) => {
          if (detail === 0 || (target instanceof Element && target.closest('button'))) return
          const { scene, stage } = held.current ?? {}
          if (!scene || !stage) return
          scene.press(stage.inside(clientX, clientY))
          stage.wake()
        },
        onKeyDown: (event: React.KeyboardEvent) => {
          const { scene, stage } = held.current ?? {}
          if (event.target !== event.currentTarget || !scene || !turnByKey(scene.turn, event))
            return
          event.preventDefault()
          stage?.wake()
        },
      }
    : {}
  return (
    <figure
      {...rest}
      aria-label={label || undefined}
      className={className ? `dz-dot-3d ${className}` : 'dz-dot-3d'}
    >
      <div ref={box} {...byHand} className="dz-dot-3d-view">
        <span className="dz-dot-3d-dots" aria-hidden="true">
          <canvas ref={canvas} />
          {live ? null : (
            <StillPicture
              make={() => {
                const body = new Body()
                body.show(look)
                return body
              }}
              width={440}
              height={440}
            />
          )}
        </span>
        {live ? (
          <span id={hint} className="dz-hidden">
            {turnLabel}
          </span>
        ) : null}
        {live && motion === 'lively' && pace > 0 ? (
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
