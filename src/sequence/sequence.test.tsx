import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Sequence, type SequenceFrame, type SequenceMessage } from '.'
import { arrangeSequence, textKey, wireKey } from './layout'
import { paymentFrames } from './sequence.demo'

const read = () => screen.queryAllByRole('listitem').map((item) => item.textContent)
const actors = [{ id: 'app', label: 'the app' }, { id: 'server' }]

describe('Sequence', () => {
  const frames: SequenceFrame[] = [
    { caption: 'Two sides.' },
    {
      caption: '',
      events: [{ kind: 'message', from: 'app', to: 'server', text: 'GET', lost: true }],
    },
    { caption: '', events: [{ kind: 'wait', on: 'app', text: '2 s', mark: 'wrong' }] },
    {
      caption: '',
      events: [
        { kind: 'message', from: 'server', to: 'app', text: '500', reply: true, failed: true },
        { kind: 'note', on: 'server', text: 'logs it' },
        { kind: 'message', from: 'server', to: 'nobody', text: 'never drawn' },
      ],
    },
  ]

  it('tells what has happened so far, in order', () => {
    const { rerender } = render(<Sequence label="Call" actors={actors} frames={frames} step={0} />)
    expect(read()).toEqual([])
    rerender(<Sequence label="Call" actors={actors} frames={frames} step={2} />)
    expect(read()).toEqual(['the app to server: GET, lost on the way', 'the app waits: 2 s, wrong'])
    rerender(<Sequence label="Call" actors={actors} frames={frames} step={3} />)
    expect(read().slice(2)).toEqual(['server to the app: 500, answer, failure', 'server: logs it'])
  })

  it('draws a wire only for messages that were sent, and no point on one that never arrives', () => {
    const { rerender } = render(<Sequence label="Call" actors={actors} frames={frames} step={1} />)
    expect(document.querySelectorAll('[data-head]')).toHaveLength(0)
    rerender(<Sequence label="Call" actors={actors} frames={frames} step={3} />)
    expect(document.querySelectorAll('[data-head]')).toHaveLength(1)
  })
})

describe('arrangeSequence', () => {
  const sizes = {
    node: (key: string) => ({ width: key.startsWith('text') ? 150 : 80, height: 24 }),
    label: () => ({ width: 0, height: 0 }),
  }

  it('puts later things lower, and texts between their lifelines', () => {
    const events = [
      { kind: 'message', from: 'a', to: 'b' },
      { kind: 'note', on: 'a' },
      { kind: 'message', from: 'b', to: 'b' },
      { kind: 'wait', on: 'c' },
      { kind: 'message', from: 'c', to: 'a' },
    ] as const
    for (const room of [0, 1200]) {
      const plan = arrangeSequence(['a', 'b', 'c'], events, sizes, room)
      const y = events.map((_, i) => plan.nodes.get(textKey(i))?.[1] ?? 0)
      expect(y).toEqual(y.toSorted((a, b) => a - b))
      events.forEach((_, i) => {
        const x = plan.nodes.get(textKey(i))?.[0] ?? 0
        expect(x - 75).toBeGreaterThanOrEqual(0)
        expect(x + 75).toBeLessThanOrEqual(plan.width)
      })
      const [start, end] = plan.paths.get(wireKey(0)) ?? []
      expect((end?.[0] ?? 0) - (start?.[0] ?? 0)).toBeGreaterThan(150)
      expect(plan.width).toBeGreaterThanOrEqual(room)
    }
  })
})

describe('paymentFrames', () => {
  it('takes the money exactly once, whatever gets lost, and the shop hears about it', () => {
    for (const loss of ['nothing', 'the request', 'the answer'] as const) {
      const events = paymentFrames(loss).flatMap(({ events = [] }) => events)
      const messages = events.filter((one): one is SequenceMessage => one.kind === 'message')
      expect(messages.filter(({ to }) => to === 'card')).toHaveLength(1)
      expect(messages.filter(({ lost }) => lost)).toHaveLength(loss === 'nothing' ? 0 : 1)
      expect(messages.filter(({ from }) => from === 'shop')).toHaveLength(
        loss === 'nothing' ? 1 : 2,
      )
      const last = messages.at(-1)
      expect([last?.from, last?.to, last?.lost]).toEqual(['payments', 'shop', false])
    }
  })
})
