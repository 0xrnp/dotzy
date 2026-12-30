import { type ComponentPropsWithoutRef, useMemo, useRef } from 'react'
import { useLive } from '../look/use-live'
import { Diagram, type DiagramNode } from '../picture/diagram'
import { Shell } from '../picture/picture'
import { partsOf, type Shown, titleKey, toCell } from './cells'
import { arrangeRegex } from './layout'
import { parseRegex, type RegexPart, type RegexWay } from './parse'
import { ENGLISH, quote, type RegexLabels, sayGroup, sayPart, sayRepeat, shorten } from './words'
import './regex-view.css'

export interface RegexViewProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the drawing for assistive technology. */
  label: string
  /** What to explain: a `RegExp`, or the text between its two slashes. */
  pattern: string | RegExp
  /** Its flags, such as `gi`. Those of the `RegExp`, when left out. */
  flags?: string | undefined
  /** Its words, for another language. */
  labels?: Partial<RegexLabels> | undefined
}

/** Longer patterns are not drawn. */
const LONGEST = 2000

/** What this browser says against a pattern, or nothing. */
function refusalOf(pattern: string, flags: string): string | undefined {
  try {
    new RegExp(pattern, flags)
    return undefined
  } catch (error) {
    // It begins with the whole pattern, which stands there already.
    return error instanceof Error ? (error.message.split(': ').at(-1) ?? '') : ''
  }
}

/** A regular expression as a railroad: follow the track from left to right. */
export function RegexView({ label, pattern, flags, labels, className, ...rest }: RegexViewProps) {
  const isText = typeof pattern === 'string'
  // An empty `RegExp` writes itself as a group.
  const source = isText ? pattern : pattern.source === '(?:)' ? '' : pattern.source
  const marks = flags ?? (isText ? '' : pattern.flags)
  const words = { ...ENGLISH, ...labels }
  const live = useLive()
  const isLong = source.length > LONGEST

  const { ways, problem } = useMemo(
    () => (isLong ? { ways: [] } : parseRegex(source, marks)),
    [source, marks, isLong],
  )
  // Only once the page is live, because a server can know other patterns than this browser.
  const refusal = useMemo(
    () => (live && !isLong && !problem ? refusalOf(source, marks) : undefined),
    [live, source, marks, isLong, problem],
  )
  const isDrawn = !isLong && !problem && refusal === undefined
  const cell = isDrawn ? toCell(ways, words, marks) : undefined
  const { shown, links } = cell ? partsOf(cell) : { shown: [], links: [] }

  const frames = useRef(new Map<string, HTMLElement>())
  const nodesOf = (one: Shown): DiagramNode[] => {
    const { id } = one
    if (one.kind === 'dot')
      return [{ id, content: <span className="dz-regex-dot" data-end={one.isEnd || undefined} /> }]
    if (one.kind === 'box')
      return [
        {
          id,
          content: (
            <span className="dz-regex-box" data-look={one.look}>
              {one.head === undefined ? null : <small>{one.head}</small>}
              <span>{one.text}</span>
            </span>
          ),
        },
      ]
    const keep = (element: HTMLElement | null) => {
      if (element) frames.current.set(id, element)
      return () => {
        frames.current.delete(id)
      }
    }
    return [
      { id, content: <span ref={keep} className="dz-regex-frame" /> },
      { id: titleKey(id), content: <span className="dz-regex-title">{one.title}</span> },
    ]
  }

  const told = [...marks].flatMap((flag) => words.flags[flag] ?? [])
  let wrong = ''
  if (isLong) wrong = words.tooLong(LONGEST)
  else if (problem) {
    const isPlaced = problem.kind !== 'flag is not known'
    wrong = `${words.problems[problem.kind]}${isPlaced ? `, ${words.place(problem.at + 1)}` : ''}.`
  } else if (refusal !== undefined)
    wrong = `${words.problems.refused}${refusal ? `: ${refusal}` : ''}.`

  return (
    <Shell
      {...rest}
      label={label}
      className={className ? `dz-regex ${className}` : 'dz-regex'}
      caption={undefined}
      legend={[]}
    >
      <div className="dz-regex-head">
        <code className="dz-regex-code">
          <span>/</span>
          {problem && problem.kind !== 'flag is not known' ? (
            <>
              {source.slice(0, problem.at)}
              <mark>{source.slice(problem.at)}</mark>
            </>
          ) : (
            shorten(source, LONGEST)
          )}
          <span>/{marks}</span>
        </code>
        <p role="status" className="dz-regex-problem">
          {wrong}
        </p>
        {isDrawn && told.length > 0 ? <p className="dz-regex-flags">{told.join(', ')}</p> : null}
      </div>
      {cell ? (
        <>
          <Diagram
            label={label}
            nodes={shown.flatMap(nodesOf)}
            links={links.map((link) =>
              link.label === undefined
                ? link
                : { ...link, label: <span className="dz-regex-times">{link.label}</span> },
            )}
            place={(sizes, room) => {
              const plan = arrangeRegex(cell, sizes, room)
              for (const [id, { width, height }] of plan.frames) {
                const frame = frames.current.get(id)
                if (!frame) continue
                frame.style.width = `${width}px`
                frame.style.height = `${height}px`
              }
              return plan
            }}
          />
          <div className="dz-hidden">
            <Ways ways={ways} words={words} flags={marks} />
          </div>
        </>
      ) : null}
    </Shell>
  )
}

interface WaysProps {
  ways: readonly RegexWay[]
  words: RegexLabels
  flags: string
}

/** The same in words, in the order in which one reads the pattern. */
function Ways({ ways, words, flags }: WaysProps) {
  const [only] = ways
  if (ways.length === 1 && only) return <Way way={only} words={words} flags={flags} />
  const named = ways.map((way, i) => ({
    way,
    name: words.way(i + 1, ways.length),
    key: `way ${i}`,
  }))
  return (
    <ul>
      {named.map(({ way, name, key }) => (
        <li key={key}>
          {name}
          <Way way={way} words={words} flags={flags} />
        </li>
      ))}
    </ul>
  )
}

function Way({ way, words, flags }: Omit<WaysProps, 'ways'> & { way: RegexWay }) {
  const items = way.map((part, i) => ({ ...tell(part, words, flags), key: `part ${i}` }))
  return (
    <ol>
      {items.length === 0 ? <li>{words.nothing}</li> : null}
      {items.map(({ key, text, inside }) => (
        <li key={key}>
          {text}
          {inside ? <Ways ways={inside} words={words} flags={flags} /> : null}
        </li>
      ))}
    </ol>
  )
}

/** A part in one line, and what is inside of it. */
function tell(
  part: RegexPart,
  words: RegexLabels,
  flags: string,
): { text: string; inside?: readonly RegexWay[] } {
  if (part.kind === 'repeat') {
    const { text, ...more } = tell(part.part, words, flags)
    return { text: `${text}, ${sayRepeat(part, words)}`, ...more }
  }
  if (part.kind === 'group')
    return { text: sayGroup(part, words) ?? words.together, inside: part.ways }
  const { head, text, look } = sayPart(part, words, flags)
  return {
    text: [head, look === 'text' ? quote(text) : text.replaceAll('\n', ', ')]
      .filter(Boolean)
      .join(' '),
  }
}
