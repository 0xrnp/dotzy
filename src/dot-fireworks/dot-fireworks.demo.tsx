import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Field } from '../field'
import { DotFireworks, useFireworks } from '.'

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

function Launch() {
  const fireworks = useFireworks()
  const [state, setState] = useState<'draft' | 'online' | 'celebrated'>('draft')
  return (
    <div style={{ display: 'grid', gap: 14, justifyItems: 'start' }}>
      <div>
        <b>Tide tables for small boats</b>
        <div role="status" style={{ color: 'var(--dz-quiet)' }}>
          {state === 'draft' ? 'A draft since April' : null}
          {state === 'online' ? 'Online, for everybody' : null}
          {state === 'celebrated' ? 'Online, and celebrated' : null}
        </div>
      </div>
      <Button
        run={async () => {
          await wait(700)
          setState('online')
          fireworks('it is online').then(() => setState('celebrated'))
        }}
        busyLabel="publishing"
        doneLabel="published"
      >
        publish
      </Button>
    </div>
  )
}

function DotFireworksDemo() {
  const [name, setName] = useState('Mira')
  const [written, setWritten] = useState('Mira')
  const [round, setRound] = useState(0)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 56, width: '100%' }}>
      <div>
        <DotFireworks key={round}>Happy birthday, {written}</DotFireworks>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setWritten(name)
            setRound(round + 1)
          }}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'end', maxWidth: 520 }}
        >
          <div style={{ flex: '1 1 200px' }}>
            <Field label="whose birthday" value={name} onValueChange={setName} />
          </div>
          {/* As high as the line under a field that is kept for errors. */}
          <div style={{ marginBottom: '1.55em' }}>
            <Button type="submit">light it</Button>
          </div>
        </form>
      </div>
      <Launch />
    </div>
  )
}

export default {
  title: 'DotFireworks',
  order: 146.5,
  wide: true,
  note: 'Fireworks that write your words in the sky, for launches and birthdays. Press the sky to send a rocket there. For small things that succeeded there is Burst.',
  code: `<DotFireworks>Happy birthday, Mira</DotFireworks>

const fireworks = useFireworks()
await fireworks('it is online')`,
  Demo: DotFireworksDemo,
} satisfies Demo
