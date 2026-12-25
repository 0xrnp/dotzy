import { Button as BaseButton } from '@base-ui/react/button'
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react'
import type { Signal } from '../engine/signal'
import { Wire } from '../wire'
import './button.css'

export interface ButtonTask {
  /** Aborts when the button is removed before the work ends. */
  signal: AbortSignal
  /** Reports progress from 0 to 1, when the length is known. */
  report: (progress: number) => void
}

export interface ButtonProps extends Omit<ComponentProps<typeof BaseButton>, 'className'> {
  className?: string | undefined
  /** `solid` for the one thing to do here, `quiet` for the rest. */
  variant?: 'solid' | 'quiet' | undefined
  /** `small` is for tight places, such as the head of a code block or a table row. */
  size?: 'medium' | 'small' | undefined
  /** Work to do on press. The button stays busy until it settles, and ignores more presses. */
  run?: ((task: ButtonTask) => Promise<unknown>) | undefined
  busyLabel?: ReactNode
  doneLabel?: ReactNode
  failedLabel?: ReactNode
  /** Called when `run` rejects. Without it the error goes to the global error handler. */
  onRunError?: ((error: unknown) => void) | undefined
}

type Phase = 'idle' | 'busy' | 'done' | 'failed'

const SIGNALS: Record<Phase, Signal> = {
  idle: 'idle',
  busy: 'busy',
  done: 'done',
  failed: 'failed',
}
const DONE_FOR = 1600
const WIRE = { taper: false, swell: 0.6, sag: 5, gap: 6, every: 70 } as const

export function Button({
  children,
  className,
  variant = 'solid',
  size = 'medium',
  run,
  busyLabel = children,
  doneLabel = 'Done',
  failedLabel = 'Failed, try again',
  onRunError,
  onClick,
  disabled = false,
  focusableWhenDisabled = false,
  ...rest
}: ButtonProps) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState<number>()
  const work = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(
    () => () => {
      work.current?.abort()
      work.current = null
      clearTimeout(timer.current)
    },
    [],
  )

  const start = async (task: NonNullable<typeof run>) => {
    // The ref, not the state, because two presses can arrive before a render.
    if (work.current) return
    const controller = new AbortController()
    work.current = controller
    clearTimeout(timer.current)
    setProgress(undefined)
    setPhase('busy')
    let failed = false
    try {
      await task({
        signal: controller.signal,
        report: (n) => {
          if (work.current === controller) setProgress(n)
        },
      })
    } catch (error) {
      failed = true
      if (!controller.signal.aborted) (onRunError ?? reportError)(error)
    }
    if (work.current !== controller) return
    work.current = null
    setPhase(failed ? 'failed' : 'done')
    if (!failed) timer.current = setTimeout(() => setPhase('idle'), DONE_FOR)
  }

  const labels: [Phase, ReactNode][] = run
    ? [
        ['idle', children],
        ['busy', busyLabel],
        ['done', doneLabel],
        ['failed', failedLabel],
      ]
    : [['idle', children]]

  return (
    <>
      <BaseButton
        {...rest}
        className={className ? `dw-button ${className}` : 'dw-button'}
        data-variant={variant}
        data-size={size}
        data-phase={phase}
        aria-busy={phase === 'busy' || undefined}
        disabled={disabled || phase === 'busy'}
        focusableWhenDisabled={focusableWhenDisabled || phase === 'busy'}
        onClick={(event) => {
          onClick?.(event)
          if (run && !event.defaultPrevented) void start(run)
        }}
      >
        {labels.map(([name, label]) => (
          <span key={name} className="dw-button-label" aria-hidden={name !== phase || undefined}>
            {label}
          </span>
        ))}
        <Wire
          className="dw-button-wire"
          signal={SIGNALS[phase]}
          value={phase === 'busy' || phase === 'failed' ? progress : undefined}
          options={WIRE}
        />
      </BaseButton>
      {run ? (
        <span role="status" className="dw-hidden">
          {phase === 'done' ? doneLabel : phase === 'failed' ? failedLabel : null}
        </span>
      ) : null}
    </>
  )
}
