import {
  type CSSProperties,
  type MouseEvent,
  memo,
  type PointerEvent,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { Button } from '../button'
import type { Tone } from '../engine/wire'
import { highlightCode } from '../highlight'
import { Status } from '../status'
import { exact } from '../thinking/visible'
import type { DiffNote, DiffPart } from './diff'
import type { DiffReviewLabels, PartState } from './diff-review'

interface Piece {
  text: string
  kind: string
  at: number
}

/** Cuts tokens at line ends. A token may run over many lines, such as a comment. */
function piecesOf(text: string, language: string | undefined): Piece[][] {
  const lines: Piece[][] = [[]]
  let at = 0
  for (const token of language ? highlightCode(text, language) : [{ text, kind: 'plain' }]) {
    token.text.split('\n').forEach((part, i) => {
      if (i > 0) lines.push([])
      if (part) lines.at(-1)?.push({ text: exact(part), kind: token.kind, at })
      at += part.length + 1
    })
    at -= 1
  }
  return lines
}

// Elements that already mean this to assistive technology.
const ELEMENTS = { added: 'ins', removed: 'del' } as const
const SIGNS = { added: '+', removed: '−' } as const
/** Lines that the browser can leave out together while they are out of sight. */
const BLOCK = 80
/** Pixels of one line, for the scrollbar. The browser corrects it once it has drawn them. */
const LINE = 24

/** How the lines end: all as on Windows, or some of them. */
function endsOf({ lines }: DiffPart): 'cr' | 'mixed' | undefined {
  // The last one of a file can do without.
  const ended = lines.filter(({ last, cr }) => cr || !last)
  const returns = ended.filter(({ cr }) => cr).length
  return returns === 0 ? undefined : returns === ended.length ? 'cr' : 'mixed'
}

function wordsOf(note: DiffNote, words: DiffReviewLabels): string {
  switch (note.kind) {
    case 'new':
      return words.newFile(note.mode)
    case 'deleted':
      return words.deletedFile
    case 'binary':
      return words.binaryFile
    case 'mode':
      return words.mode(exact(note.from), exact(note.to))
    case 'moved':
      return words.moved(exact(note.from))
    case 'copied':
      return words.copied(exact(note.from))
    case 'other':
      return exact(note.text)
  }
}

/** Which lines these are, and all that a look at them does not tell. */
function aboutOf(part: DiffPart, words: DiffReviewLabels): string[] {
  const { lines, notes, from, to } = part
  const unsigned = lines.filter((line) => line.unsigned).length
  const ends = endsOf(part)
  const isGone = notes.some(({ kind }) => kind === 'deleted')
  const place =
    lines.length === 0
      ? notes.length === 0 && words.noLines
      : from === 0
        ? !isGone && words.emptied
        : words.lines(from, to)
  return [
    place,
    ...notes.map((note) => wordsOf(note, words)),
    unsigned > 0 && words.unsigned(unsigned),
    ends === 'cr' ? words.windowsEnds : ends === 'mixed' && words.mixedEnds,
  ].filter((word) => typeof word === 'string')
}

/** A part that did not change for so long is not being written any more. In milliseconds. */
const STILL = 2000

/** Whether the part became another one before the eyes of the reader, who may have read the old one. */
function useChanged(part: DiffPart, isDecided: boolean): boolean {
  const [seen, setSeen] = useState(() => ({ part, at: performance.now(), isChanged: false }))
  if (seen.part !== part) {
    const [before, now] = [textOf(seen.part), textOf(part)]
    if (before !== now) {
      const at = performance.now()
      const isWriting = now.startsWith(before) && at - seen.at < STILL
      setSeen({ part, at, isChanged: seen.isChanged || !isWriting })
    } else setSeen({ ...seen, part })
  } else if (seen.isChanged && isDecided) setSeen({ ...seen, isChanged: false })
  return seen.isChanged && !isDecided
}

const textOf = ({ notes, lines }: DiffPart) =>
  JSON.stringify(notes) +
  lines.map(({ change, text, cr }) => `\n${change ?? ''} ${text}${cr ? '\r' : ''}`).join('')

const Lines = memo(function Lines({
  part,
  language,
  words,
}: {
  part: DiffPart
  language: string | undefined
  words: DiffReviewLabels
}) {
  const isMixed = endsOf(part) === 'mixed'
  const blocks = useMemo(() => {
    const pieces = piecesOf(part.lines.map(({ text }) => text).join('\n'), language)
    const all = part.lines.map((line, i) => ({ ...line, key: i, pieces: pieces[i] ?? [] }))
    return Array.from({ length: Math.ceil(all.length / BLOCK) }, (_, i) =>
      all.slice(i * BLOCK, (i + 1) * BLOCK),
    )
  }, [part, language])
  return (
    <code
      className="dz-syntax dz-review-lines"
      style={{ '--dz-snippet-digits': String(part.to).length } as CSSProperties}
    >
      {blocks.map((lines) => (
        <span
          key={lines[0]?.key}
          className="dz-review-block"
          style={{ containIntrinsicBlockSize: `auto ${lines.length * LINE}px` }}
        >
          {lines.map(({ key, change, number, pieces, cr, last, unsigned }) => {
            const Line = change ? ELEMENTS[change] : 'span'
            return (
              <Line
                key={key}
                className="dz-snippet-line"
                // CSS draws both from here, so that they are never part of a selection.
                data-number={number ?? ''}
                data-sign={change ? SIGNS[change] : unsigned ? '?' : ' '}
              >
                {pieces.map(({ text, kind, at }) => (
                  <span key={at} data-kind={kind}>
                    {text}
                  </span>
                ))}
                {cr && isMixed ? <span data-kind="comment">{exact('\r')}</span> : null}
                {last ? <span data-kind="comment"> {words.noLineBreak}</span> : null}
                {'\n'}
              </Line>
            )
          })}
        </span>
      ))}
    </code>
  )
})

export interface PartViewProps {
  part: DiffPart
  /** Its place in the review, which stays while its text grows. */
  at: string
  path: string
  place: number
  count: number
  language: string | undefined
  state: PartState
  /** The keyboard is here. */
  current: boolean
  disabled: boolean
  color: Tone | undefined
  words: DiffReviewLabels
  decide: (
    at: string,
    id: string,
    decision: 'accepted' | 'refused' | null,
    event: MouseEvent,
  ) => void
  /** The pointer came to the buttons. */
  enter: (at: string, event: PointerEvent) => void
  /** Says something to screen readers. */
  tell: (news: string) => void
}

export const PartView = memo(function PartView({
  part,
  at,
  path,
  place,
  count,
  language,
  state,
  current,
  disabled,
  color,
  words,
  decide,
  enter,
  tell,
}: PartViewProps) {
  const { decision, saving, failed } = state
  const size = words.size(part.added, part.removed)
  const about = aboutOf(part, words).join(', ')
  const near = exact(part.near)
  const tabIndex = current ? 0 : -1
  const isChanged = useChanged(part, decision !== undefined || saving) && !disabled
  const name = words.part(path, place, count)
  const news = isChanged ? `${name}: ${words.changed}` : null
  useEffect(() => {
    if (news) tell(news)
  }, [news, tell])
  const said = failed ? words.failed : saving ? words.saving : decision ? words[decision] : null
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for fields, and has none here
    <div
      role="group"
      className="dz-review-part"
      data-part={at}
      data-decision={decision ?? undefined}
      tabIndex={tabIndex}
      aria-label={[name, about, size, isChanged && words.changed, said ?? words.open]
        .filter(Boolean)
        .join(', ')}
    >
      <div className="dz-review-bar">
        <span className="dz-review-where">
          <bdi>{about}</bdi>
          {near ? (
            <span className="dz-review-near">
              {' '}
              <bdi dir="ltr">{near}</bdi>
            </span>
          ) : null}
        </span>
        <span className="dz-review-acts" onPointerEnter={(event) => enter(at, event)}>
          {said ? (
            <Status
              className="dz-review-said"
              signal={
                failed ? 'failed' : saving ? 'busy' : decision === 'accepted' ? 'done' : 'open'
              }
              color={color}
            >
              {said}
            </Status>
          ) : null}
          {isChanged ? <span className="dz-review-said">{words.changed}</span> : null}
          {disabled || saving ? null : decision ? (
            <Button
              variant="quiet"
              size="small"
              tabIndex={tabIndex}
              onClick={(event) => decide(at, part.id, null, event)}
            >
              {words.undo}
            </Button>
          ) : (
            <>
              <Button
                variant="quiet"
                size="small"
                tabIndex={tabIndex}
                onClick={(event) => decide(at, part.id, 'accepted', event)}
              >
                {words.accept}
              </Button>
              <Button
                variant="quiet"
                size="small"
                tabIndex={tabIndex}
                onClick={(event) => decide(at, part.id, 'refused', event)}
              >
                {words.refuse}
              </Button>
            </>
          )}
        </span>
      </div>
      {part.lines.length > 0 ? <Lines part={part} language={language} words={words} /> : null}
    </div>
  )
})
