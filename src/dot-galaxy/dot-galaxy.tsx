import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { turnByHand, turnByKey } from '../dot-globe/turn'
import { itemsOf } from '../dot-map/shared'
import { within } from '../dot-morph/scene'
import { StillPicture } from '../dot-morph/still'
import { Turn } from '../dot-morph/turn'
import { useScene } from '../dot-morph/use-scene'
import type { Tone } from '../engine/wire'
import { followFinger } from '../look/finger'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { Galaxy, type GalaxyLook, MOST_STARS } from './galaxy'
import './dot-galaxy.css'

export interface DotGalaxyStar {
  id: string
  name: string
  /** One of the theme, such as `good`, or any CSS colour. As the other stars when left out. */
  color?: Tone | undefined
  /** How large it is beside the others, which are 1. */
  size?: number | undefined
  /** Shown under its name when it is pressed. */
  content?: ReactNode
}

export interface DotGalaxyProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  label?: string | undefined
  /**
   * Stars of your own among the others: people, commits, posts. The first one is in the middle and
   * the last one at the edge. Each has a name that pointer and keyboard find. 4,000 at the most.
   */
  stars?: readonly DotGalaxyStar[] | undefined
  /** How many arms it has, from 1 to 6. */
  arms?: number | undefined
  /** How fast it turns: 2 is twice as fast, and 0 stands. It turns in `lively` motion only. */
  speed?: number | undefined
  /** One colour for the middle and the young stars, instead of gold and blue. */
  color?: Tone | undefined
  /** Id of the star that is open, when the page keeps it. `null` for none. */
  selected?: string | null | undefined
  defaultSelected?: string | null | undefined
  onSelectedChange?: ((id: string | null) => void) | undefined
  /** Names the list of stars for the keyboard. */
  starsLabel?: string | undefined
  /** Says how to turn it, for the keyboard. */
  turnLabel?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

const NO_STARS: readonly DotGalaxyStar[] = []
const GOLD = 'var(--dz-galaxy-core)'
const BLUE = 'var(--dz-galaxy-young)'
/** Milliseconds between two letters of one name. */
const TYPING = 800
/** Stars that a page key goes on by, as a share of all. */
const PAGE = 0.05

const lookOf = (rest: Partial<GalaxyLook>): GalaxyLook => ({
  arms: 2,
  speed: 1,
  core: GOLD,
  young: BLUE,
  stars: [],
  found: null,
  attended: false,
  ...rest,
})

/**
 * A spiral galaxy of thousands of dots that turns, by itself and by hand. Stars run through its
 * arms, and some of them can be yours: each has a name, and more to read when it is pressed.
 */
