import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Gauge, ProgressRing } from '.'

const knots: Intl.NumberFormatOptions = { maximumFractionDigits: 0 }
const gb: Intl.NumberFormatOptions = { style: 'unit', unit: 'gigabyte' }
const winds = [14, 31, 43, 6]

function ProgressRingDemo() {
  const [value, setValue] = useState(0.2)
  const [wind, setWind] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setValue((v) => (v >= 1 ? 0 : Math.min(1, v + 0.2))), 1400)
    return () => clearInterval(timer)
  }, [])
  const row = { display: 'flex', flexWrap: 'wrap', gap: '28px 48px', alignItems: 'start' } as const
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 40, width: '100%' }}>
      <div style={row}>
        <ProgressRing label="uploading charts" value={value} />
        <ProgressRing label="finding harbours" />
        <ProgressRing label="backup" value={1} color="good" />
        <ProgressRing label="import" value={0.4} signal="failed" />
        <ProgressRing label="sync with the boat" value={0.7} signal="strained" />
      </div>
      <div style={row}>
        <ProgressRing size={44} label="photos" value={value} />
        <ProgressRing size={44} label="preparing the export" />
        <ProgressRing size={44} label="logbook" value={0.55} signal="failed" />
      </div>
      <div style={row}>
        <Gauge
          label="wind at the pier, in knots"
          value={winds[wind % winds.length] ?? 0}
          max={50}
          format={knots}
          warnAbove={25}
          failAbove={38}
          warnLabel="Reef your sails"
          failLabel="Stay in the harbour"
          size={240}
        />
        <Gauge label="disk" value={21} max={64} format={gb} warnAbove={48} failAbove={58} />
        <Gauge label="battery" value={86} color="good" size={150} />
      </div>
      <div>
        <Button variant="quiet" onClick={() => setWind((n) => n + 1)}>
          change the wind
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'ProgressRing, Gauge',
  order: 145,
  wide: true,
  note: 'The wire of Progress bent into a ring, with the same states and words. Gauge is a level on half a ring of dots, with its limits on the rim.',
  code: '<ProgressRing label="uploading" value={0.4} />\n<Gauge label="wind" value={31} max={50} warnAbove={25} failAbove={38} />',
  Demo: ProgressRingDemo,
} satisfies Demo
