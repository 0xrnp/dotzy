import { useState } from 'react'
import type { Demo } from '../site/demo'
import { Button, Dotwork, SegmentedControl, Status, Wire } from '../src'

export function Example() {
  const [mode, setMode] = useState<'light' | 'dark'>('light')
  return (
    <Dotwork
      theme="gruvbox"
      mode={mode}
      colors={{ done: 'var(--dw-good)' }}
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
    </Dotwork>
  )
}

export default {
  title: 'Dotwork',
  order: 130,
  wide: true,
  note: 'Goes around the page, once. It gives everything in it the colours, light or dark, and the amount of movement.',
  code: '<Dotwork theme="ink" mode="system" motion="lively">…</Dotwork>',
  Demo: Example,
} satisfies Demo
