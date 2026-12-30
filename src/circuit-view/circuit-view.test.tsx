import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Player } from '../player'
import { type CircuitValues, CircuitView } from '.'
import { adder, latch, story } from './circuit-view.demo'
import { arrangeCircuit, type CircuitLink, placeCircuit } from './layout'

const said = () => screen.getByRole('status').textContent
const lines = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const flip = (name: string) => userEvent.click(screen.getByRole('button', { name }))

afterEach(() => vi.restoreAllMocks())

function Page() {
  const [values, setValues] = useState<CircuitValues>({})
  return <CircuitView label="Latch" {...latch} values={values} onValuesChange={setValues} />
}

describe('CircuitView', () => {
  it('lets the reader flip the inputs, also with the keyboard', async () => {
    const onValuesChange = vi.fn()
    render(<CircuitView label="Adder" {...adder} onValuesChange={onValuesChange} />)
    expect(screen.getByRole('figure', { name: 'Adder' })).toBeTruthy()
    expect(said()).toBe('sum: 0, carry out: 0')

    await flip('a')
    expect(screen.getByRole('button', { name: 'a' }).getAttribute('aria-pressed')).toBe('true')
    expect(said()).toBe('sum: 1, carry out: 0')
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }))
    await userEvent.keyboard(' ')
    expect(said()).toBe('sum: 0, carry out: 1')
    expect(onValuesChange.mock.calls).toEqual([
      [{ a: true, b: false, in: false }],
      [{ a: true, b: true, in: false }],
    ])
    expect(lines()).toEqual([
      'XOR half: 0, from a, b',
      'AND both: 1, from a, b',
      'XOR sum: 0, from XOR half, carry in',
      'AND late: 0, from XOR half, carry in',
      'OR: 1, from AND late, AND both',
      'sum: 0, from XOR sum',
      'carry out: 1, from OR',
    ])
  })

  it('leaves the values to the page when they are given', async () => {
    const { rerender } = render(<CircuitView label="Adder" {...adder} values={{ a: true }} />)
    await flip('b')
    expect(said()).toBe('sum: 1, carry out: 0')
    rerender(<CircuitView label="Adder" {...adder} values={{ a: true, b: true }} />)
    expect(said()).toBe('sum: 0, carry out: 1')
  })

  it('remembers in a loop, with values of its own and with those of a page', async () => {
    for (const page of [<CircuitView key="own" label="Latch" {...latch} />, <Page key="page" />]) {
      const { unmount } = render(page)
      expect(said()).toBe('Q: 0, not Q: 1')
      await flip('set')
      await flip('set')
      expect(said()).toBe('Q: 1, not Q: 0')
      await flip('reset')
      await flip('reset')
      expect(said()).toBe('Q: 0, not Q: 1')
      unmount()
    }
  })

  it('plays frames, and a latch is the same however the reader gets to a step', () => {
    const view = (step: number) => (
      <CircuitView label="Latch" {...latch} frames={story} step={step} />
    )
    const { rerender } = render(view(0))
    expect(screen.queryByRole('button')).toBeNull()
    const q = () => lines().find((line) => line?.startsWith('Q:'))
    const answers = [0, 1, 1, 0, 0]
    for (const step of [0, 1, 2, 3, 4, 2, 0, 2, 4, 1]) {
      act(() => rerender(view(step)))
      expect(q()).toBe(`Q: ${answers[step]}, from NOR q`)
    }
    expect(lines()).toContain('set: 1')
    expect(screen.getByText(/goes to 1. That turns the gate of/)).toBeTruthy()
  })

  it('follows the player around it', async () => {
    render(
      <Player label="Latch" frames={story}>
        <CircuitView label="Latch, played" {...latch} frames={story} />
      </Player>,
    )
    await flip('Step forward')
    expect(lines()).toContain('Q: 1, from NOR q')
  })

  it('says it when a circuit never settles', () => {
    render(
      <CircuitView
        label="Loop"
        inputs={[]}
        gates={[{ id: 'n', kind: 'NOT', from: ['n'] }]}
        outputs={[{ id: 'out', from: 'n' }]}
      />,
    )
    expect(said()).toBe('out: never settles')
    expect(lines()).toEqual(['NOT: never settles, from NOT', 'out: never settles, from NOT'])
    expect(document.querySelector('[data-head]')?.getAttribute('data-signal')).toBe('strained')
  })

  it('has a truth table that marks the current row', async () => {
    render(<CircuitView label="Adder" {...adder} truthTable />)
    const table = screen.getByRole('table', { name: 'Truth table' })
    const rows = () =>
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.textContent)
    expect(rows()).toEqual([
      'now00000',
      '00110',
      '01010',
      '01101',
      '10010',
      '10101',
      '11001',
      '11111',
    ])
    await flip('a')
    await flip('carry in')
    expect(rows().filter((row) => row?.startsWith('now'))).toEqual(['now10101'])
  })

  it('has no truth table for a loop or for many inputs, and tells the developer', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))
    render(<CircuitView label="Latch" {...latch} truthTable />)
    render(<CircuitView label="Many" inputs={many} gates={[]} outputs={[]} truthTable />)
    expect(screen.queryByRole('table')).toBeNull()
    expect(warn).toHaveBeenCalledTimes(2)
  })

  it('draws what it can of a wrong circuit, and warns once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const broken = () => (
      <CircuitView
        label="Broken"
        inputs={[{ id: 'a' }]}
        gates={[{ id: 'g', kind: 'OR', from: ['a', 'nowhere'] }]}
        outputs={[{ id: 'out', from: 'gone' }]}
        frames={[{ caption: 'On.', values: { a: true, z: true } }]}
      />
    )
    const { rerender } = render(broken())
    rerender(broken())
    expect(lines()).toEqual(['a: 1', 'OR: 1, from a', 'out: 0'])
    expect(warn.mock.calls.flat().toSorted()).toEqual([
      'CircuitView: frame 0: in `values`, input "z" does not exist.',
      'CircuitView: in `from` of gate "g", input or gate "nowhere" does not exist.',
      'CircuitView: in `from` of output "out", input or gate "gone" does not exist.',
    ])
  })

  it('stands empty', () => {
    render(<CircuitView label="Nothing" inputs={[]} gates={[]} outputs={[]} className="mine" />)
    expect(screen.getByText('No gates yet')).toBeTruthy()
    expect(screen.getByRole('figure').className).toBe('dz-picture dz-circuit mine')
  })
})

