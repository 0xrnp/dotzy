import { DirectionProvider } from '@base-ui/react/direction-provider'
import { Toolbar } from '@base-ui/react/toolbar'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { forget, type Moving, wake } from '../engine/loop'
import type { Tone } from '../engine/wire'
import { useDirection } from '../form/direction'
import { plainLink, type RenderLink } from '../link/link'
import { useDotzy } from '../look/provider'
import { namesOf } from '../sortable-list/arrange'
import { Wire } from '../wire'
import { swell } from './lens'
import './dock.css'

export interface DockItem {
  id: string
  /** Its name. Shown over it when it is reached, and always there for a screen reader. */
  label: string
  /** A picture or a sign of your own, such as an `<svg>`. */
  icon: ReactNode
  /** Where it leads. It is a link then, and a button otherwise. */
  href?: string | undefined
  onPress?: (() => void) | undefined
  /** Is open or shown now. The wire under it is lit. */
  open?: boolean | undefined
  /** Is on its way. The wire under it runs. */
  busy?: boolean | undefined
  /** A short number or word in its corner, such as how many are new. */
  badge?: string | number | undefined
  disabled?: boolean | undefined
}

export interface DockProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'color'> {
  label: string
  items: readonly DockItem[]
  /** How many times larger the one under the pointer gets. With 1 none does. */
  magnify?: number | undefined
  /** Colour of the wires under what is open or on its way. */
  color?: Tone | undefined
  renderLink?: RenderLink | undefined
  /** Said after the name of what is open. */
  openLabel?: string | undefined
  /** Said after the name of what is on its way. */
  busyLabel?: string | undefined
}

const WIRE = { taper: false, swell: 0.4, glow: 6, every: 26 } as const
/** A finger that moved so far is looking for a button, and not pressing the one it began on. */
const SLID = 8
/** A finger covers what it is on, so it may leave the row by this much. */
const BESIDE = 40
/** Pixels between a name and the edge of the window. */
const EDGE = 4
/** Milliseconds in which a browser presses by itself what a finger has left. */
const SOON = 500

const between = (value: number, least: number, most: number) =>
  Number.isFinite(value) ? Math.min(most, Math.max(least, value)) : least

/** What moves. It eases towards the pointer, so that entering and leaving are soft. */
class Lens implements Moving {
  readonly #row: HTMLElement
  most = 1
  /** Without movement it goes there at once. */
  still = false
  /** The row is longer than its room and scrolls. */
  crowded = false
  #x = 0
  #wantX = 0
  #amount = 0
  #wantAmount = 0

  constructor(row: HTMLElement) {
    this.#row = row
  }

