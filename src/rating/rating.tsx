import { DirectionProvider } from '@base-ui/react/direction-provider'
import { Field } from '@base-ui/react/field'
import { Fieldset } from '@base-ui/react/fieldset'
import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  useRef,
  useState,
} from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { useDirection } from '../form/direction'
import { useTell } from '../form/tell'
import { useLocale } from '../look/locale'
import { Wire } from '../wire'
import { type Lit, Star } from './star'
import './rating.css'

export interface RatingProps
  extends Omit<
    ComponentProps<typeof RadioGroup<number | null>>,
    | 'className'
    | 'children'
    | 'render'
    | 'value'
    | 'defaultValue'
    | 'onValueChange'
    | 'readOnly'
    | 'style'
  > {
  className?: string | undefined
  style?: CSSProperties | undefined
  label: ReactNode
  /** `null` while nothing is chosen. One in between, such as 3.6, is shown to the nearest half. */
  value?: number | null | undefined
  defaultValue?: number | undefined
  onValueChange?: ((value: number | null) => void) | undefined
  /** How many stars there are. */
  max?: number | undefined
  /** Only shows the value, in one line with other text. */
  readOnly?: boolean | undefined
  /** What each star means, the first one first, such as `poor` and `great`. */
  names?: readonly string[] | undefined
  /** Writes a value that has no name. `written` is the value in the visitor's language. */
  valueText?: ((written: string, max: number) => string) | undefined
  /** Pressing the chosen star once more takes it back, and so does Delete. */
  clearable?: boolean | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
}

const WIRE = { sag: 4, every: 70, still: true } as const

/** How much of each star is lit, to the nearest half. */
const litAt = (value: number, star: number): Lit => {
  const part = Math.round((value - star + 1) * 2) / 2
  return part >= 1 ? 1 : part > 0 ? 0.5 : 0
}

export function Rating({
  label,
  className,
  value,
  defaultValue,
  onValueChange,
  max: most = 5,
  readOnly = false,
  names,
  valueText = (written, max) => `${written} of ${max}`,
  clearable = false,
  description,
  error,
  name,
  disabled = false,
  required,
  requiredLabel,
  onKeyDown,
  onPointerLeave,
  id,
  style,
  ...rest
}: RatingProps) {
  const [held, setHeld, ref] = useHeld<number | null>(value, defaultValue ?? null)
  const max = Number.isFinite(most) ? Math.max(1, Math.round(most)) : 5
  const chosen = held !== null && Number.isFinite(held) ? Math.min(Math.max(held, 0), max) : null
  const [at, setAt] = useState<number | null>(null)
  const { input, changed } = useTell(String(chosen))
  const row = useRef<HTMLDivElement>(null)
  const direction = useDirection(row)
  const number = new Intl.NumberFormat(useLocale(), { maximumFractionDigits: 1 })
  const say = (n: number) => names?.[n - 1] ?? valueText(number.format(n), max)
  const stars = Array.from({ length: max }, (_, i) => i + 1)

  const message = disabled ? undefined : error || undefined

  if (readOnly) {
    const { form, inputRef: _inputRef, ...given } = rest
    const shown = (
      <>
        <span className="dw-hidden">
          <span className="dw-field-label">{label}</span>:{' '}
        </span>
        <span className="dw-rating-stars" aria-hidden="true">
          {stars.map((star) => (
            <Star key={star} lit={litAt(chosen ?? 0, star)} order={star} />
          ))}
        </span>
        {chosen === null ? null : <span className="dw-rating-text">{say(chosen)}</span>}
        {name && chosen !== null ? (
          <input type="hidden" name={name} form={form} disabled={disabled} value={chosen} />
        ) : null}
      </>
    )
    const more = Boolean(description || message)
    const own = more ? 'dw-rating' : 'dw-rating-shown'
    return (
      <Field.Root
        {...given}
        id={id}
        style={style}
        className={className ? `${own} ${className}` : own}
        disabled={disabled}
        invalid={Boolean(message)}
        render={more ? <div /> : <span />}
      >
        {more ? <span className="dw-rating-shown">{shown}</span> : shown}
        {more ? <Messages description={description} message={message} /> : null}
      </Field.Root>
    )
  }

  const shown = at ?? chosen ?? 0
  const change = (next: number | null) => {
    setHeld(next)
    onValueChange?.(next)
  }
  const clear = () => {
    // No radio button says that it is not chosen any more.
    changed()
    setAt(null)
    change(null)
  }
  return (
    <DirectionProvider direction={direction}>
      <Field.Root
        ref={ref}
        className={className ? `dw-rating ${className}` : 'dw-rating'}
        name={name}
        disabled={disabled}
        invalid={Boolean(message)}
      >
        <Fieldset.Root
          className="dw-rating-group"
          render={
            <RadioGroup<number | null>
              {...rest}
              id={id}
              style={style}
              value={chosen}
              required={required}
              onValueChange={(next) => change(next)}
              onKeyDown={(event) => {
                onKeyDown?.(event)
                const asked = event.key === 'Delete' || event.key === 'Backspace'
                if (!clearable || !asked || chosen === null || event.defaultPrevented) return
                event.preventDefault()
                clear()
              }}
              onPointerLeave={(event) => {
                onPointerLeave?.(event)
                setAt(null)
              }}
            />
          }
        >
          <Head required={required} requiredLabel={requiredLabel}>
            <Fieldset.Legend className="dw-field-label">{label}</Fieldset.Legend>
          </Head>
          <div className="dw-rating-row">
            <div
              ref={row}
              className="dw-rating-stars"
              style={{ '--dw-rating-max': max } as CSSProperties}
            >
              {stars.map((star) => (
                // Without an item of its own, a server gives every star the id of the field.
                <Field.Item key={star} className="dw-rating-item">
                  <Radio.Root
                    value={star}
                    inputRef={star === 1 ? input : undefined}
                    aria-label={say(star)}
                    className="dw-rating-pick"
                    onPointerEnter={(event) => {
                      if (event.pointerType === 'mouse' && !disabled) setAt(star)
                    }}
                    onClick={() => {
                      if (clearable && star === chosen) clear()
                    }}
                  >
                    <Star lit={litAt(shown, star)} order={star} />
                  </Radio.Root>
                </Field.Item>
              ))}
              <Wire
                className="dw-rating-wire"
                signal={message ? 'strained' : 'idle'}
                value={message ? undefined : shown / max}
                options={WIRE}
              />
            </div>
            <span className="dw-rating-text" aria-hidden="true">
              {shown > 0 ? say(shown) : null}
            </span>
          </div>
        </Fieldset.Root>
        <Messages description={description} message={message} />
      </Field.Root>
    </DirectionProvider>
  )
}
