import type { Demo } from '../../site/demo'
import { Compare } from '.'

const options = [
  { id: 'place', name: 'Write in place', summary: 'Change the data file and sync it' },
  { id: 'wal', name: 'Write ahead log', summary: 'Log, sync, change later' },
  { id: 'copy', name: 'Replace the file', summary: 'Write a new copy, then rename it over' },
]

function CompareDemo() {
  return (
    <div style={{ display: 'grid', gap: 32, width: '100%', minWidth: 0 }}>
      <Compare
        label="Ways to keep a key value store safe in a crash"
        options={options}
        pick="wal"
        rows={[
          {
            id: 'safe',
            label: 'Survives a crash mid write',
            values: {
              place: { answer: 'no', text: 'A half written page has no good copy.' },
              wal: 'yes',
              copy: { answer: 'yes', text: 'If the file and the directory are synced.' },
            },
          },
          {
            id: 'small',
            label: 'Small changes are cheap',
            values: {
              place: 'partly',
              wal: { answer: 'yes', text: 'One append and one sync.' },
              copy: { answer: 'no', text: 'The whole file every time.' },
            },
          },
          {
            id: 'simple',
            label: 'Simple to get right',
            values: { place: 'yes', wal: { answer: 'partly', text: 'Recovery needs tests.' } },
          },
        ]}
        verdict="A log, unless the data is tiny. Then replace the file and skip recovery code."
      />
      <Compare label="Nothing chosen yet" options={[]} rows={[]} />
    </div>
  )
}

export default {
  title: 'Compare',
  order: 126,
  wide: true,
  note: 'Options side by side, answered in words as well as marks.',
  code: '<Compare label="…" options={options} rows={[{ id, label, values: { wal: "yes" } }]} />',
  Demo: CompareDemo,
} satisfies Demo