export function DotGalaxy({
  label = 'Galaxy',
  stars = NO_STARS,
  arms = 2,
  speed = 1,
  color,
  selected: controlled,
  defaultSelected = null,
  onSelectedChange,
  starsLabel = 'Stars',
  turnLabel = 'Turn it with the arrow keys',
  pauseLabel = 'Stop the galaxy',
  playLabel = 'Let the galaxy turn',
  className,
  ...rest
}: DotGalaxyProps) {
  const id = useId()
  const { motion } = useDotzy()
  const live = useLive()
  const [paused, setPaused] = useState(false)
  const [own, setOwn] = useState(defaultSelected)
  const [pointed, setPointed] = useState<string | null>(null)
  const [current, setCurrent] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const name = useRef<HTMLDivElement>(null)
  const typed = useRef({ text: '', at: 0 })

  const { all, places } = useMemo(() => {
    const places = new Map<string, number>()
    const all = itemsOf(stars).filter(({ id }) => {
      // No more than are drawn, or a name would stand where no star of it is.
      if (places.has(id) || places.size === MOST_STARS) return false
      places.set(id, places.size)
      return true
    })
    return { all, places }
  }, [stars])
  const drawn = useMemo(
    () => all.map(({ size, color }) => ({ size: size ?? 1, color: color ?? undefined })),
    [all],
  )
  const wanted = controlled === undefined ? own : controlled
  const chosen = wanted === null ? undefined : places.get(wanted)
  const here = current === null ? undefined : places.get(current)
  const over = pointed === null ? undefined : places.get(pointed)
  // What somebody points at comes first, then where the keyboard is, and then what is open.
  const found = over ?? (focused ? (here ?? chosen ?? (all.length > 0 ? 0 : undefined)) : chosen)
  const star = found === undefined ? undefined : all[found]
  const open = star !== undefined && found === chosen

  const { box, canvas, held } = useScene(
    () => new Galaxy(),
    (scene) =>
      scene.show(
        lookOf({
          arms,
          speed,
          core: color ?? GOLD,
          young: color ?? BLUE,
          stars: drawn,
          found: found ?? null,
          attended: found !== undefined,
        }),
      ),
    paused,
  )

  const select = (next: string | null) => {
    if (next === (chosen === undefined ? null : wanted)) return
    if (controlled === undefined) setOwn(next)
    onSelectedChange?.(next)
  }

  useEffect(() => {
    const { scene, stage } = held.current ?? {}
    const view = box.current
    if (!scene || !stage || !view) return
    scene.onPlace = (x, y, radius) => {
      const label = name.current
      if (!label) return
      const { clientWidth, clientHeight } = view
      const [left, below] = [x > clientWidth * 0.56, y < clientHeight * 0.4]
      label.dataset.side = `${left ? 'left' : 'right'}-${below ? 'below' : 'above'}`
      label.style.setProperty('--dz-galaxy-away', `${Math.round(radius)}px`)
      label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      const said = label.firstElementChild
      if (!(said instanceof HTMLElement)) return
      const start = x + said.offsetLeft
      const room = Math.max(2 - start, Math.min(0, clientWidth - 2 - start - said.offsetWidth))
      label.style.setProperty('--dz-galaxy-aside', `${room.toFixed(0)}px`)
    }
    stage.wake()
    const end = turnByHand(view, scene.turn, {
      radius: () => scene.radius,
      changed: () => stage.wake(),
      mine: (target) =>
        !(target instanceof Element && target.closest('.dz-dot-galaxy-said, .dz-dot-turn')),
    })
    return () => {
      scene.onPlace = null
      end()
    }
  }, [box, held])

  const point = (at: { clientX: number; clientY: number } | null) => {
    const { scene, stage } = held.current ?? {}
    if (!scene || !stage) return null
    const spot = at ? stage.inside(at.clientX, at.clientY) : null
    scene.pointer.to(spot)
    stage.wake()
    const nearest = spot && !scene.turn.held ? scene.at(spot) : null
    const next = nearest === null ? null : (all[nearest]?.id ?? null)
    if (next !== pointed) setPointed(next)
    return next
  }

  const go = (to: number) => {
    const next = all[Math.min(all.length - 1, Math.max(0, to))]
    if (next) setCurrent(next.id)
  }
  const keys = (event: KeyboardEvent) => {
    const { key, altKey, ctrlKey, metaKey } = event
    if (altKey || ctrlKey || metaKey || event.nativeEvent.isComposing) return
    const at = here ?? chosen ?? 0
    const page = Math.max(1, Math.round(all.length * PAGE))
    const ways = new Map([
      ['ArrowRight', at + 1],
      ['ArrowDown', at + 1],
      ['ArrowLeft', at - 1],
      ['ArrowUp', at - 1],
      ['PageDown', at + page],
      ['PageUp', at - page],
      ['Home', 0],
      ['End', all.length - 1],
    ])
    const to = ways.get(key)
    const said = typed.current
    const goesOn = event.timeStamp - said.at < TYPING && said.text !== ''
    if (to !== undefined) go(to)
    else if (key === 'Enter' || (key === ' ' && !goesOn))
      select(chosen === at ? null : (all[at]?.id ?? null))
    else if (key.length === 1) {
      const text = (goesOn ? said.text : '') + key.toLowerCase()
      typed.current = { text, at: event.timeStamp }
      const from = goesOn ? at : at + 1
      const next = all.findIndex((_, i) =>
        String(all[(from + i) % all.length]?.name)
          .toLowerCase()
          .startsWith(text),
      )
      if (next >= 0) go((from + next) % all.length)
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  // The arrow keys turn it, so it takes the focus.
  const byHand = {
    role: 'group',
    'aria-label': turnLabel,
    tabIndex: 0,
    onKeyDown: (event: KeyboardEvent) => {
      const { scene, stage } = held.current ?? {}
      if (event.target !== event.currentTarget || !scene || !turnByKey(scene.turn, event)) return
      event.preventDefault()
      stage?.wake()
    },
    // A finger is followed by its touch events.
    onPointerMove: (event: PointerEvent) => {
      if (event.pointerType !== 'touch') point(event)
    },
    onPointerLeave: () => {
      point(null)
    },
    ...followFinger(point),
    onClick: ({ target, clientX, clientY, detail }: MouseEvent) => {
      if (detail === 0 || !(target instanceof Element)) return
      if (target.closest('.dz-dot-galaxy-said, .dz-dot-turn')) return
      const { scene, stage } = held.current ?? {}
      if (!scene || !stage) return
      const spot = stage.inside(clientX, clientY)
      const next = scene.at(spot)
      const id = next === null ? null : (all[next]?.id ?? null)
      scene.press(spot)
      stage.wake()
      if (id !== null) setCurrent(id)
      select(id === wanted ? null : id)
    },
  }
  return (
    <figure
      {...rest}
      aria-label={label}
      className={className ? `dz-dot-galaxy ${className}` : 'dz-dot-galaxy'}
      onKeyDown={(event) => {
        rest.onKeyDown?.(event)
        if (event.key !== 'Escape' || event.defaultPrevented || chosen === undefined) return
        // Not also the dialog that it may be in.
        event.stopPropagation()
        select(null)
      }}
    >
      <div
        ref={box}
        {...byHand}
        className="dz-dot-galaxy-view"
        data-found={over === undefined ? undefined : ''}
      >
        <span className="dz-dot-galaxy-dots" aria-hidden="true">
          <canvas ref={canvas} />
          {live ? null : <StillPicture make={stillGalaxy(arms, color)} width={720} height={450} />}
        </span>
        {all.length > 0 ? (
          <div
            role="listbox"
            tabIndex={0}
            aria-label={starsLabel}
            aria-activedescendant={star ? `${id}-star` : undefined}
            className="dz-dot-galaxy-stars"
            onKeyDown={keys}
            onFocus={(event) => setFocused(event.currentTarget.matches(':focus-visible'))}
            onBlur={() => setFocused(false)}
          >
            {star ? (
              <div
                key="star"
                ref={name}
                id={`${id}-star`}
                role="option"
                tabIndex={-1}
                aria-selected={open}
                aria-setsize={all.length}
                aria-posinset={(found ?? 0) + 1}
                data-open={open || undefined}
                className="dz-dot-galaxy-name"
              >
                <span>{star.name}</span>
              </div>
            ) : null}
          </div>
        ) : null}
        <div aria-live="polite">
          {open && star.content ? (
            <div className="dz-dot-galaxy-said">
              <strong>{star.name}</strong>
              <div>{star.content}</div>
            </div>
          ) : null}
        </div>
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

const stillGalaxy = (arms: number, color: Tone | undefined) => () => {
  const galaxy = new Galaxy()
  galaxy.show(lookOf({ arms, core: color ?? GOLD, young: color ?? BLUE }))
  return galaxy
}
