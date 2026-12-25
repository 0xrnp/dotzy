import { Field } from '@base-ui/react/field'
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { useReset } from '../field/use-reset'
import { isComposing } from '../form/composing'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { Icon } from '../look/icon'
import { Wire } from '../wire'
import './inline-edit.css'

export interface InlineEditTask {
  /** Aborts when the text is removed from the page or its form is reset. */
  signal: AbortSignal
}

export interface InlineEditProps
  extends Omit<
    ComponentProps<typeof Field.Control>,
    | 'className'
    | 'style'
    | 'children'
    | 'render'
    | 'type'
    | 'value'
    | 'defaultValue'
    | 'onValueChange'
  > {
  className?: string | undefined
  /** Styles of the text, and of the field it turns into. */
  style?: CSSProperties | undefined
  label: ReactNode
  /** Leaves the label to screen readers. It does so by itself for a heading. */
  labelHidden?: boolean | undefined
  value?: string | undefined
  defaultValue?: string | undefined
  /** Called once a new text is saved, not while it is typed. */
  onValueChange?: ((value: string) => void) | undefined
  /**
   * Saves the text. The field stays until it is done. Return what is wrong with the text, or reject,
   * and the text stays to be tried again.
   */
  onSave?:
    | ((
        value: string,
        task: InlineEditTask,
      ) => Promise<string | undefined> | Promise<void> | string | undefined)
    | undefined
  /** Called when `onSave` rejects. Without it the error goes to the global error handler. */
  onSaveError?: ((error: unknown) => void) | undefined
  /** Says what is wrong with a text before it is saved. */
  check?: ((value: string) => string | undefined) | undefined
  /** Makes the text a heading of this level. */
  headingLevel?: 1 | 2 | 3 | 4 | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
  /** Said when a required text is empty. */
  requiredText?: string | undefined
  /** Read out with the text, for those who cannot see that it can be changed. */
  editText?: string | undefined
  /** Read out with the field. */
  keysText?: string | undefined
  saveLabel?: string | undefined
  cancelLabel?: string | undefined
  /** Said by a form that is sent while the text is being saved. */
  busyText?: string | undefined
  /** Read out when it is saved. */
  savedText?: string | undefined
  /** Said when `onSave` rejects. */
  failedMessage?: ((error: unknown) => string) | undefined
}

const WIRE = { sag: 4, every: 70, still: true } as const
const areaIn = (row: Element | null) => row?.querySelector('textarea')

