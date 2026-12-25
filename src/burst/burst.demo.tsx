import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Checkbox } from '../checkbox'
import { Toggle } from '../toggle'
import { Burst, useBurst } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const kit = ['life jackets', 'chart and pencil', 'something to eat']

function BurstDemo() {
  const [save, saved] = useBurst<HTMLButtonElement>()
  const [starred, setStarred] = useState(false)
  const [packed, setPacked] = useState<readonly string[]>(['life jackets', 'chart and pencil'])
  const ready = packed.length === kit.length
  return (
    <div style={{ display: 'grid', gap: 28, width: '100%', justifyItems: 'start' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px 32px', alignItems: 'center' }}>
        <Button
          ref={save}
          run={async () => {
            await wait(700)
            saved()
          }}
          busyLabel="saving"
          doneLabel="saved"
        >
          save the trip
        </Button>
        <Burst when={starred} color="good">
          <Toggle pressed={starred} onPressedChange={setStarred}>
            {starred ? 42 : 41} stars
          </Toggle>
        </Burst>
      </div>
      <div>
        {kit.map((thing) => (
          <Checkbox
            key={thing}
            checked={packed.includes(thing)}
            onCheckedChange={(on) =>
              setPacked((all) => (on ? [...all, thing] : all.filter((one) => one !== thing)))
            }
          >
            {thing}
          </Checkbox>
        ))}
        <Burst when={ready} style={{ marginTop: 16 }}>
          <strong role="status">{ready ? 'Ready to sail' : 'Not everything is on board'}</strong>
        </Burst>
      </div>
    </div>
  )
}

export default {
  title: 'Burst',
  order: 146,
  note: 'A ring of dots that leaves an element when something succeeded. It lies over the page, so nothing moves or cuts it off.',
  code: 'const [ref, burst] = useBurst()\n<Burst when={saved}>Saved</Burst>',
  Demo: BurstDemo,
} satisfies Demo
