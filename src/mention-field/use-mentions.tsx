import { Popover } from '@base-ui/react/popover'
import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useDotzy } from '../look/provider'
import { namesOf } from '../sortable-list/arrange'
import {
  type Asked,
  askedAt,
  type Chosen,
  clean,
  edited,
  type Mention,
  type MentionValue,
  mentionParts,
} from './text'
import './mention-field.css'

export interface MentionOption {
  id: string
  /** Written into the text behind the sign. */
  label: string
  description?: ReactNode
  /** Before the label, such as an `Avatar`. */
  leading?: ReactNode
  /** Finds it as well, such as a name that is not shown. */
  keywords?: readonly string[] | undefined
  disabled?: boolean | undefined
}

export interface MentionSource {
  /** The sign that opens the list, such as `@`, `/` or `#`. */
  trigger: string
  /** Names the list for screen readers, such as "People". */
  label: string
  /**
   * All there is, or a function that searches. It can return a promise. An answer that comes after
   * the next question is not used, and the signal tells the search to stop.
   */
  options:
    | readonly MentionOption[]
    | ((
        query: string,
        signal: AbortSignal,
      ) => readonly MentionOption[] | PromiseLike<readonly MentionOption[]>)
  /** Does something instead of writing a mention, for commands. What was typed is taken out. */
  onPick?: ((option: MentionOption) => void) | undefined
}

export interface MentionLabels {
  searching: string
  empty: string
  failed: string
  /** Read out as the list changes. */
  results: (count: number) => string
}

const LABELS: MentionLabels = {
  searching: 'Searching',
  empty: 'No matches',
  failed: 'Could not search. Go on typing to try again.',
  results: (count) => (count === 1 ? '1 match' : `${count} matches`),
}

export interface MentionsOptions {
  /** What can be mentioned, and the sign that opens each list. */
  sources: readonly MentionSource[]
  /** The text and its mentions, when the page keeps them. */
  value?: MentionValue | undefined
  defaultValue?: MentionValue | undefined
  onValueChange?: ((value: MentionValue) => void) | undefined
  /** The text can be read and not changed, so no list opens. */
  readOnly?: boolean | undefined
  labels?: Partial<MentionLabels> | undefined
}

export interface Mentions {
  value: MentionValue
  setValue: (value: MentionValue) => void
  /** Give these to the text area, or to a `PromptInput`. */
  props: Pick<
    ComponentProps<'textarea'>,
    | 'onKeyDown'
    | 'onSelect'
    | 'onBlur'
    | 'aria-autocomplete'
    | 'aria-controls'
    | 'aria-activedescendant'
    | 'aria-haspopup'
  > & {
    ref: RefObject<HTMLTextAreaElement | null>
    value: string
    onValueChange: (text: string) => void
    /** Draws the dots under the mentions. */
    marks: ReactNode
  }
  /** The list. Put it anywhere beside the text area. */
  list: ReactNode
  /** An answer is on its way. */
  searching: boolean
}

const EMPTY: MentionValue = { text: '', mentions: [] }
/** As many texts are remembered for undo. */
const STEPS = 100
/** More are found by typing on. */
const MOST = 50

const fold = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()

/** Those that begin with what was typed first, then those that have it anywhere. */
function search(options: readonly MentionOption[], query: string): MentionOption[] {
  const asked = fold(query.trim())
  const [first, second]: [MentionOption[], MentionOption[]] = [[], []]
  for (const option of options) {
    const names = [option.label, ...(option.keywords ?? [])].map((name) => fold(String(name)))
    if (names.some((name) => name.startsWith(asked) || name.includes(` ${asked}`)))
      first.push(option)
    else if (names.some((name) => name.includes(asked))) second.push(option)
  }
  return [...first, ...second]
}

interface Answer {
  options: readonly MentionOption[]
  state: 'found' | 'searching' | 'failed'
}
const NONE: Answer = { options: [], state: 'found' }

