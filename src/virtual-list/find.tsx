import { type KeyboardEvent, type ReactNode, useDeferredValue, useMemo, useRef } from 'react'
import { Field } from '../field'
import { Icon } from '../look/icon'
import './find.css'

export interface FindLabels {
  find: string
  /** `at` counts from 1, and is 0 while none is chosen. */
  found: (at: number, count: number) => string
  notFound: string
  previous: string
  next: string
}

export const findLabels = (locale: string | undefined): FindLabels => {
  const number = (n: number) => n.toLocaleString(locale)
  return {
    find: 'Find',
    found: (at, count) => (at > 0 ? `${number(at)} of ${number(count)}` : `${number(count)} found`),
    notFound: 'Not found',
    previous: 'Previous',
    next: 'Next',
  }
}

/** The places in a list that have a text in them, in order. Typing goes before finding. */
export function useFound<Item>(
  items: readonly Item[],
  textOf: ((item: Item) => string) | undefined,
  query: string,
) {
  const wanted = useDeferredValue(query.trim().toLowerCase())
  const latest = useRef(textOf)
  latest.current = textOf
  // Reading a text out of 100,000 things takes a moment, so it is kept for each of them.
  const texts = useRef(new WeakMap<object, string>())
  const found = useMemo(() => {
    if (!wanted) return []
    const read = (item: Item) => (latest.current?.(item) ?? '').toLowerCase()
    const known = (item: Item) => {
      if (typeof item !== 'object' || item === null) return read(item)
      const text = texts.current.get(item) ?? read(item)
      texts.current.set(item, text)
      return text
    }
    return items.flatMap((item, i) => (known(item).includes(wanted) ? [i] : []))
  }, [items, wanted])
  return { found, wanted }
}

/**
 * The next of the found places, or the previous one, and around to the other end. Goes on from the
 * chosen place, or else from the first one that is in view.
 */
export function nextFound(
  found: readonly number[],
  chosen: number | null,
  first: number,
  step: 1 | -1,
): number | undefined {
  if (step > 0) {
    const from = chosen ?? first - 1
    return found.find((index) => index > from) ?? found[0]
  }
  const from = chosen ?? first
  return found.findLast((index) => index < from) ?? found.at(-1)
}

export interface FindBarProps {
  query: string
  onQueryChange: (query: string) => void
  /** Place of the chosen one among those found, or -1. */
  at: number
  count: number
  onMove: (step: 1 | -1) => void
  labels: FindLabels
  children?: ReactNode
}

/** A field, how many were found, and the way from one to the next. */
export function FindBar({
  query,
  onQueryChange,
  at,
  count,
  onMove,
  labels,
  children,
}: FindBarProps) {
  const keys = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    onMove(event.shiftKey ? -1 : 1)
  }
  const asked = query.trim() !== ''
  return (
    <div className="dz-find">
      <Field
        type="search"
        label={labels.find}
        value={query}
        onValueChange={onQueryChange}
        onKeyDown={keys}
        autoComplete="off"
        spellCheck={false}
      />
      <span role="status" className="dz-find-count">
        {asked ? (count === 0 ? labels.notFound : labels.found(at + 1, count)) : null}
      </span>
      <span className="dz-find-moves">
        {(
          [
            { label: labels.previous, sign: 'up', step: -1 },
            { label: labels.next, sign: 'down', step: 1 },
          ] as const
        ).map(({ label, sign, step }) => (
          // Not `disabled`, which would drop the focus of someone who presses it.
          <button
            key={sign}
            type="button"
            aria-label={label}
            aria-disabled={count === 0 || undefined}
            onClick={() => {
              if (count > 0) onMove(step)
            }}
          >
            <Icon name={sign} />
          </button>
        ))}
      </span>
      {children}
    </div>
  )
}
