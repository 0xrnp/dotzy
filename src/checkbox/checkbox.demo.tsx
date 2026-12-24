import { type FormEvent, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Checkbox, CheckboxGroup } from '.'

const events = [
  { value: 'deploy', label: 'Deploys' },
  { value: 'error', label: 'Errors', description: 'Every new kind of error, once.' },
  { value: 'bill', label: 'Billing' },
  { value: 'audit', label: 'Audit log, only on the larger plan', disabled: true },
]

function CheckboxDemo() {
  const [error, setError] = useState<string>()
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const agreed = new FormData(event.currentTarget).has('terms')
    setError(agreed ? undefined : 'Accept the terms to go on.')
  }
  return (
    <div style={{ display: 'grid', gap: 18, width: '100%' }}>
      <CheckboxGroup label="Email me about" options={events} selectAll defaultValue={['deploy']} />
      <form onSubmit={submit} style={{ display: 'grid', gap: 8, justifyItems: 'start' }}>
        <Checkbox name="terms" error={error} onCheckedChange={() => setError(undefined)}>
          I accept the terms, including the part about keeping logs for thirty days
        </Checkbox>
        <Button type="submit" variant="quiet">
          continue
        </Button>
      </form>
      <Checkbox disabled defaultChecked>
        Turned on by your administrator
      </Checkbox>
      <CheckboxGroup label="Regions" options={[]} description="No regions yet." />
    </div>
  )
}

export default {
  title: 'Checkbox',
  order: 14,
  note: 'The mark is a square: empty, filled or half. No wire, because at this size a wire is noise.',
  code: '<CheckboxGroup label="Email me about" options={events} selectAll />',
  Demo: CheckboxDemo,
} satisfies Demo
