import { Field } from '@base-ui/react/field'
import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { checks } from '../field/checks'
import { Head, Messages, useHeld } from '../field/parts'
import { useReset } from '../field/use-reset'
import { isComposing } from '../form/composing'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { useLocale } from '../look/locale'
import { Wire } from '../wire'
import {
  type DurationUnit,
  leastOf,
  onStep,
  type Part,
  SIZE,
  spell,
  stepBy,
  understand,
  unitsOf,
  writeDuration,
} from './duration'
import './duration-field.css'

export interface DurationFieldProps
  extends Omit<
    ComponentProps<typeof Field.Control>,
    | 'className'
    | 'children'
    | 'render'
    | 'type'
    | 'value'
    | 'defaultValue'
    | 'onValueChange'
    | 'min'
    | 'max'
    | 'step'
  > {
  className?: string | undefined
  label: ReactNode
  /** In seconds, whatever the units are. `null` while it is empty or not understood. */
  value?: number | null | undefined
  /** In seconds. */
  defaultValue?: number | null | undefined
  /** Called with seconds, also while people type, or with `null`. */
  onValueChange?: ((seconds: number | null) => void) | undefined
  /** The units it is written in, such as `['minutes', 'seconds']`. Less is rounded. */
  units?: readonly DurationUnit[] | undefined
  /** What a number without a unit counts. Minutes, or the smallest of `units` without them. */
  bareUnit?: DurationUnit | undefined
  /** In seconds, and never less than 0. */
  min?: number | undefined
  /** In seconds. */
  max?: number | undefined
  /** In seconds, counted from `min`. */
  step?: number | undefined
  /** How long the words are: `1h 30m`, `1 hr, 30 mins` or `1 hour, 30 minutes`. */
  display?: 'narrow' | 'short' | 'long' | undefined
  /** Whose words are used, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
  /** Submits the seconds under this name. */
  name?: string | undefined
  /** Said when the text is not understood. It gets an example. */
  unclearMessage?: ((example: string) => string) | undefined
  /** Said when it is outside `min` and `max`. It gets them as they are written here. */
  rangeMessage?: ((min: string | undefined, max: string | undefined) => string) | undefined
  /** Said when it is between two steps. It gets the step as it is written here. */
  stepMessage?: ((step: string) => string) | undefined
}

const WIRE = { sag: 4, every: 70, still: true } as const
const SHOWN = ['hours', 'minutes'] as const

function rangeWords(min: string | undefined, max: string | undefined) {
  if (min && max) return `Choose from ${min} to ${max}.`
  return min ? `Choose ${min} or longer.` : `Choose ${max} or shorter.`
}

