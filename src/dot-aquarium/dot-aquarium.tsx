import { Button } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { itemsOf } from '../dot-map/shared'
import { within } from '../dot-morph/scene'
import { StillPicture } from '../dot-morph/still'
import { Turn } from '../dot-morph/turn'
import { useScene } from '../dot-morph/use-scene'
import type { Tone } from '../engine/wire'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import type { DotAquariumKind } from './fish'
import { Tank, type TankLook } from './tank'
import './dot-aquarium.css'

export interface DotAquariumFish {
  id: string
  /** Shown beside it when somebody points at it, and always there for screen readers. */
  name: string
  /** What it looks like. `small` ones swim in a school. */
  kind?: DotAquariumKind | undefined
  /** One of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** How large it is beside others of its kind, which are 1. */
  size?: number | undefined
}

export interface DotAquariumProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  label?: string | undefined
  /** Who swims in it: a team, visitors, your projects. A school and some others when left out. 60 at the most. */
  fish?: readonly DotAquariumFish[] | undefined
  /** Shows every name, and not only that of the fish that somebody points at. */
  names?: boolean | undefined
  /** How fast they swim: 2 is twice as fast, and 0 stands. They swim in `lively` motion only. */
  speed?: number | undefined
  /** Names the button that drops food. A press on the water does the same. */
  feedLabel?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

const MOST = 60

/**
 * An aquarium of dots. The fish come to the pointer, and a press drops food for them. They can be
 * your own, with names.
 */
export function DotAquarium({
  label = 'Aquarium',
  fish,
  names = false,
  speed = 1,
  feedLabel = 'Drop some food',
  pauseLabel = 'Stop the fish',
  playLabel = 'Let the fish swim',
  className,
  ...rest
}: DotAquariumProps) {
  const { motion } = useDotzy()
  const live = useLive()
  const [paused, setPaused] = useState(false)
  const [pointed, setPointed] = useState<string | null>(null)
  const tags = useRef(new Map<string, HTMLElement>())
  const fed = useRef(0)

  const known = useMemo(() => {
    if (fish === undefined) return null
    const found = new Map<string, DotAquariumFish>()
    for (const one of itemsOf(fish))
      if (found.size < MOST && !found.has(one.id)) found.set(one.id, one)
    return [...found.values()]
  }, [fish])
  const wanted = useMemo(
    () =>
      known?.map(({ id, kind, color, size }) => ({
        id,
        kind,
        color: color ?? undefined,
        size: within(size, 0.4, 2.4, 1),
      })) ?? null,
    [known],
  )
  const pace = within(speed, 0, 5, 1)
  const look: TankLook = { fish: wanted, speed: pace }
  const { box, canvas, held } = useScene(
    () => new Tank(),
    (scene) => scene.show(look),
    paused,
  )
  const swims = live && motion === 'lively' && pace > 0

  useEffect(() => {
    const { scene, stage } = held.current ?? {}
    const view = box.current
    if (!scene || !stage || !view) return
    scene.onPlace = (id, x, y, half) => {
      const tag = tags.current.get(id)
      if (!tag) return
      // Under it when there is no room above.
      const above = y - half > 44
      tag.style.transform = `translate(${x.toFixed(1)}px, ${(above ? y - half - 6 : y + half + 6).toFixed(1)}px)`
      tag.dataset.side = above ? 'above' : 'below'
      const side = tag.offsetWidth / 2 + 4
      const room = Math.max(side - x, Math.min(0, view.clientWidth - x - side))
      tag.style.setProperty('--dz-aquarium-aside', `${room.toFixed(0)}px`)
    }
    stage.wake()
    return () => {
      scene.onPlace = null
    }
  }, [box, held])

  const point = (at: { clientX: number; clientY: number } | null) => {
    const { scene, stage } = held.current ?? {}
    if (!scene || !stage) return
    const spot = at ? stage.inside(at.clientX, at.clientY) : null
    scene.pointer.to(spot)
    stage.wake()
    setPointed(spot && known ? scene.at(spot) : null)
  }
  const byHand = {
    onPointerMove: (event: PointerEvent) => {
      // A finger that scrolls is not pointing at anything.
      if (event.pointerType !== 'touch') point(event)
    },
    onPointerLeave: () => point(null),
    onClick: ({ target, clientX, clientY }: MouseEvent) => {
      if (!swims || paused || (target instanceof Element && target.closest('button'))) return
      const { scene, stage } = held.current ?? {}
      if (scene && stage) scene.feed(stage.inside(clientX, clientY))
    },
  }
  return (
    <figure
      {...rest}
      aria-label={label}
      className={className ? `dz-dot-aquarium ${className}` : 'dz-dot-aquarium'}
    >
      <div ref={box} {...byHand} className="dz-dot-aquarium-view" data-swims={swims || undefined}>
        <span className="dz-dot-aquarium-dots" aria-hidden="true">
          <canvas ref={canvas} />
          {live ? null : (
            <StillPicture
              make={() => {
                const tank = new Tank()
                tank.show(look)
                return tank
              }}
              width={720}
              height={405}
              fill
            />
          )}
        </span>
        {known && known.length > 0 ? (
          <ul>
            {known.map(({ id, name }) => (
              <li
                key={id}
                data-shown={names || pointed === id || undefined}
                ref={(element) => {
                  if (element) tags.current.set(id, element)
                  return () => {
                    tags.current.delete(id)
                  }
                }}
              >
                <span>{name}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {swims && !paused ? (
          <Button
            className="dz-dot-turn dz-dot-aquarium-feed"
            aria-label={feedLabel}
            onClick={() => {
              const { scene, stage } = held.current ?? {}
              const { clientWidth = 0, clientHeight = 0 } = box.current ?? {}
              // Not always at the same place.
              fed.current = (fed.current + 0.618034) % 1
              scene?.feed({ x: clientWidth * (0.2 + 0.6 * fed.current), y: clientHeight * 0.12 })
              stage?.wake()
            }}
          >
            <svg viewBox="0 0 14 14" aria-hidden="true">
              <path d="M7 1.5h0M3.5 5h0M10.5 5h0M7 8.5h0M4.5 12.3h0M10 12.3h0" />
            </svg>
          </Button>
        ) : null}
        {swims ? (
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
