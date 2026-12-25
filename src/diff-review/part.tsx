import { type CSSProperties, memo, useMemo } from 'react'
import { Button } from '../button'
import type { Tone } from '../engine/wire'
import { highlightCode } from '../highlight'
import { Status } from '../status'
import type { DiffPart } from './diff'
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
      if (part) lines.at(-1)?.push({ text: part, kind: token.kind, at })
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

const Lines = memo(function Lines({
  part,
  language,
}: {
  part: DiffPart
  language: string | undefined
}) {
  const blocks = useMemo(() => {
    const pieces = piecesOf(part.lines.map(({ text }) => text).join('\n'), language)
    const all = part.lines.map((line, i) => ({ ...line, key: i, pieces: pieces[i] ?? [] }))
    return Array.from({ length: Math.ceil(all.length / BLOCK) }, (_, i) =>
      all.slice(i * BLOCK, (i + 1) * BLOCK),
    )
  }, [part, language])
  return (
    <code
      className="dw-syntax dw-review-lines"
      style={{ '--dw-snippet-digits': String(part.to).length } as CSSProperties}
    >
      {blocks.map((lines) => (
        <span
          key={lines[0]?.key}
          className="dw-review-block"
          style={{ containIntrinsicBlockSize: `auto ${lines.length * LINE}px` }}
        >
          {lines.map(({ key, change, number, pieces }) => {
            const Line = change ? ELEMENTS[change] : 'span'
            return (
              <Line
                key={key}
                className="dw-snippet-line"
                // CSS draws both from here, so that they are never part of a selection.
                data-number={number ?? ''}
                data-sign={change ? SIGNS[change] : ' '}
              >
                {pieces.map(({ text, kind, at }) => (
                  <span key={at} data-kind={kind}>
                    {text}
                  </span>
                ))}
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
  decide: (id: string, decision: 'accepted' | 'refused' | null) => void
}

export const PartView = memo(function PartView({
  part,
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
}: PartViewProps) {
  const { decision, saving, failed } = state
  const size = words.size(part.added, part.removed)
  const lines = part.lines.length > 0 ? words.lines(part.from, part.to) : words.noLines
  const tabIndex = current ? 0 : -1
  const said = failed ? words.failed : saving ? words.saving : decision ? words[decision] : null
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for fields, and has none here
    <div
      role="group"
      className="dw-review-part"
      data-part={part.id}
      data-decision={decision ?? undefined}
      tabIndex={tabIndex}
      aria-label={[words.part(path, place, count), lines, size, said ?? words.open]
        .filter(Boolean)
        .join(', ')}
    >
      <div className="dw-review-bar">
        <span className="dw-review-where">
          {lines}
          {part.near ? <span className="dw-review-near"> {part.near}</span> : null}
        </span>
        <span className="dw-review-acts">
          {said ? (
            <Status
              className="dw-review-said"
              signal={
                failed ? 'failed' : saving ? 'busy' : decision === 'accepted' ? 'done' : 'open'
              }
              color={color}
            >
              {said}
            </Status>
          ) : null}
          {disabled || saving ? null : decision ? (
            <Button
              variant="quiet"
              size="small"
              tabIndex={tabIndex}
              onClick={() => decide(part.id, null)}
            >
              {words.undo}
            </Button>
          ) : (
            <>
              <Button
                variant="quiet"
                size="small"
                tabIndex={tabIndex}
                onClick={() => decide(part.id, 'accepted')}
              >
                {words.accept}
              </Button>
              <Button
                variant="quiet"
                size="small"
                tabIndex={tabIndex}
                onClick={() => decide(part.id, 'refused')}
              >
                {words.refuse}
              </Button>
            </>
          )}
        </span>
      </div>
      {part.lines.length > 0 ? <Lines part={part} language={language} /> : null}
    </div>
  )
})
