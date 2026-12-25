import { Field } from '@base-ui/react/field'
import { type ComponentProps, type ReactNode, useCallback, useState } from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { Icon } from '../look/icon'
import { Wire } from '../wire'
import './password-field.css'

export interface PasswordFieldProps
  extends Omit<
    ComponentProps<typeof Field.Control>,
    'className' | 'children' | 'render' | 'type' | 'value' | 'defaultValue' | 'autoComplete'
  > {
  className?: string | undefined
  label: ReactNode
  value?: string | undefined
  defaultValue?: string | undefined
  /** `new` lets a password manager offer to make one. */
  autoComplete?: 'current-password' | 'new-password' | undefined
  /** How strong a password is, from 0 to 1. */
  strength?: ((value: string) => number) | undefined
  strengthLabel?: string | undefined
  /** From weakest to strongest, each covering an equal share. */
  strengthLevels?: readonly string[] | undefined
  showLabel?: string | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
  disabled?: boolean | undefined
}

const WIRE = { sag: 4, every: 70, still: true } as const
const LEVELS = ['weak', 'fair', 'good', 'strong'] as const

export function PasswordField({
  label,
  description,
  error,
  className,
  value,
  defaultValue,
  onValueChange,
  autoComplete = 'current-password',
  strength,
  strengthLabel = 'Strength',
  strengthLevels = LEVELS,
  showLabel = 'Show password',
  requiredLabel,
  name,
  disabled = false,
  required,
  onFocus,
  onBlur,
  ...rest
}: PasswordFieldProps) {
  const score = (text: string) =>
    text && strength ? Math.min(1, Math.max(0, strength(text))) : undefined
  // Only the score is kept. The password itself stays in the input.
  const [typed, setTyped, ref] = useHeld<number | undefined>(undefined, score(defaultValue ?? ''))
  const [focused, setFocused] = useState(false)
  const [shown, setShown] = useState(false)
  // A shown password is hidden before it is sent, or the browser may keep it as ordinary text.
  const hideOnSubmit = useCallback((node: HTMLElement | null) => {
    const form = node?.closest('form')
    const hide = () => setShown(false)
    form?.addEventListener('submit', hide)
    return () => form?.removeEventListener('submit', hide)
  }, [])
  const rated = value === undefined ? typed : score(value)
  const level =
    rated === undefined
      ? undefined
      : strengthLevels[
          Math.min(strengthLevels.length - 1, Math.floor(rated * strengthLevels.length))
        ]
  const message = disabled ? undefined : error || undefined

  return (
    <Field.Root
      ref={ref}
      className={className ? `dz-field dz-password ${className}` : 'dz-field dz-password'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <Field.Label className="dz-field-label">{label}</Field.Label>
      </Head>
      <div className="dz-password-group" ref={hideOnSubmit}>
        <Field.Control
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...rest}
          {...(value === undefined ? { defaultValue } : { value })}
          type={shown ? 'text' : 'password'}
          className="dz-field-input dz-password-input"
          autoComplete={autoComplete}
          required={required}
          onValueChange={(next, details) => {
            onValueChange?.(next, details)
            if (!details.isCanceled) setTyped(score(next))
          }}
          onFocus={(event) => {
            onFocus?.(event)
            setFocused(true)
          }}
          onBlur={(event) => {
            onBlur?.(event)
            setFocused(false)
          }}
        />
        <button
          type="button"
          className="dz-password-toggle"
          aria-label={showLabel}
          aria-pressed={shown}
          disabled={disabled}
          onClick={() => setShown(!shown)}
        >
          <Icon name={shown ? 'eye-off' : 'eye'} />
        </button>
      </div>
      <Wire
        className="dz-field-wire"
        // Lit while the field has the focus. Then how far it is lit says how strong the password is,
        // and never not at all.
        signal={message ? 'strained' : focused && rated === undefined ? 'lit' : 'idle'}
        value={
          message && focused
            ? 1
            : focused && rated !== undefined
              ? Math.max(0.08, rated)
              : undefined
        }
        options={WIRE}
      />
      <div className="dz-password-notes">
        <Messages description={description} message={message} />
        {strength ? (
          <span className="dz-password-strength" aria-live="polite">
            {level ? `${strengthLabel}: ${level}` : null}
          </span>
        ) : null}
      </div>
    </Field.Root>
  )
}
