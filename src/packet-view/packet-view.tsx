import { Tabs } from '@base-ui/react/tabs'
import { type CSSProperties, type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { inDevelopment } from '../look/dev'
import { useLocale } from '../look/locale'
import { Caption } from '../picture/caption'
import { type PictureProps, Shell } from '../picture/picture'
import type { Frame } from '../player'
import { Wire } from '../wire'
import { neighbour, type PacketField, type Piece, type Placed, placeFields, WIDTHS } from './pieces'
import './packet-view.css'

export interface PacketLabels {
  /** How long a field is. */
  size: (bits: number) => string
  /** Where it stands in the packet, counted from 0. */
  place: (first: number, last: number) => string
}

export interface PacketViewProps
  extends Omit<PictureProps<Frame, never>, 'step' | 'markLabels' | 'describe'> {
  /** The fields in their order. One that is longer than a row goes on in the next. */
  fields: readonly PacketField[]
  /** The id of the field that is explained, when the page keeps it. Use it with `onSelectedChange`. */
  selected?: string | undefined
  /** The first field, when left out. */
  defaultSelected?: string | undefined
  /** Called with the id of a field that the reader points at or goes to with the arrow keys. */
  onSelectedChange?: ((id: string) => void) | undefined
  /** Stands there when there are no fields. */
  empty?: string | undefined
  labels?: Partial<PacketLabels> | undefined
}

const many = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`
const ENGLISH: PacketLabels = {
  size: (bits) =>
    bits % 8 === 0 ? `${many(bits, 'bit')}, ${many(bits / 8, 'byte')}` : many(bits, 'bit'),
  place: (first, last) => (first === last ? `bit ${first}` : `bits ${first} to ${last}`),
}
const WIRE = { taper: false, swell: 0.5, sag: 3, gap: 6, every: 60 } as const
const RULER = Array.from({ length: 32 }, (_, bit) => bit)

/** The header of a packet, drawn as rows of 32 bits, with an explanation for each field. */
export function PacketView({
  fields,
  selected,
  defaultSelected,
  onSelectedChange,
  empty = 'No fields yet',
  labels,
  className,
  ...rest
}: PacketViewProps) {
  const words = { ...ENGLISH, ...labels }
  const locale = useLocale()
  const grid = useRef<HTMLDivElement>(null)
  const [own, setOwn] = useState(defaultSelected)

  // Pages often write the fields inside JSX, so they are new objects in every render.
  const source = JSON.stringify(fields)
  const { placed, problems } = useMemo(
    () => placeFields(JSON.parse(source) as PacketField[]),
    [source],
  )
  const wanted = selected ?? own
  const found = placed.findIndex(({ id }) => id === wanted)
  const at = Math.max(0, found)
  const now = placed[at]

  const lost = selected !== undefined && found < 0 ? selected : undefined
  useEffect(() => {
    if (!inDevelopment()) return
    for (const problem of problems) console.warn(`PacketView: ${problem}.`)
  }, [problems])
  useEffect(() => {
    if (!inDevelopment() || lost === undefined) return
    console.warn(`PacketView: in \`selected\`, field "${lost}" does not exist.`)
  }, [lost])

  // Not grouped, because most numbers in a header are names, such as a port.
  const number = new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 20 })
  const valueText = ({ value }: PacketField) =>
    typeof value === 'number' ? number.format(value) : (value ?? '')

  const select = (index: number) => {
    const next = placed[index]
    if (!next || index === at) return
    setOwn(next.id)
    onSelectedChange?.(next.id)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const way = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (way === 0 || !grid.current) return
    event.preventDefault()
    // The style sheet decides how long a row is.
    const columns = getComputedStyle(grid.current).gridTemplateColumns.split(' ').length
    const width = WIDTHS.find((one) => one === columns) ?? WIDTHS[0]
    // The focus chooses the field, as with the other arrow keys.
    const tabs = grid.current.querySelectorAll<HTMLElement>('[role="tab"]')
    tabs[neighbour(placed, at, way, width)]?.focus()
  }

  const pieceOf = (piece: Piece, index: number) => ({
    'data-active': index === at || undefined,
    'data-bits': piece.bits,
    style: {
      gridColumn: `span ${piece.bits}`,
      ...Object.fromEntries(
        (['left', 'top', 'share'] as const).flatMap((name) =>
          WIDTHS.map((width) => [`--dz-packet-${name}-${width}`, piece[name][width]]),
        ),
      ),
    } as CSSProperties,
    onPointerEnter: (event: { pointerType: string }) => {
      if (event.pointerType === 'mouse') select(index)
    },
  })
  const lit = <Wire className="dz-packet-wire" signal="lit" options={WIRE} />
  const details = ({ field, start }: Placed) => (
    <>
      <p className="dz-packet-title">
        <strong>{field.name}</strong>
        <span>{`${words.place(start, start + field.bits - 1)}, ${words.size(field.bits)}`}</span>
      </p>
      {valueText(field) ? <p className="dz-packet-now">{valueText(field)}</p> : null}
      {field.note ? (
        <p>
          <Caption>{field.note}</Caption>
        </p>
      ) : null}
    </>
  )
  const longest = placed.reduce<Placed | undefined>(
    (most, one) => ((one.field.note?.length ?? 0) > (most?.field.note?.length ?? -1) ? one : most),
    undefined,
  )
  const isFine = placed.some(({ pieces }) => pieces.some(({ bits }) => bits === 1))

  return (
    <Shell
      {...rest}
      className={className ? `dz-packet ${className}` : 'dz-packet'}
      caption={undefined}
      legend={[]}
    >
      {now ? (
        <Tabs.Root
          className="dz-packet-parts"
          data-fine={isFine || undefined}
          value={String(at)}
          onValueChange={(next: string) => select(Number(next))}
        >
          <div className="dz-packet-ruler" aria-hidden="true">
            {RULER.map((bit) => (
              <span key={bit}>{bit}</span>
            ))}
          </div>
          <Tabs.List
            ref={grid}
            className="dz-packet-grid"
            aria-label={rest.label}
            activateOnFocus
            loopFocus={false}
            onKeyDown={onKeyDown}
          >
            {placed.flatMap(({ field, pieces }, index) =>
              pieces.map((piece, nth) => {
                const shared = pieceOf(piece, index)
                return nth === 0 ? (
                  <Tabs.Tab
                    key={piece.start}
                    {...shared}
                    className="dz-packet-piece"
                    value={String(index)}
                    aria-label={`${field.name}, ${words.size(field.bits)}`}
                  >
                    <span className="dz-packet-text">
                      <span className="dz-packet-name">{field.name}</span>
                      <span className="dz-packet-value">{valueText(field)}</span>
                    </span>
                    {index === at ? lit : null}
                  </Tabs.Tab>
                ) : (
                  // The rest of a field. Its first piece speaks for all of them.
                  <span
                    key={piece.start}
                    {...shared}
                    className="dz-packet-piece"
                    aria-hidden="true"
                    onClick={() => select(index)}
                  >
                    {index === at ? lit : null}
                  </span>
                )
              }),
            )}
          </Tabs.List>
          <div className="dz-packet-about">
            <Tabs.Panel className="dz-packet-details" value={String(at)}>
              {details(now)}
            </Tabs.Panel>
            {/* Holds the height of the longest text, so the page does not move under the pointer. */}
            {longest ? (
              <div className="dz-packet-details" aria-hidden="true" data-room="">
                {details(longest)}
              </div>
            ) : null}
          </div>
        </Tabs.Root>
      ) : (
        <p className="dz-packet-empty">{empty}</p>
      )}
    </Shell>
  )
}