describe('placeCircuit', () => {
  const sizes = { node: () => ({ width: 80, height: 36 }), label: () => ({ width: 0, height: 0 }) }
  const linksOf = ({ gates, outputs }: typeof adder): CircuitLink[] =>
    [
      ...gates.flatMap(({ id, from }) => from.map((one) => [one, id] as const)),
      ...outputs.map(({ id, from }) => [from, `out ${id}`] as const),
    ].map(([from, to], i) => ({ key: String(i), from, to }))
  const place = (circuit: typeof adder, room: number) => {
    const links = linksOf(circuit)
    const arrangement = arrangeCircuit(
      [...circuit.inputs, ...circuit.gates].map(({ id }) => id),
      circuit.outputs.map(({ id }) => `out ${id}`),
      links,
    )
    return { links, plan: placeCircuit(arrangement, sizes, room) }
  }
  const feedback: typeof adder = {
    inputs: [{ id: 'a' }, { id: 'unused' }],
    gates: [
      { id: 'first', kind: 'NAND', from: ['third', 'a'] },
      { id: 'second', kind: 'NOT', from: ['first'] },
      { id: 'third', kind: 'NOT', from: ['second'] },
      { id: 'self', kind: 'NOT', from: ['self'] },
      { id: 'twice', kind: 'AND', from: ['a', 'a'] },
    ],
    outputs: [{ id: 'o', from: 'third' }],
  }

  it('keeps parts apart, and wires off them and off each other where they arrive', () => {
    const wrong: string[] = []
    for (const [name, circuit] of Object.entries({ adder, latch, feedback }))
      for (const room of [328, 900]) {
        const { links, plan } = place(circuit, room)
        const say = (what: string) => wrong.push(`${name} at ${room}: ${what}`)
        const isOutside = ([x, y]: readonly [number, number]) =>
          x < 0 || y < 0 || x > plan.width || y > plan.height
        const boxes = [...plan.nodes]
        boxes.forEach(([id, [x, y]], i) => {
          if (isOutside([x - 40, y - 18]) || isOutside([x + 40, y + 18])) say(`${id} is outside`)
          for (const [other, [ox, oy]] of boxes.slice(i + 1))
            if (Math.abs(ox - x) < 80 && Math.abs(oy - y) < 36) say(`${id} is on ${other}`)
          for (const { key, from, to } of links)
            if (
              plan.paths
                .get(key)
                ?.some(([px, py]) => Math.abs(px - x) < 40 && Math.abs(py - y) < 18)
            )
              say(`${from} to ${to} runs through ${id}`)
        })
        for (const { key, from, to } of links)
          if (plan.paths.get(key)?.some(isOutside)) say(`${from} to ${to} is outside`)
        const ends = links.map(({ key }) => plan.paths.get(key)?.at(-1) ?? [0, 0])
        ends.forEach(([x, y], i) => {
          for (const [ox, oy] of ends.slice(i + 1))
            if (Math.hypot(ox - x, oy - y) < 10) say(`two wires end at ${x}, ${y}`)
        })
      }
    expect(wrong).toEqual([])
  })

  it('goes from left to right, or down when that is too wide', () => {
    const wide = place(adder, 900).plan
    const phone = place(adder, 328).plan
    const at = (plan: typeof wide, id: string) => plan.nodes.get(id) ?? [0, 0]
    expect(at(wide, 'a')[0]).toBe(at(wide, 'b')[0])
    expect(at(wide, 'out sum')[0]).toBeGreaterThan(at(wide, 'carry')[0])
    expect(phone.width).toBe(328)
    expect(at(phone, 'a')[1]).toBe(at(phone, 'b')[1])
    expect(at(phone, 'out sum')[1]).toBeGreaterThan(at(phone, 'carry')[1])
  })

  it('puts two gates that read each other in one column, whatever stands before them', () => {
    const gated: typeof adder = {
      inputs: [{ id: 'data' }, { id: 'open' }],
      gates: [
        { id: 'not', kind: 'NOT', from: ['data'] },
        { id: 'on', kind: 'NAND', from: ['data', 'open'] },
        { id: 'off', kind: 'NAND', from: ['not', 'open'] },
        { id: 'q', kind: 'NAND', from: ['on', 'other'] },
        { id: 'other', kind: 'NAND', from: ['off', 'q'] },
      ],
      outputs: [],
    }
    const { nodes } = place(gated, 900).plan
    expect(nodes.get('q')?.[0]).toBe(nodes.get('other')?.[0])
  })

  it('places a large circuit in a moment', () => {
    const gates = Array.from({ length: 1000 }, (_, i) => ({
      id: `g${i}`,
      kind: 'NAND' as const,
      from: i < 20 ? ['a', 'b'] : [`g${i - 20}`, `g${i - 13 - (i % 7)}`],
    }))
    const start = performance.now()
    const { plan } = place({ inputs: [{ id: 'a' }, { id: 'b' }], gates, outputs: [] }, 900)
    expect(plan.nodes.size).toBe(1002)
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
