import { type CSSProperties, useEffect, useMemo, useState } from 'react'
import { inDevelopment } from '../look/dev'
import { Mark as Chosen } from '../look/dots'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import type { LinkLook, Mark } from '../picture/marks'
import { type PictureProps, Shell, TextList } from '../picture/picture'
import { unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { Table, type TableColumn } from '../table'
import { Toggle } from '../toggle'
import {
  allValues,
  type Circuit,
  type CircuitGate,
  type CircuitInput,
  type CircuitOutput,
  type CircuitValues,
  orderGates,
  readCircuit,
  type Settled,
  settle,
} from './circuit'
import { arrangeCircuit, PIN, placeCircuit } from './layout'
import './circuit-view.css'

/**
 * One step, as plain JSON. For example
 * `{ "caption": "Set goes to 1.", "values": { "set": true } }`.
 */
export interface CircuitFrame extends Frame {
  /** What the inputs are in this step, by id. One that is left out is 0. */
  values: CircuitValues
}

export interface CircuitLabels {
  /** Said and shown instead of a value, for a gate that keeps changing. */
  restless: string
  /** For assistive technology, instead of the wires. */
  from: (names: string) => string
  /** Names the truth table. */
  truthTable: string
  /** Head of the column that marks the row of the current inputs. */
  now: string
}

export interface CircuitViewProps extends Omit<PictureProps<CircuitFrame, Mark>, 'markLabels'> {
  /** What the reader or a frame sets, from top to bottom. */
  inputs: readonly CircuitInput[]
  /** In any order. What they read decides where they stand. */
  gates: readonly CircuitGate[]
  /** What comes out. */
  outputs: readonly CircuitOutput[]
  /**
   * A story to play. Without it the reader flips the inputs. A latch remembers what it was in the
   * frame before.
   */
  frames?: readonly CircuitFrame[] | undefined
  /** What the inputs are, by id, when the page keeps it. Use it with `onValuesChange`. */
  values?: CircuitValues | undefined
  defaultValues?: CircuitValues | undefined
  /** Called with the new value of every input when the reader flips one. */
  onValuesChange?: ((values: CircuitValues) => void) | undefined
  /** Adds a table of all combinations. Only for up to four inputs, and a circuit without a loop. */
  truthTable?: boolean | undefined
  /** Stands there when the circuit has no parts. */
  empty?: string | undefined
  labels?: Partial<CircuitLabels> | undefined
}

const ENGLISH: CircuitLabels = {
  restless: 'never settles',
  from: (names) => `from ${names}`,
  truthTable: 'Truth table',
  now: 'now',
}
const NONE: CircuitValues = {}
const MOST_INPUTS = 4
/** Wires that flow are drawn again in every frame. With more of them than this they only light up. */
const MOST_FLOWING = 60

const partKey = (id: string) => `part ${id}`
const outKey = (id: string) => `out ${id}`
const digit = (value: boolean) => (value ? '1' : '0')

/** Logic gates and the wires between them. The reader flips the inputs, or frames tell a story. */
export function CircuitView({
  inputs,
  gates,
  outputs,
  frames,
  step,
  values,
  defaultValues = NONE,
  onValuesChange,
  truthTable = false,
  empty = 'No gates yet',
  labels,
  describe,
  className,
  ...rest
}: CircuitViewProps) {
  const { frame, step: at, played } = useFrame(frames ?? [], step)
  const words = { ...ENGLISH, ...labels }

  // Pages often write the parts inside JSX, so they are new objects in every render.
  const source = JSON.stringify({ inputs, gates, outputs })
  const { circuit, order, wires, arrangement } = useMemo(() => {
    const circuit = readCircuit(JSON.parse(source) as Circuit)
    const parts = [...circuit.inputs, ...circuit.gates].map(({ id }) => partKey(id))
    const known = new Set(parts)
    const wires = [
      ...circuit.gates.flatMap(({ id, from }) =>
        from.map((source) => ({ source, to: partKey(id) })),
      ),
      ...circuit.outputs.map(({ id, from }) => ({ source: from, to: outKey(id) })),
    ]
      .filter(({ source }) => known.has(partKey(source)))
      .map(({ source, to }, i) => ({ key: `${i} ${to}`, source, from: partKey(source), to }))
    return {
      circuit,
      order: orderGates(circuit.gates),
      wires,
      arrangement: arrangeCircuit(
        parts,
        circuit.outputs.map(({ id }) => outKey(id)),
        wires,
      ),
    }
  }, [source])

  const tooMuch = truthTable && (order.loops || circuit.inputs.length > MOST_INPUTS)
  useEffect(() => {
    if (!inDevelopment()) return
    for (const problem of circuit.problems) console.warn(`CircuitView: ${problem}.`)
    if (tooMuch)
      console.warn(
        `CircuitView: a truth table is only for a circuit without a loop and with up to ${MOST_INPUTS} inputs.`,
      )
  }, [circuit, tooMuch])
  const inputIds = new Set(circuit.inputs.map(({ id }) => id))
  useProblems('CircuitView', frames ?? [], (one) =>
    unknown(Object.keys(one.values ?? NONE), inputIds, 'in `values`, input'),
  )

  const [own, setOwn] = useState(defaultValues)
  const held = values ?? own
  // From the first frame on, so a latch is the same however the reader came to this step.
  const told = useMemo(
    () =>
      frames
        ?.slice(0, at + 1)
        .reduce<Settled | undefined>(
          (before, one) => settle(circuit, order, one.values ?? NONE, before),
          undefined,
        ),
    [frames, at, circuit, order],
  )
  const asked = JSON.stringify([source, circuit.inputs.map(({ id }) => Boolean(held[id]))])
  const [live, setLive] = useState(() => ({ asked, now: settle(circuit, order, held) }))
  let { now } = live
  if (live.asked !== asked) {
    now = settle(circuit, order, held, live.now)
    setLive({ asked, now })
  }
  const settled = told ?? now

  const isOn = (id: string) => settled.values.get(id) ?? false
  const isRestless = (id: string) => settled.restless.has(id)
  const wordOf = (id: string) => (isRestless(id) ? words.restless : digit(isOn(id)))

  const count = new Map<string, number>()
  for (const { kind } of circuit.gates) count.set(kind, (count.get(kind) ?? 0) + 1)
  const names = new Map<string, string>([
    ...circuit.inputs.map(({ id, label = id }) => [id, label] as const),
    ...circuit.gates.map(({ id, kind, label }) => {
      const which = label ?? ((count.get(kind) ?? 0) > 1 ? id : undefined)
      return [id, which === undefined ? kind : `${kind} ${which}`] as const
    }),
  ])
  const readsOf = (from: readonly string[]) => {
    const known = [...new Set(from)].flatMap((id) => names.get(id) ?? [])
    return known.length > 0 ? `, ${words.from(known.join(', '))}` : ''
  }
  const lines =
    frame && describe
      ? [describe(frame)]
      : [
          ...(frames ? circuit.inputs.map(({ id }) => `${names.get(id)}: ${wordOf(id)}`) : []),
          ...circuit.gates.map(({ id, from }) => `${names.get(id)}: ${wordOf(id)}${readsOf(from)}`),
          ...circuit.outputs.map(
            ({ id, label = id, from }) => `${label}: ${wordOf(from)}${readsOf([from])}`,
          ),
        ]

  const ones = wires.filter(({ source }) => isOn(source)).length
  const lookOf = (id: string): LinkLook => {
    if (isRestless(id)) return { signal: 'strained', strands: 3 }
    if (!isOn(id)) return { signal: 'idle', strands: 1 }
    return ones > MOST_FLOWING
      ? { signal: 'lit', strands: 3 }
      : { signal: 'live', value: 1, strands: 3 }
  }
  const links = wires.map(
    ({ key, source, from, to }): DiagramLink => ({
      key,
      from,
      to,
      look: lookOf(source),
      arrow: true,
    }),
  )

  const flip = (id: string, next: boolean) => {
    const all = Object.fromEntries(
      circuit.inputs.map((input) => [input.id, input.id === id ? next : isOn(input.id)]),
    )
    setOwn(all)
    onValuesChange?.(all)
  }
  const valueMark = (id: string) =>
    isRestless(id) ? null : (
      <span className="dz-circuit-value" data-one={isOn(id) || undefined}>
        {digit(isOn(id))}
      </span>
    )
  const nodes: DiagramNode[] = [
    ...circuit.inputs.map(({ id, label = id }) => ({
      id: partKey(id),
      content: frames ? (
        <span className="dz-circuit-end">
          <span>{label}</span>
          {valueMark(id)}
        </span>
      ) : (
        <Toggle
          className="dz-circuit-input"
          pressed={isOn(id)}
          onPressedChange={(next) => flip(id, next)}
        >
          <span>{label}</span>
          <span className="dz-circuit-value" data-one={isOn(id) || undefined} aria-hidden="true">
            {digit(isOn(id))}
          </span>
        </Toggle>
      ),
    })),
    ...circuit.gates.map(({ id, kind, from, label }) => ({
      id: partKey(id),
      content: (
        <span
          className="dz-circuit-gate"
          aria-hidden="true"
          data-restless={isRestless(id) || undefined}
          style={{ '--dz-circuit-pins': `${from.length * PIN + 6}px` } as CSSProperties}
        >
          <span>{kind}</span>
          {valueMark(id)}
          {label ? <small>{label}</small> : null}
          {isRestless(id) ? <small data-restless="">{words.restless}</small> : null}
        </span>
      ),
    })),
    ...circuit.outputs.map(({ id, label = id, from }) => ({
      id: outKey(id),
      content: (
        <span className="dz-circuit-end" aria-hidden="true">
          <span>{label}</span>
          {isRestless(from) ? <small data-restless="">{words.restless}</small> : valueMark(from)}
        </span>
      ),
    })),
  ]

  return (
    <Shell
      {...rest}
      className={className ? `dz-circuit ${className}` : 'dz-circuit'}
      caption={played ? undefined : frame?.caption}
      legend={[]}
    >
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes, room) => placeCircuit(arrangement, sizes, room)}
        empty={empty}
        spoken={!frames}
      />
      <TextList lines={lines} />
      {frames ? null : (
        <p role="status" className="dz-hidden">
          {circuit.outputs
            .map(({ id, label = id, from }) => `${label}: ${wordOf(from)}`)
            .join(', ')}
        </p>
      )}
      {truthTable && !tooMuch ? (
        <TruthTable circuit={circuit} order={order} settled={settled} words={words} />
      ) : null}
    </Shell>
  )
}

