import {
  type ComponentPropsWithoutRef,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import type { Tone } from '../engine/wire'
import { Field } from '../field'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import './subscribe.css'

export interface SubscribeProps
  extends Omit<ComponentPropsWithoutRef<'form'>, 'children' | 'className'> {
  className?: string | undefined
  /**
   * Does the work while scripts run. It failed when it rejects. Give `action` as well, and the
   * form is sent there when they do not.
   */
  onSubscribe?: ((email: string, task: { signal: AbortSignal }) => Promise<unknown>) | undefined
  /** What the address is called when the form is sent to `action`. */
  name?: string | undefined
  label?: ReactNode
  description?: ReactNode
  /** What someone agrees to, in words or with a checkbox. */
  consent?: ReactNode
  /** Colour of the wire when it is done. */
  color?: Tone | undefined
  submitLabel?: string | undefined
  busyLabel?: string | undefined
  retryLabel?: string | undefined
  /** Stays in the place of the form. */
  doneText?: ((email: string) => ReactNode) | undefined
  failedText?: string | ((error: unknown) => string) | undefined
  missingText?: string | undefined
  invalidText?: string | undefined
}

type Phase = 'idle' | 'working' | 'failed' | 'done'
const WIRE = { taper: false, swell: 0.6 } as const
/** Only a mail server knows the rest. */
const LOOKS_RIGHT = /^\S+@\S+$/

export function Subscribe({
  className,
  onSubscribe,
  action,
  method = 'post',
  onSubmit,
  name = 'email',
  label = 'Your email address',
  description,
  consent,
  color,
  submitLabel = 'Subscribe',
  busyLabel = 'Subscribing',
  retryLabel = 'Try again',
  doneText = (email) => `Almost there. A mail with a link is on its way to ${email}.`,
  failedText = 'That did not work. Your address is still here.',
  missingText = 'Fill in your address first',
  invalidText = 'An address looks like ana@post.example',
  ...rest
}: SubscribeProps) {
  const live = useLive()
  const [phase, setPhase] = useState<Phase>('idle')
  const [email, setEmail] = useState('')
  const [problem, setProblem] = useState<string>()
  const wanted = useRef('')
  const form = useRef<HTMLFormElement>(null)
  const message = useRef<HTMLDivElement>(null)
  const done = phase === 'done'
  const hadFocus = useRef(false)
  // The button that had the focus is gone. Someone who went on to something else stays there.
  useEffect(() => {
    if (done && hadFocus.current) message.current?.focus({ preventScroll: true })
  }, [done])

  /** Runs before the work, for a press and for Enter in the field. */
  const onPress = (event: MouseEvent<HTMLElement>) => {
    const field = form.current?.querySelector('input')
    if (!field) return
    wanted.current = field.value.trim()
    const wrong = !wanted.current
      ? missingText
      : LOOKS_RIGHT.test(wanted.current)
        ? undefined
        : invalidText
    setProblem(wrong)
    if (wrong) field.focus()
    // Something in `consent` may be required too, and the browser says so.
    if (wrong || !form.current?.reportValidity()) event.preventDefault()
  }

  const work = async (signal: AbortSignal) => {
    setPhase('working')
    try {
      await onSubscribe?.(wanted.current, { signal })
    } catch (error) {
      if (!signal.aborted) {
        setProblem(typeof failedText === 'function' ? failedText(error) : failedText)
        setPhase('failed')
      }
      throw error
    }
    setEmail(wanted.current)
    hadFocus.current = form.current?.contains(document.activeElement) ?? false
    setPhase('done')
  }

  return (
    <form
      {...rest}
      ref={form}
      // An address must not end up in the address bar.
      method={typeof action === 'function' ? undefined : method}
      action={action}
      className={className ? `dz-subscribe ${className}` : 'dz-subscribe'}
      aria-busy={phase === 'working' || undefined}
      onSubmit={(event) => {
        onSubmit?.(event)
        if (onSubscribe) event.preventDefault()
      }}
    >
      {/* Keeps its room when it is done, so that nothing below it moves. */}
      <div className="dz-subscribe-ask" inert={done}>
        <Field
          type="email"
          name={name}
          label={label}
          description={description}
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          requiredLabel=""
          readOnly={phase === 'working'}
          error={problem}
          onValueChange={() => setProblem(undefined)}
        />
        <Button
          type="submit"
          disabled={!live && !action}
          onClick={onPress}
          {...(onSubscribe ? { run: ({ signal }) => work(signal) } : {})}
          busyLabel={busyLabel}
          doneLabel={submitLabel}
          failedLabel={retryLabel}
          // The field says what went wrong.
          onRunError={() => {}}
        >
          {submitLabel}
        </Button>
        {consent ? <div className="dz-subscribe-consent">{consent}</div> : null}
      </div>
      <div ref={message} className="dz-subscribe-done" role="status" tabIndex={-1}>
        {done ? <p>{doneText(email)}</p> : null}
        <Wire signal={done ? 'done' : 'idle'} color={color} options={WIRE} />
      </div>
    </form>
  )
}
