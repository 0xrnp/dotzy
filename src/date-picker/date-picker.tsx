import { Field } from '@base-ui/react/field'
import { Popover } from '@base-ui/react/popover'
import { DayPicker, type Matcher } from '@daypicker/react'
import { type ComponentProps, type ReactNode, useId, useMemo, useRef, useState } from 'react'
import { joined, Messages } from '../field/parts'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import { intlFor, toIsoDay, toLocalDay } from './dates'
import './date-picker.css'

export interface DatePickerProps
  extends Omit<
    ComponentProps<'button'>,
    'className' | 'children' | 'value' | 'defaultValue' | 'name' | 'type'
  > {
  label: ReactNode
  /** A calendar day in local time. The time of day is ignored. */
  value?: Date | null | undefined
  defaultValue?: Date | null | undefined
  /** Gets local midnight of the chosen day, or null when cleared. */
  onValueChange?: ((value: Date | null) => void) | undefined
  /** The first day that can be chosen. */
  min?: Date | undefined
  /** The last day that can be chosen. */
  max?: Date | undefined
  /** Days that cannot be chosen: a list, or a function that says so. */
  disabledDates?: readonly Date[] | ((date: Date) => boolean) | undefined
  /** A language tag such as "en-IN". Defaults to the visitor's. */
  locale?: string | undefined
  /** Adds a button that empties it. */
  clearable?: boolean | undefined
  description?: ReactNode
  error?: string | undefined
  /** Submits the day as YYYY-MM-DD under this name. */
  name?: string | undefined
  className?: string | undefined
  placeholder?: string | undefined
  clearLabel?: string | undefined
  previousMonthLabel?: string | undefined
  nextMonthLabel?: string | undefined
  todayLabel?: string | undefined
  selectedLabel?: string | undefined
}

const WIRE = { taper: false, swell: 0.4, sag: 4, gap: 7, still: true } as const

const CLASSES = {
  root: 'dw-date-calendar',
  months: 'dw-date-months',
  month: 'dw-date-month',
  month_caption: 'dw-date-caption',
  caption_label: 'dw-date-title',
  button_previous: 'dw-date-previous',
  button_next: 'dw-date-next',
  month_grid: 'dw-date-grid',
  weekdays: 'dw-date-weekdays',
  weekday: 'dw-date-weekday',
  weeks: 'dw-date-weeks',
  week: 'dw-date-week',
  day: 'dw-date-day',
  day_button: 'dw-date-button',
  today: 'dw-date-today',
  selected: 'dw-date-selected',
  disabled: 'dw-date-disabled',
  hidden: 'dw-date-hidden',
  outside: 'dw-date-outside',
  focused: 'dw-date-focused',
}

const PARTS = {
  Chevron: ({ orientation }: { orientation?: 'up' | 'down' | 'left' | 'right' }) => (
    <Icon name={orientation ?? 'right'} />
  ),
}

export function DatePicker({
  label,
  value: valueProp,
  defaultValue = null,
  onValueChange,
  min,
  max,
  disabledDates,
  locale,
  clearable = false,
  description,
  error,
  disabled = false,
  name,
  form,
  className,
  placeholder = 'Pick a date',
  clearLabel = 'Clear',
  previousMonthLabel = 'Previous month',
  nextMonthLabel = 'Next month',
  todayLabel = 'Today',
  selectedLabel = 'selected',
  id: idProp,
  'aria-describedby': describedBy,
  ...rest
}: DatePickerProps) {
  const [valueState, setValueState] = useState(defaultValue)
  const value = valueProp === undefined ? valueState : valueProp
  const setValue = (next: Date | null) => {
    if (valueProp === undefined) setValueState(next)
    onValueChange?.(next)
  }
  const [open, setOpen] = useState(false)
  const language = useLocale(locale)
  const intl = useMemo(() => intlFor(language), [language])

  const { portal } = useDotwork()

  const generated = useId()
  const id = idProp ?? `${generated}trigger`
  const labelId = `${generated}label`
  const valueId = `${generated}value`
  const messagesId = `${generated}messages`
  const message = disabled ? undefined : error || undefined
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)

  const blocked: Matcher[] = []
  if (min) blocked.push({ before: min })
  if (max) blocked.push({ after: max })
  if (typeof disabledDates === 'function') blocked.push(disabledDates)
  else if (disabledDates) blocked.push([...disabledDates])

  return (
    <Field.Root
      className={className ? `dw-date ${className}` : 'dw-date'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <label className="dw-field-label dw-date-label" id={labelId} htmlFor={id}>
        {label}
      </label>
      <Popover.Root open={open} onOpenChange={(next) => setOpen(next)}>
        <div className="dw-date-field">
          <Popover.Trigger
            {...rest}
            ref={trigger}
            id={id}
            disabled={disabled}
            aria-labelledby={`${labelId} ${valueId}`}
            // The field knows its own controls only, and this one is a popover's button.
            aria-describedby={joined(describedBy, (description || message) && messagesId)}
            className="dw-date-trigger"
          >
            <span id={valueId} data-empty={value ? undefined : true}>
              {value ? intl.medium(value) : placeholder}
            </span>
          </Popover.Trigger>
          {clearable && value && !disabled ? (
            <button
              type="button"
              className="dw-date-clear"
              aria-labelledby={`${valueId}clear ${labelId}`}
              onClick={() => {
                setValue(null)
                trigger.current?.focus()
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
        </div>
        <Popover.Portal container={portal}>
          <Popover.Positioner className="dw-date-positioner" sideOffset={6} align="start">
            <Popover.Popup
              ref={popup}
              className="dw-date-popup"
              aria-labelledby={labelId}
              initialFocus={() =>
                popup.current?.querySelector<HTMLElement>('.dw-date-button[tabindex="0"]') ?? true
              }
            >
              <DayPicker
                mode="single"
                required
                selected={value ?? undefined}
                onSelect={(date) => {
                  setValue(toLocalDay(date))
                  setOpen(false)
                }}
                {...(value ? { defaultMonth: value } : null)}
                {...(min ? { startMonth: min } : null)}
                {...(max ? { endMonth: max } : null)}
                disabled={blocked}
                classNames={CLASSES}
                components={PARTS}
                navLayout="around"
                fixedWeeks
                lang={intl.code}
                {...(intl.direction ? { dir: intl.direction } : null)}
                weekStartsOn={intl.weekStartsOn}
                formatters={{
                  formatCaption: intl.month,
                  formatDay: intl.day,
                  formatWeekdayName: intl.weekday,
                }}
                labels={{
                  labelGrid: intl.month,
                  labelWeekday: intl.longWeekday,
                  labelPrevious: () => previousMonthLabel,
                  labelNext: () => nextMonthLabel,
                  labelDayButton: (date, modifiers) =>
                    [
                      modifiers.today ? todayLabel : null,
                      intl.full(date),
                      modifiers.selected ? selectedLabel : null,
                    ]
                      .filter(Boolean)
                      .join(', '),
                }}
              />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <div id={messagesId}>
        <Messages description={description} message={message} />
      </div>
      {name ? (
        <input
          type="hidden"
          name={name}
          form={form}
          disabled={disabled}
          value={value ? toIsoDay(value) : ''}
        />
      ) : null}
    </Field.Root>
  )
}
