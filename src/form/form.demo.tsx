import type { Demo } from '../../site/demo'
import { Checkbox } from '../checkbox'
import { Field } from '../field'
import { Select } from '../select'
import { Form } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const slug = (value: string) =>
  /^[a-z0-9-]+$/.test(value) ? undefined : 'Use lowercase letters, numbers and dashes.'
const regions = [
  { value: 'south', label: 'south, near your users' },
  { value: 'north', label: 'north, with spare room' },
]

let tries = 0
async function create(values: FormData) {
  await wait(1200)
  if (values.get('service') === 'api') return { service: 'A service called api already exists.' }
  if (values.get('service') === 'offline' && tries++ % 2 === 0) throw new Error('No connection')
}

const FormDemo = () => (
  <Form
    onSubmit={create}
    onSubmitError={() => {}}
    submitLabel="create service"
    busyLabel="creating"
    doneLabel="created"
    failedLabel="not created, try again"
  >
    {(errors) => (
      <>
        <Field
          label="service name"
          name="service"
          description="Shows in the address. Try api, or offline."
          required
          check={slug}
          error={errors.service}
        />
        <Field label="owner's email" name="owner" type="email" required error={errors.owner} />
        <Select label="region" name="region" options={regions} required error={errors.region} />
        <Checkbox name="terms" required error={errors.terms}>
          the owner is on call for it
        </Checkbox>
      </>
    )}
  </Form>
)

export default {
  title: 'Form',
  order: 13,
  note: 'What is wrong is listed at the top, with links to the fields. Each correction lights a part of its wire.',
  code: '<Form onSubmit={save}>{(errors) => <Field label="email" name="email" error={errors.email} />}</Form>',
  Demo: FormDemo,
} satisfies Demo
