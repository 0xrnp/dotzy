import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Slider } from '../slider'
import { DotWave } from '.'

function DotWaveDemo() {
  const [waves, setWaves] = useState(1)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, width: '100%' }}>
      <DotWave
        waves={waves}
        style={{
          minHeight: 'clamp(560px, 50vw, 620px)',
          padding: 'clamp(24px, 5vw, 64px)',
        }}
      >
        <h3 style={{ margin: 0, fontSize: 'clamp(30px, 5vw, 60px)', lineHeight: 1.05 }}>
          The night ferry
        </h3>
        <p style={{ maxWidth: '24em', margin: '14px 0 22px' }}>
          Leaves Port Ellery at ten, is in no hurry, and serves breakfast at sea.
        </p>
        <Button>Book a bunk</Button>
      </DotWave>
      <div style={{ maxWidth: 360 }}>
        <Slider label="waves" min={0} max={2} step={0.1} value={waves} onValueChange={setWaves} />
      </div>
    </div>
  )
}

export default {
  title: 'DotWave',
  order: 143.5,
  wide: true,
  note: 'The sea at night, row by row to the horizon. Waves hide what is behind them, the moon lays its path on them, and a small boat sails to where you press the water.',
  code: '<DotWave waves={0.8}>\n  <h2>The night ferry</h2>\n</DotWave>',
  Demo: DotWaveDemo,
} satisfies Demo
