import { Button as BaseButton } from '@base-ui/react/button'
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react'
import type { Signal } from '../engine/signal'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import '../button/button.css'
import './hold-button.css'

export interface HoldButtonTask {
  /** Aborts when the button is removed before the work ends. */
  signal: AbortSignal
}

export interface HoldButtonProps extends Omit<ComponentProps<typeof BaseButton>, 'className'> {
  className?: string | undefined
  /** `solid` for the one thing to do here, `quiet` for the rest. */
  variant?: 'solid' | 'quiet' | undefined
  /**
   * Called after a full hold, or a second plain activation. Return a promise to keep the button
   * busy until it settles.
   */
  onHeld: (task: HoldButtonTask) => unknown
  /** Milliseconds of holding. */
  duration?: number | undefined
  holdingLabel?: ReactNode
  /** Asks for the second activation from someone who cannot hold, such as "Press again to delete". */
  againLabel?: ReactNode
  busyLabel?: ReactNode
  doneLabel?: ReactNode
  failedLabel?: ReactNode
  /** Called when `onHeld` fails. Without it the error goes to the global error handler. */
  onRunError?: ((error: unknown) => void) | undefined
}

type Phase = 'idle' | 'holding' | 'asking' | 'busy' | 'done' | 'failed'

interface Press {
  source: 'key' | 'pointer'
  /** `timeStamp` of the event that began it, so a late handler cannot stretch or shorten it. */
  at: number
}

const DONE_FOR = 1600
/** A second press sooner than this is a double press, not an answer. */
const ANSWER_AFTER = 500
const WIRE = { taper: false, swell: 0.6, sag: 5, gap: 6, every: 70 } as const
/** Lit share per second on the way back. */
const BACK_RATE = 2.4
const isHoldKey = (key: string) => key === ' ' || key === 'Enter'

