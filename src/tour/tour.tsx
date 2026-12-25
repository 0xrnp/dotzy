import { Popover } from '@base-ui/react/popover'
import {
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import type { Tone } from '../engine/wire'
import { useDotzy } from '../look/provider'
import { Wire } from '../wire'
import { WireBeam } from '../wire-beam'
import { APART, cramped, EDGE, Light } from './light'
import { type TourTarget, useTarget } from './use-target'
import './tour.css'

export type { TourTarget }

export interface TourStep {
  id: string
  /**
   * What it is about: a ref, an id, or a function that finds the element. Without one the words
   * stand in the middle of the page.
   */
  target?: TourTarget | undefined
  title: ReactNode
  children?: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left' | undefined
  /** The element can be used during this step, with the pointer and the keyboard. */
  interactive?: boolean | undefined
}

export interface TourLabels {
  back: string
  next: string
  done: string
  skip: string
  place: (at: number, count: number) => string
  /** While the element of a step is not on the page yet. */
  waiting: string
}

const LABELS: TourLabels = {
  back: 'Back',
  next: 'Next',
  done: 'Done',
  skip: 'Skip',
  place: (at, count) => `${at} of ${count}`,
  waiting: 'Waiting for this part of the page',
}

export interface TourProps
  extends Omit<ComponentProps<typeof Popover.Popup>, 'className' | 'title' | 'children' | 'color'> {
  className?: string | undefined
  /** The stops, in order. */
  steps: readonly TourStep[]
  /** A button that starts it. Leave it out to control `open` yourself. */
  trigger?: ReactElement | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  /** The `id` of the step to show, when the page keeps it. */
  step?: string | undefined
  /** The `id` of the step it starts with. The first one, if left out. */
  defaultStep?: string | undefined
  /** Called with the `id` of the step to go to. */
  onStepChange?: ((step: string) => void) | undefined
  /** Called when the last step was left with its button. */
  onDone?: (() => void) | undefined
  /** Called with the `id` of the step where someone had enough. */
  onSkip?: ((step: string) => void) | undefined
  /**
   * Milliseconds to wait for an element that is not on the page yet. Then the step is left out.
   * `Infinity` waits until it comes.
   */
  wait?: number | undefined
  color?: Tone | undefined
  labels?: Partial<TourLabels> | undefined
}

/** The words stand a little aside, so that the wire has a curve to run along. */
const ASIDE = 36
const ONTO = { side: 'shift', align: 'shift' } as const
const BEAM = { weight: 1.6, taper: false, every: 44 } as const
const WIRE = { taper: false, swell: 0.4, glow: 0 } as const
const REACHED =
  'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]'

const reachable = (inside: Element | null): HTMLElement[] =>
  inside
    ? [inside, ...inside.querySelectorAll(REACHED)].filter(
        (one): one is HTMLElement =>
          one instanceof HTMLElement &&
          one.matches(REACHED) &&
          // Base UI takes all in a popup out of the order while the focus is outside, and marks it.
          (one.tabIndex >= 0 || one.hasAttribute('data-tabindex')) &&
          !one.matches(':disabled') &&
          // The real checkbox behind a drawn one.
          !one.closest('[aria-hidden="true"]') &&
          (one.checkVisibility?.() ?? true),
      )
    : []

/** Shows a page, one element after the other, with a wire from the words to what they are about. */
export function Tour({
  steps,
  trigger,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  step: stepProp,
  defaultStep,
  onStepChange,
  onDone,
  onSkip,
  wait = 4000,
  color,
  labels,
  className,
  ...rest
}: TourProps) {
  const words = { ...LABELS, ...labels }
  const { portal, motion } = useDotzy()
  const [openState, setOpenState] = useState(defaultOpen)
  const open = (openProp ?? openState) && steps.length > 0
  /** With its place, because an id may be there twice. */
  const [stop, setStop] = useState({ id: defaultStep, place: -1 })
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setStop({ id: defaultStep, place: -1 })
  }
  const wanted = stepProp ?? stop.id
  const at =
    wanted !== undefined && steps[stop.place]?.id === wanted
      ? stop.place
      : Math.max(
          0,
          steps.findIndex(({ id }) => id === wanted),
        )
  const step = steps[at]
  const key = open && step ? `${at} ${step.id}` : undefined
  const last = at === steps.length - 1

  const [layer, setLayer] = useState<HTMLDivElement | null>(null)
  const popup = useRef<HTMLDivElement>(null)
  const spot = useRef<HTMLDivElement>(null)
  const onward = useRef<HTMLButtonElement>(null)
  /** Which way someone was going, for a step that has to be left out. */
  const back = useRef(false)

  const setOpen = (next: boolean) => {
    if (openProp === undefined) setOpenState(next)
    onOpenChange?.(next)
  }
  const goTo = (index: number) => {
    const next = steps[index]
    if (!next) return
    setStop({ id: next.id, place: index })
    onStepChange?.(next.id)
  }
  const begin = () => {
    back.current = false
    setOpen(true)
  }
  const end = () => {
    onDone?.()
    setOpen(false)
  }
  const skip = () => {
    if (step) onSkip?.(step.id)
    setOpen(false)
  }

  const target = useTarget(key, step?.target, wait, () => {
    // Nothing comes before the first, so from there it goes on.
    if (at === 0) back.current = false
    if (back.current) goTo(at - 1)
    else if (last) end()
    else goTo(at + 1)
  })
  const waiting = step?.target !== undefined && target === null

  const light = useRef<Light | null>(null)
  const [tight, setTight] = useState(false)
  useEffect(() => {
    if (!layer) return
    const own = new Light(layer)
    own.onLook = (box) => {
      if (!popup.current) return
      const { offsetWidth: width, offsetHeight: height } = popup.current
      setTight(cramped(box, { width, height }, { width: innerWidth, height: innerHeight }))
    }
    light.current = own
    return () => {
      own.destroy()
      light.current = null
    }
  }, [layer])
  useEffect(() => {
    if (!light.current || !layer) return
    light.current.motion = motion
    light.current.on(target)
  }, [layer, target, motion])

  useEffect(() => {
    if (!target || !layer) return
    const { top, bottom, left, right } = target.getBoundingClientRect()
    // The words need room as well.
    const words = (popup.current?.offsetHeight ?? 0) + APART + EDGE
    const seen =
      top >= innerHeight * 0.15 &&
      bottom <= innerHeight * 0.7 &&
      Math.max(top, innerHeight - bottom) >= words &&
      left >= 0 &&
      right <= innerWidth
    if (seen) return
    const large = bottom - top + 2 * words > innerHeight
    target.scrollIntoView({
      behavior: motion === 'off' ? 'instant' : 'smooth',
      block: large ? 'start' : 'center',
      inline: 'nearest',
    })
  }, [target, layer, motion])

  // The rest of the page is behind the dark, so Tab goes round between the words and the element.
  const free = step?.interactive === true ? target : null
  useEffect(() => {
    if (!layer) return
    const turn = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      const presses = event.key === 'Enter' || event.key === ' '
      if (event.key !== 'Tab' && !presses) return
      const now = document.activeElement
      const outside = now && now !== document.body && !layer.contains(now) && !free?.contains(now)
      // Such as a menu that the element has opened.
      if (outside && portal?.contains(now)) return
      if (presses) {
        if (!outside) return
        event.preventDefault()
        onward.current?.focus()
        return
      }
      const ring = [...reachable(popup.current), ...reachable(free)]
      const place = now instanceof HTMLElement ? ring.indexOf(now) : -1
      const next = place + (event.shiftKey ? -1 : 1)
      event.preventDefault()
      ring[place < 0 ? 0 : (next + ring.length) % ring.length]?.focus()
    }
    // A press on the dark does nothing, so it does not take the focus from the words either.
    const stay = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.matches('.dz-tour-block'))
        event.preventDefault()
    }
    document.addEventListener('keydown', turn, true)
    layer.addEventListener('mousedown', stay)
    return () => {
      document.removeEventListener('keydown', turn, true)
      layer.removeEventListener('mousedown', stay)
    }
  }, [layer, free, portal])

  // The page may go on while the focus is in the element of the step before, now behind the dark.
  const before = useRef(key)
  useEffect(() => {
    if (key === before.current) return
    const first = before.current === undefined
    before.current = key
    const now = document.activeElement
    if (first || key === undefined || popup.current?.contains(now) || free?.contains(now)) return
    onward.current?.focus()
  }, [key, free])

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next, { reason, event }) => {
        if (next) begin()
        else if (reason === 'escape-key') {
          // The key belongs to what is open over the element, if there is something.
          const from = event.target
          const other =
            from instanceof Element &&
            from !== document.body &&
            !layer?.contains(from) &&
            portal?.contains(from)
          if (!other) skip()
        }
      }}
    >
      {trigger ? <Popover.Trigger render={trigger} /> : null}
      <Popover.Portal container={portal}>
        <div ref={setLayer} className="dz-tour" data-lit={target ? '' : undefined}>
          <div className="dz-tour-dark" />
          <div className="dz-tour-block" data-open={free ? '' : undefined} />
          <div ref={spot} className="dz-tour-light" />
          <Popover.Positioner
            className="dz-tour-positioner"
            positionMethod="fixed"
            anchor={target ?? middle}
            side={step?.side ?? 'bottom'}
            align={target ? 'start' : 'center'}
            alignOffset={target ? ASIDE : 0}
            sideOffset={target ? APART : ({ positioner }) => -positioner.height / 2}
            collisionPadding={EDGE}
            collisionAvoidance={target && tight ? ONTO : undefined}
          >
            <Popover.Popup
              initialFocus={onward}
              {...rest}
              ref={popup}
              aria-modal={free ? undefined : true}
              className={className ? `dz-tour-popup ${className}` : 'dz-tour-popup'}
            >
              {/* It stays while the steps change, so each new one is read out. */}
              <div aria-live="polite" aria-atomic="true">
                <Popover.Title className="dz-tour-title">{step?.title}</Popover.Title>
                <Popover.Description render={<div />} className="dz-tour-text">
                  {waiting ? words.waiting : step?.children}
                </Popover.Description>
              </div>
              <Wire
                className="dz-tour-wire"
                signal={waiting ? 'busy' : 'idle'}
                value={waiting ? undefined : (at + 1) / steps.length}
                color={color}
                options={WIRE}
              />
              <div className="dz-tour-bar">
                <span className="dz-tour-place">{words.place(at + 1, steps.length)}</span>
                {last ? null : (
                  <Button size="small" variant="quiet" onClick={skip}>
                    {words.skip}
                  </Button>
                )}
                <Button
                  size="small"
                  variant="quiet"
                  disabled={at === 0}
                  focusableWhenDisabled
                  onClick={() => {
                    back.current = true
                    goTo(at - 1)
                  }}
                >
                  {words.back}
                </Button>
                <Button
                  ref={onward}
                  size="small"
                  onClick={() => {
                    back.current = false
                    if (last) end()
                    else goTo(at + 1)
                  }}
                >
                  {last ? words.done : words.next}
                </Button>
              </div>
            </Popover.Popup>
          </Popover.Positioner>
          {/* Words that stand on the element need no wire, and it would run across them. */}
          {target && !tight ? (
            <WireBeam from={popup} to={spot} signal="live" color={color} options={BEAM} />
          ) : null}
        </div>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** Where the words stand that are about nothing on the page. */
const middle = {
  getBoundingClientRect: () => new DOMRect(innerWidth / 2, innerHeight / 2, 0, 0),
}
