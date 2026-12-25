import { Field } from '@base-ui/react/field'
import { Select as Base } from '@base-ui/react/select'
import { type ComponentProps, Fragment, type ReactNode, useMemo, useState } from 'react'
import { Messages, useHeld } from '../field/parts'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import { readable } from '../thinking/visible'
import { Wire } from '../wire'
import { shortTokens } from './tokens'
import '../select/select.css'
import './model-picker.css'

export interface ModelPrice {
  /** For a million tokens that the model reads. */
  input: number
  /** For a million tokens that it writes. */
  output: number
  /** Three letters, such as `EUR`. US dollars when left out. */
  currency?: string | undefined
}

export interface ModelOption {
  id: string
  name: string
  /** Models with the same one stand together under it, such as who makes them. */
  group?: string | undefined
  /** What it is good at, in a few words. */
  goodAt?: string | undefined
  /** How many tokens it can keep in mind. */
  context?: number | undefined
  price?: ModelPrice | undefined
  /** Why it cannot be chosen now. It stays in the list, with this under it. */
  unavailable?: string | undefined
}

export interface ModelPickerLabels {
  search: string
  noMatch: string
  noModels: string
  loading: string
  context: (tokens: string) => string
  price: (input: string, output: string) => string
  free: string
  /** Under the list, when a model in it has a price. */
  priceNote: string
  /** Under the picker, when the chosen model is not in the list. */
  gone: string
}

const LABELS: ModelPickerLabels = {
  search: 'Find a model',
  noMatch: 'No model like that',
  noModels: 'No models to choose from',
  loading: 'Loading the models',
  context: (tokens) => `${tokens} context`,
  price: (input, output) => `${input} in, ${output} out`,
  free: 'free',
  priceNote: 'Prices are for a million tokens',
  gone: 'This model is no longer offered',
}

export interface ModelPickerProps
  extends Omit<
    ComponentProps<typeof Base.Trigger>,
    'className' | 'children' | 'value' | 'defaultValue' | 'name' | 'form' | 'disabled'
  > {
  className?: string | undefined
  label?: ReactNode
  /** Keeps the label for screen readers only, for a tight place such as a `PromptInput`. */
  hideLabel?: boolean | undefined
  /** In the order to show them. A group stands where its first model is. */
  models: readonly ModelOption[]
  /** The id of the chosen model. `null` is a controlled picker with nothing chosen. */
  value?: string | null | undefined
  defaultValue?: string | undefined
  onValueChange?: ((id: string) => void) | undefined
  /** Shows a field to search in. There is one from 7 models on when left out. */
  search?: boolean | undefined
  loading?: boolean | undefined
  placeholder?: string | undefined
  description?: ReactNode
  error?: string | undefined
  disabled?: boolean | undefined
  /** Submits the id of the chosen model with a form. */
  name?: string | undefined
  /** The id of its form, when it stands outside of it. */
  form?: string | undefined
  labels?: Partial<ModelPickerLabels> | undefined
}

const WIRE = { taper: false, swell: 0.4, sag: 4, gap: 6, every: 60, still: true } as const
/** More than this cannot be seen at once. */
const AT_A_GLANCE = 6

const amount = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined

/** A page can give a currency that does not exist, and `Intl` throws at that. */
function money(value: number, currency: string, locale: string | undefined): string {
  // $4 and $1.20, and nothing of $0.075 is lost.
  const options = {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 4,
  }
  try {
    return value.toLocaleString(locale, {
      ...options,
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    })
  } catch {
    return `${value.toLocaleString(locale, options)} ${currency}`
  }
}

/** Each model once, in groups. */
function arrange(models: readonly ModelOption[]) {
  const byId = new Map<string, ModelOption>()
  const groups = new Map<string, ModelOption[]>()
  for (const model of models) {
    if (byId.has(model.id)) continue
    byId.set(model.id, model)
    const group = groups.get(model.group ?? '')
    if (group) group.push(model)
    else groups.set(model.group ?? '', [model])
  }
  return { byId, groups: [...groups] }
}

