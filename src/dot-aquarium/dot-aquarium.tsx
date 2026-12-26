import { Button } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useId,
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
import { followFinger } from '../look/finger'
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
  /** Names the list of fish for the keyboard. */
  fishLabel?: string | undefined
  /** Names the button that drops food. A press on the water does the same. */
  feedLabel?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

const MOST = 60
/** Milliseconds that the name of a tapped fish stays. */
const SAID = 4000

/**
 * An aquarium of dots. The fish come to the pointer, and a press drops food for them. They can be
 * your own, with names.
 */
export function DotAquarium({
  label = 'Aquarium',
  fish,
  names = false,
  speed = 1,
  fishLabel = 'Fish',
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
  const id = useId()
  const [tapped, setTapped] = useState<{ id: string } | null>(null)
  const [current, setCurrent] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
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
  // Where the keyboard is in the list.
  const at = Math.max(0, known?.findIndex((one) => one.id === current) ?? 0)
  const asked = focused ? known?.[at]?.id : undefined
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
    let boxes: { tag: HTMLElement; left: number; top: number; wide: number }[] = []
    scene.onPlace = (id, x, y, half) => {
      const tag = tags.current.get(id)
      if (!tag) return
      // Under it when there is no room above.
      const above = y - half > 44
      const top = above ? y - half - 6 : y + half + 6
      tag.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px)`
      tag.dataset.side = above ? 'above' : 'below'
      const wide = tag.offsetWidth
      const side = wide / 2 + 4
      const room = Math.max(side - x, Math.min(0, view.clientWidth - x - side))
      tag.style.setProperty('--dz-aquarium-aside', `${room.toFixed(0)}px`)
      if (tag.dataset.shown === undefined) delete tag.dataset.under
      else boxes.push({ tag, left: x + room - wide / 2, top: above ? top - 22 : top, wide })
    }
    scene.onPlaced = () => {
      // Those that somebody asked for first, and then the nearest, which were placed last.
      boxes
        .reverse()
        .sort((a, b) => Number('asked' in b.tag.dataset) - Number('asked' in a.tag.dataset))
      const free: typeof boxes = []
      for (const box of boxes) {
        const covered = free.some(
          (other) =>
            box.left < other.left + other.wide &&
            other.left < box.left + box.wide &&
            Math.abs(box.top - other.top) < 22,
        )
        box.tag.toggleAttribute('data-under', covered)
        if (!covered) free.push(box)
      }
      boxes = []
    }
    stage.wake()
    return () => {
      scene.onPlace = null
      scene.onPlaced = null
    }
  }, [box, held])

  // A name that is asked for is placed again, also when nothing swims.
  // biome-ignore lint/correctness/useExhaustiveDependencies: these say what is shown
  useEffect(() => held.current?.stage.wake(), [tapped, asked, names, held])
  useEffect(() => {
    if (tapped === null) return
    const timer = setTimeout(() => setTapped(null), SAID)
    return () => clearTimeout(timer)
  }, [tapped])

  const keys = (event: KeyboardEvent) => {
    const { key, altKey, ctrlKey, metaKey } = event
    if (altKey || ctrlKey || metaKey || !known) return
    const ways = new Map([
      ['ArrowRight', at + 1],
      ['ArrowDown', at + 1],
      ['ArrowLeft', at - 1],
      ['ArrowUp', at - 1],
      ['Home', 0],
      ['End', known.length - 1],
    ])
    const to = ways.get(key)
    if (to === undefined) return
    event.preventDefault()
    setCurrent(known[Math.min(known.length - 1, Math.max(0, to))]?.id ?? null)
  }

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
      // A finger is followed by its touch events.
      if (event.pointerType !== 'touch') point(event)
    },
    onPointerLeave: () => point(null),
    ...followFinger(point),
    onClick: ({ target, clientX, clientY }: MouseEvent) => {
      if (target instanceof Element && target.closest('button')) return
      const { scene, stage } = held.current ?? {}
      if (!scene || !stage) return
      const spot = stage.inside(clientX, clientY)
      // A finger cannot point, so a tap on a fish says who it is.
      const fish = known && !names ? scene.at(spot) : null
      if (fish !== null) setTapped({ id: fish })
      else if (swims && !paused) scene.feed(spot)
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
        {/* All names are there to see, or the keyboard goes from one fish to the next. */}
        {known && known.length > 0 ? (
          <ul
            {...(names
              ? {}
              : {
                  role: 'listbox',
                  tabIndex: 0,
                  'aria-label': fishLabel,
                  'aria-activedescendant': asked === undefined ? undefined : `${id}-${at}`,
                  onKeyDown: keys,
                  onFocus: (event) => setFocused(event.currentTarget.matches(':focus-visible')),
                  onBlur: () => setFocused(false),
                })}
          >
            {known.map((one, i) => (
              <li
                key={one.id}
                id={`${id}-${i}`}
                {...(names ? {} : { role: 'option', 'aria-selected': asked === one.id })}
                data-shown={
                  names ||
                  pointed === one.id ||
                  tapped?.id === one.id ||
                  asked === one.id ||
                  undefined
                }
                data-asked={
                  tapped?.id === one.id || asked === one.id || pointed === one.id || undefined
                }
                ref={(element) => {
                  if (element) tags.current.set(one.id, element)
                  return () => {
                    tags.current.delete(one.id)
                  }
                }}
              >
                <span>{one.name}</span>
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
