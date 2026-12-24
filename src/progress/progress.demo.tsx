import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Meter, Progress } from '.'

const gb: Intl.NumberFormatOptions = { style: 'unit', unit: 'gigabyte' }

function ProgressDemo() {
  const [value, setValue] = useState(0.2)
  useEffect(() => {
    const timer = setInterval(() => setValue((v) => (v >= 1 ? 0.1 : Math.min(1, v + 0.15))), 900)
    return () => clearInterval(timer)
  }, [])

  return (
    <div style={{ display: 'grid', gap: 18, width: '100%' }}>
      <Progress label="uploading photos" value={value} />
      <Progress label="preparing export" />
      <Progress label="backup" value={1} />
      <Progress label="import" value={0.4} signal="failed" />
      <Progress
        label="sync with a very long name that has to wrap on a phone"
        value={0.7}
        signal="strained"
      />
      <Meter label="disk" value={21} max={64} format={gb} warnAbove={48} failAbove={58} />
      <Meter label="memory" value={52} max={64} format={gb} warnAbove={48} failAbove={58} />
      <Meter label="queue" value={61} max={64} warnAbove={48} failAbove={58} />
      <Meter label="errors" value={0} />
    </div>
  )
}

export default {
  title: 'Progress and Meter',
  order: 71,
  note: 'Progress is work that ends. Meter is a level, and it changes colour only for trouble.',
  code: '<Progress label="uploading" value={0.4} />\n<Meter label="disk" value={52} max={64} warnAbove={48} />',
  Demo: ProgressDemo,
} satisfies Demo
