import { Field } from '@base-ui/react/field'
import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { checks } from '../field/checks'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { useReset } from '../field/use-reset'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { Kbd } from '../kbd'
import { Wire } from '../wire'
import { heldKeys, isApple, plainOf, shortcutOf } from './keys'
import './shortcut-field.css'

export interface ShortcutFieldProps
  extends Omit<
    ComponentProps<'button'>,
    'className' | 'children' | 'value' | 'defaultValue' | 'type'
  > {
  className?: string | undefined
  label: ReactNode
  /**
   * Such as `Mod+Shift+K`, or `null` for none. `Mod` is Cmd on Apple devices and Ctrl elsewhere, so
   * one text is right for both. `Kbd` shows it and `matchesShortcut` reads it.
   */
  value?: string | null | undefined
  defaultValue?: string | null | undefined
  /**
   * Called with what was pressed. Keys that the browser or the system keeps for itself, such as
   * Cmd+Q or Ctrl+W, never come to a page, so they cannot be recorded.
   */
  onValueChange?: ((value: string | null) => void) | undefined
  /** What is used elsewhere, and by what: `{ 'Mod+K': 'Search' }`. It is not taken again. */
  taken?: Readonly<Record<string, string>> | undefined
  /** Adds a button that empties it. */
  clearable?: boolean | undefined
  description?: ReactNode
  error?: string | undefined
  required?: boolean | undefined
  requiredLabel?: ReactNode
  /** Submits the text under this name. */
  name?: string | undefined
  placeholder?: string | undefined
  clearLabel?: string | undefined
  /** Stands there while it listens. */
  listeningText?: string | undefined
  /** Under it while it listens. */
  hintText?: string | undefined
  /** Read out when there is none any more. */
  clearedText?: string | undefined
  /** Said of keys that are used elsewhere. It gets by what. */
  takenMessage?: ((by: string) => string) | undefined
  /** Said of a key that cannot be told from others, such as one that only adds an accent. */
  unusableMessage?: string | undefined
}

const WIRE = { sag: 4, every: 70 } as const
const STILL = { ...WIRE, still: true } as const
const NOTHING: Readonly<Record<string, string>> = {}
const IS_MODIFIER = /^(?:Control|Meta|OS|Alt|AltGraph|Shift|CapsLock|Fn)$/
const never = () => () => {}