export function ModelPicker({
  className,
  label = 'Model',
  hideLabel = false,
  models,
  value: controlled,
  defaultValue,
  onValueChange,
  search,
  loading = false,
  placeholder = 'Choose a model',
  description,
  error,
  disabled = false,
  name,
  form,
  labels,
  ...rest
}: ModelPickerProps) {
  const words = { ...LABELS, ...labels }
  const { portal } = useDotwork()
  const locale = useLocale()
  const { byId, groups } = useMemo(() => arrange(models), [models])
  const [value, setValue, root] = useHeld<string | null>(controlled, defaultValue ?? null)
  const [open, setOpen] = useState(false)
  const chosen = value === null ? undefined : byId.get(value)
  const isGone = value !== null && !chosen && !loading && byId.size > 0
  const why = isGone ? words.gone : chosen?.unavailable && readable(chosen.unavailable)
  const message = disabled ? undefined : error || why || undefined
  const nameOf = (id: string) => readable(byId.get(id)?.name || id)
  const searches = search ?? byId.size > AT_A_GLANCE

  const { contains } = Base.useFilter()
  const Filter = searches ? Base.FilterProvider : Fragment
  const filter = {
    // Words in any order, so that `fast 1M` finds what `1M fast` does.
    filter: (text: string, query: string) =>
      query.split(/\s+/).every((word) => contains(text, word)),
    autoHighlight: true,
  }

  const facts = ({ context, price }: ModelOption) => {
    const tokens = amount(context)
    const input = amount(price?.input)
    const output = amount(price?.output)
    const currency = price?.currency ?? 'USD'
    return [
      tokens === undefined ? undefined : words.context(shortTokens(tokens, locale)),
      input === undefined || output === undefined
        ? undefined
        : input === 0 && output === 0
          ? words.free
          : words.price(money(input, currency, locale), money(output, currency, locale)),
    ].filter((fact) => fact !== undefined)
  }

  const item = (model: ModelOption) => {
    const known = facts(model)
    const why = model.unavailable
    return (
      <Base.Item
        key={model.id}
        value={model.id}
        label={[model.name || model.id, model.group, model.goodAt, ...known]
          .filter(Boolean)
          .join(' ')}
        disabled={why !== undefined}
        className="dw-select-item dw-model"
      >
        <span className="dw-model-about">
          <Base.ItemText className="dw-model-name">{nameOf(model.id)}</Base.ItemText>
          {model.goodAt ? (
            <span className="dw-model-good">
              <span className="dw-hidden">. </span>
              {readable(model.goodAt)}
            </span>
          ) : null}
          {known.length > 0 ? (
            <span className="dw-model-facts">
              {known.map((fact) => (
                <span key={fact}>
                  <span className="dw-hidden">. </span>
                  {fact}
                </span>
              ))}
            </span>
          ) : null}
          {why ? (
            <span className="dw-model-why">
              <span className="dw-hidden">. </span>
              {readable(why)}
            </span>
          ) : null}
        </span>
        <Base.ItemIndicator className="dw-select-mark">
          <Icon name="check" />
        </Base.ItemIndicator>
      </Base.Item>
    )
  }

  return (
    <Field.Root
      ref={root}
      className={className ? `dw-select dw-model-picker ${className}` : 'dw-select dw-model-picker'}
      data-tight={hideLabel || undefined}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Filter {...(searches ? filter : {})}>
        <Base.Root<string>
          value={value}
          onValueChange={(next) => {
            if (next === null) return
            setValue(next)
            onValueChange?.(next)
          }}
          itemToStringLabel={nameOf}
          onOpenChange={setOpen}
          disabled={disabled}
          name={name}
          form={form}
        >
          <Base.Label className={hideLabel ? 'dw-hidden' : 'dw-field-label'}>{label}</Base.Label>
          <Base.Trigger {...rest} className="dw-select-trigger">
            <Base.Value className="dw-select-value" placeholder={placeholder}>
              {(id: string | null) => (id === null ? placeholder : nameOf(id))}
            </Base.Value>
            <Base.Icon className="dw-select-icon" aria-hidden="true">
              <Icon name="down" />
            </Base.Icon>
            <Wire
              className="dw-select-wire"
              signal={message ? 'strained' : loading ? 'busy' : open ? 'lit' : 'idle'}
              value={message && open ? 1 : undefined}
              options={WIRE}
            />
          </Base.Trigger>
          <Base.Portal container={portal}>
            <Base.Positioner
              className="dw-select-positioner"
              align="start"
              alignItemWithTrigger={false}
              sideOffset={6}
              collisionPadding={8}
            >
              <Base.Popup
                className="dw-select-popup dw-model-popup"
                aria-busy={loading || undefined}
              >
                {searches ? (
                  <>
                    <Base.Input
                      className="dw-model-search"
                      aria-label={words.search}
                      placeholder={words.search}
                    />
                    <Wire className="dw-model-wire" signal="lit" options={WIRE} />
                    <Base.Empty className="dw-select-empty">{words.noMatch}</Base.Empty>
                  </>
                ) : null}
                {loading || byId.size === 0 ? (
                  <div className="dw-select-empty">{loading ? words.loading : words.noModels}</div>
                ) : null}
                <Base.List className="dw-select-list dw-model-list">
                  {groups.map(([group, members]) => (
                    <Base.Group key={group}>
                      {group ? (
                        <Base.GroupLabel className="dw-model-group">
                          {readable(group)}
                        </Base.GroupLabel>
                      ) : null}
                      {members.map(item)}
                    </Base.Group>
                  ))}
                </Base.List>
                {models.some(({ price }) => price) ? (
                  <div className="dw-model-note">{words.priceNote}</div>
                ) : null}
              </Base.Popup>
            </Base.Positioner>
          </Base.Portal>
        </Base.Root>
      </Filter>
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