function useAnswer(source: MentionSource | undefined, query: string | undefined): Answer {
  const options = source?.options
  const given = useMemo(
    () => (Array.isArray(options) && query !== undefined ? search(options, query) : undefined),
    [options, query],
  )
  const [answer, setAnswer] = useState<Answer>(NONE)
  const ask = useRef(options)
  useEffect(() => {
    ask.current = options
  })
  const key = typeof options === 'function' ? source?.trigger : undefined
  useEffect(() => {
    const find = ask.current
    if (key === undefined || query === undefined || typeof find !== 'function') return
    const stop = new AbortController()
    const settle = (next: Answer) => {
      if (!stop.signal.aborted) setAnswer(next)
    }
    // What was found for the last question stays until there is something better to show.
    setAnswer(({ options }) => ({ options, state: 'searching' }))
    void (async () => {
      try {
        const options = await find(query, stop.signal)
        settle({ options: Array.isArray(options) ? options : [], state: 'found' })
      } catch {
        settle({ options: [], state: 'failed' })
      }
    })()
    return () => stop.abort()
  }, [key, query])
  useEffect(() => {
    if (key === undefined || query === undefined) setAnswer(NONE)
  }, [key, query])

  if (query === undefined) return NONE
  return given ? { options: given, state: 'found' } : answer
}

/** Writes like somebody at the keyboard, so that undo takes it back. */
function write(area: HTMLTextAreaElement, start: number, end: number, text: string): void {
  area.focus()
  area.setSelectionRange(start, end)
  const done = document.execCommand?.(text === '' ? 'delete' : 'insertText', false, text) ?? false
  if (done) return
  // React keeps the last value on the element itself, and hears of a change only past that.
  const { set } = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value') ?? {}
  set?.call(area, area.value.slice(0, start) + text + area.value.slice(end))
  area.setSelectionRange(start + text.length, start + text.length)
  area.dispatchEvent(new Event('input', { bubbles: true }))
}

/**
 * Mentions for a text area that is there already, such as that of a `PromptInput`:
 * `<PromptInput {...mentions.props} onSubmit={send} />` and `{mentions.list}` beside it.
 */
