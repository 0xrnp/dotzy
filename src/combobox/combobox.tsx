import { Combobox as Base } from '@base-ui/react/combobox'
import { Field } from '@base-ui/react/field'
import { type ReactNode, useRef, useState } from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { useLook } from '../look/provider'
import { Wire } from '../wire'
import './combobox.css'

export interface ComboboxOption {
  value: string
  label: string
  disabled?: boolean | undefined
}

interface CommonProps {
  className?: string | undefined
  label: ReactNode
  options: readonly ComboboxOption[]
  placeholder?: string | undefined
  emptyText?: ReactNode
  /** Options are on their way. */
  loading?: boolean | undefined
  loadingText?: ReactNode
  /**
   * Called as the query is typed. Passing it hands filtering to you: every option given is
   * shown.
   */
  onQueryChange?: ((query: string) => void) | undefined
  /** Lets what was typed be chosen. It becomes both the value and the label. */
  allowNew?: boolean | undefined
  addLabel?: ((query: string) => ReactNode) | undefined
  removeLabel?: ((label: string) => string) | undefined
  clearLabel?: string | undefined
  openLabel?: string | undefined
  description?: ReactNode
  error?: string | undefined
  name?: string | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  requiredLabel?: ReactNode
}

interface SingleProps extends CommonProps {
  multiple?: false | undefined
  value?: string | null | undefined
  defaultValue?: string | undefined
  onValueChange?: ((value: string | null) => void) | undefined
}

interface MultipleProps extends CommonProps {
  multiple: true
  value?: readonly string[] | undefined
  defaultValue?: readonly string[] | undefined
  onValueChange?: ((value: string[]) => void) | undefined
}

export type ComboboxProps = SingleProps | MultipleProps

type Picked = string | readonly string[] | null

const WIRE = { strands: 1, swell: 0, glow: 0, every: 60 } as const

const listOf = (picked: Picked): readonly string[] =>
  picked === null ? [] : typeof picked === 'string' ? [picked] : picked

const fold = (text: string) => text.trim().toLocaleLowerCase()

export function Combobox(props: ComboboxProps) {
  const {
    className,
    label,
    options,
    placeholder,
    emptyText = 'No matches',
    loading = false,
    loadingText = 'Loading',
    onQueryChange,
    allowNew = false,
    addLabel = (query) => `Add “${query}”`,
    removeLabel = (name) => `Remove ${name}`,
    clearLabel = 'Clear',
    openLabel = 'Show options',
    description,
    error,
    name,
    disabled = false,
    required = false,
    requiredLabel,
    multiple = false,
  } = props
  const { portal } = useLook()
  const [picked, setPicked, ref] = useHeld<Picked>(
    props.value,
    props.defaultValue ?? (props.multiple ? [] : null),
  )
  const [query, setQuery] = useState('')
  // Labels outlive the options, so a chosen one keeps its name when a new search drops it.
  const [known] = useState(() => new Map<string, string>())
  for (const option of options) known.set(option.value, option.label)
  const labelOf = (value: string) => known.get(value) ?? value

  const byValue = new Map(options.map((option) => [option.value, option]))
  const chosen = listOf(picked)
  const typed = query.trim()
  const fresh =
    allowNew &&
    typed !== '' &&
    !loading &&
    ![...options.map((option) => option.label), ...chosen.map(labelOf)].some(
      (text) => fold(text) === fold(typed),
    )
      ? typed
      : undefined
  const items = [
    ...byValue.keys(),
    // Values that no option stands for, such as added ones, stay in the list to be unticked.
    ...(onQueryChange ? [] : chosen.filter((value) => !byValue.has(value))),
  ]
  if (fresh !== undefined && !items.includes(fresh)) items.push(fresh)

  const message = disabled ? undefined : error || undefined

  const sent = useRef('')
  const search = (next: string) => {
    sent.current = next
    setQuery(next)
    onQueryChange?.(next)
  }

  const input = (
    <Base.Input
      className="ww-combobox-input"
      placeholder={chosen.length > 0 && multiple ? '' : placeholder}
    />
  )

  return (
    <Field.Root
      ref={ref}
      className={className ? `ww-combobox ${className}` : 'ww-combobox'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Base.Root<string, boolean>
        items={items}
        {...(onQueryChange ? { filter: null } : {})}
        multiple={multiple}
        value={multiple ? [...chosen] : (chosen[0] ?? null)}
        onValueChange={(next) => {
          // Emptying the input of a single one reports `null` even when nothing was chosen.
          if (next === null && picked === null) return
          setPicked(next)
          if (props.multiple) props.onValueChange?.(listOf(next).slice())
          else props.onValueChange?.(listOf(next)[0] ?? null)
        }}
        onInputValueChange={(next, details) => {
          const { reason } = details
          // The owner may keep the value, so the text waits for them. If they agree, it follows.
          if (reason === 'clear-press' && props.value !== undefined && !multiple) details.cancel()
          if (reason === 'input-change' || reason === 'input-clear' || reason === 'clear-press') {
            search(next)
          } else if (query !== '') setQuery('')
        }}
        onOpenChangeComplete={(isOpen) => {
          // The next opening starts from an empty search.
          if (!isOpen && sent.current !== '') search('')
        }}
        itemToStringLabel={labelOf}
        autoHighlight
        required={required}
      >
        <Head required={required} requiredLabel={requiredLabel}>
          <Field.Label className="ww-field-label">{label}</Field.Label>
        </Head>
        <Base.InputGroup className="ww-box ww-combobox-group">
          {loading ? <Wire className="ww-combobox-wire" signal="busy" options={WIRE} /> : null}
          {multiple ? (
            <Base.Chips className="ww-combobox-chips">
              {chosen.map((value) => (
                <Base.Chip key={value} className="ww-combobox-chip" aria-label={labelOf(value)}>
                  <span className="ww-combobox-chip-text">{labelOf(value)}</span>
                  <Base.ChipRemove
                    className="ww-combobox-button"
                    aria-label={removeLabel(labelOf(value))}
                  >
                    ×
                  </Base.ChipRemove>
                </Base.Chip>
              ))}
              {input}
            </Base.Chips>
          ) : (
            input
          )}
          {!multiple && chosen.length > 0 && !disabled ? (
            <Base.Clear className="ww-combobox-button" aria-label={clearLabel}>
              ×
            </Base.Clear>
          ) : null}
          <Base.Trigger className="ww-combobox-button" aria-label={openLabel}>
            ▾
          </Base.Trigger>
        </Base.InputGroup>
        <Base.Portal container={portal}>
          <Base.Positioner className="ww-combobox-positioner" sideOffset={6} collisionPadding={8}>
            <Base.Popup className="ww-combobox-popup" aria-busy={loading || undefined}>
              <Base.Status>
                {loading ? <div className="ww-combobox-note">{loadingText}</div> : null}
              </Base.Status>
              <Base.Empty>
                {loading ? null : <div className="ww-combobox-note">{emptyText}</div>}
              </Base.Empty>
              <Base.List className="ww-combobox-list">
                {(value: string) => (
                  <Base.Item
                    key={value}
                    value={value}
                    disabled={byValue.get(value)?.disabled ?? false}
                    className="ww-combobox-item"
                  >
                    <span>{value === fresh ? addLabel(value) : labelOf(value)}</span>
                    <Base.ItemIndicator className="ww-combobox-mark">✓</Base.ItemIndicator>
                  </Base.Item>
                )}
              </Base.List>
            </Base.Popup>
          </Base.Positioner>
        </Base.Portal>
      </Base.Root>
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
