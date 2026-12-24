import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { Sequence, type SequenceFrame } from '.'

const losses = ['nothing', 'the request', 'the answer'] as const
type Loss = (typeof losses)[number]

/** A payment over a network that can lose messages, made safe to repeat with a key. */
export function paymentFrames(loss: Loss): SequenceFrame[] {
  const ask = (text: string, lost = false) =>
    ({ kind: 'message', from: 'shop', to: 'payments', text, lost }) as const
  const answer = (text: string, lost = false) =>
    ({ kind: 'message', from: 'payments', to: 'shop', text, reply: true, lost }) as const
  /** The one time that money moves. */
  const charge: SequenceFrame[] = [
    {
      caption: 'The key is new, so the payment service takes the money.',
      events: [{ kind: 'message', from: 'payments', to: 'card', text: 'take ₹500' }],
    },
    {
      caption: 'It works. The service saves its answer under the key before it says anything.',
      events: [
        { kind: 'message', from: 'card', to: 'payments', text: 'done', reply: true },
        { kind: 'note', on: 'payments', text: 'key 7f3: paid' },
      ],
    },
  ]
  const timeout: SequenceFrame[] = [
    {
      caption:
        'The shop waits, but not for ever. It cannot know if the request was lost or the answer.',
      events: [{ kind: 'wait', on: 'shop', text: 'no answer in 2 s', mark: 'wrong' }],
    },
    {
      caption: 'So it sends the same request again, with the same key.',
      events: [ask('pay ₹500, key 7f3')],
    },
  ]
  const start: SequenceFrame = {
    caption: 'A shop wants to charge a card exactly once, over a network that can lose messages.',
  }

  if (loss === 'nothing')
    return [
      start,
      {
        caption: 'It makes up a key for this one payment, and sends it along.',
        events: [ask('pay ₹500, key 7f3')],
      },
      ...charge,
      {
        caption: 'The shop hears that it worked. The key was not needed.',
        events: [answer('paid')],
      },
    ]
  if (loss === 'the request')
    return [
      start,
      {
        caption: 'It makes up a key for this one payment, but the request gets lost.',
        events: [ask('pay ₹500, key 7f3', true)],
      },
      ...timeout,
      ...charge,
      { caption: 'Two requests, one charge.', events: [answer('paid')] },
    ]
  return [
    start,
    {
      caption: 'It makes up a key for this one payment, and sends it along.',
      events: [ask('pay ₹500, key 7f3')],
    },
    ...charge,
    {
      caption: 'The answer gets lost. The money has moved, but the shop does not know.',
      events: [answer('paid', true)],
    },
    ...timeout,
    {
      caption: 'The service knows this key, so it does not take the money a second time.',
      events: [{ kind: 'note', on: 'payments', text: 'key 7f3 is known' }],
    },
    {
      caption: 'It repeats the saved answer. Two requests, one charge.',
      events: [answer('paid')],
    },
  ]
}

const actors = [
  { id: 'shop', label: 'shop' },
  { id: 'payments', label: 'payments' },
  { id: 'card', label: 'card network' },
]

function SequenceDemo() {
  const [loss, setLoss] = useState<Loss>('the answer')
  const frames = paymentFrames(loss)
  return (
    <div style={{ display: 'grid', gap: 28, width: '100%', maxWidth: 1000 }}>
      <SegmentedControl
        label="what the network loses"
        options={losses.map((value) => ({ value, label: value }))}
        value={loss}
        onValueChange={setLoss}
      />
      <Player key={loss} frames={frames} label="A payment">
        <Sequence label="A payment that is safe to repeat" actors={actors} frames={frames} />
      </Player>
    </div>
  )
}

export default {
  title: 'Sequence',
  order: 116,
  wide: true,
  note: 'Who says what to whom, with time going down. Each message is a wire, so a lost one breaks half way.',
  code: '<Sequence label="Checkout" actors={[{ id: "app" }, { id: "server" }]} frames={frames} />',
  Demo: SequenceDemo,
} satisfies Demo