interface Row {
  key: string
  isNow: boolean
  values: ReadonlyMap<string, boolean>
}

function TruthTable({
  circuit,
  order,
  settled,
  words,
}: {
  circuit: Circuit
  order: ReturnType<typeof orderGates>
  settled: Settled
  words: CircuitLabels
}) {
  const rowOf = (values: Settled['values']) =>
    circuit.inputs.map(({ id }) => digit(values.get(id) ?? false)).join('')
  const now = rowOf(settled.values)
  const rows = allValues(circuit.inputs).map((given): Row => {
    const { values } = settle(circuit, order, given)
    return { key: rowOf(values), isNow: rowOf(values) === now, values }
  })
  const column = (key: string, header: string, id: string): TableColumn<Row> => ({
    key,
    header,
    cell: ({ values }) => {
      const value = values.get(id) ?? false
      return (
        <span className="dz-circuit-value" data-one={value || undefined}>
          {digit(value)}
        </span>
      )
    },
  })
  return (
    <Table
      className="dz-circuit-table"
      caption={words.truthTable}
      rows={rows}
      rowKey={({ key }) => key}
      columns={[
        {
          key: 'now',
          header: <span className="dz-hidden">{words.now}</span>,
          control: true,
          cell: ({ isNow }) =>
            isNow ? (
              <span className="dz-circuit-now">
                <Chosen chosen />
                <span className="dz-hidden">{words.now}</span>
              </span>
            ) : null,
        },
        ...circuit.inputs.map(({ id, label = id }) => column(partKey(id), label, id)),
        ...circuit.outputs.map(({ id, label = id, from }) => column(outKey(id), label, from)),
      ]}
    />
  )
}