/** How long something takes, typed in the way people write it. */
export function DurationField({
  label,
  className,
  value,
  defaultValue = null,
  onValueChange,
  units = SHOWN,
  bareUnit,
  min: least,
  max,
  step,
  display = 'narrow',
  locale,
  description,
  error,
  requiredLabel,
  name,
  form,
  disabled = false,
  readOnly = false,
  required = false,
  unclearMessage = (example) => `Write it like ${example}.`,
  rangeMessage = rangeWords,
  stepMessage = (size) => `Use steps of ${size}.`,
  onFocus,
  onBlur,
  onKeyDown,
  ...rest
}: DurationFieldProps) {
  const [held, setHeld, ref] = useHeld(value, defaultValue)
  const seconds = held !== null && Number.isFinite(held) ? held : null
  const language = useLocale(locale)
  const min = least === undefined ? undefined : Math.max(0, least)
  const options = { units, locale: language, bareUnit, display }
  const write = (one: number) => writeDuration(one, options)

  /** What is typed, until the field is left. */
  const [draft, setDraft] = useState<{ text: string; seconds: number | null } | null>(null)
  const [seen, setSeen] = useState(seconds)
  if (seen !== seconds) {
    setSeen(seconds)
    // The page has another value than the one that was typed.
    if (draft && draft.seconds !== seconds) setDraft(null)
  }
  const text = draft?.text ?? (seconds === null ? '' : write(seconds))

  const sent = seconds === null ? '' : String(seconds)
  const { input, changed } = useTell(sent)
  const box = useRef<HTMLDivElement>(null)
  const typed = () => box.current?.querySelector<HTMLInputElement>('.dz-field-input')
  const [focused, setFocused] = useState(false)
  // As in `Field`, nothing is said about it until the field has been left once.
  const [left, setLeft] = useState(false)
  const [said, setSaid] = useState('')
  useReset(box, () => {
    setDraft(null)
    setLeft(false)
    setSaid('')
  })

  /** What the arrows have just changed. It is selected, as in a field for a time. */
  const chosen = useRef<Part>(undefined)
  useLayoutEffect(() => {
    if (chosen.current) typed()?.setSelectionRange(chosen.current.from, chosen.current.to)
    chosen.current = undefined
  })

  const problem = () => {
    if (draft && draft.seconds === null && draft.text.trim()) {
      const [first = 'hours', second] = unitsOf(units)
      const rest = second ? (second === 'hours' ? 12 : 30) * SIZE[second] : 0
      return unclearMessage(write(SIZE[first] + rest))
    }
    if (seconds === null) return undefined
    if (seconds < (min ?? 0) || (max !== undefined && seconds > max))
      return rangeMessage(
        min === undefined && max !== undefined ? undefined : write(min ?? 0),
        max === undefined ? undefined : write(max),
      )
    return step !== undefined && !onStep(seconds, { min, step })
      ? stepMessage(write(step))
      : undefined
  }
  const check = useRef(problem)
  useEffect(() => {
    check.current = problem
  })
  useEffect(() => {
    const control = input.current
    if (!control) return
    checks.set(control, () => check.current())
    return () => {
      checks.delete(control)
    }
  }, [input])

  const change = (text: string, next: number | null) => {
    setDraft({ text, seconds: next })
    if (next === seconds) return
    changed()
    setHeld(next)
    onValueChange?.(next)
  }
  /** Written back in the one way. What is not understood stays, to be put right. */
  const settle = () => {
    if (draft && (draft.seconds !== null || !draft.text.trim())) setDraft(null)
    setLeft(true)
  }

  const turn = (event: KeyboardEvent<HTMLInputElement>, way: 1 | -1) => {
    const now = understand(text, options)
    if (!now && text.trim()) return
    event.preventDefault()
    const caret = event.currentTarget.selectionStart ?? text.length
    const parts = now?.parts ?? []
    const unit = (parts.find(({ to }) => caret <= to) ?? parts.at(-1))?.unit ?? leastOf(units)
    const next = stepBy(seconds ?? 0, unit, way, { min, max, step })
    const written = spell(next, options, unit)
    chosen.current = written.parts.find((part) => part.unit === unit) ?? written.parts.at(-1)
    setSaid(writeDuration(next, { ...options, display: 'long' }))
    change(written.text, next)
  }

  const message = disabled ? undefined : error || (left ? problem() : undefined)

  return (
    <Field.Root
      ref={ref}
      className={className ? `dz-field dz-duration ${className}` : 'dz-field dz-duration'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <Field.Label className="dz-field-label">{label}</Field.Label>
      </Head>
      <div ref={box} className="dz-duration-box">
        <Field.Control
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...rest}
          form={form}
          type="text"
          className="dz-field-input"
          readOnly={readOnly}
          aria-required={required || undefined}
          value={text}
          onValueChange={(next) => {
            setSaid('')
            change(next, understand(next, options)?.seconds ?? null)
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event)
            if (event.defaultPrevented || readOnly || isComposing(event)) return
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
            if (event.key === 'ArrowUp') turn(event, 1)
            else if (event.key === 'ArrowDown') turn(event, -1)
            else if (event.key === 'Enter') settle()
          }}
          onFocus={(event) => {
            onFocus?.(event)
            setFocused(true)
          }}
          onBlur={(event) => {
            onBlur?.(event)
            setFocused(false)
            setSaid('')
            settle()
          }}
        />
        <HeldInput
          ref={input}
          name={name}
          form={form}
          disabled={disabled}
          required={required}
          value={sent}
          onFocus={() => typed()?.focus()}
        />
      </div>
      <span role="status" className="dz-hidden">
        {said}
      </span>
      <Wire
        className="dz-field-wire"
        signal={message ? 'strained' : focused ? 'lit' : 'idle'}
        value={message && focused ? 1 : undefined}
        options={WIRE}
      />
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
