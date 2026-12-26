import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useState,
} from 'react'
import { turnByHand, turnByKey } from '../dot-globe/turn'
import { within } from '../dot-morph/scene'
import { StillPicture } from '../dot-morph/still'
import { Turn } from '../dot-morph/turn'
import { useScene } from '../dot-morph/use-scene'
import { followFinger } from '../look/finger'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import type { Sight } from './space'
import './space.css'

export interface SpaceViewProps<S extends Sight>
  extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** The class of the component. */
  name: string
  make: (still: boolean) => S
  /** Tells the scene what the page wants, after every render. */
  show: (scene: S) => void
  speed: number
  /** Says what the keys do. Without it, neither a hand nor a key turns or presses the picture. */
  turnLabel?: string | undefined
  pauseLabel: string
  playLabel: string
  /** Lies over the picture. */
  children?: ReactNode
}

/** The frame of every picture of space: it draws, turns, takes presses, and stops. */
export function SpaceView<S extends Sight>({
  name,
  make,
  show,
  speed,
  turnLabel,
  pauseLabel,
  playLabel,
  className,
  children,
  ...rest
}: SpaceViewProps<S>) {
  const { motion } = useDotzy()
  const live = useLive()
  const [paused, setPaused] = useState(false)
  const stands = within(speed, 0, 5, 1) === 0
  const { box, canvas, held } = useScene(() => make(false), show, paused || stands)
  const turns = turnLabel !== undefined

  useEffect(() => {
    const { scene, stage } = held.current ?? {}
    const view = box.current
    if (!turns || !scene || !stage || !view) return
    return turnByHand(view, scene.turn, {
      radius: () => scene.radius,
      changed: () => stage.wake(),
      mine: (target) => !(target instanceof Element && target.closest('.dz-dot-turn')),
    })
  }, [box, held, turns])

  const point = (at: { clientX: number; clientY: number } | null) => {
    const { scene, stage } = held.current ?? {}
    if (!scene || !stage) return
    scene.pointer.to(at ? stage.inside(at.clientX, at.clientY) : null)
    stage.wake()
  }
  const following = {
    // A finger is followed by its touch events.
    onPointerMove: (event: PointerEvent) => {
      if (event.pointerType !== 'touch') point(event)
    },
    onPointerLeave: () => point(null),
    ...followFinger(point),
  }
  // The arrow keys turn it, so it takes the focus.
  const byHand = {
    role: 'group',
    'aria-label': turnLabel,
    tabIndex: 0,
    onKeyDown: (event: KeyboardEvent) => {
      const { scene, stage } = held.current ?? {}
      if (event.target !== event.currentTarget || !scene || !stage) return
      const plain = !(event.altKey || event.ctrlKey || event.metaKey)
      if (plain && (event.key === 'Enter' || event.key === ' ')) {
        if (!event.repeat) scene.press(null)
      } else if (!turnByKey(scene.turn, event)) return
      event.preventDefault()
      stage.wake()
    },
    onClick: ({ target, clientX, clientY, detail }: MouseEvent) => {
      const { scene, stage } = held.current ?? {}
      if (detail === 0 || !scene || !stage) return
      if (target instanceof Element && target.closest('.dz-dot-turn')) return
      scene.press(stage.inside(clientX, clientY))
      stage.wake()
    },
  }
  return (
    <figure {...rest} className={['dz-space', name, className].filter(Boolean).join(' ')}>
      <div
        ref={box}
        {...following}
        {...(turns ? byHand : {})}
        className="dz-space-view"
        data-turns={turns || undefined}
      >
        <span className="dz-space-dots" aria-hidden="true">
          <canvas ref={canvas} />
          {live ? null : (
            <StillPicture
              make={() => {
                const scene = make(true)
                show(scene)
                return scene
              }}
              width={720}
              height={450}
            />
          )}
        </span>
        {children}
        {live && motion === 'lively' && !stands ? (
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
