import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react'
import { turnByHand, turnByKey } from '../dot-globe/turn'
import { within } from '../dot-morph/scene'
import { StillPicture } from '../dot-morph/still'
import { Turn } from '../dot-morph/turn'
import { useScene } from '../dot-morph/use-scene'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { followFinger } from '../look/finger'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { Hole, type HoleLook } from './hole'
import './black-hole.css'

export interface BlackHoleProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  label?: string | undefined
  /** How fast the gas goes around: 2 is twice as fast, and 0 stands. It moves in `lively` motion only. */
  speed?: number | undefined
  /** One colour for the gas, from dim to bright, instead of the colours of fire. */
  color?: Tone | undefined
  /** Whether there are stars behind it, which its gravity moves aside. */
  sky?: boolean | undefined
  /** Called each time a star that somebody threw has gone in. */
  onSwallow?: (() => void) | undefined
  /** Says what the keys do. */
  turnLabel?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

const FIRE = [1, 2, 3, 4, 5].map((heat) => `var(--dz-hole-${heat})`)
/** From nearly the page behind it to nearly the words on it, so it works on light and dark. */
const shadesOf = (color: string) => [
  `color-mix(in oklab, ${color} 45%, var(--dz-ground))`,
  `color-mix(in oklab, ${color} 75%, var(--dz-ground))`,
  color,
  `color-mix(in oklab, ${color} 65%, var(--dz-ink))`,
  `color-mix(in oklab, ${color} 25%, var(--dz-ink))`,
]
const lookOf = (speed: number, sky: boolean, color: Tone | undefined): HoleLook => ({
  speed,
  sky,
  tones: [
    ...(color === undefined ? FIRE : shadesOf(cssColor(color))),
    'var(--dz-hole-star)',
    'ink',
    'var(--dz-hole-jet)',
  ],
})

/**
 * A black hole that bends the light of everything behind it. Turn it by hand, and throw stars at it
 * with a press: they are drawn out into a stream, fall in and make it flare up.
 */
export function BlackHole({
  label = 'Black hole',
  speed = 1,
  color,
  sky = true,
  onSwallow,
  turnLabel = 'Turn it with the arrow keys, throw a star with Enter',
  pauseLabel = 'Stop the black hole',
  playLabel = 'Let the black hole go on',
  className,
  ...rest
}: BlackHoleProps) {
  const { motion } = useDotzy()
  const live = useLive()
  const [paused, setPaused] = useState(false)
  const swallowed = useRef(onSwallow)
  swallowed.current = onSwallow
  const { box, canvas, held } = useScene(
    () => new Hole(),
    (scene) => scene.show(lookOf(speed, sky, color)),
    paused,
  )

  useEffect(() => {
    const { scene, stage } = held.current ?? {}
    const view = box.current
    if (!scene || !stage || !view) return
    scene.onSwallow = () => swallowed.current?.()
    const end = turnByHand(view, scene.turn, {
      radius: () => scene.radius,
      changed: () => stage.wake(),
      mine: (target) => !(target instanceof Element && target.closest('.dz-dot-turn')),
    })
    return () => {
      scene.onSwallow = null
      end()
    }
  }, [box, held])

  const point = (at: { clientX: number; clientY: number } | null) => {
    const { scene, stage } = held.current ?? {}
    if (!scene || !stage) return
    scene.pointer.to(at ? stage.inside(at.clientX, at.clientY) : null)
    stage.wake()
  }
  const throwFrom = (x: number, y: number) => {
    const { scene, stage } = held.current ?? {}
    if (!scene || !stage) return
    scene.press({ x, y })
    stage.wake()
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
        const { clientWidth, clientHeight } = event.currentTarget as HTMLElement
        if (!event.repeat) throwFrom(clientWidth * 0.12, clientHeight * 0.2)
      } else if (!turnByKey(scene.turn, event)) return
      event.preventDefault()
      stage.wake()
    },
    // A finger is followed by its touch events.
    onPointerMove: (event: PointerEvent) => {
      if (event.pointerType !== 'touch') point(event)
    },
    onPointerLeave: () => point(null),
    ...followFinger(point),
    onClick: ({ target, clientX, clientY, detail }: MouseEvent) => {
      const { stage } = held.current ?? {}
      if (detail === 0 || !stage) return
      if (target instanceof Element && target.closest('.dz-dot-turn')) return
      const { x, y } = stage.inside(clientX, clientY)
      throwFrom(x, y)
    },
  }
  return (
    <figure
      {...rest}
      aria-label={label}
      className={className ? `dz-black-hole ${className}` : 'dz-black-hole'}
    >
      <div ref={box} {...byHand} className="dz-black-hole-view">
        <span className="dz-black-hole-dots" aria-hidden="true">
          <canvas ref={canvas} />
          {live ? null : <StillPicture make={stillHole(sky, color)} width={720} height={450} />}
        </span>
        {live && motion === 'lively' && within(speed, 0, 5, 1) > 0 ? (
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

const stillHole = (sky: boolean, color: Tone | undefined) => () => {
  const hole = new Hole(true)
  hole.show(lookOf(1, sky, color))
  return hole
}