/** Press it, then the keys. For settings where people choose their own shortcuts. */
export function ShortcutField({
  label,
  className,
  value,
  defaultValue = null,
  onValueChange,
  taken = NOTHING,
  clearable = false,
  description,
  error,
  disabled = false,
  required = false,
  requiredLabel,
  name,
  form,
  placeholder = 'Choose keys',
  clearLabel = 'Clear',
  listeningText = 'Press the keys',
  hintText = 'Escape goes back, Backspace clears.',
  clearedText = 'No keys',
  takenMessage = (by) => `Used by ${by}.`,
  unusableMessage = 'This key cannot be used.',
  id: idProp,
  'aria-describedby': describedBy,
  onClick,
  onKeyDown,
  onKeyUp,
  onBlur,
  ...rest
}: ShortcutFieldProps) {
  const [held, setHeld, ref] = useHeld(value, defaultValue)
  const text = held ?? ''
  const { input, changed } = useTell(text)
  /** Modifiers that are down while it listens. */
  const [listening, setListening] = useState<{ down: string; refused?: string } | null>(null)
  if (disabled && listening) setListening(null)
  /** Read out once it was changed here. */
  const [news, setNews] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  /** Firefox presses a button as Space goes up, also when nothing came of it going down. */
  const swallowed = useRef(false)
  useReset(box, () => {
    setListening(null)
    setNews(false)
  })

  // The server cannot know the device, so it and the first browser render both take it for another.
  const apple = useSyncExternalStore(never, isApple, () => false)
  const usedBy = (shortcut: string) => {
    const plain = plainOf(shortcut, apple)
    return Object.entries(taken).find(([other]) => plainOf(other, apple) === plain)?.[1]
  }
  const user = text ? usedBy(text) : undefined
  const clash = user === undefined ? undefined : takenMessage(user)
  const check = useRef(clash)
  useEffect(() => {
    check.current = clash
  })
  useEffect(() => {
    const control = input.current
    if (!control) return
    checks.set(control, () => check.current)
    return () => {
      checks.delete(control)
    }
  }, [input])

  const change = (next: string | null) => {
    setListening(null)
    setNews(true)
    if (next === held) return
    changed()
    setHeld(next)
    onValueChange?.(next)
  }
  const down = (event: KeyboardEvent) => [...heldKeys(event, apple)].join('+')

  const listen = (event: KeyboardEvent<HTMLButtonElement>) => {
    // Nobody is caught in it.
    if (event.key === 'Tab') return setListening(null)
    // Nothing else on the page may answer to these keys, such as a dialog to Escape.
    event.preventDefault()
    event.stopPropagation()
    swallowed.current = true
    if (event.repeat) return
    const pressed = shortcutOf(event, apple)
    if (pressed === 'Escape') return setListening(null)
    if (pressed === 'Backspace') return change(null)
    if (IS_MODIFIER.test(event.key)) return setListening({ down: down(event) })
    const by = pressed ? usedBy(pressed) : undefined
    if (pressed && by === undefined) return change(pressed)
    const refused = by === undefined ? unusableMessage : takenMessage(by)
    setListening({ down: pressed ?? '', refused })
  }

  const generated = useId()
  const id = idProp ?? `${generated}trigger`
  const labelId = `${generated}label`
  const valueId = `${generated}value`
  const clearId = `${generated}clear`
  const requiredId = `${generated}required`
  const messagesId = `${generated}messages`
  const message = disabled ? undefined : listening ? listening.refused : error || clash
  const hint = listening ? hintText : description

  return (
    <Field.Root
      ref={ref}
      className={className ? `dz-field dz-shortcut ${className}` : 'dz-field dz-shortcut'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <label className="dz-field-label" id={labelId} htmlFor={id}>
          {label}
        </label>
      </Head>
      <div ref={box} className="dz-shortcut-box">
        <button
          {...rest}
          ref={trigger}
          type="button"
          id={id}
          disabled={disabled}
          className="dz-shortcut-trigger"
          data-listening={listening ? '' : undefined}
          aria-labelledby={`${labelId} ${valueId}`}
          aria-describedby={joined(
            required && requiredId,
            describedBy,
            (hint || message) && messagesId,
          )}
          onClick={(event) => {
            onClick?.(event)
            if (event.defaultPrevented) return
            // Safari does not focus a button that is pressed, and the keys go to what has the focus.
            event.currentTarget.focus()
            setNews(false)
            setListening((now) => (now ? null : { down: '' }))
          }}
          onKeyDown={(event) => {
            swallowed.current = false
            if (listening) listen(event)
            else onKeyDown?.(event)
          }}
          onKeyUp={(event) => {
            onKeyUp?.(event)
            if (swallowed.current) event.preventDefault()
            if (listening && !listening.refused) setListening({ down: down(event) })
          }}
          onBlur={(event) => {
            onBlur?.(event)
            setListening(null)
          }}
        >
          <span id={valueId} data-empty={text && !listening ? undefined : true}>
            {listening ? (
              listening.down ? (
                <Kbd keys={listening.down} />
              ) : (
                listeningText
              )
            ) : text ? (
              <Kbd keys={text} />
            ) : (
              placeholder
            )}
          </span>
        </button>
        {clearable && text && !disabled ? (
          <button
            type="button"
            className="dz-shortcut-clear"
            aria-labelledby={`${clearId} ${labelId}`}
            onClick={() => {
              change(null)
              trigger.current?.focus()
            }}
          >
            <span id={clearId}>{clearLabel}</span>
          </button>
        ) : null}
        <HeldInput
          ref={input}
          name={name}
          form={form}
          disabled={disabled}
          required={required}
          value={text}
          onFocus={() => trigger.current?.focus()}
        />
      </div>
      <Wire
        className="dz-field-wire"
        signal={message ? 'strained' : listening ? 'live' : 'idle'}
        value={message && listening ? 1 : undefined}
        options={message ? STILL : WIRE}
      />
      <span role="status" className="dz-hidden">
        {listening ? (
          `${listeningText}. ${hintText}`
        ) : news ? (
          text ? (
            <Kbd keys={text} />
          ) : (
            clearedText
          )
        ) : null}
      </span>
      {required ? (
        <span id={requiredId} hidden>
          {requiredLabel ?? 'required'}
        </span>
      ) : null}
      <div id={messagesId}>
        <Messages description={hint} message={message} />
      </div>
    </Field.Root>
  )
}
