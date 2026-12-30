import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import type { Point } from '../engine/geometry'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { useLocale } from '../look/locale'
import { Diagram, type DiagramLink } from '../picture/diagram'
import { type GraphMark, MARK_WORDS, type Mark, type Marks, readMarks } from '../picture/marks'
import { legendOf, type PictureProps, Scroller, Shell } from '../picture/picture'
import type { Plan } from '../picture/stage'
import { repeated, unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import {
  BIAS,
  type BitCount,
  type BitField,
  type BitKind,
  type BitOperation,
  binaryOf,
  bitAt,
  fieldOf,
  groupsOf,
  hexOf,
  misfit,
  numberOf,
  operate,
  partsOf,
  patternOf,
  type Shape,
  worthOf,
} from './bits'
import './bit-view.css'

/** A number whose bits the reader flips, or a frame sets. */
export interface BitInput {
  id: string
  /** What the reader sees. The id, when left out. */
  label?: string | undefined
}

/** A row that is worked out from the rows above it. */
export interface BitResult {
  id: string
  label?: string | undefined
  /** `>>` keeps the sign of a `signed` number. `+` is not for `float`. */
  op: BitOperation
  /** Ids of rows above: one for `NOT` and the shifts, two for the others. */
  from: readonly string[]
  /** How far a shift goes. 1, when left out. */
  by?: number | undefined
}

/** Numbers by the id of their input. One that is left out is 0. */
export type BitValues = Readonly<Record<string, number>>

/**
 * One step, as plain JSON. For example
 * `{ "caption": "The top bit is 1, so the number is below 0.", "values": { "a": -1 }, "marks": { "active": [7] } }`.
 */
export interface BitFrame extends Frame {
  /** The number of every input in this step, by id. */
  values: BitValues
  /** Places that carry a mark, in all rows. The one on the right is 0. */
  marks?: Marks<number> | undefined
}

export interface BitLabels {
  sign: string
  exponent: string
  fraction: string
  /** Before what the three fields of a float make together. */
  together: string
  /** Name of a bit. The place on the right is 0. */
  bit: (place: number) => string
  /** After the name of a bit: what it adds when it is 1. */
  worth: (worth: string) => string
  number: string
  decimal: string
  hex: string
  binary: string
  /** Before the small digits that an addition carries to the next place. */
  carry: string
  /** After a sum that needs more bits than there are. */
  overflow: string
  notANumber: string
}

export interface BitViewProps extends Omit<PictureProps<BitFrame, Mark>, 'results'> {
  /** Bits of every number. A `float` has 32. */
  bits?: BitCount | undefined
  /** What the bits mean: `unsigned`, `signed` with a top bit that counts less than nothing, or `float`. */
  kind?: BitKind | undefined
  /** The numbers, from top to bottom. One with the id `number`, when left out. */
  inputs?: readonly BitInput[] | undefined
  /** Rows that are worked out, such as a mask. Each can use the rows above it. */
  results?: readonly BitResult[] | undefined
  /** The numbers by the id of their input, when the page keeps them. Use it with `onValuesChange`. */
  values?: BitValues | undefined
  defaultValues?: BitValues | undefined
  /** Called with the number of every input when the reader flips a bit. */
  onValuesChange?: ((values: BitValues) => void) | undefined
  /** A story to play. Without it the reader flips the bits. */
  frames?: readonly BitFrame[] | undefined
  labels?: Partial<BitLabels> | undefined
}

const ENGLISH: BitLabels = {
  sign: 'sign',
  exponent: 'exponent',
  fraction: 'fraction',
  together: 'together',
  bit: (place) => `bit ${place}`,
  worth: (worth) => `worth ${worth}`,
  number: 'number',
  decimal: 'decimal',
  hex: 'hex',
  binary: 'binary',
  carry: 'carry',
  overflow: 'does not fit',
  notANumber: 'not a number',
}
const ONE: readonly BitInput[] = [{ id: 'number', label: '' }]
const NO_RESULTS: readonly BitResult[] = []
const NO_VALUES: BitValues = {}
const TONES: Record<BitField, Tone> = { sign: 'series3', exponent: 'series2', fraction: 'accent' }
const OPERANDS: Record<BitOperation, number> = {
  AND: 2,
  OR: 2,
  XOR: 2,
  '+': 2,
  NOT: 1,
  '<<': 1,
  '>>': 1,
}

const isShift = (op: BitOperation) => op === '<<' || op === '>>'
const cellKey = (row: number, place: number) => `${row} ${place}`
const wireKey = (row: number, place: number) => `wire ${row} ${place}`

interface Row {
  id: string
  label: string
  pattern: number
  /** Undefined for an input. */
  result?: BitResult
  by: number
  carried: number
  overflow: boolean
}

function rowsOf(
  inputs: readonly BitInput[],
  results: readonly BitResult[],
  patterns: ReadonlyMap<string, number>,
  shape: Shape,
): { rows: Row[]; problems: string[] } {
  const rows: Row[] = inputs.map(({ id, label = id }) => ({
    id,
    label,
    pattern: patterns.get(id) ?? 0,
    by: 0,
    carried: 0,
    overflow: false,
  }))
  const problems = repeated([...inputs, ...results].map(({ id }) => id))
  for (const result of results) {
    const { id, label = id, op, from, by: asked = 1 } = result
    const found = from.map((name) => rows.find((row) => row.id === name))
    const operands = found.flatMap((row) => (row ? [row.pattern] : []))
    if (found.length !== OPERANDS[op] || operands.length !== found.length) {
      problems.push(`\`${op}\` of "${id}" needs ${OPERANDS[op]} of the rows above it`)
      continue
    }
    if (op === '+' && shape.kind === 'float') {
      problems.push(`"${id}" adds the bits of a \`float\`, which is not the sum`)
      continue
    }
    const by = isShift(op) ? Math.min(shape.bits, Math.max(0, Math.round(asked) || 0)) : 0
    rows.push({ id, label, by, result, ...operate(op, operands, by, shape) })
  }
  return { rows, problems }
}

/** The bits of a number, to flip and to combine, with what each of them is worth. */
export function BitView({
  bits: asked = 8,
  kind = 'unsigned',
  inputs = ONE,
  results = NO_RESULTS,
  values,
  defaultValues = NO_VALUES,
  onValuesChange,
  frames,
  step,
  markLabels,
  labels,
  describe,
  className,
  ...rest
}: BitViewProps) {
  const { frame, played } = useFrame(frames ?? [], step)
  const words = { ...ENGLISH, ...labels }
  const locale = useLocale()
  const id = useId()
  const table = useRef<HTMLDivElement>(null)
  const shape: Shape = { bits: kind === 'float' ? 32 : asked, kind }
  const { bits } = shape

  // The bits, not the numbers: there are many patterns that are no number, and each can be flipped.
  const [own, setOwn] = useState(
    () => new Map(inputs.map(({ id }) => [id, patternOf(defaultValues[id] ?? 0, shape)])),
  )
  const patternFor = (id: string) => {
    const kept = own.get(id) ?? 0
    const given = frame ? (frame.values[id] ?? 0) : values && (values[id] ?? 0)
    // A pattern that is no number would come back from a number as another one.
    if (given === undefined && kind === 'float') return kept
    if (given === undefined) return patternOf(numberOf(kept, shape), shape)
    return Object.is(numberOf(kept, shape), given) ? kept : patternOf(given, shape)
  }
  const patterns = new Map(inputs.map(({ id }) => [id, patternFor(id)]))
  const { rows, problems } = rowsOf(inputs, results, patterns, shape)
  const known = new Set(inputs.map(({ id }) => id))
  const wrongIn = (given: BitValues, name: string) => [
    ...unknown(Object.keys(given), known, `in \`${name}\`, input`),
    ...Object.entries(given).flatMap(([id, value]) => {
      const why = misfit(value, shape)
      return why && known.has(id) ? [`in \`${name}\`, ${value} for "${id}" ${why}`] : []
    }),
  ]
  const found = inDevelopment()
    ? [
        ...problems,
        ...(values ? wrongIn(values, 'values') : []),
        ...(frames ? [] : wrongIn(defaultValues, 'defaultValues')),
      ]
    : []
  const told = JSON.stringify(found)
  useEffect(() => {
    for (const problem of JSON.parse(told) as string[]) console.warn(`BitView: ${problem}.`)
  }, [told])
  useProblems('BitView', frames ?? [], (one) => [
    ...wrongIn(one.values ?? NO_VALUES, 'values'),
    ...Object.values(one.marks ?? {})
      .flatMap((some) => some ?? [])
      .filter((place) => !(Number.isInteger(place) && place >= 0 && place < bits))
      .map((place) => `in \`marks\`, there is no place ${place}`),
  ])

  const whole = new Intl.NumberFormat(locale)
  const exact = new Intl.NumberFormat(locale, { maximumSignificantDigits: 17 })
  const far = new Intl.NumberFormat(locale, {
    maximumSignificantDigits: 17,
    notation: 'scientific',
  })
  const write = (value: number) => {
    if (Number.isNaN(value)) return words.notANumber
    const size = Math.abs(value)
    return (size >= 1e15 || size < 1e-6) && size !== 0 && Number.isFinite(value)
      ? far.format(value)
      : exact.format(value)
  }
  const decimalOf = (pattern: number) => write(numberOf(pattern, shape))

  const groups = groupsOf(shape)
  const places = groups.flat()
  const marks = readMarks(frame?.marks)
  const isAlone = rows.length === 1
  const nameOf = (label: string) => label || rest.label

  const worthText = (place: number) => {
    const worth = worthOf(place, shape)
    if (!worth) return undefined
    const { power, sign } = worth
    return power < 0 ? `1/${whole.format(2 ** -power)}` : whole.format(sign * 2 ** power)
  }
  const worthMark = (place: number): ReactNode => {
    const worth = worthOf(place, shape)
    if (!worth) return null
    const { power, sign } = worth
    if (bits === 8) return whole.format(sign * 2 ** power)
    return (
      <>
        {whole.format(sign * 2)}
        <sup>{whole.format(power)}</sup>
      </>
    )
  }
  const bitName = (place: number) => {
    const worth = worthText(place)
    return [
      ...(kind === 'float' ? [words[fieldOf(place)]] : []),
      words.bit(place),
      ...(worth === undefined ? [] : [words.worth(worth)]),
    ].join(', ')
  }

  const flip = (id: string, pattern: number) => {
    const next = new Map(patterns).set(id, pattern)
    setOwn(next)
    onValuesChange?.(
      Object.fromEntries([...next].map(([id, pattern]) => [id, numberOf(pattern, shape)])),
    )
  }

  /** The row that the wires into a result come from, and whether the one above that takes part too. */
  const wiresInto = (at: number) => {
    const { result } = rows[at] ?? {}
    const above = rows[at - 1]
    if (!result || !above || !result.from.includes(above.id)) return { direct: false, both: false }
    const second = rows[at - 2]
    return { direct: true, both: second !== undefined && result.from.includes(second.id) }
  }
  const links: DiagramLink[] = []
  const wire = (row: number, place: number, on: boolean, color?: Tone) => {
    links.push({
      key: wireKey(row, place),
      from: 'table',
      to: 'table',
      look: { signal: on ? 'lit' : 'idle', strands: on ? 3 : 1, color },
    })
  }
  if (isAlone)
    for (const place of places)
      wire(
        0,
        place,
        bitAt(rows[0]?.pattern ?? 0, place),
        kind === 'float' ? TONES[fieldOf(place)] : undefined,
      )
  rows.forEach(({ pattern }, at) => {
    const { direct, both } = wiresInto(at)
    if (both)
      for (const place of places) wire(at - 1, place, bitAt(rows[at - 2]?.pattern ?? 0, place))
    if (direct) for (const place of places) wire(at, place, bitAt(pattern, place))
  })

  /** Where the bit at `place` of a result comes from. In a shift that is another place. */
  const sourceOf = ({ result, by }: Row, place: number) => {
    if (result?.op === '<<') return place >= by ? place - by : undefined
    if (result?.op !== '>>') return place
    if (place + by < bits) return place + by
    return kind === 'signed' ? bits - 1 : undefined
  }
  const layOut = (): Plan => {
    const box = table.current
    const cells = new Map(
      [...(box?.querySelectorAll<HTMLElement>('[data-cell]') ?? [])].map((cell) => [
        cell.dataset.cell,
        cell,
      ]),
    )
    const paths = new Map<string, Point[]>()
    const middle = (cell: HTMLElement) => cell.offsetLeft + cell.offsetWidth / 2
    for (const { key } of links) {
      const [, row = '', place = ''] = key.split(' ')
      const [at, to] = [Number(row), Number(place)]
      const end = cells.get(cellKey(at, to))
      if (!end) continue
      if (isAlone) {
        const y = end.offsetTop + end.offsetHeight + 6
        paths.set(key, [
          [end.offsetLeft + 1, y],
          [end.offsetLeft + end.offsetWidth - 1, y],
        ])
        continue
      }
      const line = rows[at]
      const source = line && wiresInto(at).direct ? sourceOf(line, to) : to
      const start = source === undefined ? undefined : cells.get(cellKey(at - 1, source))
      if (!start) continue
      paths.set(key, [
        [middle(start), start.offsetTop + start.offsetHeight + 1],
        [middle(end), end.offsetTop - (line?.result?.op === '+' ? 18 : 1)],
      ])
    }
    const [width, height] = [box?.offsetWidth ?? 0, box?.offsetHeight ?? 0]
    return { width, height, nodes: new Map([['table', [width / 2, height / 2]]]), paths }
  }

  const cell = (row: Row, at: number, place: number) => {
    const on = bitAt(row.pattern, place)
    const shared = {
      'data-cell': cellKey(at, place),
      'data-on': on || undefined,
      'data-mark': marks.get(String(place)),
      className: 'dz-bits-cell',
      children: on ? 1 : 0,
    }
    return (
      <span key={place} className="dz-bits-place">
        {at === 0 ? (
          <span className="dz-bits-worth" aria-hidden="true" data-on={on || undefined}>
            {worthMark(place)}
          </span>
        ) : null}
        {row.result?.op === '+' ? (
          <span className="dz-bits-carry" aria-hidden="true">
            {bitAt(row.carried, place) ? 1 : null}
          </span>
        ) : null}
        {row.result || frames ? (
          <span {...shared} aria-hidden="true" />
        ) : (
          <Toggle {...shared} value={String(place)} aria-label={bitName(place)} />
        )}
      </span>
    )
  }
  const groupsIn = (row: Row, at: number) =>
    groups.map((group, i) => {
      const field = fieldOf(group[0] ?? 0)
      const isFirst = i === 0 || fieldOf(groups[i - 1]?.[0] ?? 0) !== field
      return (
        <span key={group[0]} className="dz-bits-group">
          {kind === 'float' && at === 0 ? (
            <span className="dz-bits-field" aria-hidden="true">
              {isFirst ? words[field] : null}
            </span>
          ) : null}
          <span className="dz-bits-places">{group.map((place) => cell(row, at, place))}</span>
        </span>
      )
    })

  const sumText = (pattern: number) =>
    places
      .filter((place) => bitAt(pattern, place))
      .map(worthText)
      .join(' + ') || whole.format(0)
  const opText = ({ op, from }: BitResult, by: number) => {
    const [first = '', second = ''] = from.map(
      (name) => rows.find((row) => row.id === name)?.label || name,
    )
    if (op === 'NOT') return `NOT ${first}`
    return `${first} ${op} ${isShift(op) ? by : second}`
  }
  const names: Partial<Record<GraphMark, string>> = markLabels ?? {}
  const marked = (Object.keys(MARK_WORDS) as GraphMark[]).flatMap((mark) => {
    const which = places.filter((place) => marks.get(String(place)) === mark)
    return which.length > 0
      ? [`${names[mark] ?? MARK_WORDS[mark]}: ${which.map(words.bit).join(', ')}`]
      : []
  })
  const first = rows[0]
  const live = rows.filter(({ result }) => result !== undefined || results.length === 0)

  return (
    <Shell
      {...rest}
      className={className ? `dz-bits ${className}` : 'dz-bits'}
      caption={played ? undefined : frame?.caption}
      legend={legendOf(frames ?? [], markLabels)}
    >
      <Diagram
        label={rest.label}
        spoken
        links={links}
        place={layOut}
        nodes={[
          {
            id: 'table',
            content: (
              <div
                ref={table}
                className="dz-bits-rows"
                data-alone={isAlone || undefined}
                data-byte={bits === 8 || undefined}
              >
                {rows.map((row, at) => (
                  <div
                    key={row.id}
                    className="dz-bits-row"
                    data-sum={row.result?.op === '+' || undefined}
                  >
                    {isAlone && row.label === '' ? null : (
                      <span id={`${id}-${at}`} className="dz-bits-name" title={row.label}>
                        {row.label}
                      </span>
                    )}
                    {row.result || frames ? (
                      <span className="dz-bits-line">{groupsIn(row, at)}</span>
                    ) : (
                      <ToggleGroup
                        multiple
                        loopFocus={false}
                        className="dz-bits-line"
                        aria-label={nameOf(row.label)}
                        value={places.filter((place) => bitAt(row.pattern, place)).map(String)}
                        onValueChange={(next) =>
                          flip(
                            row.id,
                            next.reduce((sum, place) => sum + 2 ** Number(place), 0),
                          )
                        }
                      >
                        {groupsIn(row, at)}
                      </ToggleGroup>
                    )}
                  </div>
                ))}
              </div>
            ),
          },
        ]}
      />
      {isAlone && first ? (
        <dl className="dz-bits-list" data-sum={bits === 8 || undefined}>
          {kind === 'float' ? (
            <FloatParts pattern={first.pattern} words={words} write={write} whole={whole} />
          ) : null}
          <div>
            <dt>{words.decimal}</dt>
            <dd>
              {bits === 8 ? `${sumText(first.pattern)} = ` : ''}
              {decimalOf(first.pattern)}
            </dd>
          </div>
          <div>
            <dt>{words.hex}</dt>
            <dd>{hexOf(first.pattern, bits)}</dd>
          </div>
          <div>
            <dt>{words.binary}</dt>
            <dd>{binaryOf(first.pattern, bits)}</dd>
          </div>
        </dl>
      ) : (
        <Scroller label={`${rest.label}, ${words.number}`}>
          <table className="dz-bits-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="dz-hidden">{words.number}</span>
                </th>
                <th scope="col">{words.decimal}</th>
                <th scope="col">{words.hex}</th>
                <th scope="col">{words.binary}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, label, pattern, result, by, carried, overflow }) => (
                <tr key={id}>
                  <th scope="row">
                    {label}
                    {result ? <small>{opText(result, by)}</small> : null}
                  </th>
                  <td>
                    {decimalOf(pattern)}
                    {overflow ? <small>{words.overflow}</small> : null}
                  </td>
                  <td>{hexOf(pattern, bits)}</td>
                  <td>
                    {binaryOf(pattern, bits)}
                    {result?.op === '+' ? (
                      <small>
                        {words.carry} {binaryOf(carried, bits)}
                      </small>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroller>
      )}
      {frame ? (
        <p className="dz-hidden">{describe ? describe(frame) : marked.join('; ')}</p>
      ) : (
        <p role="status" className="dz-hidden">
          {live
            .map(({ label, pattern }) => `${label ? `${label}: ` : ''}${decimalOf(pattern)}`)
            .join(', ')}
        </p>
      )}
    </Shell>
  )
}

/** The three fields of a float, and what they are together. */
function FloatParts({
  pattern,
  words,
  write,
  whole,
}: {
  pattern: number
  words: BitLabels
  write: (value: number) => string
  whole: Intl.NumberFormat
}) {
  const { negative, exponent, factor, power, special } = partsOf(pattern)
  const sign = whole.format(negative ? -1 : 1)
  return (
    <>
      <div>
        <dt>{words.sign}</dt>
        <dd>{sign}</dd>
      </div>
      <div>
        <dt>{words.exponent}</dt>
        <dd>
          {special
            ? whole.format(exponent)
            : `${whole.format(Math.max(1, exponent))} - ${BIAS} = ${whole.format(power)}`}
        </dd>
      </div>
      <div>
        <dt>{words.fraction}</dt>
        <dd>{write(special ? factor - 1 : factor)}</dd>
      </div>
      <div>
        <dt>{words.together}</dt>
        <dd>
          {special ? (
            write(numberOf(pattern, { bits: 32, kind: 'float' }))
          ) : (
            <>
              {sign} × {write(factor)} × 2<sup>{whole.format(power)}</sup>
            </>
          )}
        </dd>
      </div>
    </>
  )
}
