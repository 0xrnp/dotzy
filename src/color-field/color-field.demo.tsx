import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { ColorField } from '.'

function ColorFieldDemo() {
  const [link, setLink] = useState('#5b8def')
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, width: '100%' }}>
      <ColorField
        label="links in your posts"
        value={link}
        onValueChange={setLink}
        against="var(--dz-ground)"
      />
      <ColorField
        label="label of this shelf"
        defaultValue="rebeccapurple"
        format="oklch"
        description="Type any CSS colour. It is kept as oklch."
      />
      <ColorField label="band on the cover" required placeholder="none yet" />
      <ColorField label="paper" defaultValue="#f3e9d2" error="The printer is out of this one." />
      <ColorField label="set by your school" defaultValue="#1d6f5c" disabled />
    </div>
  )
}

export default {
  title: 'Color field',
  order: 52.1,
  note: 'Colours of the theme first, then any other. It says in words how well one reads.',
  code: '<ColorField label="links" value={color} onValueChange={setColor} against="var(--dz-ground)" />',
  Demo: ColorFieldDemo,
} satisfies Demo
