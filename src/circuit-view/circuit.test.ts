import { describe, expect, it } from 'vitest'
import {
  allValues,
  type Circuit,
  type CircuitValues,
  type GateKind,
  orderGates,
  readCircuit,
  type Settled,
  settle,
} from './circuit'
import { adder, latch } from './circuit-view.demo'

const run = (given: Circuit, values: CircuitValues, before?: Settled) => {
  const circuit = readCircuit(given)
  return settle(circuit, orderGates(circuit.gates), values, before)
}
const input = (id: string) => ({ id })
const bits = (text: string) => [...text].map((one) => one === '1')

describe('settle', () => {
  const gate = (kind: GateKind, given: string) => {
    const ids = [...given].map((_, i) => `i${i}`)
    const circuit = {
      inputs: ids.map(input),
      gates: [{ id: 'g', kind, from: ids }],
      outputs: [],
    }
    return run(circuit, Object.fromEntries(bits(given).map((one, i) => [`i${i}`, one]))).values.get(
      'g',
    )
  }

  it.each<[GateKind, string]>([
    ['AND', '0001'],
    ['OR', '0111'],
    ['XOR', '0110'],
    ['NAND', '1110'],
    ['NOR', '1000'],
    ['XNOR', '1001'],
  ])('knows %s', (kind, answers) => {
    expect(['00', '01', '10', '11'].map((given) => gate(kind, given))).toEqual(bits(answers))
  })

  it('knows NOT, and gates with more than two inputs', () => {
    expect([gate('NOT', '0'), gate('NOT', '1')]).toEqual([true, false])
    expect([gate('AND', '1101'), gate('AND', '1111')]).toEqual([false, true])
    expect([gate('NAND', '110'), gate('NAND', '111')]).toEqual([true, false])
    expect([gate('OR', '000'), gate('OR', '010')]).toEqual([false, true])
    expect([gate('NOR', '000'), gate('NOR', '010')]).toEqual([true, false])
    expect([gate('XOR', '110'), gate('XOR', '111')]).toEqual([false, true])
    expect([gate('XNOR', '110'), gate('XNOR', '111')]).toEqual([true, false])
  })

  it('goes through a long chain that is listed backwards', () => {
    const length = 5000
    const gates = Array.from({ length }, (_, i) => ({
      id: `n${i}`,
      kind: 'NOT' as const,
      from: [i === 0 ? 'a' : `n${i - 1}`],
    })).toReversed()
    const { values, restless } = run({ inputs: [input('a')], gates, outputs: [] }, { a: true })
    expect(values.get('n0')).toBe(false)
    expect(values.get(`n${length - 1}`)).toBe(true)
    expect(restless.size).toBe(0)
  })

  it('adds, for all 8 inputs of a full adder', () => {
    const all = allValues(adder.inputs)
    expect(all).toHaveLength(8)
    for (const given of all) {
      const { values } = run(adder, given)
      const count = Object.values(given).filter(Boolean).length
      expect(Number(values.get('sum')) + 2 * Number(values.get('carry'))).toBe(count)
    }
  })

  it('remembers in a latch', () => {
    const steps: [CircuitValues, boolean][] = [
      [{}, false],
      [{ set: true }, true],
      [{}, true],
      [{ reset: true }, false],
      [{}, false],
    ]
    let now: Settled | undefined
    for (const [given, q] of steps) {
      now = run(latch, given, now)
      expect(now.values.get('q')).toBe(q)
      expect(now.values.get('other')).toBe(!q)
      expect(now.restless.size).toBe(0)
    }
  })

  it('gives up on a loop that never settles, and names what it reaches', () => {
    const circuit: Circuit = {
      inputs: [input('on')],
      gates: [
        { id: 'self', kind: 'NOT', from: ['self'] },
        { id: 'open', kind: 'AND', from: ['self', 'on'] },
        { id: 'free', kind: 'NOT', from: ['on'] },
      ],
      outputs: [],
    }
    expect([...run(circuit, { on: true }).restless].toSorted()).toEqual(['open', 'self'])
    // An AND with a 0 is 0, whatever the other one does.
    expect([...run(circuit, {}).restless]).toEqual(['self'])
  })
})

describe('readCircuit', () => {
  it('keeps what can work and says what is wrong with the rest', () => {
    const broken = {
      inputs: [input('a'), input('a'), input('b')],
      gates: [
        { id: 'none', kind: 'NAND', from: [] },
        { id: 'two', kind: 'NOT', from: ['a', 'b'] },
        { id: 'lost', kind: 'OR', from: ['a', 'nowhere'] },
        { id: 'b', kind: 'OR', from: ['a'] },
        { id: 'odd', kind: 'MAYBE', from: ['a'] },
      ],
      outputs: [{ id: 'out', from: 'gone' }],
    } as unknown as Circuit
    const { inputs, gates, problems } = readCircuit(broken)
    expect(inputs).toEqual([input('a'), input('b')])
    expect(gates.map(({ id, from }) => [id, from])).toEqual([
      ['none', []],
      ['two', ['a']],
      ['lost', ['a']],
    ])
    expect(problems).toEqual([
      'there is more than one "a", so give each an id of its own',
      'there is more than one "b", so give each an id of its own',
      'gate "none" has no inputs, so it stays 0',
      'gate "two" is a NOT, which reads only one input',
      'in `from` of gate "lost", input or gate "nowhere" does not exist',
      'gate "odd" has the unknown kind "MAYBE"',
      'in `from` of output "out", input or gate "gone" does not exist',
    ])
    expect(run(broken, {}).values.get('none')).toBe(false)
  })
})
