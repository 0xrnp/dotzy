import { useState } from 'react'
import type { Demo } from '../site/demo'
import { Button, Dotzy, SegmentedControl, Status, Wire } from '../src'

export function Example() {
  const [mode, setMode] = useState<'light' | 'dark'>('light')
  return (
    <Dotzy
      theme="gruvbox"
      mode={mode}
      colors={{ done: 'var(--dz-good)' }}
      style={{ display: 'grid', gap: 20, width: '100%', padding: 24 }}
    >
      <SegmentedControl
        label="mode"
        options={[
          { value: 'light', label: 'light' },
          { value: 'dark', label: 'dark' },
        ]}
        value={mode}
        onValueChange={setMode}
        style={{ maxWidth: 260 }}
      />
      <Wire signal="live" />
      <Status signal="done">Colours of its own, and green when finished</Status>
      <Button run={() => new Promise((ready) => setTimeout(ready, 900))}>save changes</Button>
    </Dotzy>
  )
}

export default {
  title: 'Dotzy',
  order: 130,
  wide: true,
  note: 'Goes around the page, once. It gives everything in it the colours, light or dark, and the amount of movement.',
  code: '<Dotzy theme="ink" mode="system" motion="lively">…</Dotzy>',
  Demo: Example,
} satisfies Demo
