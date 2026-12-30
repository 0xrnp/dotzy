import { repeated, unknown } from '../picture/use-problems'

export type GateKind = 'AND' | 'OR' | 'NOT' | 'XOR' | 'NAND' | 'NOR' | 'XNOR'

export interface CircuitInput {
  id: string
  /** The id, when left out. */
  label?: string | undefined
}

export interface CircuitGate {
  id: string
  /** With more than two inputs, `XOR` is 1 when an odd number of them is 1. */
  kind: GateKind
  /** Ids of the inputs and gates it reads. A gate can also read one that comes after it. */
  from: readonly string[]
  /** A few words under the kind, such as `carry`. */
  label?: string | undefined
}

export interface CircuitOutput {
  id: string
  /** The id, when left out. */
  label?: string | undefined
  /** Id of the gate or the input it shows. */
  from: string
}

/** What the inputs are, by id. One that is left out is 0. */
export type CircuitValues = Readonly<Record<string, boolean>>

export interface Circuit {
  inputs: readonly CircuitInput[]
  gates: readonly CircuitGate[]
  outputs: readonly CircuitOutput[]
}

/** What every input and gate is, by id. */
export interface Settled {
  values: ReadonlyMap<string, boolean>
  /** Gates that keep changing, so they have no value. */
  restless: ReadonlySet<string>
}

type Answer = (ones: number, all: number) => boolean
const ANSWERS: Readonly<Record<GateKind, Answer>> = {
  AND: (ones, all) => ones === all,
  OR: (ones) => ones > 0,
  NOT: (ones) => ones === 0,
  XOR: (ones) => ones % 2 === 1,
  NAND: (ones, all) => ones < all,
  NOR: (ones) => ones === 0,
  XNOR: (ones) => ones % 2 === 0,
}
/** Rounds in which a loop must settle, and then as many again to see which gates never do. */
const ROUNDS = 64

const firsts = <T extends { id: string }>(parts: readonly T[]): T[] =>
  [...new Map(parts.toReversed().map((part) => [part.id, part])).values()].toReversed()

/** The part of a circuit that can work, and what is wrong with the rest in words for a developer. */
export function readCircuit({ inputs, gates, outputs }: Circuit): Circuit & {
  problems: readonly string[]
} {
  const ids = [...inputs, ...gates].map(({ id }) => id)
  const real = gates.filter(({ kind }) => Object.hasOwn(ANSWERS, kind))
  const kept = firsts([
    ...inputs.map((input) => ({ id: input.id, input, gate: undefined })),
    ...real.map((gate) => ({ id: gate.id, input: undefined, gate })),
  ])
  const known = new Set(kept.map(({ id }) => id))
  const readsOf = ({ kind, from }: CircuitGate) => {
    const reads = (from ?? []).filter((id) => known.has(id))
    return kind === 'NOT' ? reads.slice(0, 1) : reads
  }
  const all = new Set(ids)
  return {
    inputs: kept.flatMap(({ input }) => input ?? []),
    gates: kept.flatMap(({ gate }) => (gate ? { ...gate, from: readsOf(gate) } : [])),
    outputs: firsts(outputs),
    problems: [
      ...repeated(ids),
      ...repeated(outputs.map(({ id }) => id)),
      ...gates.flatMap(({ id, kind, from }) => [
        ...(Object.hasOwn(ANSWERS, kind) ? [] : [`gate "${id}" has the unknown kind "${kind}"`]),
        ...unknown(from ?? [], all, `in \`from\` of gate "${id}", input or gate`),
        ...((from ?? []).length === 0 ? [`gate "${id}" has no inputs, so it stays 0`] : []),
        ...(kind === 'NOT' && (from ?? []).length > 1
          ? [`gate "${id}" is a NOT, which reads only one input`]
          : []),
      ]),
      ...outputs.flatMap(({ id, from }) =>
        from === undefined
          ? [`output "${id}" has no \`from\``]
          : unknown([from], all, `in \`from\` of output "${id}", input or gate`),
      ),
    ],
  }
}

/** Every gate after the ones it reads, except where a loop makes that impossible. */
export function orderGates(gates: readonly CircuitGate[]): {
  order: readonly CircuitGate[]
  loops: boolean
} {
  const gateOf = new Map(gates.map((gate) => [gate.id, gate]))
  const order: CircuitGate[] = []
  const state = new Map<string, 'open' | 'done'>()
  let loops = false
  // A list instead of recursion, because a long chain would overflow the call stack.
  const trail: { gate: CircuitGate; next: number }[] = []
  const enter = (gate: CircuitGate) => {
    state.set(gate.id, 'open')
    trail.push({ gate, next: 0 })
  }
  for (const start of gates) {
    if (!state.has(start.id)) enter(start)
    for (let here = trail.at(-1); here; here = trail.at(-1)) {
      const id = here.gate.from[here.next++]
      if (id === undefined) {
        trail.pop()
        state.set(here.gate.id, 'done')
        order.push(here.gate)
        continue
      }
      const gate = gateOf.get(id)
      if (!gate) continue
      if (state.get(id) === 'open') loops = true
      else if (!state.has(id)) enter(gate)
    }
  }
  return { order, loops }
}

const isOne = (values: CircuitValues, id: string) =>
  Object.hasOwn(values, id) && Boolean(values[id])

/**
 * What every gate is for these inputs. Gates in a loop start from what they were `before`, so a
 * latch remembers. They answer one after the other, as real gates are never equally fast. That
 * decides a race, and always in the same way.
 */
export function settle(
  { inputs }: Circuit,
  { order }: Pick<ReturnType<typeof orderGates>, 'order'>,
  given: CircuitValues,
  before?: Settled,
): Settled {
  const values = new Map(inputs.map(({ id }) => [id, isOne(given, id)]))
  for (const { id } of order) values.set(id, before?.values.get(id) ?? false)
  const restless = new Set<string>()
  for (let round = 0; round < 2 * ROUNDS; round++) {
    let changed = false
    for (const { id, kind, from } of order) {
      const ones = from.filter((source) => values.get(source)).length
      const next = from.length > 0 && ANSWERS[kind](ones, from.length)
      if (next === values.get(id)) continue
      values.set(id, next)
      changed = true
      if (round >= ROUNDS) restless.add(id)
    }
    if (!changed) break
  }
  return { values, restless }
}

/** Every combination of the inputs, counting up. */
export const allValues = (inputs: readonly CircuitInput[]): CircuitValues[] =>
  Array.from({ length: 2 ** inputs.length }, (_, row) =>
    Object.fromEntries(
      inputs.map(({ id }, i) => [id, ((row >> (inputs.length - 1 - i)) & 1) === 1]),
    ),
  )