  /** Items from left to right, whatever way the page is read. */
  get items(): HTMLElement[] {
    const all = [...this.#row.querySelectorAll<HTMLElement>('.dz-dock-item')]
    return getComputedStyle(this.#row).direction === 'rtl' ? all.reverse() : all
  }

  /** `x` is a place in the window. */
  over(x: number): void {
    this.#wantX = x - this.#left()
    // It opens where the pointer came in, instead of travelling there.
    if (this.#amount === 0) this.#x = this.#wantX
    this.#wantAmount = 1
    wake(this)
  }

  /** For the keyboard, which has no place of its own. */
  on(item: HTMLElement): void {
    this.over(this.#row.getBoundingClientRect().left + item.offsetLeft + item.offsetWidth / 2)
  }

  leave(): void {
    this.#wantAmount = 0
    wake(this)
  }

  /** The left end of the row at rest, in the window. */
  #left(): number {
    const [first] = this.items
    const row = this.#row.getBoundingClientRect()
    return row.left + (first?.offsetLeft ?? 0)
  }

  step(dt: number): boolean {
    const ease = this.still ? 1 : 1 - Math.exp(-dt * 16)
    this.#x += (this.#wantX - this.#x) * ease
    this.#amount += (this.#wantAmount - this.#amount) * ease
    const there =
      Math.abs(this.#wantX - this.#x) < 0.2 && Math.abs(this.#wantAmount - this.#amount) < 0.002
    if (there) {
      this.#x = this.#wantX
      this.#amount = this.#wantAmount
    }
    this.#draw()
    return !there
  }

  #draw(): void {
    const items = this.items
    const [first, second] = items
    const room = this.#row.parentElement
    if (!first || !room) return
    const size = first.offsetWidth
    const start = first.offsetLeft
    const edge = this.#row.getBoundingClientRect()
    const whole = room.getBoundingClientRect()
    // The edge of the row takes as much as it does at rest, on both sides.
    const row = {
      count: items.length,
      size,
      gap: second ? second.offsetLeft - start - size : 0,
      before: Math.max(0, edge.left - whole.left),
      after: Math.max(0, whole.right - edge.right),
    }
    const { items: swollen, left, right } = swell(row, this.#x, this.most, this.#amount)
    // A long name at the end of the row stays in the window, or in the row if that scrolls.
    const [low, high] = this.crowded ? [whole.left, whole.right] : [0, innerWidth]
    // All is read before the first is written, or the page would be laid out for each of them.
    const drawn = items.map((item, i) => {
      const { scale = 1, shift = 0 } = swollen[i] ?? {}
      const name = item.querySelector<HTMLElement>('.dz-dock-name')
      const half = (name?.offsetWidth ?? 0) / 2 + EDGE
      const middle = edge.left + item.offsetLeft + size / 2 + shift
      const free = Math.min(high - half, Math.max(low + half, middle))
      return { item, name, scale, shift, aside: (free - middle) / scale }
    })
    const { style } = this.#row
    style.setProperty('--dz-dock-left', `${left}px`)
    style.setProperty('--dz-dock-right', `${-right}px`)
    for (const { item, name, scale, shift, aside } of drawn) {
      item.style.setProperty('--dz-dock-scale', String(scale))
      item.style.setProperty('--dz-dock-shift', `${shift}px`)
      name?.style.setProperty('--dz-dock-aside', `${aside}px`)
    }
  }

  /** The one at this place of the window, as it is now. */
  at(x: number, y: number): HTMLElement | undefined {
    const { top, bottom, left, right } = this.#row.getBoundingClientRect()
    if (y < top - BESIDE || y > bottom + BESIDE) return undefined
    if (x < left - BESIDE || x > right + BESIDE) return undefined
    const away = (item: HTMLElement) => {
      const { left, width } = item.getBoundingClientRect()
      return Math.abs(left + width / 2 - x)
    }
    return this.items.reduce<HTMLElement | undefined>(
      (best, item) => (best && away(best) <= away(item) ? best : item),
      undefined,
    )
  }
}

/**
 * A row of large buttons that swell under the pointer like a lens. A finger slides along them and
 * chooses the one it lets go of. With the keyboard the arrows go from one to the next.
 */
export function Dock({
  label,
  items,
  magnify = 1.6,
  color,
  renderLink = plainLink,
  openLabel = 'open',
  busyLabel = 'opening',
  className,
  ...rest
}: DockProps) {
  const { motion } = useDotzy()
  const row = useRef<HTMLDivElement>(null)
  const lens = useRef<Lens | null>(null)
  const direction = useDirection(row)
  /** The one whose name is shown. */
  const [near, setNear] = useState<string>()
  /** Where a finger came down, and if it has moved since. */
  const finger = useRef<{ x: number; slid: boolean } | null>(null)
  /** When a finger let go after a slide. */
  const slidAt = useRef(Number.NEGATIVE_INFINITY)
  const [crowded, setCrowded] = useState(false)
  const ids = namesOf(items, ({ id }) => id)
  const most = motion === 'off' ? 1 : between(magnify, 1, 3)

  useEffect(() => {
    if (!row.current) return
    const own = new Lens(row.current)
    lens.current = own
    return () => {
      forget(own)
      lens.current = null
    }
  }, [])
  useEffect(() => {
    if (!lens.current) return
    lens.current.most = most
    lens.current.still = motion === 'off'
    lens.current.crowded = crowded
  }, [most, motion, crowded])
  useEffect(() => {
    const [line, room] = [row.current, row.current?.parentElement]
    if (!line || !room) return
    const observer = new ResizeObserver(() => setCrowded(line.offsetWidth > room.clientWidth))
    observer.observe(line)
    observer.observe(room)
    return () => observer.disconnect()
  }, [])

  const show = (event: PointerEvent) => {
    lens.current?.over(event.clientX)
    setNear(lens.current?.at(event.clientX, event.clientY)?.dataset.id)
  }
  const leave = () => {
    finger.current = null
    lens.current?.leave()
    setNear(undefined)
  }

  return (
    <div
      {...rest}
      className={className ? `dz-dock ${className}` : 'dz-dock'}
      data-crowded={crowded || undefined}
    >
      <DirectionProvider direction={direction}>
        <Toolbar.Root
          ref={row}
          aria-label={label}
          className="dz-dock-row"
          style={{ '--dz-dock-count': items.length } as CSSProperties}
          onPointerDown={(event) => {
            if (event.pointerType === 'mouse' || !event.isPrimary) return
            finger.current = { x: event.clientX, slid: false }
            slidAt.current = Number.NEGATIVE_INFINITY
            show(event)
          }}
          onPointerMove={(event) => {
            if (event.pointerType === 'mouse') return show(event)
            const down = finger.current
            if (!down) return
            if (Math.abs(event.clientX - down.x) > SLID) down.slid = true
            show(event)
          }}
          onPointerUp={(event) => {
            if (event.pointerType === 'mouse') return
            const slid = finger.current?.slid
            const target = lens.current?.at(event.clientX, event.clientY)
            leave()
            if (!slid) return
            target?.querySelector<HTMLElement>('.dz-dock-press')?.click()
            slidAt.current = event.timeStamp
          }}
          onClickCapture={(event) => {
            // After a short slide the browser presses as well, and what the finger began on.
            // `detail` is 0 for a key.
            if (event.detail === 0 || event.timeStamp - slidAt.current > SOON) return
            event.preventDefault()
            event.stopPropagation()
          }}
          onPointerCancel={leave}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') leave()
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Home' && event.key !== 'End') return
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
            const all = event.currentTarget.querySelectorAll<HTMLElement>('.dz-dock-press')
            all[event.key === 'Home' ? 0 : all.length - 1]?.focus()
            event.preventDefault()
          }}
          onFocus={(event) => {
            const item = event.target.closest<HTMLElement>('.dz-dock-item')
            if (!item || !event.target.matches(':focus-visible')) return
            lens.current?.on(item)
            setNear(item.dataset.id)
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) leave()
          }}
        >
          {items.map((item, i) => {
            const id = ids[i] ?? ''
            const { label: name, icon, href, onPress, open, busy, badge, disabled } = item
            const leads = href !== undefined && !disabled
            const inside = (
              <>
                <span className="dz-dock-box">
                  <span className="dz-dock-icon" aria-hidden="true">
                    {icon}
                  </span>
                  <span className="dz-dock-name">{name}</span>
                  {badge === undefined || badge === '' ? null : (
                    <span className="dz-dock-badge"> {badge}</span>
                  )}
                </span>
                {/* A link says it by `aria-current`. */}
                {busy || (open && !leads) ? (
                  <span className="dz-hidden"> {busy ? busyLabel : openLabel}</span>
                ) : null}
                <Wire
                  className="dz-dock-wire"
                  signal={busy ? 'busy' : open ? 'lit' : 'idle'}
                  color={color}
                  options={WIRE}
                />
              </>
            )
            return (
              <div
                key={id}
                className="dz-dock-item"
                data-id={id}
                data-near={near === id || undefined}
              >
                {leads ? (
                  <Toolbar.Link
                    href={href}
                    className="dz-dock-press"
                    aria-current={open ? 'page' : undefined}
                    onClick={onPress}
                    render={(props) => renderLink({ ...props, href })}
                  >
                    {inside}
                  </Toolbar.Link>
                ) : (
                  <Toolbar.Button
                    className="dz-dock-press"
                    disabled={disabled}
                    aria-busy={busy || undefined}
                    onClick={onPress}
                  >
                    {inside}
                  </Toolbar.Button>
                )}
              </div>
            )
          })}
        </Toolbar.Root>
      </DirectionProvider>
    </div>
  )
}
