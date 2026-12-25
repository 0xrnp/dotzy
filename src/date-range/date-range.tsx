import { Field } from '@base-ui/react/field'
import { Popover } from '@base-ui/react/popover'
import {
  type ComponentProps,
  type ReactNode,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { DayMark } from '../calendar'
import { type DayLimits, Days, type DayWords } from '../calendar/days'
import { type DayRange, isoOf, rangeOf, useRangePick } from '../calendar/range'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import { type DateShortcut, daysOf, isSame } from './shortcuts'
import '../date-picker/date-picker.css'
import './date-range.css'

export interface DateRangeFieldProps
  extends Omit<
      ComponentProps<'button'>,
      'className' | 'children' | 'value' | 'defaultValue' | 'name' | 'type'
    >,
    DayLimits,
    DayWords {
  className?: string | undefined
  label: ReactNode
  /** Two calendar days in local time. `null` while nothing is chosen. */
  value?: DayRange | null | undefined
  defaultValue?: DayRange | null | undefined
  /** Called when both days are chosen, and with `null` when they are cleared. */
  onValueChange?: ((value: DayRange | null) => void) | undefined
  /**
   * Ranges to choose with one press, such as `{ label: 'last 7 days', from: -6 }`. One that goes
   * across a day of `disabledDates` cannot be pressed.
   */
  shortcuts?: readonly DateShortcut[] | undefined
  /** What is on which day: a dot under the day, and read out. */
  marks?: readonly DayMark[] | undefined
  /** How many months beside each other, when there is room. */
  months?: number | undefined
  /** How days and months are written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  /** Adds a button that takes both days back. */
  clearable?: boolean | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
  required?: boolean | undefined
  /** A form gets it twice as YYYY-MM-DD: the first day, then the last. */
  name?: string | undefined
  placeholder?: string | undefined
  clearLabel?: string | undefined
  /** Names the list of shortcuts. */
  shortcutsLabel?: string | undefined
  /** Said below the months before the first of the two presses. */
  pickFirstText?: string | undefined
  /** Said below the months between the two presses. */
  pickLastText?: string | undefined
}

const WIRE = { taper: false, swell: 0.4, sag: 4, gap: 7, still: true } as const
const SHORT = { taper: false, swell: 0.4, sag: 3, gap: 6 } as const
const MONTH = 7 * 40 + 28
/** The edge and the space around the months, and what stays free beside them. */
const AROUND = 40

const watch = (notify: () => void) => {
  addEventListener('resize', notify)
  return () => removeEventListener('resize', notify)
}
/** How many months a window has room for. */
const useRoom = () =>
  useSyncExternalStore(
    watch,
    () => Math.max(1, Math.floor((document.documentElement.clientWidth - AROUND) / MONTH)),
    () => 1,
  )

export function DateRangeField({
  label,
  className,
  value,
  defaultValue = null,
  onValueChange,
  shortcuts = [],
  marks,
  months = 2,
  min,
  max,
  disabledDates,
  locale,
  clearable = false,
  description,
  error,
  disabled = false,
  required = false,
  requiredLabel,
  name,
  form,
  placeholder = 'Pick two days',
  clearLabel = 'Clear',
  shortcutsLabel = 'Shortcuts',
  pickFirstText = 'Choose the first day.',
  pickLastText = 'Now choose the last day.',
  previousMonthLabel,
  nextMonthLabel,
  todayLabel,
  selectedLabel,
  firstLabel,
  lastLabel,
  id: ownId,
  'aria-describedby': describedBy,
  ...rest
}: DateRangeFieldProps) {
  const [chosen, setChosen, ref] = useHeld<DayRange | null>(
    value && rangeOf(value),
    rangeOf(defaultValue),
  )
  const from = isoOf(chosen?.[0])
  const to = isoOf(chosen?.[1])
  const { input, changed } = useTell(`${from} ${to}`)
  const change = (next: DayRange | null) => {
    changed()
    setChosen(next)
    onValueChange?.(next)
  }
  const [open, setOpen] = useState(false)
  const { pending, shown, pointed, pick, point, cancel } = useRangePick(
    chosen,
    (next) => {
      change(next)
      setOpen(false)
    },
    disabledDates,
  )

  const { portal } = useDotwork()
  const language = useLocale(locale)
  const written = useMemo(
    () => new Intl.DateTimeFormat(language, { dateStyle: 'medium', calendar: 'gregory' }),
    [language],
  )
  const room = useRoom()
  const generated = useId()
  const id = ownId ?? `${generated}trigger`
  const labelId = `${generated}label`
  const valueId = `${generated}value`
  const messagesId = `${generated}messages`
  const requiredId = `${generated}required`
  const message = disabled ? undefined : error || undefined
  const field = useRef<HTMLDivElement>(null)
  // The page may have a ref of its own on the button.
  const focusTrigger = () => field.current?.querySelector('button')?.focus()
  const popup = useRef<HTMLDivElement>(null)
  const held = { name, form, disabled, required, onFocus: focusTrigger }

  return (
    <Field.Root
      ref={ref}
      className={className ? `dw-date dw-dates ${className}` : 'dw-date dw-dates'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <label className="dw-field-label" id={labelId} htmlFor={id}>
          {label}
        </label>
      </Head>
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) cancel()
        }}
      >
        <div ref={field} className="dw-date-field">
          <Popover.Trigger
            {...rest}
            id={id}
            disabled={disabled}
            aria-labelledby={`${labelId} ${valueId}`}
            // The field knows its own controls only, and this one is a popover's button.
            aria-describedby={joined(
              required && requiredId,
              describedBy,
              (description || message) && messagesId,
            )}
            className="dw-date-trigger"
          >
            <span
              id={valueId}
              data-empty={chosen ? undefined : true}
              // Servers and browsers know different versions of the languages, and write other spaces.
              suppressHydrationWarning
            >
              {chosen ? written.formatRange(chosen[0], chosen[1]) : placeholder}
            </span>
          </Popover.Trigger>
          {clearable && chosen && !disabled ? (
            <button
              type="button"
              className="dw-date-clear"
              aria-labelledby={`${valueId}clear ${labelId}`}
              onClick={() => {
                change(null)
                focusTrigger()
              }}
            >
              <span id={`${valueId}clear`}>{clearLabel}</span>
            </button>
          ) : null}
          <Wire
            className="dw-date-wire"
            signal={message ? 'strained' : open ? 'lit' : 'idle'}
            value={message && open ? 1 : undefined}
            options={WIRE}
          />
          <HeldInput {...held} value={from} />
          <HeldInput {...held} ref={input} value={to} />
        </div>
        <Popover.Portal container={portal}>
          <Popover.Positioner
            className="dw-date-positioner"
            sideOffset={6}
            align="start"
            collisionPadding={8}
          >
            <Popover.Popup
              ref={popup}
              className="dw-date-popup dw-dates-popup"
              aria-labelledby={labelId}
              initialFocus={() =>
                popup.current?.querySelector<HTMLElement>('.dw-date-button[tabindex="0"]') ?? true
              }
            >
              {shortcuts.length > 0 ? (
                <fieldset className="dw-dates-shortcuts" aria-label={shortcutsLabel}>
                  {shortcuts.map((shortcut) => {
                    const range = daysOf(shortcut, { min, max, disabledDates })
                    const on = !pending && isSame(range, chosen)
                    return (
                      <button
                        key={shortcut.label}
                        type="button"
                        className="dw-dates-shortcut"
                        aria-pressed={on}
                        disabled={!range}
                        onClick={() => {
                          if (range) change(range)
                          cancel()
                          setOpen(false)
                        }}
                      >
                        {shortcut.label}
                        <Wire
                          className="dw-dates-shortcut-wire"
                          signal={on ? 'lit' : 'idle'}
                          options={SHORT}
                        />
                      </button>
                    )
                  })}
                </fieldset>
              ) : null}
              <Days
                range
                chosen={shown}
                pending={pending}
                pointed={pointed}
                onPick={pick}
                onPoint={point}
                months={Math.max(1, Math.min(months, room))}
                marks={marks}
                min={min}
                max={max}
                disabledDates={disabledDates}
                locale={locale}
                previousMonthLabel={previousMonthLabel}
                nextMonthLabel={nextMonthLabel}
                todayLabel={todayLabel}
                selectedLabel={selectedLabel}
                firstLabel={firstLabel}
                lastLabel={lastLabel}
              />
              <div role="status" className="dw-dates-hint">
                {pending ? pickLastText : pickFirstText}
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {required ? (
        <span id={requiredId} hidden>
          {requiredLabel ?? 'required'}
        </span>
      ) : null}
      <div id={messagesId}>
        <Messages description={description} message={message} />
      </div>
    </Field.Root>
  )
}
