import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { type KeyValue, KeyValueField } from '.'

const LIST = `# the harbour service
export PORT=8080
GREETING="Welcome to the harbour"  # shown at the gate
API_TOKEN='tide-4417'`

function KeyValueFieldDemo() {
  const [settings, setSettings] = useState<KeyValue[]>([
    { name: 'REGION', value: 'north' },
    { name: 'API_TOKEN', value: 'tide-4417' },
    { name: 'SIGNING_KEY', value: 'first line\nsecond line' },
  ])
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 18, width: '100%' }}>
      <KeyValueField
        label="Settings of the service"
        value={settings}
        onValueChange={setSettings}
        secret={(name) => /TOKEN|KEY/.test(name)}
        description="Paste a whole list into a name, such as the one below."
      />
      <pre style={{ margin: 0, overflowX: 'auto' }}>{LIST}</pre>
      <KeyValueField
        label="Headers"
        ignoreCase
        defaultValue={[
          { name: 'Accept', value: 'application/json' },
          { name: 'accept', value: 'text/html' },
        ]}
      />
      <KeyValueField
        label="Set by the platform"
        readOnly
        defaultValue={[{ name: 'HOST', value: 'boats.example' }]}
      />
    </div>
  )
}

export default {
  title: 'KeyValueField',
  order: 52.35,
  note: 'Rows of a name and a value. Paste a whole list and it becomes rows, hide what is secret, and see which name is there twice.',
  code: '<KeyValueField label="Settings" value={settings} onValueChange={setSettings} secret />',
  Demo: KeyValueFieldDemo,
} satisfies Demo