export function HoldButton({
  children,
  className,
  variant = 'solid',
  onHeld,
  duration = 1000,
  holdingLabel = 'Keep holding',
  againLabel = 'Press again to confirm',
  busyLabel = children,
  doneLabel = 'Done',
  failedLabel = 'Failed, try again',
  onRunError,
  disabled = false,
  onClick,
  onKeyDown,
  onKeyUp,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  onContextMenu,
  onBlur,
  ...rest
}: HoldButtonProps) {
  const still = useDotwork().motion === 'off'
  const [phase, setPhase] = useState<Phase>('idle')
  const [share, setShare] = useState(0)
  const [touched, setTouched] = useState(false)
  const press = useRef<Press | null>(null)
  const armed = useRef(false)
  const askedAt = useRef(0)
  const work = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const steps = useRef<ReturnType<typeof setInterval>>(undefined)
  // The timer outlives the render that started it.
  const latest = useRef({ onHeld, onRunError, disabled })
  latest.current = { onHeld, onRunError, disabled }

  const stop = () => {
    press.current = null
    clearTimeout(timer.current)
    clearInterval(steps.current)
  }

  useEffect(
    () => () => {
      work.current?.abort()
      work.current = null
      clearTimeout(timer.current)
      clearInterval(steps.current)
    },
    [],
  )

  const complete = async () => {
    stop()
    armed.current = false
    if (work.current || latest.current.disabled) {
      setPhase('idle')
      return
    }
    const controller = new AbortController()
    work.current = controller
    let failed = false
    try {
      const result = latest.current.onHeld({ signal: controller.signal })
      if (result instanceof Promise) {
        setPhase('busy')
        await result
      }
    } catch (error) {
      failed = true
      if (!controller.signal.aborted) (latest.current.onRunError ?? reportError)(error)
    }
    if (work.current !== controller) return
    work.current = null
    setPhase(failed ? 'failed' : 'done')
    if (!failed) timer.current = setTimeout(() => setPhase('idle'), DONE_FOR)
  }

  const settle = () => setPhase(armed.current ? 'asking' : 'idle')

  const ask = (at: number) => {
    stop()
    if (armed.current && at - askedAt.current >= ANSWER_AFTER) {
      void complete()
      return
    }
    if (!armed.current) askedAt.current = at
    armed.current = true
    setTouched(true)
    setPhase('asking')
  }

  const begin = (source: Press['source'], at: number) => {
    if (press.current || work.current || latest.current.disabled) return
    clearTimeout(timer.current)
    press.current = { source, at }
    setTouched(true)
    setPhase('holding')
    timer.current = setTimeout(() => void complete(), duration)
    if (!still) return
    // Without motion the wire jumps, so it is moved in quarters to keep showing the time.
    setShare(0)
    steps.current = setInterval(() => setShare((n) => Math.min(1, n + 0.25)), duration / 4)
  }

  const release = (source: Press['source'], at: number) => {
    const held = press.current
    if (held?.source !== source) return
    if (at - held.at >= duration) void complete()
    else if (source === 'pointer') {
      stop()
      settle()
    }
    // A key let go early is all that someone who cannot hold a key can do, so it asks.
    else ask(at)
  }

  const abort = () => {
    if (!press.current) return
    stop()
    settle()
  }

  const holding = phase === 'holding'
  const filled = holding ? (still ? share : 1) : phase === 'done' ? 1 : 0
  const signal: Signal =
    phase === 'busy' ? 'busy' : phase === 'failed' ? 'failed' : touched ? 'down' : 'idle'
  const labels: [Phase, ReactNode][] = [
    ['idle', children],
    ['holding', holdingLabel],
    ['asking', againLabel],
    ['busy', busyLabel],
    ['done', doneLabel],
    ['failed', failedLabel],
  ]

  return (
    <>
      <BaseButton
        {...rest}
        className={className ? `dw-button dw-hold-button ${className}` : 'dw-button dw-hold-button'}
        data-variant={variant}
        data-phase={phase}
        aria-busy={phase === 'busy' || undefined}
        disabled={disabled || phase === 'busy'}
        focusableWhenDisabled={phase === 'busy'}
        onKeyDown={(event) => {
          onKeyDown?.(event)
          if (event.defaultPrevented || !isHoldKey(event.key)) return
          // Stops the browser's own click, which would count as a plain activation.
          event.preventDefault()
          if (!event.repeat) begin('key', event.timeStamp)
        }}
        onKeyUp={(event) => {
          onKeyUp?.(event)
          if (!isHoldKey(event.key)) return
          event.preventDefault()
          release('key', event.timeStamp)
        }}
        onPointerDown={(event) => {
          onPointerDown?.(event)
          if (!event.defaultPrevented && event.button === 0) begin('pointer', event.timeStamp)
        }}
        onPointerUp={(event) => {
          onPointerUp?.(event)
          release('pointer', event.timeStamp)
        }}
        onPointerLeave={(event) => {
          onPointerLeave?.(event)
          if (press.current?.source === 'pointer') abort()
        }}
        onPointerCancel={(event) => {
          onPointerCancel?.(event)
          abort()
        }}
        onContextMenu={(event) => {
          onContextMenu?.(event)
          // A long touch asks for the browser's menu in the middle of the hold.
          if (press.current) event.preventDefault()
        }}
        onBlur={(event) => {
          onBlur?.(event)
          // Only a hold owns the timer. After one, it is what takes the done label away.
          if (press.current) stop()
          armed.current = false
          setPhase((now) => (now === 'holding' || now === 'asking' ? 'idle' : now))
        }}
        onClick={(event) => {
          onClick?.(event)
          // A mouse or finger click counts its presses in `detail`. Those are holds, handled
          // above. 0 comes from assistive technology and scripts.
          if (event.defaultPrevented || event.detail !== 0 || work.current) return
          ask(event.timeStamp)
        }}
      >
        {labels.map(([name, label]) => (
          <span key={name} className="dw-button-label" aria-hidden={name !== phase || undefined}>
            {label}
          </span>
        ))}
        <Wire
          className="dw-button-wire"
          signal={signal}
          value={signal === 'down' ? filled : undefined}
          rate={still ? 0 : holding ? 1000 / duration : filled === 0 ? BACK_RATE : 0}
          options={WIRE}
        />
      </BaseButton>
      <span role="status" className="dw-hidden">
        {phase === 'asking'
          ? againLabel
          : phase === 'done'
            ? doneLabel
            : phase === 'failed'
              ? failedLabel
              : null}
      </span>
    </>
  )
}
