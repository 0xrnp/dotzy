---

title: Forms
description: Fields, checks, server errors, server actions and drafts with Form.
order: 4
---

# Forms

`Form` reads the values from the page, so fields need a `name` and no state of
yours. It lists what is wrong at the top, with links to the fields, keeps what was
typed when sending fails, and shows the work on its button.

```tsx
import { Checkbox, Field, Form, NumberField, Select } from '@0xrnp/dotzy'

const plans = [
  { value: 'free', label: 'free' },
  { value: 'team', label: 'team' },
]

async function save(values: FormData) {
  const answer = await fetch('/api/projects', { method: 'POST', body: values })
  // fetch resolves for a 500 too. Throw, or the button says that it was created.
  if (!answer.ok) throw new Error('not created')
}

export function NewProject() {
  return (
    <Form onSubmit={save} submitLabel="create project" busyLabel="creating" doneLabel="created">
      <Field label="project name" name="name" required />
      <NumberField label="seats" name="seats" defaultValue={3} min={1} />
      <Select label="plan" name="plan" options={plans} defaultValue="free" />
      <Field label="notes" name="notes" multiline rows={4} />
      <Checkbox name="terms" required>
        I accept the terms
      </Checkbox>
    </Form>
  )
}
```

## Checks

`required`, `type="email"` and the other browser rules work as they are. For one
field give `check`, which returns what is wrong or nothing. For rules about
several fields give `check` to the `Form`, by field name.

```tsx
import { Field, Form, PasswordField } from '@0xrnp/dotzy'

const slug = (value: string) =>
  /^[a-z0-9-]*$/.test(value) ? undefined : 'Use lowercase letters, numbers and dashes.'

export function Account() {
  return (
    <Form
      check={(values) =>
        values.get('password') === values.get('again')
          ? undefined
          : { again: 'The two passwords differ.' }
      }
      onSubmit={async (values) => console.log(values.get('handle'))}
      submitLabel="create account"
    >
      {(errors) => (
        <>
          <Field label="handle" name="handle" required check={slug} />
          <PasswordField label="password" name="password" autoComplete="new-password" required />
          <PasswordField
            label="password again"
            name="again"
            autoComplete="new-password"
            required
            error={errors.again}
          />
        </>
      )}
    </Form>
  )
}
```

A problem reaches the field only when you pass it: `error={errors.again}`.

## Errors from the server

Return the problems from `onSubmit`, by field name. Throw when the request itself
fails: the button says so and nothing typed is lost.

```tsx
import { Field, Form } from '@0xrnp/dotzy'

async function send(values: FormData) {
  const answer = await fetch('/api/invite', { method: 'POST', body: values })
  if (answer.status === 409) return { email: 'This address is invited already.' }
  if (!answer.ok) throw new Error('not sent')
  return undefined
}

export function Invite() {
  return (
    <Form onSubmit={send} onSubmitError={(error) => console.error(error)} submitLabel="invite">
      {(errors) => <Field label="email" name="email" type="email" required error={errors.email} />}
    </Form>
  )
}
```

## Server actions

Give the action from `useActionState` as `action` and its answer as `errors`.

```tsx
'use client'
import { Field, Form, type FormErrors } from '@0xrnp/dotzy'
import { useActionState } from 'react'

export function Subscribe({
  join,
}: {
  join: (before: FormErrors, values: FormData) => Promise<FormErrors>
}) {
  const [errors, action] = useActionState(join, {})
  return (
    <Form action={action} errors={errors} submitLabel="join the list">
      {(wrong) => <Field label="email" name="email" type="email" required error={wrong.email} />}
    </Form>
  )
}
```

The server checks again: what runs in the browser can be skipped.

## Drafts

A second button with `formNoValidate` sends without the checks. Its `name` and
`value` tell `onSubmit` which button was pressed.

```tsx
import { Button, Field, Form } from '@0xrnp/dotzy'

export function Post() {
  return (
    <Form
      onSubmit={async (values) => {
        const draft = values.get('as') === 'draft'
        console.log(draft ? 'kept' : 'published')
      }}
      submitLabel="publish"
      actions={
        <Button type="submit" variant="quiet" name="as" value="draft" formNoValidate>
          keep a draft
        </Button>
      }
    >
      <Field label="title" name="title" required />
      <Field label="text" name="text" multiline rows={8} required />
    </Form>
  )
}
```

## Long forms

`FormSteps` checks each step before the next, and asks before the page is left
with unsent changes.

```tsx
import { Field, FormSteps } from '@0xrnp/dotzy'

export function Signup() {
  return (
    <FormSteps
      label="sign up"
      submitLabel="finish"
      onSubmit={async (values) => console.log(Object.fromEntries(values))}
      steps={[
        { id: 'you', label: 'you', children: <Field label="name" name="name" required /> },
        { id: 'site', label: 'site', children: <Field label="address" name="address" required /> },
      ]}
    />
  )
}
```

Other controls that work inside a form with a `name`: `Select`, `Combobox`,
`RadioGroup`, `CheckboxGroup`, `Switch`, `Slider`, `DatePicker`, `DateRangeField`,
`TimeField`, `OneTimeCode`, `TagField`, `Rating` and `ColorField`.

`FileUpload` is not one of them. It takes no `name` and submits nothing with the
form: its `upload` function sends each file as it is chosen. Keep what `upload`
answers, from `onFilesChange`, and send that with the form yourself.
