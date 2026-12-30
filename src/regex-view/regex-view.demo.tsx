import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Field } from '../field'
import { SegmentedControl } from '../toggle'
import { RegexView } from '.'

const ready = {
  date: String.raw`^(?<year>\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>\d{2})$`,
  version: String.raw`^v?(\d+)\.(\d+)\.(\d+)(?:-([\w.]+))?$`,
  'e-mail': String.raw`\b[\w.+-]+@(?:[a-z\d-]+\.)+[a-z]{2,}\b`,
}
type Ready = keyof typeof ready
const names: Ready[] = ['date', 'version', 'e-mail']

function RegexViewDemo() {
  const [pattern, setPattern] = useState(ready.date)
  return (
    <div style={{ display: 'grid', gap: 28, width: '100%' }}>
      <div
        style={{
          display: 'grid',
          gap: '16px 40px',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
        }}
      >
        <SegmentedControl
          label="look at"
          options={names.map((value) => ({ value, label: value }))}
          defaultValue="date"
          onValueChange={(name) => setPattern(ready[name])}
        />
        <Field
          label="or write your own"
          value={pattern}
          onValueChange={setPattern}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
        />
      </div>
      <RegexView label="The pattern as a railroad" pattern={pattern} />
    </div>
  )
}

export default {
  title: 'RegexView',
  order: 117.6,
  wide: true,
  note: 'A regular expression as a railroad. Follow the track from left to right: every way through is a text that matches.',
  code: String.raw`<RegexView label="A time" pattern={/^(\d{1,2}):(\d{2})$/} />`,
  Demo: RegexViewDemo,
} satisfies Demo
