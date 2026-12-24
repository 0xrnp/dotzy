import { Field } from '@base-ui/react/field'
import { OTPField as Base } from '@base-ui/react/otp-field'
import type { ComponentProps, ReactNode } from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { Wire } from '../wire'
import './one-time-code.css'

export interface OneTimeCodeProps
  extends Omit<
    ComponentProps<typeof Base.Root>,
    'className' | 'children' | 'render' | 'length' | 'onValueComplete'
  > {
  className?: string | undefined
  label: ReactNode
  /** Number of characters. */
  length?: number | undefined
  /** Called when the last box is filled, by typing or by paste. */
  onComplete?: ((value: string) => void) | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
  /** Names each box after the first, which takes the field's label. */
  characterLabel?: ((position: number, length: number) => string) | undefined
}

const WIRE = { sag: 5, every: 50, still: true } as const

export function OneTimeCode({
  label,
  length = 6,
  onComplete,
  description,
  error,
  className,
  requiredLabel,
  characterLabel = (position, total) => `Character ${position} of ${total}`,
  value,
  defaultValue = '',
  onValueChange,
  name,
  disabled = false,
  required,
  ...rest
}: OneTimeCodeProps) {
  const [code, setCode, ref] = useHeld(value, defaultValue)
  const message = disabled ? undefined : error || undefined
  const positions = Array.from({ length }, (_, index) => index + 1)
  return (
    <Field.Root
      ref={ref}
      className={className ? `dw-otp ${className}` : 'dw-otp'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <Field.Label className="dw-field-label">{label}</Field.Label>
      </Head>
      <div className="dw-otp-body">
        <Base.Root
          {...rest}
          className="dw-otp-boxes"
          length={length}
          value={code}
          required={required}
          onValueChange={(next, details) => {
            onValueChange?.(next, details)
            if (!details.isCanceled) setCode(next)
          }}
          onValueComplete={(next) => onComplete?.(next)}
        >
          {positions.map((position) => (
            <Base.Input
              key={position}
              className="dw-otp-box"
              {...(position > 1 ? { 'aria-label': characterLabel(position, length) } : {})}
            />
          ))}
        </Base.Root>
        <Wire
          className="dw-otp-wire"
          signal={message ? 'strained' : 'idle'}
          value={Math.min(1, code.length / length)}
          options={WIRE}
        />
      </div>
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
