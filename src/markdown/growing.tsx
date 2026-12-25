import { useDeferredValue, useMemo, useState } from 'react'
import type { MarkdownProps } from './markdown'
import { Reader } from './parse'
import { Sheet, styleOf, textIn, waysOf } from './sheet'
import { NoteNumbers } from './waiting'

const NONE = {}

function sameMembers(a: object, b: object) {
  const names = Object.keys(a)
  return (
    names.length === Object.keys(b).length &&
    names.every((name) => Object.is(Reflect.get(a, name), Reflect.get(b, name)))
  )
}

/** An object that a page writes anew at each render, as long as the same is in it. */
function useSame<Value extends object>(value: Value): Value {
  const [held, setHeld] = useState(value)
  if (held === value || sameMembers(held, value)) return held
  setHeld(value)
  return value
}

/** A text that grows, or has grown. It remembers what is finished. */
export function Growing({
  streaming,
  children,
  components = NONE,
  html,
  images,
  renderMath,
  headingLevel,
  idPrefix,
  labels = NONE,
  ...rest
}: MarkdownProps & { streaming: boolean }) {
  const [reader] = useState(() => new Reader())
  // A slow browser leaves out steps and does not fall behind.
  const text = useDeferredValue(textIn(children))
  const grows = useDeferredValue(streaming)
  const own = useSame(components)
  const words = useSame(labels)
  const look = useMemo(
    () => ({ components: own, html, images, renderMath, headingLevel, idPrefix, labels: words }),
    [own, html, images, renderMath, headingLevel, idPrefix, words],
  )
  const parsed = useMemo(
    () => reader.read(text, { ...waysOf(look), streaming: grows }),
    [reader, text, look, grows],
  )
  const style = useMemo(() => styleOf(look), [look])
  const numbers = useMemo(
    () => new Map(parsed.notes.map(({ label }, i) => [label, i + 1])),
    [parsed.notes],
  )
  return (
    <NoteNumbers value={numbers}>
      <Sheet {...rest} aria-busy={streaming || undefined} parsed={parsed} look={style} />
    </NoteNumbers>
  )
}
