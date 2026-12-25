import { Field } from '@base-ui/react/field'
import {
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { useReset } from '../field/use-reset'
import { isComposing } from '../form/composing'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { Icon } from '../look/icon'
import { Wire } from '../wire'
import { distinct, isList, partsOf, sortOut, typedParts } from './tags'
import '../combobox/combobox.css'
import './tag-field.css'

export interface TagFieldProps
  extends Omit<
    ComponentProps<typeof Field.Control>,
    'className' | 'children' | 'render' | 'type' | 'value' | 'defaultValue' | 'onValueChange'
  > {
  className?: string | undefined
  label: ReactNode
  value?: readonly string[] | undefined
  defaultValue?: readonly string[] | undefined
  onValueChange?: ((value: string[]) => void) | undefined
  /** Says what is wrong with a text, or nothing if it can be added. It stays to be corrected. */
  check?: ((tag: string) => string | undefined) | undefined
  /** How many there can be. */
  max?: number | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
  /** A form gets it once for each tag. */
  name?: string | undefined
  removeLabel?: ((tag: string) => string) | undefined
  /** Said when there are `max` already. */
  fullText?: ((max: number) => string) | undefined
  /** Read out when tags are added. */
  addedText?: ((tags: readonly string[]) => string) | undefined
  /** Read out when a tag is removed. */
  removedText?: ((tag: string) => string) | undefined
  /** Read out when a tag is there already. */
  knownText?: ((tag: string) => string) | undefined
}

const WIRE = { sag: 4, every: 70, still: true } as const
const textIn = (box: Element | null) => box?.querySelector<HTMLInputElement>('.dw-combobox-input')
const NONE: readonly string[] = []

export function TagField({
  label,
  className,
  value,
  defaultValue = NONE,
  onValueChange,
  check,
  max = Number.POSITIVE_INFINITY,
  description,
  error,
  requiredLabel,
  name,
  form,
  disabled = false,
  readOnly = false,
  required = false,
  placeholder,
  removeLabel = (tag) => `Remove ${tag}`,
  fullText = (most) => `${most} at most. Remove one first.`,
  addedText = (tags) => (tags.length === 1 ? `${tags[0]} added` : `${tags.length} added`),
  removedText = (tag) => `${tag} removed`,
  knownText = (tag) => `${tag} is there already`,
  onFocus,
  onBlur,
  onKeyDown,
  onPaste,
  ...rest
}: TagFieldProps) {
  const [held, setHeld, ref] = useHeld(value, defaultValue)
  const tags = distinct(held)
  const { input, changed } = useTell(JSON.stringify(tags))
  const [text, setText] = useState('')
  const [refusal, setRefusal] = useState<string>()
  const [focused, setFocused] = useState(false)
  const [said, setSaid] = useState('')
  /** The one that was there already, and how often, so that it answers each time. */
  const [known, setKnown] = useState({ tag: '', times: 0 })
  const box = useRef<HTMLDivElement>(null)
  const locked = disabled || readOnly
  const message = disabled ? undefined : error || refusal

  useReset(box, () => {
    setText('')
    setRefusal(undefined)
  })
  // A text that was refused is not sent, so no form is sent as if it were.
  useEffect(() => textIn(box.current)?.setCustomValidity(refusal ?? ''), [refusal])

  const focusInput = () => textIn(box.current)?.focus()
  const buttons = () => [...(box.current?.querySelectorAll('button') ?? [])]

  const change = (next: string[]) => {
    changed()
    setHeld(next)
    onValueChange?.(next)
  }

  /** Adds what can be added, and gives back the rest, so that nothing typed is lost. */
  const add = (list: string): string => {
    const { added, known, refused, reason } = sortOut(partsOf(list), tags, (tag, count) =>
      count >= max ? fullText(max) : check?.(tag),
    )
    if (added.length > 0) change([...tags, ...added])
    const [twin] = known
    if (twin !== undefined) setKnown(({ times }) => ({ tag: twin, times: times + 1 }))
    if (added.length > 0) setSaid(addedText(added))
    else if (twin !== undefined) setSaid(knownText(twin))
    setRefusal(reason)
    return refused.join(', ')
  }

  const remove = (tag: string) => {
    const at = tags.indexOf(tag)
    change(tags.filter((one) => one !== tag))
    setSaid(removedText(tag))
    setRefusal(undefined)
    return at
  }

  /** With the keys of a chip. The focus goes to the one that takes its place. */
  const removeAt = (tag: string) => {
    const all = buttons()
    const at = remove(tag)
    const next = all[at + 1] ?? all[at - 1]
    if (next) next.focus()
    else focusInput()
  }

  /** True if the focus leaves for something outside, and not for a tag. */
  const leaves = (event: FocusEvent) => !box.current?.contains(event.relatedTarget)

  const walk = (event: KeyboardEvent<HTMLElement>, from: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
    const step = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 }[event.key]
    if (!step) return false
    const all = buttons()
    const next = all[from + step]
    if (next) next.focus()
    else if (from + step >= all.length) focusInput()
    return true
  }

  return (
    <Field.Root
      ref={ref}
      className={className ? `dw-field dw-tag-field ${className}` : 'dw-field dw-tag-field'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <Field.Label className="dw-field-label">{label}</Field.Label>
      </Head>
      <div ref={box} className="dw-combobox-chips dw-tag-field-box">
        {tags.length > 0 ? (
          <ul className="dw-tag-field-list">
            {tags.map((tag, i) => (
              <li
                // The one that was there already is drawn again, which makes it answer.
                key={known.tag === tag ? `${tag} ${known.times}` : tag}
                className="dw-combobox-chip dw-tag-field-tag"
                data-known={(known.tag === tag && known.times > 0) || undefined}
                data-locked={locked || undefined}
              >
                <span className="dw-combobox-chip-text">{tag}</span>
                {locked ? null : (
                  <button
                    type="button"
                    className="dw-combobox-button"
                    aria-label={removeLabel(tag)}
                    // One stop for the Tab key. Arrows go from here to them.
                    tabIndex={-1}
                    onFocus={() => setFocused(true)}
                    onBlur={(event) => setFocused(!leaves(event))}
                    onClick={() => removeAt(tag)}
                    onKeyDown={(event) => {
                      if (event.key === 'Backspace' || event.key === 'Delete') {
                        event.preventDefault()
                        removeAt(tag)
                      } else if (walk(event, i)) event.preventDefault()
                    }}
                  >
                    <Icon name="close" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        <Field.Control
          autoComplete="off"
          enterKeyHint="enter"
          {...rest}
          form={form}
          type="text"
          className="dw-combobox-input"
          placeholder={tags.length > 0 ? undefined : placeholder}
          readOnly={readOnly}
          aria-required={required || undefined}
          value={text}
          onValueChange={(next) => {
            setRefusal(undefined)
            const [done, rest] = typedParts(next)
            const back = done ? add(done) : ''
            setText(back ? `${back}, ${rest}` : rest)
          }}
          onPaste={(event) => {
            onPaste?.(event)
            const pasted = event.clipboardData.getData('text')
            if (event.defaultPrevented || locked || !isList(pasted)) return
            // An input drops the ends of lines, and they are what keeps the tags apart.
            event.preventDefault()
            const { selectionStart, selectionEnd } = event.currentTarget
            const before = text.slice(0, selectionStart ?? text.length)
            const after = text.slice(selectionEnd ?? text.length)
            setText(add(before + pasted + after))
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event)
            if (event.defaultPrevented || locked || isComposing(event)) return
            const { selectionStart, selectionEnd } = event.currentTarget
            const atStart = selectionStart === 0 && selectionEnd === 0
            if (event.key === 'Enter' && text.trim()) {
              // Without a text it is left to the form.
              event.preventDefault()
              setText(add(text))
            } else if (event.key === 'Backspace' && text === '') {
              const last = tags.at(-1)
              // Whoever holds the key down to delete a text does not mean the tags.
              if (last !== undefined && !event.repeat) remove(last)
            } else if (atStart && tags.length > 0 && walk(event, tags.length)) {
              event.preventDefault()
            }
          }}
          onFocus={(event) => {
            onFocus?.(event)
            setFocused(true)
          }}
          onBlur={(event) => {
            onBlur?.(event)
            if (!leaves(event)) return
            setFocused(false)
            if (!locked) setText(add(text))
          }}
        />
        {name ? (
          tags.length > 0 ? (
            tags.map((tag) => (
              <input
                key={tag}
                type="hidden"
                name={name}
                form={form}
                value={tag}
                disabled={disabled}
              />
            ))
          ) : (
            // Sends nothing, and tells whose message it is when something is missing.
            <input type="hidden" name={name} form={form} disabled />
          )
        ) : null}
        <HeldInput
          ref={input}
          form={form}
          disabled={disabled}
          required={required}
          value={tags.join(', ')}
          onFocus={focusInput}
        />
      </div>
      <span role="status" className="dw-hidden">
        {said}
      </span>
      <Wire
        className="dw-field-wire"
        signal={message ? 'strained' : focused ? 'lit' : 'idle'}
        value={message && focused ? 1 : undefined}
        options={WIRE}
      />
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
