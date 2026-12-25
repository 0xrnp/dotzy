import { Field } from '@base-ui/react/field'
import { Popover } from '@base-ui/react/popover'
import { Slider } from '@base-ui/react/slider'
import {
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { useReset } from '../field/use-reset'
import { isComposing } from '../form/composing'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import {
  type ColorFormat,
  contrast,
  fromHsv,
  type Hsv,
  parse,
  type Rgb,
  read,
  toHsv,
  write,
} from './color'
import { Plane } from './plane'
import { type ColorSwatch, Swatches } from './swatches'
import '../slider/slider.css'
import './color-field.css'

export interface ColorFieldProps
  extends Omit<
    ComponentProps<typeof Field.Control>,
    'className' | 'children' | 'render' | 'type' | 'value' | 'defaultValue' | 'onValueChange'
  > {
  className?: string | undefined
  label: ReactNode
  /** Any CSS colour, also a name or `var(--mine)`. Empty for none. Transparency is left out. */
  value?: string | undefined
  defaultValue?: string | undefined
  /** Called with a colour in the `format`, or with an empty text when it is taken away. */
  onValueChange?: ((value: string) => void) | undefined
  /** How the colour is written, on screen, for `onValueChange` and for a form. */
  format?: ColorFormat | undefined
  /** Colours to choose with one press. Those of the theme if left out. */
  swatches?: readonly ColorSwatch[] | undefined
  /** Says how well the colour reads on this one, such as `var(--dw-ground)`. */
  against?: string | undefined
  /** Those words. `written` is the contrast as a number of the visitor's language. */
  contrastText?: ((ratio: number, written: string) => string) | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
  /** Said when what is typed is no colour. */
  invalidText?: string | undefined
  /** Names the button with the colour, and what it opens. */
  openLabel?: string | undefined
  swatchesLabel?: string | undefined
  saturationLabel?: string | undefined
  brightnessLabel?: string | undefined
  hueLabel?: string | undefined
}

const THEME: readonly ColorSwatch[] = [
  { label: 'accent', color: 'accent' },
  { label: 'text', color: 'ink' },
  { label: 'good', color: 'good' },
  { label: 'second', color: 'series2' },
  { label: 'third', color: 'series3' },
  { label: 'fourth', color: 'series4' },
  { label: 'fifth', color: 'series5' },
]
const textIn = (box: Element | null) => box?.querySelector<HTMLInputElement>('.dw-color-input')
const WIRE = { sag: 4, every: 70, still: true } as const
/** Where the choosing starts while there is no colour. */
const START: Hsv = [210, 0.6, 0.85]

function words(ratio: number, written: string) {
  if (ratio >= 7) return `Easy to read as text: ${written} to 1.`
  if (ratio >= 4.5) return `Good enough for text: ${written} to 1.`
  if (ratio >= 3) return `Only for large text and signs: ${written} to 1.`
  return `Too close to what is behind it to read: ${written} to 1.`
}

/** A CSS colour in numbers. What only the browser can read is known after the first render. */
function useRgb(css: string | undefined, place: RefObject<Element | null>): Rgb | null {
  const { revision } = useDotwork()
  const key = `${css} ${revision}`
  const own = useMemo(() => parse(css ?? ''), [css])
  const [found, setFound] = useState<{ key: string; rgb: Rgb | null }>()
  useEffect(() => {
    if (!own && css && place.current) setFound({ key, rgb: read(css, place.current) })
  }, [own, css, key, place])
  return own ?? (found?.key === key ? found.rgb : null)
}

export function ColorField({
  label,
  className,
  value: given,
  defaultValue = '',
  onValueChange,
  format = 'hex',
  swatches = THEME,
  against,
  contrastText = words,
  description,
  error,
  requiredLabel,
  invalidText = 'This is no colour. Try #3a7bd5, or a name such as teal.',
  openLabel = 'Choose a colour',
  swatchesLabel = 'Colours of the theme',
  saturationLabel = 'Saturation',
  brightnessLabel = 'Brightness',
  hueLabel = 'Hue',
  name,
  form,
  disabled = false,
  readOnly = false,
  required,
  onFocus,
  onBlur,
  onKeyDown,
  'aria-describedby': describedBy,
  ...rest
}: ColorFieldProps) {
  const { portal } = useDotwork()
  const locale = useLocale()
  const [value, setValue, ref] = useHeld(given, defaultValue)
  const group = useRef<HTMLDivElement>(null)
  const rgb = useRgb(value, group)
  const behind = useRgb(against, group)
  const written = rgb ? write(rgb, format) : value
  const { input, changed } = useTell(written)

  /** What is being typed. It becomes the value when the field is left. */
  const [typed, setTyped] = useState<{ text: string; rgb: Rgb | null } | null>(null)
  const [left, setLeft] = useState(false)
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    setTyped(null)
  }
  const [focused, setFocused] = useState(false)
  const [open, setOpen] = useState(false)
  useReset(group, () => {
    setTyped(null)
    setLeft(false)
  })

  // A grey has no hue and black no saturation, so where the marks were is remembered.
  const [marks, setMarks] = useState<{ of: string; at: Hsv }>({ of: '', at: START })
  const hex = rgb ? write(rgb, 'hex') : ''
  const fresh = rgb ? toHsv(rgb) : marks.at
  const at: Hsv = marks.of === hex ? marks.at : fresh[1] === 0 ? [marks.at[0], 0, fresh[2]] : fresh

  const set = (next: string) => {
    setTyped(null)
    setLeft(false)
    if (next === written) return
    changed()
    setValue(next)
    onValueChange?.(next)
  }
  const pick = (next: Hsv) => {
    const color = fromHsv(next)
    setMarks({ of: write(color, 'hex'), at: next })
    set(write(color, format))
  }
  const finish = () => {
    if (!typed) return
    if (typed.text.trim() === '') set('')
    else if (typed.rgb) set(write(typed.rgb, format))
    else setLeft(true)
  }

  const wrong = typed !== null && typed.text.trim() !== '' && !typed.rgb
  const refusal = wrong ? invalidText : ''
  // So that no form is sent with it.
  useEffect(() => textIn(group.current)?.setCustomValidity(refusal), [refusal])
  const message = disabled ? undefined : error || (left && refusal) || undefined
  const locked = disabled || readOnly
  const shown = typed?.rgb ? write(typed.rgb, 'hex') : hex || value

  const labelId = useId()
  const openId = useId()
  const contrastId = useId()
  const ratio = rgb && behind ? contrast(rgb, behind) : undefined
  const ratioText = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
    // Rounded down, so that it never seems to be enough when it is not.
    Math.floor((ratio ?? 1) * 10) / 10,
  )

  return (
    <Popover.Root open={open} onOpenChange={(next) => setOpen(next)}>
      <Field.Root
        ref={ref}
        className={className ? `dw-field dw-color ${className}` : 'dw-field dw-color'}
        disabled={disabled}
        invalid={Boolean(message)}
      >
        <Head required={required} requiredLabel={requiredLabel}>
          <Field.Label id={labelId} className="dw-field-label">
            {label}
          </Field.Label>
        </Head>
        <div ref={group} className="dw-color-group">
          <Popover.Trigger
            id={openId}
            className="dw-color-open"
            aria-label={openLabel}
            aria-labelledby={`${openId} ${labelId}`}
            disabled={locked}
          >
            <span
              className="dw-color-chip"
              data-empty={shown ? undefined : true}
              style={{ backgroundColor: shown || undefined }}
            />
          </Popover.Trigger>
          <Field.Control
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            {...rest}
            type="text"
            form={form}
            className="dw-field-input dw-color-input"
            aria-describedby={joined(describedBy, ratio && contrastId)}
            value={typed?.text ?? written}
            required={required}
            readOnly={readOnly}
            onValueChange={(next) =>
              setTyped({ text: next, rgb: group.current ? read(next, group.current) : null })
            }
            onFocus={(event) => {
              onFocus?.(event)
              setFocused(true)
            }}
            onBlur={(event) => {
              onBlur?.(event)
              setFocused(false)
              finish()
            }}
            onKeyDown={(event) => {
              onKeyDown?.(event)
              // A form is sent with it, so what is typed has to be the value by then.
              if (event.key === 'Enter' && !isComposing(event)) finish()
            }}
          />
          <HeldInput
            ref={input}
            name={name}
            form={form}
            disabled={disabled}
            value={written}
            onFocus={() => textIn(group.current)?.focus()}
          />
        </div>
        <Wire
          className="dw-field-wire"
          signal={message ? 'strained' : focused || open ? 'lit' : 'idle'}
          value={message && (focused || open) ? 1 : undefined}
          options={WIRE}
        />
        {against ? (
          <div id={contrastId} className="dw-color-contrast">
            {ratio ? (
              <>
                <span
                  className="dw-color-sample"
                  aria-hidden="true"
                  style={{ backgroundColor: against, color: hex }}
                >
                  Aa
                </span>
                <span>{contrastText(ratio, ratioText)}</span>
              </>
            ) : null}
          </div>
        ) : null}
        <Messages description={description} message={message} />
      </Field.Root>
      <Popover.Portal container={portal}>
        {/* Offset past the wire, which stays lit while this is open. */}
        <Popover.Positioner
          className="dw-color-positioner"
          anchor={group}
          align="start"
          sideOffset={16}
          collisionPadding={8}
        >
          <Popover.Popup className="dw-color-popup" aria-labelledby={`${openId} ${labelId}`}>
            <Swatches
              label={swatchesLabel}
              swatches={swatches}
              current={hex}
              onPick={(color) => set(write(color, format))}
            />
            <Plane
              color={at}
              css={write(fromHsv(at), 'hex')}
              onPick={pick}
              saturationLabel={saturationLabel}
              brightnessLabel={brightnessLabel}
            />
            <div dir="ltr">
              <Slider.Root<number>
                value={Math.round(at[0]) % 360}
                max={359}
                onValueChange={(hue) => pick([hue, at[1], at[2]])}
              >
                <Slider.Control className="dw-slider-control dw-color-hue">
                  <Slider.Track className="dw-slider-track">
                    <div className="dw-color-hue-dots" />
                    <Slider.Thumb
                      className="dw-slider-thumb"
                      aria-label={hueLabel}
                      getAriaValueText={(_, hue) => `${hue}°`}
                    />
                  </Slider.Track>
                </Slider.Control>
              </Slider.Root>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
