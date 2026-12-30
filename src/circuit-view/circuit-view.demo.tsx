import type { Demo } from '../../site/demo'
import { Player } from '../player'
import {
  type CircuitFrame,
  type CircuitGate,
  type CircuitInput,
  type CircuitOutput,
  CircuitView,
} from '.'

/** Adds three digits of one bit. A row of these adds whole numbers. */
export const adder: {
  inputs: CircuitInput[]
  gates: CircuitGate[]
  outputs: CircuitOutput[]
} = {
  inputs: [{ id: 'a' }, { id: 'b' }, { id: 'in', label: 'carry in' }],
  gates: [
    { id: 'half', kind: 'XOR', from: ['a', 'b'] },
    { id: 'both', kind: 'AND', from: ['a', 'b'] },
    { id: 'sum', kind: 'XOR', from: ['half', 'in'] },
    { id: 'late', kind: 'AND', from: ['half', 'in'] },
    { id: 'carry', kind: 'OR', from: ['late', 'both'] },
  ],
  outputs: [
    { id: 'sum', from: 'sum' },
    { id: 'out', label: 'carry out', from: 'carry' },
  ],
}

export const latch: typeof adder = {
  inputs: [{ id: 'reset' }, { id: 'set' }],
  gates: [
    { id: 'q', kind: 'NOR', from: ['reset', 'other'] },
    { id: 'other', kind: 'NOR', from: ['set', 'q'] },
  ],
  outputs: [
    { id: 'q', label: 'Q', from: 'q' },
    { id: 'other', label: 'not Q', from: 'other' },
  ],
}

export const story: CircuitFrame[] = [
  {
    caption:
      'Two NOR gates, and each one reads the other. A NOR is 1 only while everything it reads is 0. `Q` is 0 now.',
    values: {},
  },
  {
    caption:
      '`set` goes to 1. That turns the gate of `not Q` off, so the gate of `Q` reads only 0, and `Q` is 1.',
    values: { set: true },
  },
  {
    caption:
      '`set` goes back to 0, and `Q` stays 1, because it now keeps `not Q` at 0 by itself. The circuit remembers one bit.',
    values: {},
  },
  {
    caption: '`reset` goes to 1. That turns the gate of `Q` off, so `Q` is 0.',
    values: { reset: true },
  },
  {
    caption:
      'Back to 0 again. The inputs are the same as two steps ago, but `Q` is not. It says which one was pressed last.',
    values: {},
  },
]

function CircuitViewDemo() {
  return (
    <div
      style={{
        display: 'grid',
        gap: 56,
        width: '100%',
        alignItems: 'start',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))',
      }}
    >
      <CircuitView
        label="A full adder"
        {...adder}
        defaultValues={{ a: true, in: true }}
        truthTable
      />
      <div style={{ display: 'grid', gap: 56 }}>
        <Player frames={story} label="A latch">
          <CircuitView label="A latch, played" {...latch} frames={story} />
        </Player>
        <CircuitView label="A latch to try" {...latch} />
      </div>
    </div>
  )
}

export default {
  title: 'CircuitView',
  order: 117.5,
  wide: true,
  note: 'Logic gates that work. Flip an input and see where the 1 goes, through an adder or into a latch that remembers it.',
  code: `<CircuitView
  label="Half adder"
  inputs={[{ id: 'a' }, { id: 'b' }]}
  gates={[
    { id: 'sum', kind: 'XOR', from: ['a', 'b'] },
    { id: 'carry', kind: 'AND', from: ['a', 'b'] },
  ]}
  outputs={[{ id: 'sum', from: 'sum' }, { id: 'carry', from: 'carry' }]}
/>`,
  Demo: CircuitViewDemo,
} satisfies Demo
