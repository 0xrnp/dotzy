import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react'
import { itemsOf } from '../dot-map/shared'
import type { Tone } from '../engine/wire'
import { useLive } from '../look/use-live'
import { SpaceView } from '../space/space-view'
import { Bubbles, type Universe } from './bubbles'
import type { UniverseKind } from './laws'
import './multiverse.css'

export type { UniverseKind } from './laws'

export interface MultiverseUniverse {
  id: string
  /** Stands under it. */
  name?: string | undefined
  /** Shown beside it once somebody is in. */
  content?: ReactNode
  /** One of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** How large it is beside the others, which are about 1. */
  size?: number | undefined
  /** What is inside. They take turns when left out. */
  kind?: UniverseKind | undefined
}

export interface MultiverseProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  label?: string | undefined
  /** Universes of your own: projects, places, chapters. About 20 at the most fit. */
  universes?: readonly MultiverseUniverse[] | undefined
  /** Id of the one that somebody is in, when the page keeps it. `null` for none. */
  selected?: string | null | undefined
  defaultSelected?: string | null | undefined
  onSelectedChange?: ((id: string | null) => void) | undefined
  /** How fast time goes in them: 2 is twice as fast, and 0 stands. It goes in `lively` motion only. */
  speed?: number | undefined
  /** Names one that has no name, with its number after it. */
  universeLabel?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

const SOME: readonly MultiverseUniverse[] = Array.from({ length: 11 }, (_, i) => ({ id: `${i}` }))

/**
 * Many universes, each a bubble of dots with laws of its own. Press one to go in, and once more to
 * leave. They can be yours: each takes a name, a colour and something to read inside.
 */
export function Multiverse({
  label = 'Multiverse',
  universes = SOME,
  selected: controlled,
  defaultSelected = null,
  onSelectedChange,
  speed = 1,
  universeLabel = 'Universe',
  pauseLabel = 'Stop the universes',
  playLabel = 'Let the universes go on',
  onKeyDown,
  ...rest
}: MultiverseProps) {
  const live = useLive()
  const [own, setOwn] = useState(defaultSelected)
  const [found, setFound] = useState<string | null>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])

  // Written inline they are new in every render, and the bubbles would find their places again.
  const latest = itemsOf(universes)
  const key = JSON.stringify(latest.map(({ id, color, size, kind }) => ({ id, color, size, kind })))
  const drawn = useMemo(() => JSON.parse(key) as Universe[], [key])

  const wanted = controlled === undefined ? own : controlled
  const indexOf = (id: string | null) => {
    const at = id === null ? -1 : latest.findIndex((one) => one.id === id)
    return at < 0 ? null : at
  }
  const open = indexOf(wanted)
  const inside = open === null ? undefined : latest[open]
  const select = (id: string | null) => {
    if (controlled === undefined) setOwn(id)
    onSelectedChange?.(id)
  }
  const place = useCallback((at: number, x: number, y: number, radius: number) => {
    const button = buttons.current[at]
    if (!button) return
    button.style.transform = `translate(${(x - radius).toFixed(1)}px, ${(y - radius).toFixed(1)}px)`
    const size = `${Math.round(radius * 2)}px`
    if (button.style.width !== size) button.style.width = button.style.height = size
  }, [])
  return (
    <SpaceView
      {...rest}
      name="dz-multiverse"
      aria-label={label}
      make={(still) => new Bubbles(still)}
      show={(bubbles) =>
        bubbles.show({
          speed,
          universes: drawn,
          named: latest.some(({ name }) => name),
          open,
          found: indexOf(found),
          aside: inside?.content != null,
          onPlace: place,
        })
      }
      speed={speed}
      pauseLabel={pauseLabel}
      playLabel={playLabel}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key !== 'Escape' || event.defaultPrevented || open === null) return
        // Not also the dialog that it may be in.
        event.stopPropagation()
        select(null)
      }}
    >
      <ul className="dz-multiverse-all" data-open={open === null ? undefined : ''}>
        {latest.map(({ id, name }, i) => (
          <li key={id}>
            <button
              ref={(element) => {
                buttons.current[i] = element
              }}
              type="button"
              aria-label={name ?? `${universeLabel} ${i + 1}`}
              aria-expanded={i === open}
              className="dz-multiverse-one"
              data-placed={live || undefined}
              data-open={i === open || undefined}
              onPointerEnter={() => setFound(id)}
              onPointerLeave={() => setFound(null)}
              onFocus={({ currentTarget }) => {
                if (currentTarget.matches(':focus-visible')) setFound(id)
              }}
              onBlur={() => setFound(null)}
              onClick={() => select(i === open ? null : id)}
            >
              {name ? <span>{name}</span> : null}
            </button>
          </li>
        ))}
      </ul>
      <div aria-live="polite">
        {inside?.content == null ? null : (
          <div className="dz-multiverse-said">
            {inside.name ? <strong>{inside.name}</strong> : null}
            <div>{inside.content}</div>
          </div>
        )}
      </div>
    </SpaceView>
  )
}
