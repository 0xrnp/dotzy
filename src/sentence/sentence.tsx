import { type ComponentPropsWithoutRef, useState } from 'react'
import './sentence.css'

export interface SentenceProps extends Omit<ComponentPropsWithoutRef<'p'>, 'children'> {
  children: string
  /** The element. A heading makes a large sentence. */
  as?: 'p' | 'span' | 'div' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | undefined
}

interface Word {
  id: number
  text: string
  /** Position among the words that arrived with the last change, or null. */
  arrival: number | null
}

interface Written {
  source: string
  words: Word[]
  next: number
}

const STAGGER = 22
const split = (text: string) => text.split(/\s+/).filter(Boolean)

function first(source: string): Written {
  const words = split(source).map((text, id) => ({ id, text, arrival: null }))
  return { source, words, next: words.length }
}

/** Keeps the longest run of words common to both, so only the rest arrive. */
function rewrite(before: Written, source: string): Written {
  const old = before.words
  const now = split(source)
  const common: number[][] = Array.from({ length: old.length + 1 }, () =>
    new Array<number>(now.length + 1).fill(0),
  )
  const at = (i: number, j: number) => common[i]?.[j] ?? 0
  for (let i = old.length - 1; i >= 0; i--) {
    for (let j = now.length - 1; j >= 0; j--) {
      const row = common[i]
      if (row) {
        row[j] =
          old[i]?.text === now[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1))
      }
    }
  }
  let i = 0
  let next = before.next
  let arrival = 0
  const words = now.map((text, j): Word => {
    while (i < old.length && old[i]?.text !== text && at(i + 1, j) >= at(i, j + 1)) i++
    const kept = old[i]
    if (kept?.text === text) {
      i++
      return { id: kept.id, text, arrival: null }
    }
    return { id: next++, text, arrival: arrival++ }
  })
  return { source, words, next }
}

export function Sentence({ children, as: Element = 'p', className, ...rest }: SentenceProps) {
  const [written, setWritten] = useState(() => first(children))
  if (written.source !== children) setWritten(rewrite(written, children))

  return (
    <Element {...rest} className={className ? `dw-sentence ${className}` : 'dw-sentence'}>
      <span aria-hidden="true">
        {written.words.map((word, i) => (
          <span key={word.id}>
            {i > 0 ? ' ' : null}
            <span
              className={word.arrival === null ? undefined : 'dw-sentence-new'}
              style={
                word.arrival === null
                  ? undefined
                  : { animationDelay: `${word.arrival * STAGGER}ms` }
              }
            >
              {word.text}
            </span>
          </span>
        ))}
      </span>
      {/* One whole sentence for screen readers, instead of a word at a time. */}
      <span className="dw-hidden dw-sentence-said" aria-live="polite" aria-atomic="true">
        {children}
      </span>
    </Element>
  )
}
