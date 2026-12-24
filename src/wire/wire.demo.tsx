import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { Signal } from '../engine'
import { Wire } from '.'

const signals: [Signal, string][] = [
  ['idle', 'Nothing to report.'],
  ['live', 'Connected and healthy.'],
  ['busy', 'Working, for an unknown time.'],
  ['done', 'Finished.'],
  ['strained', 'Working, but not well.'],
  ['failed', 'A failure broke it here, and went no further.'],
  ['down', 'A failure went straight through.'],
  ['open', 'Not connected, on purpose.'],
]

function WireDemo() {
  const [signal, setSignal] = useState<Signal>('live')
  return (
    <div style={{ width: '100%' }}>
      <Wire signal={signal} options={{ strands: 3 }} />
      <p>{signals.find(([name]) => name === signal)?.[1]}</p>
      <fieldset className="choices">
        <legend className="ww-hidden">Signal</legend>
        {signals.map(([name]) => (
          <label key={name}>
            <input
              type="radio"
              name="signal"
              checked={signal === name}
              onChange={() => setSignal(name)}
            />
            {name}
          </label>
        ))}
      </fieldset>
    </div>
  )
}

export default {
  title: 'Wire',
  order: 1,
  note: 'The one drawing every component uses. Eight signals cover every state.',
  code: '<Wire signal="busy" value={0.6} />',
  Demo: WireDemo,
} satisfies Demo