export function useMentions({
  sources,
  value: given,
  defaultValue = EMPTY,
  onValueChange,
  readOnly = false,
  labels,
}: MentionsOptions): Mentions {
  const words = { ...LABELS, ...labels }
  const id = useId()
  const { portal } = useDotzy()
  const area = useRef<HTMLTextAreaElement>(null)
  const mirror = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState(defaultValue)
  const value = useMemo(() => clean(given ?? held), [given, held])
  /** All that were there once, so that a paste brings them back. */
  const known = useRef(new Map<string, Pick<Mention, 'trigger' | 'id' | 'label'>>())
  for (const one of value.mentions) known.current.set(`${one.trigger}${one.id} ${one.label}`, one)
  /** Who was in the last texts, so that undo brings back the same ones. */
  const past = useRef(new Map<string, readonly Mention[]>())
  /** What the browser is about to do, and to which part of the text. */
  const coming = useRef<(Chosen & { undo: boolean }) | null>(null)
  /** A mention that is being written right now. */
  const planned = useRef<Mention | null>(null)
  const [caret, setCaret] = useState<number | null>(null)
  /** Where a list was closed with Escape. It stays closed for that sign. */
  const [closed, setClosed] = useState<number | null>(null)
  const [active, setActive] = useState<string>()
  /** Where the caret has to go once React has written the text. */
  const [place, setPlace] = useState<{ at: number } | null>(null)

  const setValue = (next: MentionValue) => {
    if (given === undefined) setHeld(next)
    onValueChange?.(next)
  }

  const found =
    caret === null
      ? undefined
      : askedAt(
          value,
          caret,
          sources.map((one) => one.trigger),
        )
  const asked: Asked | undefined = found && found.start !== closed ? found : undefined
  const source = sources.find(({ trigger }) => trigger === asked?.trigger)
  const answer = useAnswer(source, asked?.query)
  const options = answer.options.slice(0, MOST)
  const ids = namesOf(options, (option) => option.id)
  const usable = ids.filter((_, i) => !options[i]?.disabled)
  // A name with a space that nobody has is the rest of the sentence.
  const over = answer.state === 'found' && options.length === 0 && /\s/.test(asked?.query ?? '')
  const open = asked !== undefined && !over && !readOnly
  const chosen = active !== undefined && usable.includes(active) ? active : usable[0]
  const listId = `${id}list`
  const idOf = (name: string) => `${id}${ids.indexOf(name)}`

  // Another sign, and the closed one may open again.
  const sign = found?.start
  useEffect(() => {
    if (sign === undefined) setClosed(null)
  }, [sign])

  useLayoutEffect(() => {
    if (place) area.current?.setSelectionRange(place.at, place.at)
  }, [place])

  useEffect(() => {
    if (open && chosen !== undefined)
      document.getElementById(`${id}${ids.indexOf(chosen)}`)?.scrollIntoView?.({ block: 'nearest' })
  })

  const change = (text: string) => {
    const at = area.current?.selectionEnd ?? text.length
    const { undo, ...chosen } = coming.current ?? { undo: false, start: 0, end: 0 }
    coming.current = null
    past.current.delete(value.text)
    past.current.set(value.text, value.mentions)
    for (const oldest of past.current.keys()) {
      if (past.current.size <= STEPS) break
      past.current.delete(oldest)
    }
    const before = undo ? past.current.get(text) : undefined
    const next = before
      ? { value: { text, mentions: before }, caret: at }
      : edited(value, text, at, known.current.values(), undo ? undefined : chosen)
    const own = planned.current
    planned.current = null
    if (own && text.slice(own.start, own.end) === own.trigger + own.label) {
      const others = next.value.mentions.filter(
        (one) => one.end <= own.start || one.start >= own.end,
      )
      next.value = clean({ text, mentions: [...others, own] })
    }
    setValue(next.value)
    setCaret(next.caret)
    if (next.value.text !== text) setPlace({ at: next.caret })
  }

  const pick = (name: string) => {
    const option = options[ids.indexOf(name)]
    if (!area.current || !asked || !source || !option || option.disabled) return
    const { trigger, start, end } = asked
    setActive(undefined)
    if (source.onPick) {
      write(area.current, start, end, '')
      source.onPick(option)
      return
    }
    const label = String(option.label).replace(/\s+/g, ' ')
    const text = `${trigger}${label}`
    planned.current = { trigger, id: option.id, label, start, end: start + text.length }
    // A space to write on, unless there is one.
    write(area.current, start, end, /^\s/.test(value.text.slice(end)) ? text : `${text} `)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Keys of an input method. Safari ends composing just before, and 229 is all that is left of it.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (readOnly || event.altKey || event.ctrlKey || event.metaKey) return
    const { selectionStart: from, selectionEnd: to } = event.currentTarget
    if ((event.key === 'Backspace' || event.key === 'Delete') && from === to) {
      const back = event.key === 'Backspace'
      const hit = value.mentions.find(({ start, end }) =>
        back ? start < from && from <= end : start <= from && from < end,
      )
      // The browser deletes what is chosen, so undo brings back the whole of it.
      if (hit) event.currentTarget.setSelectionRange(hit.start, hit.end)
      return
    }
    if (!open) return
    if (event.key === 'Escape') setClosed(asked.start)
    else if (event.shiftKey) return
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (usable.length === 0) return
      const by = event.key === 'ArrowDown' ? 1 : -1
      const at = chosen === undefined ? -1 : usable.indexOf(chosen)
      setActive(usable[(at + by + usable.length) % usable.length])
    } else if ((event.key === 'Enter' || event.key === 'Tab') && chosen !== undefined) {
      // What is still shown was found for other letters. Nobody means that with a key.
      if (answer.state !== 'searching') pick(chosen)
    } else return
    event.preventDefault()
    // Escape closes the list, and not the dialog around it.
    event.stopPropagation()
  }

  /** The sign in the text, by the copy of the text behind it. */
  const anchor = {
    getBoundingClientRect: () => {
      const box = area.current?.getBoundingClientRect() ?? new DOMRect()
      const range = asked && mirror.current ? rangeAt(mirror.current, asked.start) : null
      const spot = range?.getBoundingClientRect()
      if (!spot || spot.height === 0) return box
      const top = Math.min(box.bottom, Math.max(box.top, spot.top))
      return new DOMRect(spot.left, top, 1, spot.height)
    },
    ...(area.current ? { contextElement: area.current } : {}),
  }

  const note =
    answer.state === 'searching'
      ? words.searching
      : answer.state === 'failed'
        ? words.failed
        : options.length === 0
          ? words.empty
          : null

  return {
    value,
    setValue: (next) => {
      setValue(next)
      setCaret(null)
    },
    searching: open && answer.state === 'searching',
    props: {
      ref: area,
      value: value.text,
      onValueChange: change,
      onKeyDown,
      onSelect: (event) => {
        const { selectionStart, selectionEnd } = event.currentTarget
        setCaret(selectionStart === selectionEnd ? selectionEnd : null)
      },
      onBlur: () => setCaret(null),
      'aria-autocomplete': 'list',
      'aria-haspopup': 'listbox',
      'aria-controls': open && options.length > 0 ? listId : undefined,
      'aria-activedescendant': open && chosen !== undefined ? idOf(chosen) : undefined,
      marks: <Marks ref={mirror} area={area} coming={coming} value={value} />,
    },
    list: (
      <>
        <span role="status" className="dz-hidden">
          {open ? (note ?? words.results(options.length)) : null}
        </span>
        <Popover.Root open={open}>
          <Popover.Portal container={portal}>
            <Popover.Positioner
              className="dz-mention-positioner"
              anchor={anchor}
              side="bottom"
              align="start"
              sideOffset={8}
              collisionPadding={8}
            >
              <Popover.Popup
                role="presentation"
                className="dz-mention-popup"
                initialFocus={false}
                finalFocus={false}
                aria-busy={answer.state === 'searching' || undefined}
                // The focus, and with it the keyboard of a phone, stays where it is.
                onMouseDown={(event) => event.preventDefault()}
              >
                {note === null || (answer.state === 'searching' && options.length > 0) ? null : (
                  <div className="dz-mention-note" aria-hidden="true">
                    {note}
                  </div>
                )}
                {options.length > 0 ? (
                  <div id={listId} role="listbox" aria-label={source?.label}>
                    {options.map((option, i) => {
                      const name = ids[i] ?? ''
                      return (
                        <button
                          type="button"
                          key={name}
                          id={idOf(name)}
                          role="option"
                          tabIndex={-1}
                          aria-selected={name === chosen}
                          aria-disabled={option.disabled || undefined}
                          className="dz-mention-option"
                          onPointerMove={() => {
                            if (!option.disabled && name !== chosen) setActive(name)
                          }}
                          onClick={() => pick(name)}
                        >
                          {option.leading ? (
                            <span className="dz-mention-leading" aria-hidden="true">
                              {option.leading}
                            </span>
                          ) : null}
                          <span className="dz-mention-name">
                            {option.label}
                            {option.description ? (
                              <span className="dz-mention-description"> {option.description}</span>
                            ) : null}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : null}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </>
    ),
  }
}

/** A place in the copy of the text, whose letters are the same ones in the same order. */
function rangeAt(mirror: Element, place: number): Range | null {
  const walker = document.createTreeWalker(mirror, NodeFilter.SHOW_TEXT)
  let left = place
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.nodeValue?.length ?? 0
    if (left < length) {
      const range = document.createRange()
      range.setStart(node, left)
      range.setEnd(node, left + 1)
      return range
    }
    left -= length
  }
  return null
}

/** The same text behind the text area, which nobody sees. Only its mentions have dots under them. */
function Marks({
  ref,
  area,
  coming,
  value,
}: {
  ref: RefObject<HTMLDivElement | null>
  area: RefObject<HTMLTextAreaElement | null>
  coming: RefObject<(Chosen & { undo: boolean }) | null>
  value: MentionValue
}) {
  useEffect(() => {
    const text = area.current
    const copy = ref.current
    if (!text || !copy) return
    const follow = () => {
      copy.scrollTop = text.scrollTop
    }
    // React has an event of this name, but it is another one.
    const notice = ({ inputType }: InputEvent) => {
      const { selectionStart: start, selectionEnd: end } = text
      coming.current = { start, end, undo: inputType.startsWith('history') }
    }
    follow()
    text.addEventListener('scroll', follow, { passive: true })
    text.addEventListener('beforeinput', notice)
    return () => {
      text.removeEventListener('scroll', follow)
      text.removeEventListener('beforeinput', notice)
    }
  }, [area, ref, coming])
  let at = 0
  return (
    <div ref={ref} className="dz-mention-marks" aria-hidden="true">
      {mentionParts(value).map((part) => {
        const key = at
        at += typeof part === 'string' ? part.length : part.end - part.start
        return typeof part === 'string' ? (
          part
        ) : (
          <span key={key} className="dz-mention-mark">
            {part.trigger}
            {part.label}
          </span>
        )
      })}{' '}
    </div>
  )
}
