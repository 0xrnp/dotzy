---

title: Server rendering and languages
description: What runs on a server, hydration, locales, translated words and right to left.
order: 11
---

# Server rendering and languages

## On a server

Every component renders on a server. What it draws there does not depend on
`window`, the time or a random number, and components with state are marked
`'use client'`, so a server component can use them directly. Until scripts run,
what needs the visitor's clock waits for it: a `DotClock` is empty, and a
`Timeline` without `now` marks nothing as upcoming and writes its times in UTC.

```tsx
import { Card, Status } from '@0xrnp/dotzy'

export default function Page() {
  return (
    <Card title="status">
      <Status signal="live">all systems work</Status>
    </Card>
  )
}
```

Functions cannot cross from a server component to a client component. Put a part
with `run`, `onSubmit`, `renderLink` or `rowKey` in a file of your own that starts
with `'use client'`.

`Form` with only `action` sends before scripts run, and the browser checks the
fields.

## Numbers and dates

`locale` on the provider writes numbers and dates. Left out, visitors see them as
their browser writes them, and the server renders English. Set it on a server
rendered site, so that both say the same.

```tsx
import { Dotzy, Stat } from '@0xrnp/dotzy'

export function App() {
  return (
    <Dotzy locale="en-IN">
      <Stat label="visitors" value={1250000} />
    </Dotzy>
  )
}
```

A component of your own can write them the same way. `useDotzy` has the
`locale` of the provider:

```tsx
'use client'
import { useDotzy } from '@0xrnp/dotzy'

export function Price({ rupees }: { rupees: number }) {
  const { locale = 'en-IN' } = useDotzy()
  return <span>{new Intl.NumberFormat(locale).format(rupees)}</span>
}
```

## Words

Every text that a component shows or reads out is a prop with an English default,
such as `busyLabel`, or a `labels` object.

```tsx
import { Button, Dotzy, Field, Form } from '@0xrnp/dotzy'

export function Formulaire() {
  return (
    <Dotzy locale="fr-FR">
      <Form
        submitLabel="envoyer"
        busyLabel="envoi"
        doneLabel="envoyé"
        failedLabel="non envoyé, réessayer"
        summaryTitle={(left) => `${left} à corriger`}
        changedLabel="modifié"
        onSubmit={async (values) => console.log(values)}
      >
        <Field label="nom" name="name" required requiredLabel="obligatoire" />
      </Form>
      <Button busyLabel="en cours" doneLabel="fait" failedLabel="échec" run={async () => {}}>
        lancer
      </Button>
    </Dotzy>
  )
}
```

The browser words its own messages, such as for an empty required field, in the
visitor's language.

For right to left languages set `dir="rtl"` on `<html>`, so that popups follow
too. Look at your own screens that way: not every drawing was checked in it.
