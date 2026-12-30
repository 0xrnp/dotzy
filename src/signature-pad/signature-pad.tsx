import { Field } from '@base-ui/react/field'
import { type ComponentProps, type ReactNode, useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '../button'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { useReset } from '../field/use-reset'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { Wire } from '../wire'
import { Pad } from './pad'
import { clean, type Signature } from './signature'
import './signature-pad.css'

export interface SignaturePadLabels {
  /** Said under the pad, and read out when it changes. */
  empty: string
  signed: string
  /** The button that changes from drawing to typing. */
  type: string
  draw: string
  /** Names the text field. */
  name: string
  /** Takes the last stroke back. */
  undo: string
  clear: string
  /** Takes the place of `clear`, until something new is drawn. */
  restore: string
}

const LABELS: SignaturePadLabels = {
  empty: 'Not signed',
  signed: 'Signed',
  type: 'Type instead',
  draw: 'Draw instead',
  name: 'Your name',
  undo: 'Undo',
  clear: 'Clear',
  restore: 'Restore',
}

export interface SignaturePadProps
  extends Omit<ComponentProps<'div'>, 'className' | 'children' | 'defaultValue'> {
  className?: string | undefined
  label: ReactNode
  /** The strokes or the typed name, and `null` while it is not signed. */
  value?: Signature | null | undefined
  defaultValue?: Signature | null | undefined
  /** Called after each stroke and each letter, and with `null` when nothing is left. */
  onValueChange?: ((value: Signature | null) => void) | undefined
  description?: ReactNode
  error?: string | undefined
  required?: boolean | undefined
  requiredLabel?: ReactNode
  disabled?: boolean | undefined
  /** A form gets the value as JSON, or an empty text. */
  name?: string | undefined
  /** The `id` of a form elsewhere on the page. */
  form?: string | undefined
  labels?: Partial<SignaturePadLabels> | undefined
}

const WIRE = { sag: 4, every: 70, still: true } as const
const write = (signature: Signature | null) => (signature ? JSON.stringify(signature) : '')

/** What can come back, as long as the value is the one it was put aside for. */
interface Aside {
  of: string
  cleared: Signature | null
  /** What was drawn while a name is typed, and the other way round. */
  other: Signature | null
}

export function SignaturePad({
  label,
  className,
  value,
  defaultValue = null,
  onValueChange,
  description,
  error,
  required = false,
  requiredLabel = 'required',
  disabled = false,
  name,
  form,
  labels,
  'aria-describedby': describedBy,
  ...rest
}: SignaturePadProps) {
  const text = { ...LABELS, ...labels }
  const [held, setHeld, box] = useHeld<Signature | null>(value, defaultValue)
  const signature = useMemo(() => clean(held), [held])
  const written = useMemo(() => write(signature), [signature])
  const { input, changed } = useTell(written)

  const nothing: Aside = { of: written, cleared: null, other: null }
  const [aside, setAside] = useState(nothing)
  // The page has set another value since, and what was before that is no longer wanted.
  const { cleared, other } = aside.of === written ? aside : nothing
  const [chosen, setChosen] = useState(signature?.kind ?? 'drawn')
  const kind = signature?.kind ?? chosen
  const typing = kind === 'typed'
  const back = signature === null && cleared?.kind === kind ? cleared : null

  /** What stands in the field, which can end with a space that is no part of the name. */
  const [typed, setTyped] = useState('')
  const typedName = signature?.kind === 'typed' ? signature.name : ''
  const [focused, setFocused] = useState(false)

  const [round, setRound] = useState(0)
  useReset(input, () => {
    setAside({ of: '', cleared: null, other: null })
    setTyped('')
    setRound(round + 1)
  })

  const swap = useRef<HTMLButtonElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const labelId = useId()
  const stateId = useId()
  const requiredId = useId()
  const messagesId = useId()
  const message = disabled ? undefined : error || undefined

  const change = (next: Signature | null, keep: Partial<Aside> = {}) => {
    const of = write(next)
    setAside({ cleared, other, ...keep, of })
    setChosen(next?.kind ?? kind)
    if (of === written) return
    changed()
    setHeld(next)
    onValueChange?.(next)
  }
  const undo = () => {
    if (signature?.kind !== 'drawn') return
    const strokes = signature.strokes.slice(0, -1)
    change(strokes.length > 0 ? { ...signature, strokes } : null)
  }
  const turn = () => {
    const to = typing ? 'drawn' : 'typed'
    flushSync(() => {
      change(other?.kind === to ? other : null, { other: signature })
      setChosen(to)
    })
    // At once, or a phone does not open its keyboard.
    if (to === 'typed') nameInput.current?.focus()
  }

  return (
    <Field.Root
      role="group"
      aria-labelledby={labelId}
      {...rest}
      aria-describedby={joined(
        describedBy,
        stateId,
        required && requiredId,
        (description || message) && messagesId,
      )}
      className={className ? `dz-field dz-signature ${className}` : 'dz-field dz-signature'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={<span id={requiredId}>{requiredLabel}</span>}>
        <span id={labelId} className="dz-field-label">
          {label}
        </span>
      </Head>
      <div ref={box} className="dz-signature-box">
        <Pad
          key={round}
          signature={signature}
          written={written}
          typing={typing}
          disabled={disabled}
          wrong={Boolean(message)}
          onDraw={(next) => change(next, { cleared: null })}
        />
        <HeldInput
          ref={input}
          name={name}
          form={form}
          disabled={disabled}
          required={required}
          value={written}
          onFocus={() => (typing ? nameInput : swap).current?.focus()}
        />
      </div>
      {typing ? (
        <>
          <Field.Label className="dz-signature-name">
            <span className="dz-signature-name-label">{text.name}</span>
            <Field.Control
              ref={nameInput}
              form={form}
              type="text"
              className="dz-field-input"
              autoComplete="name"
              spellCheck={false}
              aria-required={required || undefined}
              value={typed.trim() === typedName ? typed : typedName}
              onValueChange={(next) => {
                setTyped(next)
                change(next.trim() ? { kind: 'typed', name: next.trim() } : null)
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
            />
          </Field.Label>
          <Wire className="dz-field-wire" signal={focused ? 'lit' : 'idle'} options={WIRE} />
        </>
      ) : null}
      <div className="dz-signature-end">
        <span id={stateId} role="status" className="dz-signature-state">
          {signature ? text.signed : text.empty}
        </span>
        <Button ref={swap} variant="quiet" size="small" disabled={disabled} onClick={turn}>
          {typing ? text.draw : text.type}
        </Button>
        {typing ? null : (
          <Button
            variant="quiet"
            size="small"
            disabled={disabled || !signature}
            focusableWhenDisabled={!disabled}
            onClick={undo}
          >
            {text.undo}
          </Button>
        )}
        <Button
          variant="quiet"
          size="small"
          disabled={disabled || !(signature || back)}
          focusableWhenDisabled={!disabled}
          onClick={() =>
            back ? change(back, { cleared: null }) : change(null, { cleared: signature })
          }
        >
          {back ? text.restore : text.clear}
        </Button>
      </div>
      <div id={messagesId}>
        <Messages description={description} message={message} />
      </div>
    </Field.Root>
  )
}
