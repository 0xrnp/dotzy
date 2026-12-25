import { Field as BaseField } from '@base-ui/react/field'
import { type ComponentProps, type ReactNode, useRef, useState } from 'react'
import { Head, Messages } from '../field/parts'
import { useReset } from '../field/use-reset'
import { Wire } from '../wire'
import type { MentionValue } from './text'
import { type MentionsOptions, useMentions } from './use-mentions'
import './mention-field.css'

export interface MentionFieldProps
  extends MentionsOptions,
    Omit<ComponentProps<'textarea'>, 'className' | 'children' | 'ref' | keyof MentionsOptions> {
  className?: string | undefined
  label: ReactNode
  description?: ReactNode
  /** A message from the page or its server. */
  error?: string | undefined
  /** Lines that it has from the start. It grows with the text. */
  rows?: number | undefined
  requiredLabel?: ReactNode
}

const WIRE = { taper: false, sag: 4, every: 70, still: true } as const
const EMPTY: MentionValue = { text: '', mentions: [] }

/**
 * A text field where a sign opens a list, such as `@` for people or `/` for commands. A mention is
 * deleted as a whole. `value` is the text and the places of the mentions in it.
 */
export function MentionField({
  className,
  label,
  description,
  error,
  rows = 3,
  requiredLabel,
  sources,
  value,
  defaultValue = EMPTY,
  onValueChange,
  labels,
  name,
  disabled = false,
  readOnly = false,
  required,
  onFocus,
  onBlur,
  onKeyDown,
  onSelect,
  ...rest
}: MentionFieldProps) {
  const root = useRef<HTMLDivElement>(null)
  const [first] = useState(defaultValue)
  const [focused, setFocused] = useState(false)
  const mentions = useMentions({
    sources,
    value,
    defaultValue,
    onValueChange,
    readOnly: readOnly || disabled,
    labels,
  })
  const { marks, value: text, onValueChange: change, ...own } = mentions.props
  useReset(root, () => {
    if (value === undefined) mentions.setValue(first)
  })
  const message = disabled ? undefined : error || undefined

  return (
    <BaseField.Root
      ref={root}
      className={className ? `dz-mention ${className}` : 'dz-mention'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <BaseField.Label className="dz-field-label">{label}</BaseField.Label>
      </Head>
      <div className="dz-mention-box">
        {marks}
        <BaseField.Control
          className="dz-mention-text"
          value={text}
          required={required}
          onValueChange={(next) => change(next)}
          render={
            <textarea
              {...rest}
              {...own}
              rows={rows}
              readOnly={readOnly}
              onKeyDown={(event) => {
                onKeyDown?.(event)
                if (!event.defaultPrevented) own.onKeyDown?.(event)
              }}
              onSelect={(event) => {
                onSelect?.(event)
                own.onSelect?.(event)
              }}
              onFocus={(event) => {
                onFocus?.(event)
                setFocused(true)
              }}
              onBlur={(event) => {
                onBlur?.(event)
                own.onBlur?.(event)
                setFocused(false)
              }}
            />
          }
        />
      </div>
      <Wire
        className="dz-mention-wire"
        signal={message ? 'strained' : mentions.searching ? 'busy' : focused ? 'lit' : 'idle'}
        value={message && focused ? 1 : undefined}
        options={WIRE}
      />
      <Messages description={description} message={message} />
      {mentions.list}
    </BaseField.Root>
  )
}
