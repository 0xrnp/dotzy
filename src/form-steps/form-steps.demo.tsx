import type { Demo } from '../../site/demo'
import { Checkbox } from '../checkbox'
import { Field } from '../field'
import { Select } from '../select'
import { type FormStep, FormSteps } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const ways = [
  { value: 'post', label: 'by post, three days' },
  { value: 'bike', label: 'by bicycle, tomorrow' },
]

const steps: FormStep[] = [
  {
    id: 'you',
    label: 'you',
    title: 'Who is it for?',
    children: (errors) => (
      <>
        <Field label="name" name="name" autoComplete="off" required error={errors.name} />
        <Field label="email" name="email" type="email" required error={errors.email} />
      </>
    ),
  },
  {
    id: 'way',
    label: 'delivery',
    title: 'How should it come?',
    description: 'The bicycle goes as far as the river.',
    check: (values) =>
      values.get('way') === 'bike' && values.get('town') !== 'Lindau'
        ? { town: 'The bicycle only goes to Lindau.' }
        : undefined,
    children: (errors) => (
      <>
        <Select label="way" name="way" options={ways} required error={errors.way} />
        <Field label="town" name="town" autoComplete="off" required error={errors.town} />
      </>
    ),
  },
  {
    id: 'end',
    label: 'order',
    title: 'Anything else?',
    children: (errors) => (
      <>
        <Field label="note for the baker" name="note" autoComplete="off" error={errors.note} />
        <Checkbox name="paper">wrap it in paper</Checkbox>
      </>
    ),
  },
]

/** The shop knows Ana already, which is only found out at the end. */
async function order(values: FormData) {
  await wait(1200)
  if (values.get('name') === 'Ana') return { name: 'There is an Ana already. Add your last name.' }
}

const FormStepsDemo = () => (
  <FormSteps
    label="your order"
    steps={steps}
    onSubmit={order}
    submitLabel="order the bread"
    busyLabel="ordering"
    doneLabel="ordered"
    failedLabel="not ordered, try again"
  />
)

export default {
  title: 'Form in steps',
  order: 28.3,
  note: 'Each step is checked before the next. Going back loses nothing.',
  code: '<FormSteps label="your order" steps={[{ id: \'you\', label: \'you\', children: <Field label="name" name="name" required /> }]} onSubmit={send} />',
  Demo: FormStepsDemo,
} satisfies Demo
