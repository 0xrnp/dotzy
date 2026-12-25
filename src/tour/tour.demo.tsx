import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Field } from '../field'
import { Stat } from '../stat'
import { Switch } from '../switch'
import { Tour, type TourStep } from '.'

const steps: TourStep[] = [
  {
    id: 'hello',
    title: 'Three things, half a minute',
    children: 'This is the desk of a small observatory. Skip the rest whenever you like.',
  },
  {
    id: 'count',
    target: 'desk-nights',
    title: 'Clear nights',
    children: 'Counted from the roof camera. It starts again on the first of January.',
  },
  {
    id: 'dome',
    target: 'desk-dome',
    title: 'Open the dome',
    children: 'Try it. This step lets you use the switch, and the rest of the page waits.',
    interactive: true,
  },
  {
    id: 'plan',
    target: 'desk-plan',
    title: 'Only with an open dome',
    children: 'This field is there while the dome is open. If it stays closed, the tour goes on.',
    side: 'top',
  },
  {
    id: 'again',
    target: 'desk-again',
    title: 'See it again',
    children: 'The tour is behind this button.',
  },
]

function TourDemo() {
  const [dome, setDome] = useState(false)
  const [said, setSaid] = useState('')
  return (
    <div style={{ display: 'grid', gap: 20, width: '100%', minWidth: 0 }}>
      <div id="desk-nights" style={{ justifySelf: 'start' }}>
        <Stat label="clear nights this year" value={143} />
      </div>
      <div id="desk-dome" style={{ justifySelf: 'start' }}>
        <Switch checked={dome} onCheckedChange={setDome}>
          dome open
        </Switch>
      </div>
      {dome ? (
        <div id="desk-plan">
          <Field label="First target" placeholder="M42" />
        </div>
      ) : null}
      <div style={{ display: 'flex', gap: 16, alignItems: 'baseline' }}>
        <Tour
          steps={steps}
          wait={2500}
          trigger={<Button id="desk-again">show me around</Button>}
          onOpenChange={(open) => open && setSaid('')}
          onDone={() => setSaid('seen to the end')}
          onSkip={(step) => setSaid(`left at "${step}"`)}
        />
        <span role="status">{said}</span>
      </div>
    </div>
  )
}

export default {
  title: 'Tour',
  order: 29.5,
  note: 'Lights one element after the other, with a wire from the words to it. It waits for what is not there yet, and leaves it out if it never comes.',
  code: "<Tour trigger={<Button>show me around</Button>} steps={[{ id: 'inbox', target: 'inbox', title: 'Your inbox' }]} />",
  Demo: TourDemo,
} satisfies Demo
