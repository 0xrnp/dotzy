import type { ReactNode } from 'react'
import { Button } from '../button'
import { Combobox } from '../combobox'
import { DatePicker } from '../date-picker'
import { Field } from '../field'
import { Icon } from '../look/icon'
import { NumberField } from '../number-field'
import { Select } from '../select'
import {
  askedType,
  dayOf,
  type FilterField,
  type FilterOperator,
  type LooseRule,
  needsValue,
  OPERATORS,
} from './filter'
import type { Words } from './labels'

/** With more options than this, typing is faster than looking. */
const MANY = 8

/** Every control has its name for those who hear it. The others see where it stands. */
const unseen = (text: string): ReactNode => <span className="dz-hidden">{text}</span>

export const firstRule = ({ key, type }: FilterField): LooseRule => ({
  field: key,
  operator: OPERATORS[type][0],
})

/** With what is chosen, also when it is not among them any more. */
const withOwn = <T extends { value: string; label: string }>(
  options: readonly T[],
  own: unknown,
) =>
  typeof own !== 'string' || own === '' || options.some(({ value }) => value === own)
    ? options
    : [...options, { value: own, label: own }]

export interface RuleProps {
  name: string
  rule: LooseRule
  fields: readonly FilterField[]
  words: Words
  locale: string | undefined
  onChange: (rule: LooseRule) => void
  onRemove: () => void
}

export function Rule({ name, rule, fields, words, locale, onChange, onRemove }: RuleProps) {
  const field = fields.find(({ key }) => key === rule.field)
  const { operator } = rule
  const operators: readonly FilterOperator[] = field ? OPERATORS[field.type] : []
  const known = operators.find((one) => one === operator) ?? null

  const choose = (key: string) => {
    const next = fields.find((one) => one.key === key)
    if (!next || key === rule.field) return
    // What was filled in stays where it still means the same.
    const same = next.type === field?.type && next.type !== 'choice'
    onChange(same ? { ...rule, field: key } : firstRule(next))
  }
  const ask = (operator: FilterOperator) =>
    onChange(needsValue(operator) ? { ...rule, operator } : { field: rule.field, operator })
  const fill = (value: string | number | null) =>
    onChange(
      value === null || value === ''
        ? { field: rule.field, operator }
        : { field: rule.field, operator, value },
    )

  return (
    <>
      <div className="dz-filter-rule">
        <Select
          label={unseen(words.field(name))}
          options={withOwn(
            fields.map(({ key, label }) => ({ value: key, label })),
            rule.field,
          )}
          value={rule.field}
          onValueChange={choose}
        />
        {field ? (
          <Select<FilterOperator>
            label={unseen(words.operator(name))}
            options={operators.map((value) => ({ value, label: words.operators[value] }))}
            value={known}
            onValueChange={ask}
            placeholder={words.choose}
          />
        ) : null}
        <div className="dz-filter-value">
          {field && known && needsValue(known) ? (
            <Value
              // Another field starts with an empty control, also when it is of the same kind.
              key={rule.field}
              name={name}
              field={field}
              value={rule.value}
              words={words}
              locale={locale}
              onFill={fill}
            />
          ) : null}
        </div>
        <Button
          className="dz-filter-remove"
          variant="quiet"
          aria-label={words.remove(name)}
          onClick={onRemove}
        >
          <Icon name="close" />
        </Button>
      </div>
      <div className="dz-filter-note">
        {field ? (askedType(rule, fields) ? null : words.unfinished) : words.unknown}
      </div>
    </>
  )
}

interface ValueProps {
  name: string
  field: FilterField
  value: unknown
  words: Words
  locale: string | undefined
  onFill: (value: string | number | null) => void
}

function Value({ name, field, value, words, locale, onFill }: ValueProps) {
  const label = unseen(words.value(name))
  const text = typeof value === 'string' ? value : ''
  switch (field.type) {
    case 'number':
      return (
        <NumberField
          label={label}
          value={typeof value === 'number' && Number.isFinite(value) ? value : null}
          onValueChange={onFill}
          locale={locale}
          decrementLabel={words.decrease(name)}
          incrementLabel={words.increase(name)}
        />
      )
    case 'date': {
      const [year = 0, month = 1, day = 1] = (dayOf(text) ?? '').split('-').map(Number)
      return (
        <DatePicker
          label={label}
          value={year > 0 ? new Date(year, month - 1, day) : null}
          onValueChange={(date) => onFill(dayOf(date))}
          locale={locale}
          placeholder={words.pickDate}
          previousMonthLabel={words.previousMonth}
          nextMonthLabel={words.nextMonth}
          todayLabel={words.today}
          selectedLabel={words.selected}
        />
      )
    }
    case 'choice': {
      const options = withOwn(field.options, value)
      return options.length > MANY ? (
        <Combobox
          label={label}
          options={options}
          value={text || null}
          onValueChange={onFill}
          placeholder={words.choose}
          emptyText={words.noMatches}
          clearLabel={words.clear(name)}
          openLabel={words.showOptions(name)}
        />
      ) : (
        <Select
          label={label}
          options={options}
          value={text || null}
          onValueChange={onFill}
          placeholder={words.choose}
          emptyText={words.noMatches}
        />
      )
    }
    default:
      return <Field label={label} value={text} onValueChange={onFill} />
  }
}
