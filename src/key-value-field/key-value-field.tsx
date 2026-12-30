import { Field } from '@base-ui/react/field'
import {
  type ClipboardEvent,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { checks } from '../field/checks'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { useReset } from '../field/use-reset'
import { isComposing } from '../form/composing'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { Wire } from '../wire'
import { type KeyValue, readList } from './read'
import './key-value-field.css'

export interface KeyValueFieldLabels {
  /** Stands in an empty name. */
  name: string
  /** Stands in an empty value. */
  value: string
  /** Names a row, by its place. */
  row: (place: string) => string
  /** Names the first part of a row. */
  nameIn: (row: string) => string
  /** Names the second part, by the name in the row, or by the row itself without one. */
  valueOf: (name: string) => string
  show: (name: string) => string
  remove: (name: string) => string
  /** Read out after a row was removed. `left` is how many there are now. */
  removed: (name: string, left: string) => string
  /** Read out after a list was pasted. */
  added: (count: string) => string
  /** Shown when some lines of what was pasted were not taken. It gets their numbers. */
  skipped: (lines: string) => string
  /** Beside a name that is in an earlier row too. */
  same: (row: string) => string
  /** Beside a value without a name. */
  missing: string
  /** Under a hidden value of several lines, which cannot be changed unseen. */
  lines: string
  /** Stands there when there is nothing, and nothing can be added. */
  empty: string
}

export interface KeyValueFieldProps
  extends Omit<
    ComponentProps<'div'>,
    'className' | 'children' | 'defaultValue' | 'role' | 'aria-label' | 'aria-labelledby'
  > {
  className?: string | undefined
  /** Names the whole list. */
  label: ReactNode
  /** The rows, when the page keeps them. The empty one at the end is not a part of it. */
  value?: readonly KeyValue[] | undefined
  defaultValue?: readonly KeyValue[] | undefined
  onValueChange?: ((value: KeyValue[]) => void) | undefined
  /**
   * Hides the values, all of them or those whose name it says yes to. One at a time can be shown.
   * They are still in the page, and go to a form as they are.
   */
  secret?: boolean | ((name: string) => boolean) | undefined
  /** Takes `Accept` and `accept` for the same name, as in the headers of a request. */
  ignoreCase?: boolean | undefined
  /** Allows the same name more than once. */
  repeats?: boolean | undefined
  /** Says what is wrong with a row, or nothing. */
  check?: ((row: KeyValue) => string | undefined) | undefined
  description?: ReactNode
  error?: string | undefined
  disabled?: boolean | undefined
  /** Can be read and sent, but not changed. */
  readOnly?: boolean | undefined
  required?: boolean | undefined
  requiredLabel?: ReactNode
  /** Submits all rows under this name, as JSON: a list of `{ name, value }`. */
  name?: string | undefined
  /** Id of the form it belongs to, when it stands outside of it. */
  form?: string | undefined
  /** How numbers are written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  labels?: Partial<KeyValueFieldLabels> | undefined
}

const LABELS: KeyValueFieldLabels = {
  name: 'Name',
  value: 'Value',
  row: (place) => `row ${place}`,
  nameIn: (row) => `Name, ${row}`,
  valueOf: (name) => `Value of ${name}`,
  show: (name) => `Show the value of ${name}`,
  remove: (name) => `Remove ${name}`,
  removed: (name, left) => `${name} removed, ${left} left`,
  added: (count) => `Rows added: ${count}`,
  skipped: (lines) => `Lines that were not understood: ${lines}`,
  same: (row) => `The same name as in ${row}.`,
  missing: 'Write a name for this value.',
  lines: 'Several lines. Show it to change it.',
  empty: 'Nothing here.',
}
const WIRE = { sag: 4, every: 70, still: true } as const
const NONE: readonly KeyValue[] = []

interface Row extends KeyValue {
  /** Stays with the row while others come and go. */
  id: number
  /** Its value was a secret, and stays one while its name is changed. */
  secret?: boolean
}
type Part = 'name' | 'value' | 'remove'

const isEmpty = ({ name, value }: KeyValue) => name === '' && value === ''
const plain = (rows: readonly KeyValue[]): KeyValue[] =>
  rows.filter((row) => !isEmpty(row)).map(({ name, value }) => ({ name, value }))
/** Rows of a page may come from anywhere, so a missing text is an empty one. */
const rowsOf = (list: readonly KeyValue[], ids: readonly Row[] = []): Row[] => {
  const free = nextId(ids)
  return list
    .map(({ name, value }) => ({ name: String(name ?? ''), value: String(value ?? '') }))
    .filter((row) => !isEmpty(row))
    .map((row, i) => ({ ...row, id: ids[i]?.id ?? free + i }))
}
const nextId = (rows: readonly Row[]) => rows.reduce((most, { id }) => Math.max(most, id + 1), 0)

/** Rows of a name and a value, such as the headers of a request or the settings of a service. */
export function KeyValueField({
  label,
  className,
  value,
  defaultValue = NONE,
  onValueChange,
  secret = false,
  ignoreCase = false,
  repeats = false,
  check,
  description,
  error,
  disabled = false,
  readOnly = false,
  required = false,
  requiredLabel,
  name,
  form,
  locale,
  labels,
  ...rest
}: KeyValueFieldProps) {
  const words = { ...LABELS, ...labels }
  const count = new Intl.NumberFormat(useLocale(locale))
  const [kept, setKept, ref] = useHeld<Row[]>(undefined, rowsOf(defaultValue))
  // Rows that are not filled in yet are only here. All others are as the page has them.
  const same =
    value === undefined || JSON.stringify(plain(kept)) === JSON.stringify(plain(rowsOf(value)))
  const rows = same ? kept : rowsOf(value, kept)
  const locked = disabled || readOnly
  const last = rows.at(-1)
  const blank: Row = { id: nextId(rows), name: '', value: '' }
  const drawn = locked ? rows.filter((row) => !isEmpty(row)) : [...rows]
  if (!locked && (!last || !isEmpty(last))) drawn.push(blank)

  const filled = plain(rows)
  const text = filled.length > 0 ? JSON.stringify(filled) : required ? '' : '[]'
  const { input, changed } = useTell(text)
  const box = useRef<HTMLDivElement>(null)
  /** The value is kept too, so that another one that comes from the page is not shown. */
  const [shown, setShown] = useState<{ id: number; value: string } | null>(null)
  const [news, setNews] = useState<{ text: string; seen?: boolean }>({ text: '' })
  /** Where the cursor is. `quiet` while what is wrong there may still be typed right. */
  const [at, setAt] = useState<{
    id: number
    part: Part
    quiet: boolean
    lines: boolean
  } | null>(null)
  /** What takes the focus once it is there. */
  const goal = useRef<{ id: number; part: Part } | null>(null)
  useReset(box, () => {
    setShown(null)
    setNews({ text: '' })
  })
  // What is shown is hidden before it is sent, or the browser may keep it as ordinary text.
  const hideOnSubmit = useCallback((node: HTMLElement | null) => {
    const owner = node?.closest('form')
    const hide = () => setShown(null)
    owner?.addEventListener('submit', hide)
    return () => owner?.removeEventListener('submit', hide)
  }, [])

  const partOf = (id: number, part: Part) =>
    box.current?.querySelector<HTMLElement>(`[data-row="${id}"] [data-part="${part}"]`)
  // After every render, because the page may keep the rows and give them back later.
  useEffect(() => {
    const place = goal.current && partOf(goal.current.id, goal.current.part)
    if (!place) return
    goal.current = null
    place.focus()
  })

  const first = new Map<string, number>()
  const problems = drawn.map((row, i) => {
    if (isEmpty(row)) return undefined
    const own = row.name.trim()
    if (!own) return { kind: 'missing', message: words.missing } as const
    const key = ignoreCase ? own.toLowerCase() : own
    const before = first.get(key)
    if (before === undefined) first.set(key, i)
    else if (!repeats)
      return { kind: 'same', message: words.same(words.row(count.format(before + 1))) } as const
    const message = check?.({ name: row.name, value: row.value })
    return message ? ({ kind: 'check', message } as const) : undefined
  })
  const wrongAt = problems.findIndex(Boolean)
  const latest = useRef(problems[wrongAt]?.message)
  useEffect(() => {
    latest.current = problems[wrongAt]?.message
  })
  useEffect(() => {
    const control = input.current
    if (!control) return
    checks.set(control, () => latest.current)
    return () => {
      checks.delete(control)
    }
  }, [input])

  const change = (next: Row[]) => {
    setKept(next)
    const list = plain(next)
    if (JSON.stringify(list) === JSON.stringify(filled)) return
    changed()
    onValueChange?.(list)
  }
  const isSecret = ({ name, secret: kept }: Row) =>
    typeof secret === 'function' ? kept || (name.trim() !== '' && secret(name.trim())) : secret
  const edit = (row: Row, part: Partial<KeyValue>) => {
    const next: Row = { ...row, ...part }
    next.secret = next.value !== '' && isSecret(row)
    setNews({ text: '' })
    if (shown?.id === row.id) setShown({ id: row.id, value: next.value })
    change(
      rows.some(({ id }) => id === row.id)
        ? rows.map((one) => (one.id === row.id ? next : one))
        : [...rows, next],
    )
  }
  const remove = (row: Row, title: string) => {
    const next = rows.filter(({ id }) => id !== row.id)
    // To what takes its place, or to the one before, or to where the next one is typed.
    const place = rows.findIndex(({ id }) => id === row.id)
    const real = next.filter((one, i) => !isEmpty(one) || i < next.length - 1)
    const to = real[Math.min(place, real.length - 1)]
    const end = next.at(-1)
    const empty = end && isEmpty(end) ? end.id : nextId(next)
    goal.current = to ? { id: to.id, part: 'remove' } : { id: empty, part: 'name' }
    setNews({ text: words.removed(title, count.format(plain(next).length)) })
    change(next)
  }

  const pasteList = (event: ClipboardEvent, row: Row) => {
    const { rows: pasted, skipped } = readList(event.clipboardData.getData('text'))
    if (locked || pasted.length === 0) return
    event.preventDefault()
    const free = nextId([...rows, row])
    const added = pasted.map((one, i) => ({ ...one, id: free + i }))
    const place = rows.findIndex(({ id }) => id === row.id)
    const next =
      place < 0
        ? [...rows, ...added]
        : [...rows.slice(0, isEmpty(row) ? place : place + 1), ...added, ...rows.slice(place + 1)]
    const end = next.at(-1)
    goal.current = { id: end && isEmpty(end) ? end.id : nextId(next), part: 'name' }
    const said = [words.added(count.format(added.length))]
    if (skipped.length > 0)
      said.push(words.skipped(skipped.map((line) => count.format(line)).join(', ')))
    setNews({ text: said.join('. '), seen: skipped.length > 0 })
    change(next)
  }
  /** An input drops the ends of lines, and a key without them is another one. */
  const pasteLines = (event: ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>, row: Row) => {
    const pasted = event.clipboardData.getData('text').replace(/\r\n?/g, '\n').replace(/\n+$/, '')
    const { selectionStart, selectionEnd, readOnly: fixed, tagName } = event.currentTarget
    if (fixed || tagName !== 'INPUT' || !pasted.includes('\n')) return
    event.preventDefault()
    const before = row.value.slice(0, selectionStart ?? row.value.length)
    goal.current = { id: row.id, part: 'value' }
    edit(row, { value: before + pasted + row.value.slice(selectionEnd ?? row.value.length) })
  }

  const enter = (event: KeyboardEvent<HTMLElement>, row: Row, i: number, part: Part) => {
    if (event.key !== 'Enter' || event.defaultPrevented || isComposing(event)) return
    // A new line in a text of several. From the empty row it is left to the form.
    if (locked || isEmpty(row) || event.currentTarget instanceof HTMLTextAreaElement) return
    event.preventDefault()
    const next = part === 'name' ? row : drawn[i + 1]
    if (next) partOf(next.id, part === 'name' ? 'value' : 'name')?.focus()
  }

  const id = useId()
  const labelId = `${id}label`
  const messagesId = `${id}messages`
  const requiredId = `${id}required`
  const message = disabled ? undefined : error || undefined

  const rowOf = (row: Row, i: number) => {
    const problem = disabled ? undefined : problems[i]
    const here = at?.id === row.id ? at : null
    const waits = here?.quiet && (here.part === 'name' || problem?.kind !== 'same')
    const wrong = waits ? undefined : problem
    const own = row.name.trim()
    const place = words.row(count.format(i + 1))
    const title = own || place
    const canHide = isSecret(row)
    const hides = canHide && !(shown?.id === row.id && shown.value === row.value)
    const several = row.value.includes('\n')
    const isLast = !locked && i === drawn.length - 1 && isEmpty(row)
    const wrongId = `${id}wrong${row.id}`
    const linesId = `${id}lines${row.id}`

    const control = (part: 'name' | 'value') => ({
      'data-part': part,
      className: 'dz-field-input dz-key-value-input',
      autoComplete: 'off',
      autoCapitalize: 'none',
      autoCorrect: 'off',
      spellCheck: false,
      disabled,
      readOnly: readOnly || (part === 'value' && hides && several),
      placeholder: words[part],
      value: row[part],
      'aria-describedby': joined(wrong && wrongId, part === 'value' && hides && several && linesId),
      'aria-invalid':
        (wrong && (wrong.kind === 'check' ? part === 'value' : part === 'name')) || undefined,
      onFocus: (event: { currentTarget: HTMLElement }) =>
        setAt({
          id: row.id,
          part,
          quiet: !problem,
          lines: event.currentTarget instanceof HTMLTextAreaElement,
        }),
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => enter(event, row, i, part),
    })
    const setValue = (event: { currentTarget: { value: string } }) =>
      edit(row, { value: event.currentTarget.value })
    const valueProps = {
      ...control('value'),
      'aria-label': words.valueOf(title),
      onChange: setValue,
      onBlur: () => setAt(null),
    }

    return (
      <li key={row.id} data-row={row.id} className="dz-key-value-row">
        <input
          {...control('name')}
          type="text"
          aria-label={words.nameIn(place)}
          onChange={(event) => edit(row, { name: event.currentTarget.value })}
          onPaste={(event) => pasteList(event, row)}
          onBlur={() => {
            setAt(null)
            if (problem?.kind === 'same' && here?.quiet) setNews({ text: problem.message })
            // A space at the end cannot be seen, and would make it another name.
            if (row.name !== row.name.trim()) edit(row, { name: row.name.trim() })
          }}
        />
        {!hides && (several || (here?.part === 'value' && here.lines)) ? (
          <textarea
            {...valueProps}
            rows={Math.min(6, row.value.split('\n', 6).length)}
            data-lines=""
          />
        ) : (
          <input
            {...valueProps}
            type={hides ? 'password' : 'text'}
            onPaste={(event) => pasteLines(event, row)}
          />
        )}
        {canHide && !isLast ? (
          <button
            type="button"
            className="dz-key-value-button dz-key-value-show"
            aria-label={words.show(title)}
            aria-pressed={!hides}
            disabled={disabled}
            onClick={() => setShown(hides ? { id: row.id, value: row.value } : null)}
          >
            <Icon name={hides ? 'eye' : 'eye-off'} />
          </button>
        ) : null}
        {locked || isLast ? null : (
          <button
            type="button"
            data-part="remove"
            className="dz-key-value-button dz-key-value-remove"
            aria-label={words.remove(title)}
            onClick={() => remove(row, title)}
          >
            <Icon name="close" />
          </button>
        )}
        <Wire
          className="dz-key-value-wire"
          signal={wrong || message ? 'strained' : here ? 'lit' : 'idle'}
          value={(wrong || message) && here ? 1 : undefined}
          options={WIRE}
        />
        {hides && several ? (
          <div id={linesId} className="dz-key-value-note">
            {words.lines}
          </div>
        ) : null}
        {wrong ? (
          <div id={wrongId} className="dz-field-error dz-key-value-note">
            {wrong.message}
          </div>
        ) : null}
      </li>
    )
  }

  return (
    <Field.Root
      ref={ref}
      className={className ? `dz-field dz-key-value ${className}` : 'dz-field dz-key-value'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <span id={labelId} className="dz-field-label">
          {label}
        </span>
      </Head>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset has a border and a width of its own */}
      <div
        {...rest}
        role="group"
        aria-labelledby={labelId}
        aria-describedby={joined(required && requiredId, (description || message) && messagesId)}
      >
        <div ref={box} className="dz-key-value-box">
          {drawn.length > 0 ? (
            <ul
              ref={hideOnSubmit}
              className="dz-key-value-rows"
              data-secret={Boolean(secret) || undefined}
              data-locked={locked || undefined}
            >
              {drawn.map(rowOf)}
            </ul>
          ) : (
            <p className="dz-key-value-empty">{words.empty}</p>
          )}
          <HeldInput
            ref={input}
            name={name}
            form={form}
            disabled={disabled}
            required={required}
            value={text}
            onFocus={() => {
              const row = drawn[wrongAt] ?? drawn.at(-1)
              const part = problems[wrongAt]?.kind === 'check' ? 'value' : 'name'
              if (row) partOf(row.id, part)?.focus()
            }}
          />
        </div>
      </div>
      <div role="status" className={news.seen ? 'dz-key-value-news' : 'dz-hidden'}>
        {news.text}
      </div>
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
