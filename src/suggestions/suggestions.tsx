import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { readable } from '../thinking/visible'
import { Wire } from '../wire'
import './suggestions.css'

export interface Suggestion {
  /** The text when left out. */
  id?: string | undefined
  /** What stands on the chip. */
  text: string
  /** What is asked, when that is longer than the chip. */
  prompt?: string | undefined
}

export interface SuggestionsProps
  extends Omit<ComponentPropsWithoutRef<'fieldset'>, 'children' | 'className' | 'color'> {
  className?: string | undefined
  /** Names the row for screen readers. */
  label?: string | undefined
  /** The questions, as plain text or with more to them. */
  items: readonly (string | Suggestion)[]
  /**
   * Called with the question. If it returns a promise, its chip works until that settles, and the
   * others wait.
   */
  onPick: (prompt: string, item: Suggestion) => unknown
  /** Called when `onPick` fails. Without it the error goes to the global error handler. */
  onPickError?: ((error: unknown) => void) | undefined
  disabled?: boolean | undefined
  /** Said and shown when `onPick` fails. */
  failedText?: ReactNode
  color?: Tone | undefined
}

const WIRE = { taper: false, swell: 0.4, sag: 4, gap: 5, every: 40, still: true } as const

/** Each question once, always as an object. */
function read(items: SuggestionsProps['items']) {
  const byId = new Map<string, Suggestion>()
  for (const given of items) {
    const item = typeof given === 'string' ? { text: given } : given
    const id = item.id ?? item.text
    if (item.text && !byId.has(id)) byId.set(id, item)
  }
  return [...byId]
}

/** Short questions to ask next. */
export function Suggestions({
  className,
  label = 'Ask next',
  items,
  onPick,
  onPickError,
  disabled = false,
  failedText = 'Not sent, try again',
  color,
  onKeyDown,
  ...rest
}: SuggestionsProps) {
  const chips = read(items)
  const row = useRef<HTMLDivElement>(null)
  /** The chip that Tab leads to. */
  const [current, setCurrent] = useState<string>()
  const [lit, setLit] = useState<string>()
  const [work, setWork] = useState<{ id: string; failed: boolean }>()
  /** The question on its way. A new object each time, so an old answer is not taken for this one. */
  const asking = useRef<object | null>(null)
  useEffect(
    () => () => {
      asking.current = null
    },
    [],
  )
  const busy = work !== undefined && !work.failed
  const stop = chips.some(([id]) => id === current) ? current : chips[0]?.[0]

  // New questions often take the place of the one that was pressed. The focus stays in the row.
  const lost = useRef(false)
  /** The focus is in the row. When its questions go, it stays there until someone moves it. */
  const [isHeld, setHeld] = useState(false)
  const ids = JSON.stringify(chips.map(([id]) => id))
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ids` says when there are other chips
  useLayoutEffect(() => {
    const isInRow = row.current !== null && row.current === document.activeElement
    if (!lost.current && !isInRow) return
    lost.current = false
    // The row still stands where the old questions were.
    if (row.current) row.current.scrollLeft = 0
    const chip = row.current?.querySelector<HTMLElement>('[tabindex="0"]')
    ;(chip ?? row.current)?.focus({ preventScroll: true })
  }, [ids])

  const pick = async (id: string, item: Suggestion) => {
    // The ref, not the state, because two presses can arrive before a render.
    if (asking.current || disabled) return
    const mine = {}
    asking.current = mine
    let failed = false
    try {
      const answer = onPick(item.prompt ?? item.text, item)
      if (isThenable(answer)) {
        setWork({ id, failed: false })
        await answer
      }
    } catch (error) {
      failed = true
      ;(onPickError ?? reportError)(error)
    }
    if (asking.current !== mine) return
    asking.current = null
    setWork(failed ? { id, failed } : undefined)
  }

  const move = (event: KeyboardEvent<HTMLFieldSetElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const buttons = [...(row.current?.querySelectorAll('button') ?? [])]
    const at = event.target instanceof HTMLButtonElement ? buttons.indexOf(event.target) : -1
    if (at < 0) return
    const onward = getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1
    const last = buttons.length - 1
    const steps: Record<string, number> = {
      ArrowRight: at + onward,
      ArrowLeft: at - onward,
      ArrowDown: at + 1,
      ArrowUp: at - 1,
      Home: 0,
      End: last,
    }
    const to = steps[event.key]
    if (to === undefined) return
    event.preventDefault()
    // Round and round, as in a toolbar.
    buttons[(to + buttons.length) % buttons.length]?.focus()
  }

  const isEmpty = chips.length === 0
  if (isEmpty && !isHeld) return null
  const signalOf = (id: string): Signal => {
    if (work?.id === id) return work.failed ? 'failed' : 'busy'
    return lit === id && !busy && !disabled ? 'lit' : 'idle'
  }

  return (
    <fieldset
      {...rest}
      className={
        // Out of sight, and without a place on the page.
        isEmpty ? 'dz-hidden' : className ? `dz-suggestions ${className}` : 'dz-suggestions'
      }
      aria-label={label}
      onKeyDown={move}
      onFocus={(event) => {
        rest.onFocus?.(event)
        setHeld(true)
      }}
      onBlur={(event) => {
        rest.onBlur?.(event)
        if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false)
      }}
    >
      <div ref={row} className="dz-suggestions-row" tabIndex={isEmpty ? -1 : undefined}>
        {chips.map(([id, item]) => (
          <Chip
            key={id}
            lost={lost}
            tabIndex={id === stop ? 0 : -1}
            aria-disabled={disabled || (busy && work.id !== id) || undefined}
            aria-busy={(busy && work.id === id) || undefined}
            onClick={() => void pick(id, item)}
            onFocus={() => {
              setCurrent(id)
              setLit(id)
            }}
            onBlur={() => setLit(undefined)}
            onPointerEnter={() => setLit(id)}
            onPointerLeave={() => setLit(undefined)}
          >
            {readable(item.text)}
            <Wire
              className="dz-suggestions-wire"
              signal={signalOf(id)}
              color={work?.id === id ? color : undefined}
              options={WIRE}
            />
          </Chip>
        ))}
      </div>
      <div role="status" className="dz-suggestions-failed">
        {work?.failed ? failedText : null}
      </div>
    </fieldset>
  )
}

interface ChipProps extends ComponentPropsWithoutRef<'button'> {
  /** Set when the chip that had the focus is taken off the page. */
  lost: RefObject<boolean>
}

function Chip({ lost, ...rest }: ChipProps) {
  const button = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const element = button.current
    // React cleans up before it takes the element off the page, so the focus is still on it.
    return () => {
      if (element === document.activeElement) lost.current = true
    }
  }, [lost])
  return <button {...rest} ref={button} type="button" className="dz-suggestions-chip" />
}

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function'
