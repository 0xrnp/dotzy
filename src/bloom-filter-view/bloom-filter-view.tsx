import { type CSSProperties, useEffect, useState } from 'react'
import { Button } from '../button'
import { Field } from '../field'
import { inDevelopment } from '../look/dev'
import { useLocale } from '../look/locale'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import type { LinkLook } from '../picture/marks'
import { type PictureProps, Shell, TextList } from '../picture/picture'
import { useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { onAfter, placesOf, readSize } from './filter'
import { arrangeFilter, hashKey, inKey, outKey, ROW, spotKey, WORD } from './layout'
import './bloom-filter-view.css'

/**
 * One step, as plain JSON. For example
 * `{ "caption": "One 0 is enough.", "added": ["cat", "dog"], "ask": "owl" }`.
 */
export interface BloomFilterFrame extends Frame {
  /** All words that are in by now. */
  added: readonly string[]
  /** The word that goes in in this step. */
  add?: string | undefined
  /** The word that is asked for in this step. */
  ask?: string | undefined
}

export interface BloomFilterLabels {
  /** Names the field of the reader. */
  word: string
  ask: string
  add: string
  /** Empties the filter. */
  clear: string
  hash: (nth: number) => string
  /** Before any word was added or asked for. */
  start: string
  /** How many places a new word turned on. */
  put: (word: string, fresh: number) => string
  /** One of its places is 0. */
  no: (word: string, place: number) => string
  /** All its places are 1, and it was added. */
  yes: (word: string) => string
  /** All its places are 1, but it was never added. */
  wrong: (word: string) => string
  /** Before the words that were added. The filter itself does not keep them. */
  added: string
  nothing: string
  /** How full the row is. */
  full: (on: string, bits: string) => string
  /** For assistive technology, instead of a wire. */
  leads: (hash: string, place: number, on: boolean) => string
}

export interface BloomFilterViewProps
  extends Omit<PictureProps<BloomFilterFrame, never>, 'markLabels'> {
  /** Places in the row, from 2 to 128. More of them make fewer mistakes. */
  bits?: number | undefined
  /** Hash functions, from 1 to 8. Each gives a word one place. */
  hashes?: number | undefined
  /** The words that were added, when the page keeps them. Use it with `onAddedChange`. */
  added?: readonly string[] | undefined
  defaultAdded?: readonly string[] | undefined
  /** Called with all words when the reader adds one or empties the filter. */
  onAddedChange?: ((added: string[]) => void) | undefined
  /** Called when the reader asks for a word. `perhaps` is what the filter says. */
  onAsk?: ((word: string, perhaps: boolean) => void) | undefined
  /** A story to play. Without it the reader adds words and asks for them. */
  frames?: readonly BloomFilterFrame[] | undefined
  labels?: Partial<BloomFilterLabels> | undefined
}

const ENGLISH: BloomFilterLabels = {
  word: 'word',
  ask: 'Is it in?',
  add: 'Add it',
  clear: 'Empty',
  hash: (nth) => `hash ${nth}`,
  start: 'Add a word, or ask for one.',
  put: (word, fresh) =>
    fresh === 0
      ? `"${word}" is in. All its places were 1 already, so nothing changed.`
      : `"${word}" is in. It turned ${fresh} ${fresh === 1 ? 'place' : 'places'} from 0 to 1.`,
  no: (word, place) => `Certainly not. Place ${place} is 0, and "${word}" would have turned it on.`,
  yes: (word) => `Perhaps. All its places are 1, and "${word}" was added.`,
  wrong: (word) =>
    `Perhaps. All its places are 1, but "${word}" was never added: other words turned them on. This is a false positive.`,
  added: 'Added:',
  nothing: 'nothing yet',
  full: (on, bits) => `${on} of ${bits} places are 1`,
  leads: (hash, place, on) => `${hash} leads to place ${place}, which is ${on ? 1 : 0}`,
}
const NONE: readonly string[] = []
const LONGEST = 40

interface Act {
  word: string
  kind: 'add' | 'ask'
  /** Places that this turned on. */
  fresh: readonly number[]
}

/** A Bloom filter: a row of bits that says "certainly not" or "perhaps" about a word. */
export function BloomFilterView({
  bits: askedBits = 16,
  hashes: askedHashes = 3,
  added,
  defaultAdded = NONE,
  onAddedChange,
  onAsk,
  frames,
  step,
  labels,
  describe,
  className,
  style,
  ...rest
}: BloomFilterViewProps) {
  const { frame, step: at, played } = useFrame(frames ?? [], step)
  const say = { ...ENGLISH, ...labels }
  const number = new Intl.NumberFormat(useLocale())
  const { size, problems } = readSize({ bits: askedBits, hashes: askedHashes })
  const told = JSON.stringify(inDevelopment() ? problems : [])
  useEffect(() => {
    for (const problem of JSON.parse(told) as string[]) console.warn(`BloomFilterView: ${problem}.`)
  }, [told])
  useProblems('BloomFilterView', frames ?? [], ({ add, ask }) =>
    add !== undefined && ask !== undefined
      ? ['it has both `add` and `ask`, so `ask` is left out']
      : [],
  )

  const [own, setOwn] = useState(defaultAdded)
  const [typed, setTyped] = useState('')
  const [last, setLast] = useState<{ act: Act; turn: number }>()
  const inside = added ?? own

  const freshOf = (word: string, before: readonly string[]) => {
    const on = onAfter(before, size)
    return [...new Set(placesOf(word, size))].filter((place) => !on.has(place))
  }
  const read = ({ added = NONE, add, ask }: BloomFilterFrame): Act | undefined => {
    if (add !== undefined) {
      const before = added.filter((word) => word !== add)
      return { word: add, kind: 'add', fresh: freshOf(add, before) }
    }
    return ask === undefined ? undefined : { word: ask, kind: 'ask', fresh: [] }
  }
  const act = frame ? read(frame) : last?.act
  const turn = frame ? at : last?.turn
  const words = frame
    ? [...new Set([...(frame.added ?? NONE), ...(frame.add === undefined ? [] : [frame.add])])]
    : inside
  const on = onAfter(words, size)
  const places = act ? placesOf(act.word, size) : []
  const empty = act?.kind === 'ask' ? places.find((place) => !on.has(place)) : undefined
  const isWrong = act?.kind === 'ask' && empty === undefined && !words.includes(act.word)
  const verdictOf = ({ word, kind, fresh }: Act) => {
    if (kind === 'add') return say.put(word, fresh.length)
    if (empty !== undefined) return say.no(word, empty)
    return isWrong ? say.wrong(word) : say.yes(word)
  }
  const verdict = act ? verdictOf(act) : say.start

  const word = typed.trim()
  const remember = (act: Act) => setLast({ act, turn: (last?.turn ?? 0) + 1 })
  const change = (next: string[]) => {
    setOwn(next)
    onAddedChange?.(next)
  }
  const ask = () => {
    if (!word) return
    remember({ word, kind: 'ask', fresh: [] })
    onAsk?.(
      word,
      placesOf(word, size).every((place) => on.has(place)),
    )
  }
  const add = () => {
    if (!word) return
    remember({ word, kind: 'add', fresh: freshOf(word, inside) })
    if (!inside.includes(word)) change([...inside, word])
  }

  const lit: LinkLook = { signal: 'lit', strands: 3, turn }
  const links: DiagramLink[] = places.flatMap((place, i) => [
    { key: inKey(i), from: WORD, to: hashKey(i), look: lit },
    {
      key: outKey(i),
      from: hashKey(i),
      to: ROW,
      // A 0 is no failure. It is what makes the answer certain.
      look: on.has(place) ? lit : { signal: 'open', strands: 3 },
      arrow: true,
    },
  ])
  const nodes: DiagramNode[] = [
    {
      id: WORD,
      content: (
        <span className="dz-bloom-word" data-nothing={!act || undefined}>
          {act?.word}
        </span>
      ),
    },
    ...Array.from({ length: size.hashes }, (_, i) => ({
      id: hashKey(i),
      content: <span className="dz-bloom-hash">{say.hash(i + 1)}</span>,
    })),
    {
      id: ROW,
      content: (
        <span className="dz-bloom-row">
          {Array.from({ length: size.bits }, (_, place) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a place never moves
            <span key={place} className="dz-bloom-place">
              <span
                className="dz-bloom-bit"
                data-on={on.has(place) || undefined}
                data-hit={places.includes(place) || undefined}
              >
                {on.has(place) ? 1 : 0}
              </span>
              <small>{place}</small>
            </span>
          ))}
        </span>
      ),
    },
  ]

  return (
    <Shell
      {...rest}
      className={className ? `dz-bloom ${className}` : 'dz-bloom'}
      style={{ ...style, '--dz-bloom-bits': size.bits } as CSSProperties}
      caption={played ? undefined : frame?.caption}
      legend={[]}
    >
      {frames ? null : (
        <form
          className="dz-bloom-form"
          onSubmit={(event) => {
            event.preventDefault()
            ask()
          }}
        >
          <Field
            label={say.word}
            value={typed}
            maxLength={LONGEST}
            autoComplete="off"
            onValueChange={setTyped}
          />
          <div className="dz-bloom-buttons">
            <Button type="submit" disabled={!word} focusableWhenDisabled>
              {say.ask}
            </Button>
            <Button variant="quiet" disabled={!word} focusableWhenDisabled onClick={add}>
              {say.add}
            </Button>
            <Button
              variant="quiet"
              disabled={inside.length === 0}
              focusableWhenDisabled
              onClick={() => {
                setLast(undefined)
                change([])
              }}
            >
              {say.clear}
            </Button>
          </div>
        </form>
      )}
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes, room) => arrangeFilter(places, size, sizes, room)}
        focus={places.flatMap((place, i) =>
          // The 0 that decides, or else all of them.
          empty === undefined || place === empty ? [spotKey(i)] : [],
        )}
      />
      <p
        className="dz-bloom-verdict"
        role={frames ? undefined : 'status'}
        data-wrong={isWrong || undefined}
      >
        {verdict}
      </p>
      <p className="dz-bloom-added">
        {say.added} {words.length > 0 ? words.join(', ') : say.nothing}
        {'. '}
        {say.full(number.format(on.size), number.format(size.bits))}.
      </p>
      <TextList
        lines={
          frame && describe
            ? [describe(frame)]
            : places.map((place, i) => say.leads(say.hash(i + 1), place, on.has(place)))
        }
      />
    </Shell>
  )
}
