import { type FormEvent, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Field } from '.'

const slug = (value: string) =>
  /^[a-z0-9-]+$/.test(value) ? undefined : 'Use lowercase letters, numbers and dashes.'

function FieldDemo() {
  const [taken, setTaken] = useState<string>()
  const [sent, setSent] = useState('')
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('service'))
    setTaken(name === 'api' ? 'A service called api already exists.' : undefined)
    setSent(name === 'api' ? '' : `Created ${name}.`)
  }
  return (
    <div style={{ display: 'grid', gap: 18, width: '100%' }}>
      <form onSubmit={submit} style={{ display: 'grid', gap: 8, justifyItems: 'start' }}>
        <Field
          label="service name"
          name="service"
          description="Shows in the address. Try api."
          required
          check={slug}
          error={taken}
          onValueChange={() => setTaken(undefined)}
        />
        <Button type="submit">create</Button>
        <output>{sent}</output>
      </form>
      <Field
        label="what changed in this release, in enough detail for someone who was away"
        description="Plain text. The people on call read this first when something goes wrong."
        placeholder="nothing yet"
        multiline
      />
      <Field label="deploy key" defaultValue="rotated by your administrator" disabled />
    </div>
  )
}

export default {
  title: 'Field',
  order: 13,
  note: 'A label, a box and room for what went wrong. It checks when you leave it, not while you type.',
  code: '<Field label="service name" check={slug} error={serverError} />',
  Demo: FieldDemo,
} satisfies Demo
