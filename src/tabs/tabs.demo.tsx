import type { Demo } from '../../site/demo'
import { Tabs } from '.'

const service = [
  { value: 'overview', label: 'overview', content: 'Three releases this week, all healthy.' },
  { value: 'deploys', label: 'deploys', content: 'Last deployed today by the release bot.' },
  { value: 'logs', label: 'logs', content: 'Nothing unusual in the last hour.' },
  { value: 'billing', label: 'billing', content: 'Not on this plan.', disabled: true },
]

const many = [
  'summary',
  'environment variables',
  'domains',
  'scheduled jobs',
  'webhooks',
  'access',
  'audit log',
  'danger zone',
].map((name) => ({ value: name, label: name, content: `Settings for ${name}.` }))

function TabsDemo() {
  return (
    <div style={{ display: 'grid', gap: 28, width: '100%', minWidth: 0 }}>
      <Tabs label="Service" items={service} />
      <Tabs label="Settings" items={many} defaultValue="audit log" />
      <Tabs
        label="Empty environment"
        items={[{ value: 'none', label: 'releases', content: 'No releases yet.' }]}
      />
    </div>
  )
}

export default {
  title: 'Tabs',
  order: 60.5,
  note: 'One wire slides under the tab you pick and stretches to fit it.',
  code: '<Tabs label="Service" items={[{ value, label, content }]} />',
  Demo: TabsDemo,
} satisfies Demo