export function InlineEdit({
  label,
  className,
  style,
  value: given,
  defaultValue = '',
  onValueChange,
  onSave,
  onSaveError,
  check,
  headingLevel,
  labelHidden = headingLevel !== undefined,
  description,
  error,
  requiredLabel,
  requiredText = 'This cannot be empty.',
  editText = 'Press to change it',
  keysText = 'Enter saves, Escape goes back',
  saveLabel = 'Save',
  cancelLabel = 'Go back',
  busyText = 'This is still being saved.',
  savedText = 'Saved',
  failedMessage = () => 'It could not be saved. Your text is still here.',
  placeholder = 'Nothing yet',
  name,
  form,
  disabled = false,
  readOnly = false,
  required = false,
  onKeyDown,
  'aria-describedby': describedBy,
  ...rest
}: InlineEditProps) {
  const [value, setValue, ref] = useHeld(given, defaultValue)
  const { input, changed } = useTell(value)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string>()
  const [said, setSaid] = useState('')
  const row = useRef<HTMLDivElement>(null)
  /** Whether the field is there, also before the next render. */
  const isOpen = useRef(false)
  const work = useRef<AbortController | null>(null)
  const takesFocus = useRef(false)
  const id = useId()
  const message = disabled ? undefined : refusal || error || undefined

  useLayoutEffect(() => {
    if (!takesFocus.current) return
    takesFocus.current = false
    const area = areaIn(row.current)
    if (!area) {
      row.current?.querySelector('button')?.focus()
      return
    }
    area.focus()
    area.setSelectionRange(area.value.length, area.value.length)
  })
  // A text that is not saved is not sent, so no form is sent as if it were.
  useEffect(() => areaIn(row.current)?.setCustomValidity(refusal ?? ''), [refusal])
  // A field that is read-only is not checked, so this is up to the input that holds the old text.
  useEffect(() => input.current?.setCustomValidity(busy ? busyText : ''), [busy, busyText, input])
  useEffect(
    () => () => {
      work.current?.abort()
      work.current = null
    },
    [],
  )

  const open = () => {
    isOpen.current = true
    takesFocus.current = true
    setText(value)
    setRefusal(undefined)
    setSaid('')
    setEditing(true)
  }
  const close = () => {
    isOpen.current = false
    // Whoever has gone on to something else stays there.
    takesFocus.current = Boolean(row.current?.contains(document.activeElement))
    setRefusal(undefined)
    setEditing(false)
  }
  const cancel = () => {
    if (!work.current) close()
  }
  useReset(row, () => {
    work.current?.abort()
    work.current = null
    setBusy(false)
    if (isOpen.current) close()
  })

  const keep = () => {
    changed()
    setValue(text)
    onValueChange?.(text)
    setSaid(savedText)
    close()
  }
  const save = async () => {
    // The refs, not the state, because a press and a blur can arrive before a render.
    if (!isOpen.current || work.current) return
    if (text === value) return close()
    const wrong = (required && text.trim() === '' ? requiredText : undefined) || check?.(text)
    if (wrong) return setRefusal(wrong)
    setRefusal(undefined)
    if (!onSave) return keep()
    const controller = new AbortController()
    work.current = controller
    setBusy(true)
    try {
      const answer = await onSave(text, { signal: controller.signal })
      if (work.current !== controller) return
      if (answer) setRefusal(answer)
      else keep()
    } catch (reason) {
      if (work.current !== controller) return
      setRefusal(failedMessage(reason))
      ;(onSaveError ?? reportError)(reason)
    } finally {
      if (work.current === controller) {
        work.current = null
        setBusy(false)
      }
    }
  }

  const shown = (
    <span id={`${id}text`} data-empty={value === '' || undefined}>
      {value || placeholder}
    </span>
  )
  const still =
    disabled || readOnly ? (
      <span className="dz-inline-text">{shown}</span>
    ) : (
      <button
        type="button"
        className="dz-inline-text"
        aria-labelledby={`${id}label ${id}text`}
        // Without its field the label and the messages have nothing they know.
        aria-describedby={joined(
          describedBy,
          `${id}edit`,
          (description || message) && `${id}messages`,
        )}
        onClick={open}
      >
        {shown}
      </button>
    )
  const Title = headingLevel ? (`h${headingLevel}` as const) : 'div'

  return (
    <Field.Root
      ref={ref}
      className={className ? `dz-field dz-inline ${className}` : 'dz-field dz-inline'}
      data-editing={editing || undefined}
      disabled={disabled}
      invalid={Boolean(message)}
      onBlur={(event) => {
        // Another window took the focus, and it comes back here.
        if (event.target === document.activeElement) return
        if (!event.currentTarget.contains(event.relatedTarget)) void save()
      }}
      onKeyDown={(event) => {
        if (!editing || event.key !== 'Escape' || isComposing(event)) return
        // It closes this, and not the dialog around it.
        event.preventDefault()
        event.stopPropagation()
        cancel()
      }}
    >
      <div className={labelHidden ? 'dz-hidden' : undefined}>
        <Head required={required} requiredLabel={requiredLabel}>
          <Field.Label
            id={`${id}label`}
            className="dz-field-label"
            // Without the field there is nothing it belongs to.
            {...(editing ? {} : { render: <span />, nativeLabel: false })}
          >
            {label}
          </Field.Label>
        </Head>
      </div>
      <div ref={row} className="dz-inline-row" style={style}>
        {editing ? (
          <>
            <div className="dz-inline-cell">
              {/* Gives the field the height of its text. */}
              <span className="dz-inline-text dz-inline-size" aria-hidden="true">
                {`${text || placeholder}\u200b`}
              </span>
              <Field.Control
                autoComplete="off"
                enterKeyHint="done"
                {...rest}
                render={<textarea rows={1} />}
                className="dz-inline-text dz-inline-input"
                aria-labelledby={`${id}label`}
                aria-describedby={joined(describedBy, `${id}keys`)}
                aria-busy={busy || undefined}
                placeholder={placeholder}
                readOnly={busy}
                value={text}
                onValueChange={(next) => {
                  // One text, also when several lines are pasted.
                  setText(next.replace(/\s*[\r\n]+\s*/g, ' '))
                  setRefusal(undefined)
                }}
                onKeyDown={(event) => {
                  onKeyDown?.(event)
                  if (event.defaultPrevented || isComposing(event)) return
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  void save()
                }}
              />
            </div>
            <div className="dz-inline-actions">
              <button
                type="button"
                className="dz-inline-button"
                aria-label={saveLabel}
                aria-disabled={busy || undefined}
                onClick={() => void save()}
              >
                <Icon name="check" />
              </button>
              <button
                type="button"
                className="dz-inline-button"
                aria-label={cancelLabel}
                aria-disabled={busy || undefined}
                // The field keeps the focus, so that leaving it does not save first.
                onMouseDown={(event) => event.preventDefault()}
                onClick={cancel}
              >
                <Icon name="close" />
              </button>
            </div>
          </>
        ) : (
          <Title className="dz-inline-cell">{still}</Title>
        )}
        <HeldInput
          ref={input}
          name={name}
          form={form}
          disabled={disabled}
          required={required}
          value={value}
          onFocus={() => (areaIn(row.current) ?? row.current?.querySelector('button'))?.focus()}
        />
      </div>
      <span id={`${id}edit`} hidden>
        {editText}
      </span>
      <span id={`${id}keys`} hidden>
        {keysText}
      </span>
      <span role="status" className="dz-hidden">
        {said}
      </span>
      <Wire
        className="dz-field-wire dz-inline-wire"
        signal={busy ? 'busy' : message ? 'strained' : editing ? 'lit' : 'idle'}
        value={message && editing && !busy ? 1 : undefined}
        options={WIRE}
      />
      <div id={`${id}messages`}>
        <Messages description={description} message={message} />
      </div>
    </Field.Root>
  )
}
